import { Router } from 'express';
import { eq } from 'drizzle-orm';
import { PeopleFilterSchema, type FactInput } from '@dakiya/shared';
import {
  emailCandidates,
  facts,
  founders,
  getDb,
  matches,
  startups,
} from '../db/index.js';
import {
  requireAuth,
  SESSION_COOKIE_NAME,
  verifySessionToken,
  type AuthenticatedRequest,
} from '../lib/auth.js';
import { rankFounders } from '../services/rank/scorer.js';
import { trigramSimilarity } from '../services/rank/trigram.js';

export function createPeopleRouter(db = getDb()) {
  const router = Router();

  router.post('/match/run', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = req.user!.id;
      const userFacts = await db.select().from(facts).where(eq(facts.userId, userId));
      const allStartups = await db.select().from(startups);
      const allFounders = await db.select().from(founders);

      const factInputs: FactInput[] = userFacts.map((f) => ({
        kind: f.kind as FactInput['kind'],
        value: f.value,
        source: f.source as FactInput['source'],
        weight: f.weight,
      }));

      const ranked = rankFounders(factInputs, allFounders, allStartups);

      await db.delete(matches).where(eq(matches.userId, userId));
      if (ranked.length > 0) {
        await db.insert(matches).values(
          ranked.map((r) => ({
            userId,
            founderId: r.founderId,
            score: r.score,
            rank: r.rank,
            breakdown: r.breakdown,
            reasons: r.reasons,
          }))
        );
      }

      return res.json({
        total: ranked.length,
        top: ranked.slice(0, 10),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/people', async (req, res, next) => {
    try {
      const parsed = PeopleFilterSchema.safeParse(req.query);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid query filters.' });
      }
      const { sector, stage, city, hiring, q, cursor = 0, limit = 50 } = parsed.data;

      const token = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
      const session = token ? verifySessionToken(token) : null;

      const [allFounders, allStartups, userMatches] = await Promise.all([
        db.select().from(founders),
        db.select().from(startups),
        session
          ? db.select().from(matches).where(eq(matches.userId, session.userId))
          : Promise.resolve([]),
      ]);

      const startupMap = new Map(allStartups.map((s) => [s.id, s]));
      const matchMap = new Map(userMatches.map((m) => [m.founderId, m]));

      let rows = allFounders
        .map((founder, idx) => {
          const startup = startupMap.get(founder.startupId);
          if (!startup) return null;
          const match = matchMap.get(founder.id);
          const replyLikelihood =
            match && (match.breakdown.background >= 0.35 || (match.score >= 0.52 && Boolean(startup.hiringSignal)))
              ? 'high'
              : match && match.score >= 0.32
                ? 'medium'
                : 'exploratory';

          return {
            id: founder.id,
            name: founder.name,
            role: founder.role,
            college: founder.college,
            prevCompanies: founder.prevCompanies,
            city: founder.city ?? startup.hqCity,
            sourceUrl: founder.sourceUrl,
            startup: {
              id: startup.id,
              name: startup.name,
              slug: startup.slug,
              website: startup.website,
              domain: startup.domain,
              oneLiner: startup.oneLiner,
              sector: startup.sector,
              stage: startup.stage,
              hqCity: startup.hqCity,
              teamSizeBand: startup.teamSizeBand,
              techTags: startup.techTags,
              hiringSignal: startup.hiringSignal,
              sourceUrl: startup.sourceUrl,
              verifiedAt: startup.verifiedAt,
            },
            rank: match?.rank ?? idx + 1,
            score: match?.score ?? null,
            breakdown: match?.breakdown ?? null,
            reasons: match?.reasons ?? [
              `${startup.stage} ${startup.sector[0] ?? 'startup'} in ${startup.hqCity}`,
            ],
            replyLikelihood,
          };
        })
        .filter((r): r is NonNullable<typeof r> => r !== null);

      rows.sort((a, b) => a.rank - b.rank);

      if (sector && sector !== 'all') {
        const sLower = sector.toLowerCase();
        rows = rows.filter((r) => r.startup.sector.some((sec) => sec.toLowerCase().includes(sLower)));
      }
      if (stage && stage !== 'all') {
        const stLower = stage.toLowerCase();
        rows = rows.filter((r) => r.startup.stage.toLowerCase() === stLower);
      }
      if (city && city !== 'all') {
        const cLower = city.toLowerCase();
        rows = rows.filter(
          (r) =>
            r.city.toLowerCase().includes(cLower) ||
            r.startup.hqCity.toLowerCase().includes(cLower)
        );
      }
      if (hiring === 'yes') {
        rows = rows.filter((r) => Boolean(r.startup.hiringSignal));
      }
      if (q) {
        const qLower = q.toLowerCase();
        rows = rows
          .map((r) => {
            const haystack = [
              r.name,
              r.role,
              r.college ?? '',
              r.startup.name,
              r.startup.oneLiner,
              ...r.startup.techTags,
              ...r.startup.sector,
            ]
              .join(' ')
              .toLowerCase();
            const exactMatch = haystack.includes(qLower);
            const trigramScore = Math.max(
              trigramSimilarity(qLower, r.name),
              trigramSimilarity(qLower, r.startup.name)
            );
            return { r, matched: exactMatch || trigramScore >= 0.25, trigramScore, exactMatch };
          })
          .filter((item) => item.matched)
          .sort((a, b) => {
            if (a.exactMatch !== b.exactMatch) return a.exactMatch ? -1 : 1;
            if (Math.abs(b.trigramScore - a.trigramScore) > 0.08) {
              return b.trigramScore - a.trigramScore;
            }
            return a.r.rank - b.r.rank;
          })
          .map((item) => item.r);
      }

      const totalFiltered = rows.length;
      const items = rows.slice(cursor, cursor + limit);
      const nextCursor = cursor + limit < totalFiltered ? cursor + limit : null;

      // Provide distinct filter options from full corpus
      const facets = {
        sectors: Array.from(new Set(allStartups.flatMap((s) => s.sector))).sort(),
        stages: Array.from(new Set(allStartups.map((s) => s.stage))).sort(),
        cities: Array.from(new Set(allStartups.map((s) => s.hqCity))).sort(),
      };

      return res.json({
        total: totalFiltered,
        totalCorpus: allFounders.length,
        hasPersonalizedRanks: userMatches.length > 0,
        nextCursor,
        facets,
        items,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/people/:id', async (req, res, next) => {
    try {
      const founderId = req.params.id;
      const [founder] = await db
        .select()
        .from(founders)
        .where(eq(founders.id, founderId))
        .limit(1);

      if (!founder) {
        return res.status(404).json({ error: 'Founder not found.' });
      }

      const [startup] = await db
        .select()
        .from(startups)
        .where(eq(startups.id, founder.startupId))
        .limit(1);

      const candidates = await db
        .select()
        .from(emailCandidates)
        .where(eq(emailCandidates.founderId, founder.id));

      const token = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
      const session = token ? verifySessionToken(token) : null;
      let match = null;
      if (session) {
        const allUserMatches = await db
          .select()
          .from(matches)
          .where(eq(matches.userId, session.userId));
        match = allUserMatches.find((m) => m.founderId === founder.id) ?? null;
      }

      return res.json({
        founder,
        startup: startup ?? null,
        emailCandidates: candidates,
        match,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
