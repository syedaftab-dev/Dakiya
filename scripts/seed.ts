import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { eq } from 'drizzle-orm';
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
import { generateEmailPatterns } from '../apps/api/src/services/emailfind/finder.js';
import { rankFounders } from '../apps/api/src/services/rank/scorer.js';
import { parseCsv } from './csv.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../data');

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

  const startupRows = parseCsv(startupCsv);
  const founderRows = parseCsv(founderCsv);

  console.log(`Seeding ${startupRows.length} startups and ${founderRows.length} founders...`);

  const startupIdBySlug = new Map<string, string>();
  for (const row of startupRows) {
    const slug = row.slug!;
    const existing = await db.select().from(startups).where(eq(startups.slug, slug)).limit(1);
    const values = {
      name: row.name!,
      slug,
      website: row.website!,
      domain: row.domain!,
      oneLiner: row.one_liner!,
      sector: (row.sector ?? '').split(';').map((s) => s.trim()).filter(Boolean),
      stage: row.stage!,
      hqCity: row.hq_city!,
      foundedYear: row.founded_year ? Number(row.founded_year) : null,
      teamSizeBand: row.team_size_band || null,
      techTags: (row.tech_tags ?? '').split(';').map((s) => s.trim()).filter(Boolean),
      hiringSignal: row.hiring_signal || null,
      rubricScore: row.rubric_score ? Number(row.rubric_score) : 8,
      sourceUrl: row.source_url!,
      verifiedAt: row.verified_at!,
    };

    if (existing[0]) {
      await db.update(startups).set(values).where(eq(startups.id, existing[0].id));
      startupIdBySlug.set(slug, existing[0].id);
    } else {
      const [inserted] = await db.insert(startups).values(values).returning({ id: startups.id });
      if (inserted) startupIdBySlug.set(slug, inserted.id);
    }
  }

  // Clear and re-seed founders + runtime pattern candidates cleanly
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
    const startupId = startupIdBySlug.get(row.startup_slug!);
    if (!startupId) continue;

    const prevCompanies = row.prev_companies
      ? row.prev_companies.split(';').map((s) => s.trim()).filter(Boolean)
      : null;

    const [created] = await db
      .insert(founders)
      .values({
        startupId,
        name: row.name!,
        role: row.role!,
        college: row.college || null,
        prevCompanies,
        hometown: row.hometown || null,
        city: row.city || null,
        linkedinUrl: row.linkedin_url || null,
        twitterUrl: row.twitter_url || null,
        bio: row.bio || null,
        sourceUrl: row.source_url!,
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

  // Seed 1 demo account pre-loaded with CV, facts, matches, and 3 sample drafts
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

main().catch(async (err) => {
  console.error(err);
  await closeDb();
  process.exit(1);
});
