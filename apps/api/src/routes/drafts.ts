import { Router } from 'express';
import { and, desc, eq, inArray } from 'drizzle-orm';
import {
  GenerateDraftsSchema,
  UpdateDraftSchema,
  UpdateDraftStatusSchema,
} from '@dakiya/shared';
import {
  drafts,
  events,
  facts,
  founders,
  getDb,
  matches,
  startups,
} from '../db/index.js';
import { requireAuth, type AuthenticatedRequest } from '../lib/auth.js';
import { buildFollowUps, composeGroundedEmail } from '../services/compose/composer.js';
import { validateAndGroundEmail, type GroundingContext } from '../services/compose/validator.js';
import { rankFounders } from '../services/rank/scorer.js';
import { sendTestEmailToSelf } from '../services/send/mailer.js';
import { config } from '../config.js';

export function createDraftsRouter(db = getDb()) {
  const router = Router();

  async function loadDraftBundle(userId: string, userName = 'Dakiya User') {
    const userMatches = await db.select().from(matches).where(eq(matches.userId, userId));
    if (userMatches.length === 0) return [];
    const matchIds = userMatches.map((m) => m.id);
    const userDrafts = await db
      .select()
      .from(drafts)
      .where(inArray(drafts.matchId, matchIds))
      .orderBy(desc(drafts.updatedAt));

    if (userDrafts.length === 0) return [];

    const allFounders = await db.select().from(founders);
    const allStartups = await db.select().from(startups);
    const userFacts = await db.select().from(facts).where(eq(facts.userId, userId));

    const matchById = new Map(userMatches.map((m) => [m.id, m]));
    const founderById = new Map(allFounders.map((f) => [f.id, f]));
    const startupById = new Map(allStartups.map((s) => [s.id, s]));

    return userDrafts
      .map((draft) => {
        const match = matchById.get(draft.matchId);
        if (!match) return null;
        const founder = founderById.get(match.founderId);
        if (!founder) return null;
        const startup = startupById.get(founder.startupId);
        if (!startup) return null;
        return {
          draft,
          match,
          founder,
          startup,
          facts: userFacts,
          followUps: buildFollowUps(
            founder.name,
            startup.name,
            startup.techTags,
            userName,
            draft.subject
          ),
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }

  router.get('/drafts', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const items = await loadDraftBundle(req.user!.id, req.user!.name);
      return res.json({ items });
    } catch (err) {
      next(err);
    }
  });

  router.get('/pipeline', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const items = await loadDraftBundle(req.user!.id, req.user!.name);
      const draftIds = items.map((i) => i.draft.id);
      const draftEvents =
        draftIds.length > 0
          ? await db
              .select()
              .from(events)
              .where(inArray(events.draftId, draftIds))
              .orderBy(desc(events.at))
          : [];
      const latestNoteByDraft = new Map<string, string>();
      for (const ev of draftEvents) {
        if (ev.note && !latestNoteByDraft.has(ev.draftId)) {
          latestNoteByDraft.set(ev.draftId, ev.note);
        }
      }

      const counts = items.reduce<Record<string, number>>((acc, item) => {
        acc[item.draft.status] = (acc[item.draft.status] ?? 0) + 1;
        return acc;
      }, {});
      return res.json({
        counts,
        items: items.map((item) => ({
          draftId: item.draft.id,
          status: item.draft.status,
          subject: item.draft.subject,
          latestNote: latestNoteByDraft.get(item.draft.id) ?? '',
          nextFollowUpAt: item.draft.nextFollowUpAt,
          updatedAt: item.draft.updatedAt,
          founder: {
            id: item.founder.id,
            name: item.founder.name,
            role: item.founder.role,
          },
          startup: {
            id: item.startup.id,
            name: item.startup.name,
            hqCity: item.startup.hqCity,
            stage: item.startup.stage,
          },
          rank: item.match.rank,
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/drafts/generate', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const parsed = GenerateDraftsSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid request' });
      }

      const userId = req.user!.id;
      const userName = req.user!.name;
      const { founderIds, tone, ask, useOllama } = parsed.data;
      const wantsSse =
        req.headers.accept?.includes('text/event-stream') || req.query.stream === '1';

      if (wantsSse) {
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');
        res.flushHeaders();
      }

      const sendEvent = (event: string, data: unknown) => {
        if (!wantsSse) return;
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      };

      const userFacts = await db.select().from(facts).where(eq(facts.userId, userId));
      const allStartups = await db.select().from(startups);
      const allFounders = await db.select().from(founders);
      const startupById = new Map(allStartups.map((s) => [s.id, s]));
      const founderById = new Map(allFounders.map((f) => [f.id, f]));

      // Ensure matches exist for this user
      let userMatches = await db.select().from(matches).where(eq(matches.userId, userId));
      if (userMatches.length === 0) {
        const ranked = rankFounders(
          userFacts.map((f) => ({
            kind: f.kind as 'skill',
            value: f.value,
            source: f.source as 'cv',
            weight: f.weight,
          })),
          allFounders,
          allStartups
        );
        if (ranked.length > 0) {
          userMatches = await db
            .insert(matches)
            .values(
              ranked.map((r) => ({
                userId,
                founderId: r.founderId,
                score: r.score,
                rank: r.rank,
                breakdown: r.breakdown,
                reasons: r.reasons,
              }))
            )
            .returning();
        }
      }

      const matchByFounder = new Map(userMatches.map((m) => [m.founderId, m]));
      const createdDrafts = [];

      for (let i = 0; i < founderIds.length; i++) {
        const founderId = founderIds[i]!;
        const founder = founderById.get(founderId);
        const match = matchByFounder.get(founderId);
        if (!founder || !match) continue;
        const startup = startupById.get(founder.startupId);
        if (!startup) continue;

        sendEvent('progress', {
          current: i + 1,
          total: founderIds.length,
          founderName: founder.name,
          startupName: startup.name,
        });

        const ctx: GroundingContext = {
          userName,
          userFacts: userFacts.map((f) => ({
            id: f.id,
            kind: f.kind as 'skill',
            value: f.value,
            source: f.source as 'cv',
          })),
          founder,
          startup,
        };

        const composed = await composeGroundedEmail(ctx, {
          tone,
          ask,
          ollamaUrl: useOllama && config.ollamaUrl ? config.ollamaUrl : undefined,
          ollamaModel: config.ollamaModel,
        });

        const existingDraft = await db
          .select()
          .from(drafts)
          .where(eq(drafts.matchId, match.id))
          .limit(1);

        let saved;
        if (existingDraft.length > 0 && existingDraft[0]) {
          [saved] = await db
            .update(drafts)
            .set({
              subject: composed.subject,
              body: composed.body,
              tone,
              ask,
              claims: composed.claims,
              lint: composed.lint,
              status: 'draft',
              updatedAt: new Date(),
            })
            .where(eq(drafts.id, existingDraft[0].id))
            .returning();
        } else {
          [saved] = await db
            .insert(drafts)
            .values({
              matchId: match.id,
              subject: composed.subject,
              body: composed.body,
              tone,
              ask,
              claims: composed.claims,
              lint: composed.lint,
              status: 'draft',
            })
            .returning();
        }

        if (saved) {
          await db.insert(events).values({
            draftId: saved.id,
            type: 'generated',
            note: `Generated ${tone}/${ask} draft${composed.usedOllama ? ' (Ollama polish)' : ''}`,
          });
          createdDrafts.push({
            draft: saved,
            followUps: composed.followUps,
          });
          sendEvent('draft', { draft: saved, followUps: composed.followUps });
        }
      }

      if (wantsSse) {
        sendEvent('done', { count: createdDrafts.length });
        return res.end();
      }

      return res.status(201).json({ drafts: createdDrafts });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/drafts/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const parsed = UpdateDraftSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid draft' });
      }

      const bundle = await loadDraftBundle(req.user!.id);
      const found = bundle.find((b) => b.draft.id === req.params.id);
      if (!found) {
        return res.status(404).json({ error: 'Draft not found.' });
      }

      const validation = validateAndGroundEmail(parsed.data.subject, parsed.data.body, {
        userName: req.user!.name,
        userFacts: found.facts.map((f) => ({
          id: f.id,
          kind: f.kind as 'skill',
          value: f.value,
          source: f.source as 'cv',
        })),
        founder: found.founder,
        startup: found.startup,
      });

      const [updated] = await db
        .update(drafts)
        .set({
          subject: parsed.data.subject,
          body: parsed.data.body,
          claims: validation.claims,
          lint: validation.lint,
          status: validation.lint.ok ? found.draft.status : 'draft',
          updatedAt: new Date(),
        })
        .where(eq(drafts.id, found.draft.id))
        .returning();

      return res.json({ draft: updated });
    } catch (err) {
      next(err);
    }
  });

  router.post('/drafts/:id/approve', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const bundle = await loadDraftBundle(req.user!.id);
      const found = bundle.find((b) => b.draft.id === req.params.id);
      if (!found) {
        return res.status(404).json({ error: 'Draft not found.' });
      }

      const recheck = validateAndGroundEmail(found.draft.subject, found.draft.body, {
        userName: req.user!.name,
        userFacts: found.facts.map((f) => ({
          id: f.id,
          kind: f.kind as 'skill',
          value: f.value,
          source: f.source as 'cv',
        })),
        founder: found.founder,
        startup: found.startup,
      });

      if (!recheck.lint.ok) {
        return res.status(400).json({
          error: 'Cannot approve draft with ungrounded claims or lint errors.',
          lint: recheck.lint,
        });
      }

      const [updated] = await db
        .update(drafts)
        .set({
          claims: recheck.claims,
          lint: recheck.lint,
          status: 'approved',
          updatedAt: new Date(),
        })
        .where(eq(drafts.id, found.draft.id))
        .returning();

      await db.insert(events).values({
        draftId: found.draft.id,
        type: 'approved',
        note: 'All claims verified against profile and startup record',
      });

      return res.json({ draft: updated });
    } catch (err) {
      next(err);
    }
  });

  router.post('/drafts/:id/test-send', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const bundle = await loadDraftBundle(req.user!.id);
      const found = bundle.find((b) => b.draft.id === req.params.id);
      if (!found) {
        return res.status(404).json({ error: 'Draft not found.' });
      }

      const requestedTarget =
        typeof req.body?.to === 'string' && req.body.to.trim()
          ? req.body.to.trim()
          : req.user!.email;

      const result = await sendTestEmailToSelf({
        loggedInUserEmail: req.user!.email,
        targetEmail: requestedTarget,
        subject: found.draft.subject,
        body: found.draft.body,
        founderName: found.founder.name,
        startupName: found.startup.name,
      });

      const nextStatus =
        found.draft.status === 'draft' || found.draft.status === 'approved'
          ? 'test_sent'
          : found.draft.status;

      const [updated] = await db
        .update(drafts)
        .set({
          status: nextStatus,
          updatedAt: new Date(),
        })
        .where(and(eq(drafts.id, found.draft.id)))
        .returning();

      await db.insert(events).values({
        draftId: found.draft.id,
        type: 'test_sent',
        note: `Test email sent to ${req.user!.email} via ${result.mode}`,
      });

      return res.json({
        draft: updated,
        delivery: result,
      });
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('Forbidden:')) {
        return res.status(403).json({ error: err.message });
      }
      next(err);
    }
  });

  router.patch('/drafts/:id/status', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const parsed = UpdateDraftStatusSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid status' });
      }

      const bundle = await loadDraftBundle(req.user!.id);
      const found = bundle.find((b) => b.draft.id === req.params.id);
      if (!found) {
        return res.status(404).json({ error: 'Draft not found.' });
      }

      const [updated] = await db
        .update(drafts)
        .set({
          status: parsed.data.status,
          nextFollowUpAt:
            parsed.data.nextFollowUpAt === null
              ? null
              : parsed.data.nextFollowUpAt
                ? new Date(parsed.data.nextFollowUpAt)
                : found.draft.nextFollowUpAt,
          updatedAt: new Date(),
        })
        .where(eq(drafts.id, found.draft.id))
        .returning();

      await db.insert(events).values({
        draftId: found.draft.id,
        type: `status_${parsed.data.status}`,
        note: parsed.data.note ?? null,
      });

      return res.json({ draft: updated });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
