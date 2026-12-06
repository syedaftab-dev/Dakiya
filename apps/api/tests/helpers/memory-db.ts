import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getTableName, is, SQL } from 'drizzle-orm';
import { PgColumn } from 'drizzle-orm/pg-core';
import type { DbClient } from '../../src/app.js';
import * as schema from '../../src/db/schema.js';
import { hashPassword } from '../../src/lib/auth.js';
import { composeGroundedEmail } from '../../src/services/compose/composer.js';
import { parsedCvToFacts, parseCVTextDeterministic } from '../../src/services/cv/parser.js';
import { generateEmailPatterns } from '../../src/services/emailfind/patterns.js';
import { rankFounders } from '../../src/services/rank/scorer.js';
import { parseCsv } from '../../../../scripts/csv.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../../../../data');

type Row = Record<string, unknown>;

function buildColToPropMap() {
  const map = new Map<string, Map<string, string>>();
  const tables = [
    schema.users,
    schema.profiles,
    schema.facts,
    schema.startups,
    schema.founders,
    schema.emailCandidates,
    schema.matches,
    schema.drafts,
    schema.events,
  ];
  for (const tbl of tables) {
    const tName = getTableName(tbl);
    const colMap = new Map<string, string>();
    for (const [prop, col] of Object.entries(tbl)) {
      if (col && typeof col === 'object' && 'name' in col && typeof col.name === 'string') {
        colMap.set(col.name, prop);
      }
    }
    map.set(tName, colMap);
  }
  return map;
}

const COL_TO_PROP = buildColToPropMap();

function unwrapParam(val: unknown): unknown {
  if (val && typeof val === 'object' && 'value' in val) {
    return (val as { value: unknown }).value;
  }
  return val;
}

function evalCondition(cond: unknown, tableName: string, row: Row): boolean {
  if (!cond) return true;
  if (!is(cond, SQL)) return true;

  const colMap = COL_TO_PROP.get(tableName) ?? new Map<string, string>();
  const chunks = cond.queryChunks;

  // Handle nested `and(...)` / `or(...)` SQL chunks
  const nestedSqls = chunks.filter((c) => is(c, SQL));
  if (nestedSqls.length > 0 && !chunks.some((c) => is(c, PgColumn))) {
    const textJoined = chunks
      .filter((c) => c && typeof c === 'object' && 'value' in c && Array.isArray((c as { value: unknown }).value))
      .map((c) => ((c as { value: string[] }).value).join(''))
      .join(' ');
    if (textJoined.includes('or')) {
      return nestedSqls.some((sub) => evalCondition(sub, tableName, row));
    }
    return nestedSqls.every((sub) => evalCondition(sub, tableName, row));
  }

  const col = chunks.find((c) => is(c, PgColumn));
  if (!col) {
    const rawText = chunks
      .map((c) => (c && typeof c === 'object' && 'value' in c && Array.isArray((c as { value: unknown }).value) ? (c as { value: string[] }).value.join('') : ''))
      .join('');
    if (rawText.trim() === 'false') return false;
    return true;
  }

  const propName = colMap.get(col.name) ?? col.name;
  const rowVal = row[propName];

  const rest = chunks.slice(chunks.indexOf(col) + 1);
  const opText = rest
    .filter((c) => c && typeof c === 'object' && 'value' in c && Array.isArray((c as { value: unknown }).value))
    .map((c) => ((c as { value: string[] }).value).join(''))
    .join('');

  if (opText.includes(' in ')) {
    const arrArg = rest.find((c) => Array.isArray(c)) as unknown[] | undefined;
    if (!arrArg) return false;
    const allowed = arrArg.map(unwrapParam);
    return allowed.includes(rowVal);
  }

  const paramObj = rest.find(
    (c) => c && typeof c === 'object' && 'value' in c && !Array.isArray((c as { value: unknown }).value)
  );
  if (paramObj) {
    return rowVal === unwrapParam(paramObj);
  }

  return true;
}

function projectReturning(row: Row, fields?: Record<string, unknown>, tableName?: string): Row {
  if (!fields) return { ...row };
  const colMap = tableName ? COL_TO_PROP.get(tableName) : undefined;
  const out: Row = {};
  for (const [k, col] of Object.entries(fields)) {
    if (col && typeof col === 'object' && 'name' in col && typeof col.name === 'string') {
      const prop = colMap?.get(col.name) ?? k;
      out[k] = row[prop];
    } else {
      out[k] = row[k];
    }
  }
  return out;
}

