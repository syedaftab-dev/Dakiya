import { Router } from 'express';
import multer from 'multer';
import { eq } from 'drizzle-orm';
import {
  ParsedCVSchema,
  PatchFactsSchema,
  ProfileAnswersSchema,
  type FactInput,
} from '@dakiya/shared';
import { facts, getDb, profiles } from '../db/index.js';
import { requireAuth, type AuthenticatedRequest } from '../lib/auth.js';
import {
  extractTextFromFile,
  parsedCvToFacts,
  parseCVText,
} from '../services/cv/parser.js';
import { config } from '../config.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: (config.isVercel ? 4 : 5) * 1024 * 1024 },
});

export function createProfileRouter(db = getDb()) {
  const router = Router();

  router.get('/', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = req.user!.id;
      const [profile] = await db
        .select()
        .from(profiles)
        .where(eq(profiles.userId, userId))
        .limit(1);
      const userFacts = await db.select().from(facts).where(eq(facts.userId, userId));

      return res.json({
        profile: profile ?? null,
        facts: userFacts,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/upload',
    requireAuth,
    upload.single('cv'),
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const userId = req.user!.id;
        let rawText = '';
        let filename = 'pasted-cv.txt';

        if (req.file) {
          filename = req.file.originalname;
          try {
            rawText = await extractTextFromFile(
              req.file.buffer,
              req.file.originalname,
              req.file.mimetype
            );
          } catch (extractErr) {
            return res.status(400).json({
              error: extractErr instanceof Error ? extractErr.message : 'Unable to read uploaded CV file.',
            });
          }
          if (rawText.trim().length < 20) {
            return res.status(400).json({
              error: 'Uploaded file contained too little readable text. Paste CV text or upload a text-based PDF/DOCX/TXT.',
            });
          }
        } else if (typeof req.body?.rawText === 'string' && req.body.rawText.trim().length >= 20) {
          rawText = req.body.rawText.trim();
        } else {
          return res.status(400).json({
            error: 'Upload a PDF/DOCX/TXT CV (max 5 MB) or paste CV text (at least 20 characters).',
          });
        }

        const parsed = await parseCVText(rawText, {
          ollamaUrl: config.ollamaUrl || undefined,
          ollamaModel: config.ollamaModel,
        });

        const existing = await db
          .select()
          .from(profiles)
          .where(eq(profiles.userId, userId))
          .limit(1);

        let savedProfile;
        if (existing.length > 0) {
          [savedProfile] = await db
            .update(profiles)
            .set({
              rawText,
              cvFilename: filename,
              parsed,
              confirmed: false,
              updatedAt: new Date(),
            })
            .where(eq(profiles.userId, userId))
            .returning();
        } else {
          [savedProfile] = await db
            .insert(profiles)
            .values({
              userId,
              rawText,
              cvFilename: filename,
              parsed,
              confirmed: false,
            })
            .returning();
        }

        // Preserve existing 'answer' facts while refreshing 'cv' facts
        const existingFacts = await db.select().from(facts).where(eq(facts.userId, userId));
        const answerFacts = existingFacts.filter((f) => f.source === 'answer');
        const cvFacts = parsedCvToFacts(parsed);

        await db.delete(facts).where(eq(facts.userId, userId));
        const toInsert: FactInput[] = [...cvFacts, ...answerFacts.map((f) => ({
          kind: f.kind as FactInput['kind'],
          value: f.value,
          source: 'answer' as const,
          weight: f.weight,
        }))];

        const insertedFacts =
          toInsert.length > 0
            ? await db
                .insert(facts)
                .values(
                  toInsert.map((f) => ({
                    userId,
                    kind: f.kind,
                    value: f.value,
                    source: f.source,
                    weight: f.weight,
                  }))
                )
                .returning()
            : [];

        return res.json({
          profile: savedProfile,
          facts: insertedFacts,
        });
      } catch (err) {
        if (
          err instanceof Error &&
          (err.message.includes('Could not extract') ||
            err.message.includes('Invalid ') ||
            err.message.includes('Unsupported file format') ||
            err.message.includes('too short'))
        ) {
          return res.status(400).json({ error: err.message });
        }
        next(err);
      }
    }
  );

  router.patch('/facts', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = req.user!.id;
      const parsed = PatchFactsSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid facts' });
      }

      await db.delete(facts).where(eq(facts.userId, userId));
      const inserted =
        parsed.data.facts.length > 0
          ? await db
              .insert(facts)
              .values(
                parsed.data.facts.map((f) => ({
                  userId,
                  kind: f.kind,
                  value: f.value,
                  source: f.source,
                  weight: f.weight,
                }))
              )
              .returning()
          : [];

      if (typeof parsed.data.confirmed === 'boolean') {
        const existingProfile = await db
          .select()
          .from(profiles)
          .where(eq(profiles.userId, userId))
          .limit(1);

        if (existingProfile.length > 0) {
          await db
            .update(profiles)
            .set({ confirmed: parsed.data.confirmed, updatedAt: new Date() })
            .where(eq(profiles.userId, userId));
        } else {
          await db.insert(profiles).values({
            userId,
            rawText: '',
            parsed: ParsedCVSchema.parse({}),
            confirmed: parsed.data.confirmed,
          });
        }
      }

      return res.json({ facts: inserted });
    } catch (err) {
      next(err);
    }
  });

  router.post('/answers', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = req.user!.id;
      const parsed = ProfileAnswersSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid answers' });
      }

      const [existingProfile] = await db
        .select()
        .from(profiles)
        .where(eq(profiles.userId, userId))
        .limit(1);

      const currentParsed = existingProfile?.parsed ?? ParsedCVSchema.parse({});
      const nextLinks = { ...currentParsed.links };
      if (parsed.data.githubUrl) nextLinks.github = parsed.data.githubUrl;
      if (parsed.data.portfolioUrl) nextLinks.portfolio = parsed.data.portfolioUrl;

      const updatedParsed = ParsedCVSchema.parse({
        ...currentParsed,
        college: parsed.data.college ?? currentParsed.college,
        graduation_year: parsed.data.graduationYear ?? currentParsed.graduation_year,
        hometown: parsed.data.hometown ?? currentParsed.hometown,
        interests: parsed.data.interests ?? currentParsed.interests,
        links: nextLinks,
      });

      if (existingProfile) {
        await db
          .update(profiles)
          .set({
            parsed: updatedParsed,
            confirmed: parsed.data.confirm ?? existingProfile.confirmed,
            updatedAt: new Date(),
          })
          .where(eq(profiles.userId, userId));
      } else {
        await db.insert(profiles).values({
          userId,
          rawText: '',
          parsed: updatedParsed,
          confirmed: parsed.data.confirm ?? false,
        });
      }

      // Sync answer-sourced facts cleanly without clobbering CV facts
      const existingFacts = await db.select().from(facts).where(eq(facts.userId, userId));
      const cvFacts = existingFacts.filter((f) => f.source === 'cv');
      const existingKeys = new Set(cvFacts.map((f) => `${f.kind}:${f.value.toLowerCase()}`));

      const newAnswerFacts: FactInput[] = [];
      const addAns = (kind: FactInput['kind'], val: string | null | undefined, weight = 1.1) => {
        const clean = val?.trim();
        if (!clean) return;
        const key = `${kind}:${clean.toLowerCase()}`;
        if (existingKeys.has(key)) return;
        existingKeys.add(key);
        newAnswerFacts.push({ kind, value: clean, source: 'answer', weight });
      };

      addAns('college', parsed.data.college, 1.4);
      addAns('hometown', parsed.data.hometown, 1.1);
      addAns('city', parsed.data.currentCity, 1.1);
      for (const interest of parsed.data.interests ?? []) {
        addAns('interest', interest, 1.0);
      }

      // Keep prior answer facts of kinds not updated in this call if not replaced
      const replacedKinds = new Set<string>();
      if (parsed.data.college !== undefined) replacedKinds.add('college');
      if (parsed.data.hometown !== undefined) replacedKinds.add('hometown');
      if (parsed.data.currentCity !== undefined) replacedKinds.add('city');
      if (parsed.data.interests !== undefined) replacedKinds.add('interest');

      const keptAnswerFacts = existingFacts.filter(
        (f) => f.source === 'answer' && !replacedKinds.has(f.kind)
      );

      await db.delete(facts).where(eq(facts.userId, userId));
      const combined = [
        ...cvFacts.map((f) => ({
          kind: f.kind as FactInput['kind'],
          value: f.value,
          source: 'cv' as const,
          weight: f.weight,
        })),
        ...keptAnswerFacts.map((f) => ({
          kind: f.kind as FactInput['kind'],
          value: f.value,
          source: 'answer' as const,
          weight: f.weight,
        })),
        ...newAnswerFacts,
      ];

      const savedFacts =
        combined.length > 0
          ? await db
              .insert(facts)
              .values(
                combined.map((f) => ({
                  userId,
                  kind: f.kind,
                  value: f.value,
                  source: f.source,
                  weight: f.weight,
                }))
              )
              .returning()
          : [];

      return res.json({
        parsed: updatedParsed,
        facts: savedFacts,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
