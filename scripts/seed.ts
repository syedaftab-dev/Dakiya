import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import {
  closeDb,
  drafts,
  emailCandidates,
  events,
  facts,
  founders,
  getDb,
  matches,
  profiles,
  startups,
  users,
} from '../apps/api/src/db/index.js';
import { hashPassword } from '../apps/api/src/lib/auth.js';
import { composeGroundedEmail } from '../apps/api/src/services/compose/composer.js';
import { parsedCvToFacts, parseCVTextDeterministic } from '../apps/api/src/services/cv/parser.js';
import { generateEmailPatterns } from '../apps/api/src/services/emailfind/patterns.js';
import { rankFounders } from '../apps/api/src/services/rank/scorer.js';
import { parseCsv } from './csv.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../data');

export const SeedStartupRowSchema = z.object({
  name: z.string().trim().min(1, 'Startup name is required'),
  slug: z.string().trim().min(1, 'Startup slug is required'),
  website: z.string().trim().url('Startup website must be a valid URL'),
  domain: z.string().trim().min(3, 'Startup domain is required'),
  one_liner: z.string().trim().min(5, 'Startup one_liner is required'),
  sector: z.string().trim().min(1, 'Startup sector is required'),
  stage: z.string().trim().min(1, 'Startup stage is required'),
  hq_city: z.string().trim().min(1, 'Startup hq_city is required'),
  founded_year: z.string().trim().optional().default(''),
  team_size_band: z.string().trim().optional().default(''),
  tech_tags: z.string().trim().optional().default(''),
  hiring_signal: z.string().trim().optional().default(''),
  rubric_score: z.string().trim().optional().default('8'),
  source_url: z.string().trim().url('Startup source_url is required and must be a valid URL'),
  verified_at: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Startup verified_at must be YYYY-MM-DD'),
});

export const SeedFounderRowSchema = z.object({
  startup_slug: z.string().trim().min(1, 'Founder startup_slug is required'),
  name: z.string().trim().min(1, 'Founder name is required'),
  role: z.string().trim().min(1, 'Founder role is required'),
  college: z.string().trim().optional().default(''),
  prev_companies: z.string().trim().optional().default(''),
  hometown: z.string().trim().optional().default(''),
  city: z.string().trim().optional().default(''),
  linkedin_url: z.string().trim().optional().default(''),
  twitter_url: z.string().trim().optional().default(''),
  bio: z.string().trim().optional().default(''),
  source_url: z.string().trim().url('Founder source_url is required and must be a valid URL'),
});

export function validateSeedRows(
  startupRows: Array<Record<string, string>>,
  founderRows: Array<Record<string, string>>
) {
  const parsedStartups = startupRows.map((row, idx) => {
    const res = SeedStartupRowSchema.safeParse(row);
    if (!res.success) {
      throw new Error(
        `Invalid startup row #${idx + 1} (${row.name || row.slug || 'unknown'}): ${res.error.issues
          .map((i) => `${i.path.join('.')}: ${i.message}`)
          .join('; ')}`
      );
    }
    return res.data;
  });

  const slugSet = new Set(parsedStartups.map((s) => s.slug));
  const parsedFounders = founderRows.map((row, idx) => {
    const res = SeedFounderRowSchema.safeParse(row);
    if (!res.success) {
      throw new Error(
        `Invalid founder row #${idx + 1} (${row.name || 'unknown'}): ${res.error.issues
          .map((i) => `${i.path.join('.')}: ${i.message}`)
          .join('; ')}`
      );
    }
    if (!slugSet.has(res.data.startup_slug)) {
      throw new Error(
        `Invalid founder row #${idx + 1} (${res.data.name}): unknown startup_slug "${res.data.startup_slug}"`
      );
    }
    return res.data;
  });

  return { parsedStartups, parsedFounders };
}

const DEMO_CV = `Aarav Sharma
Bengaluru, India | https://github.com/aarav-dev

Education
IIIT-DM Kurnool — B.Tech in Computer Science (2022 - 2026)

Experience
Backend Intern at Razorpay (May 2025 - Jul 2025)

Projects
Tessera-RAG — Hybrid retrieval pipeline using TypeScript, PostgreSQL, and RAG https://github.com/aarav-dev/tessera-rag
PulseQueue — Lightweight job runner in Node.js

Skills
TypeScript, Node.js, PostgreSQL, React, Python, Docker, RAG, LLM

Interests
AI Developer Tools, Fintech, Hiring Tech`;