export function createMemoryDb(): { db: DbClient; store: Record<string, Row[]> } {
  const store: Record<string, Row[]> = {
    users: [],
    profiles: [],
    facts: [],
    startups: [],
    founders: [],
    email_candidates: [],
    matches: [],
    drafts: [],
    events: [],
  };

  const applyDefaults = (tableName: string, item: Row): Row => {
    const row: Row = { ...item };
    if (!row.id) row.id = crypto.randomUUID();
    if (tableName === 'users' && !row.createdAt) row.createdAt = new Date();
    if (tableName === 'profiles') {
      if (row.rawText === undefined) row.rawText = '';
      if (row.confirmed === undefined) row.confirmed = false;
      if (!row.updatedAt) row.updatedAt = new Date();
    }
    if (tableName === 'facts' && row.weight === undefined) row.weight = 1;
    if (tableName === 'startups' && row.rubricScore === undefined) row.rubricScore = 8;
    if (tableName === 'email_candidates') {
      if (row.mxOk === undefined) row.mxOk = false;
      if (!row.checkedAt) row.checkedAt = new Date();
    }
    if (tableName === 'matches' && !row.createdAt) row.createdAt = new Date();
    if (tableName === 'drafts') {
      if (!row.tone) row.tone = 'warm';
      if (!row.ask) row.ask = 'call';
      if (!row.status) row.status = 'draft';
      if (!row.updatedAt) row.updatedAt = new Date();
    }
    if (tableName === 'events' && !row.at) row.at = new Date();
    return row;
  };

  const db = {
    select: (fields?: Record<string, unknown>) => {
      let tableName = '';
      let condition: unknown = null;
      let limitCount: number | null = null;
      let orderDescProp: string | null = null;

      const exec = (): Row[] => {
        let rows = (store[tableName] ?? []).filter((r) => evalCondition(condition, tableName, r));
        if (orderDescProp) {
          const prop = orderDescProp;
          rows = [...rows].sort((a, b) => {
            const av = a[prop] instanceof Date ? (a[prop] as Date).getTime() : 0;
            const bv = b[prop] instanceof Date ? (b[prop] as Date).getTime() : 0;
            return bv - av;
          });
        }
        if (limitCount !== null) {
          rows = rows.slice(0, limitCount);
        }
        return rows.map((r) => projectReturning(r, fields, tableName));
      };

      const chain = {
        from: (tbl: any) => {
          tableName = getTableName(tbl);
          return chain;
        },
        where: (cond: unknown) => {
          condition = cond;
          return chain;
        },
        orderBy: (orderExpr: unknown) => {
          if (is(orderExpr, SQL)) {
            const col = orderExpr.queryChunks.find((c) => is(c, PgColumn));
            if (col) {
              const colMap = COL_TO_PROP.get(tableName);
              orderDescProp = colMap?.get(col.name) ?? col.name;
            }
          }
          return chain;
        },
        limit: (n: number) => {
          limitCount = n;
          return Promise.resolve(exec());
        },
        then: (resolve: (val: Row[]) => void, reject?: (err: unknown) => void) => {
          try {
            resolve(exec());
          } catch (e) {
            reject?.(e);
          }
        },
      };
      return chain;
    },

    insert: (tbl: any) => {
      const tableName = getTableName(tbl);
      return {
        values: (vals: Row | Row[]) => {
          const arr = Array.isArray(vals) ? vals : [vals];
          const inserted = arr.map((v) => {
            const row = applyDefaults(tableName, v);
            store[tableName] ??= [];
            store[tableName].push(row);
            return row;
          });

          const builder = {
            returning: (fields?: Record<string, unknown>) =>
              Promise.resolve(inserted.map((r) => projectReturning(r, fields, tableName))),
            then: (resolve: (val: Row[]) => void) => resolve(inserted),
          };
          return builder;
        },
      };
    },

    update: (tbl: any) => {
      const tableName = getTableName(tbl);
      return {
        set: (updates: Row) => ({
          where: (cond: unknown) => {
            const rows = store[tableName] ?? [];
            const updated: Row[] = [];
            for (const row of rows) {
              if (evalCondition(cond, tableName, row)) {
                Object.assign(row, updates);
                updated.push({ ...row });
              }
            }
            return {
              returning: (fields?: Record<string, unknown>) =>
                Promise.resolve(updated.map((r) => projectReturning(r, fields, tableName))),
              then: (resolve: (val: Row[]) => void) => resolve(updated),
            };
          },
        }),
      };
    },

    delete: (tbl: any) => {
      const tableName = getTableName(tbl);
      return {
        where: (cond: unknown) => {
          const rows = store[tableName] ?? [];
          store[tableName] = rows.filter((r) => !evalCondition(cond, tableName, r));
          return Promise.resolve([]);
        },
      };
    },
  };

  return { db: db as unknown as DbClient, store };
}