async function main() {
  const db = getDb();

  const [startupCsv, founderCsv] = await Promise.all([
    fs.readFile(path.join(DATA_DIR, 'startups.seed.csv'), 'utf8'),
    fs.readFile(path.join(DATA_DIR, 'founders.seed.csv'), 'utf8'),
  ]);

  const { parsedStartups: startupRows, parsedFounders: founderRows } = validateSeedRows(
    parseCsv(startupCsv),
    parseCsv(founderCsv)
  );

  console.log(`Validated & seeding ${startupRows.length} startups and ${founderRows.length} founders...`);

  const startupIdBySlug = new Map<string, string>();
  for (const row of startupRows) {
    const slug = row.slug;
    const existing = await db.select().from(startups).where(eq(startups.slug, slug)).limit(1);
    const values = {
      name: row.name,
      slug,
      website: row.website,
      domain: row.domain,
      oneLiner: row.one_liner,
      sector: row.sector.split(';').map((s) => s.trim()).filter(Boolean),
      stage: row.stage,
      hqCity: row.hq_city,
      foundedYear: row.founded_year ? Number(row.founded_year) : null,
      teamSizeBand: row.team_size_band || null,
      techTags: row.tech_tags.split(';').map((s) => s.trim()).filter(Boolean),
      hiringSignal: row.hiring_signal || null,
      rubricScore: row.rubric_score ? Number(row.rubric_score) : 8,
      sourceUrl: row.source_url,
      verifiedAt: row.verified_at,
    };

    if (existing[0]) {
      await db.update(startups).set(values).where(eq(startups.id, existing[0].id));
      startupIdBySlug.set(slug, existing[0].id);
    } else {
      const [inserted] = await db.insert(startups).values(values).returning({ id: startups.id });
      if (inserted) startupIdBySlug.set(slug, inserted.id);
    }
  }

  await db.delete(founders);
  const domainByStartupId = new Map<string, string>();
  const allDbStartups = await db.select().from(startups);
  for (const s of allDbStartups) domainByStartupId.set(s.id, s.domain);

  const insertedFounders: Array<{
    id: string;
    startupId: string;
    name: string;
    role: string;
    college: string | null;
    prevCompanies: string[] | null;
    hometown: string | null;
    city: string | null;
    bio: string | null;
  }> = [];

  for (const row of founderRows) {
    const startupId = startupIdBySlug.get(row.startup_slug);
    if (!startupId) continue;

    const prevCompanies = row.prev_companies
      ? row.prev_companies.split(';').map((s) => s.trim()).filter(Boolean)
      : null;

    const [created] = await db
      .insert(founders)
      .values({
        startupId,
        name: row.name,
        role: row.role,
        college: row.college || null,
        prevCompanies,
        hometown: row.hometown || null,
        city: row.city || null,
        linkedinUrl: row.linkedin_url || null,
        twitterUrl: row.twitter_url || null,
        bio: row.bio || null,
        sourceUrl: row.source_url,
      })
      .returning();

    if (created) {
      insertedFounders.push(created);
      const domain = domainByStartupId.get(startupId);
      if (domain) {
        const patterns = generateEmailPatterns(created.name, domain).slice(0, 3);
        if (patterns.length > 0) {
          await db.insert(emailCandidates).values(
            patterns.map((p) => ({
              founderId: created.id,
              address: p.address,
              pattern: p.pattern,
              status: 'unverified',
              mxOk: false,
              catchAll: null,
              notes: `Runtime pattern candidate (prior ${Math.round(p.priorConfidence * 100)}%)`,
            }))
          );
        }
      }
    }
  }

  const demoEmail = 'demo@dakiya.local';
  const existingDemo = await db.select().from(users).where(eq(users.email, demoEmail)).limit(1);
  let demoUserId = existingDemo[0]?.id;
  if (!demoUserId) {
    const [createdUser] = await db
      .insert(users)
      .values({
        email: demoEmail,
        name: 'Aarav Sharma',
        pwHash: await hashPassword('dakiya-demo-2026'),
      })
      .returning({ id: users.id });
    demoUserId = createdUser?.id;
  }

  if (demoUserId) {
    const parsedCv = parseCVTextDeterministic(DEMO_CV);
    const existingProfile = await db
      .select()
      .from(profiles)
      .where(eq(profiles.userId, demoUserId))
      .limit(1);
    if (existingProfile[0]) {
      await db
        .update(profiles)
        .set({ rawText: DEMO_CV, cvFilename: 'aarav_sharma_cv.txt', parsed: parsedCv, confirmed: true })
        .where(eq(profiles.id, existingProfile[0].id));
    } else {
      await db.insert(profiles).values({
        userId: demoUserId,
        rawText: DEMO_CV,
        cvFilename: 'aarav_sharma_cv.txt',
        parsed: parsedCv,
        confirmed: true,
      });
    }

    await db.delete(facts).where(eq(facts.userId, demoUserId));
    const factInputs = parsedCvToFacts(parsedCv);
    const savedFacts = await db
      .insert(facts)
      .values(
        factInputs.map((f) => ({
          userId: demoUserId!,
          kind: f.kind,
          value: f.value,
          source: f.source,
          weight: f.weight,
        }))
      )
      .returning();

    const ranked = rankFounders(factInputs, insertedFounders, allDbStartups);
    await db.delete(matches).where(eq(matches.userId, demoUserId));
    const savedMatches = await db
      .insert(matches)
      .values(
        ranked.map((r) => ({
          userId: demoUserId!,
          founderId: r.founderId,
          score: r.score,
          rank: r.rank,
          breakdown: r.breakdown,
          reasons: r.reasons,
        }))
      )
      .returning();

    const founderMap = new Map(insertedFounders.map((f) => [f.id, f]));
    const startupMap = new Map(allDbStartups.map((s) => [s.id, s]));

    for (const match of savedMatches.slice(0, 3)) {
      const founder = founderMap.get(match.founderId);
      const startup = founder ? startupMap.get(founder.startupId) : undefined;
      if (!founder || !startup) continue;

      const composed = await composeGroundedEmail(
        {
          userName: 'Aarav Sharma',
          userFacts: savedFacts.map((f) => ({
            id: f.id,
            kind: f.kind as 'skill',
            value: f.value,
            source: f.source as 'cv',
          })),
          founder,
          startup,
        },
        { tone: 'warm', ask: 'call' }
      );

      const [savedDraft] = await db
        .insert(drafts)
        .values({
          matchId: match.id,
          subject: composed.subject,
          body: composed.body,
          tone: 'warm',
          ask: 'call',
          claims: composed.claims,
          lint: composed.lint,
          status: 'draft',
        })
        .returning();

      if (savedDraft) {
        await db.insert(events).values({
          draftId: savedDraft.id,
          type: 'generated',
          note: 'Pre-loaded demo draft',
        });
      }
    }
  }

  console.log('Seed completed cleanly. Demo credentials: demo@dakiya.local / dakiya-demo-2026');
  await closeDb();
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch(async (err) => {
    console.error(err);
    await closeDb();
    process.exit(1);
  });
}