export async function createSeededMemoryDb() {
  const { db, store } = createMemoryDb();

  const [startupCsv, founderCsv] = await Promise.all([
    fs.readFile(path.join(DATA_DIR, 'startups.seed.csv'), 'utf8'),
    fs.readFile(path.join(DATA_DIR, 'founders.seed.csv'), 'utf8'),
  ]);
  const startupRows = parseCsv(startupCsv);
  const founderRows = parseCsv(founderCsv);

  const startupIdBySlug = new Map<string, string>();
  for (const row of startupRows) {
    const id = crypto.randomUUID();
    store.startups!.push({
      id,
      name: row.name,
      slug: row.slug,
      website: row.website,
      domain: row.domain,
      oneLiner: row.one_liner,
      sector: (row.sector ?? '').split(';').map((s) => s.trim()).filter(Boolean),
      stage: row.stage,
      hqCity: row.hq_city,
      foundedYear: row.founded_year ? Number(row.founded_year) : null,
      teamSizeBand: row.team_size_band || null,
      techTags: (row.tech_tags ?? '').split(';').map((s) => s.trim()).filter(Boolean),
      hiringSignal: row.hiring_signal || null,
      rubricScore: row.rubric_score ? Number(row.rubric_score) : 8,
      sourceUrl: row.source_url,
      verifiedAt: row.verified_at,
    });
    startupIdBySlug.set(row.slug!, id);
  }

  for (const row of founderRows) {
    const startupId = startupIdBySlug.get(row.startup_slug!);
    if (!startupId) continue;
    const startup = store.startups!.find((s) => s.id === startupId);
    const id = crypto.randomUUID();
    store.founders!.push({
      id,
      startupId,
      name: row.name,
      role: row.role,
      college: row.college || null,
      prevCompanies: row.prev_companies
        ? row.prev_companies.split(';').map((s) => s.trim()).filter(Boolean)
        : null,
      hometown: row.hometown || null,
      city: row.city || null,
      linkedinUrl: row.linkedin_url || null,
      twitterUrl: row.twitter_url || null,
      bio: row.bio || null,
      sourceUrl: row.source_url,
    });

    if (startup?.domain && typeof startup.domain === 'string') {
      const patterns = generateEmailPatterns(row.name!, startup.domain).slice(0, 3);
      for (const p of patterns) {
        store.email_candidates!.push({
          id: crypto.randomUUID(),
          founderId: id,
          address: p.address,
          pattern: p.pattern,
          status: 'unverified',
          mxOk: false,
          catchAll: null,
          checkedAt: new Date(),
          notes: `Runtime pattern candidate (${Math.round(p.priorConfidence * 100)}% prior)`,
        });
      }
    }
  }

  // Pre-seed demo user
  const demoUserId = crypto.randomUUID();
  store.users!.push({
    id: demoUserId,
    email: 'demo@dakiya.local',
    name: 'Aarav Sharma',
    pwHash: await hashPassword('dakiya-demo-2026'),
    createdAt: new Date(),
  });

  const demoCv = `Aarav Sharma
Bengaluru, India | https://github.com/aarav-dev

Education
IIIT-DM Kurnool — B.Tech in Computer Science (2022 - 2026)

Experience
Backend Intern at Razorpay (May 2025 - Jul 2025)

Projects
Tessera-RAG — Hybrid retrieval pipeline using TypeScript, PostgreSQL, and RAG https://github.com/aarav-dev/tessera-rag

Skills
TypeScript, Node.js, PostgreSQL, React, Python, Docker, RAG, LLM

Interests
AI Developer Tools, Fintech, Hiring Tech`;

  const parsedCv = parseCVTextDeterministic(demoCv);
  store.profiles!.push({
    id: crypto.randomUUID(),
    userId: demoUserId,
    rawText: demoCv,
    cvFilename: 'aarav_sharma_cv.txt',
    parsed: parsedCv,
    confirmed: true,
    updatedAt: new Date(),
  });

  const demoFactInputs = parsedCvToFacts(parsedCv);
  const demoFacts = demoFactInputs.map((f) => ({
    id: crypto.randomUUID(),
    userId: demoUserId,
    kind: f.kind,
    value: f.value,
    source: f.source,
    weight: f.weight,
  }));
  store.facts!.push(...demoFacts);

  const ranked = rankFounders(
    demoFactInputs,
    store.founders as any[],
    store.startups as any[]
  );
  for (const r of ranked) {
    store.matches!.push({
      id: crypto.randomUUID(),
      userId: demoUserId,
      founderId: r.founderId,
      score: r.score,
      rank: r.rank,
      breakdown: r.breakdown,
      reasons: r.reasons,
      createdAt: new Date(),
    });
  }

  for (const m of store.matches!.slice(0, 3)) {
    const founder = store.founders!.find((f) => f.id === m.founderId) as any;
    const startup = store.startups!.find((s) => s.id === founder?.startupId) as any;
    if (!founder || !startup) continue;
    const composed = await composeGroundedEmail({
      userName: 'Aarav Sharma',
      userFacts: demoFacts.map((f) => ({
        id: f.id,
        kind: f.kind as 'skill',
        value: f.value,
        source: f.source as 'cv',
      })),
      founder,
      startup,
    });
    store.drafts!.push({
      id: crypto.randomUUID(),
      matchId: m.id,
      subject: composed.subject,
      body: composed.body,
      tone: 'warm',
      ask: 'call',
      claims: composed.claims,
      lint: composed.lint,
      status: 'draft',
      nextFollowUpAt: null,
      updatedAt: new Date(),
    });
  }

  return { db, store };
}
