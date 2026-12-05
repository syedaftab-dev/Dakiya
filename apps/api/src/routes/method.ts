import { Router } from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { emailCandidates, founders, getDb, startups } from '../db/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../../../../data');

export function createMethodRouter(db = getDb()) {
  const router = Router();

  router.get('/method/stats', async (_req, res, next) => {
    try {
      const [allStartups, allFounders, allCandidates] = await Promise.all([
        db.select().from(startups),
        db.select().from(founders),
        db.select().from(emailCandidates),
      ]);

      const sectorCounts: Record<string, number> = {};
      for (const s of allStartups) {
        for (const sec of s.sector) {
          sectorCounts[sec] = (sectorCounts[sec] ?? 0) + 1;
        }
      }

      let emailSampleMarkdown = '';
      try {
        emailSampleMarkdown = await fs.readFile(
          path.join(DATA_DIR, 'email_sample_report.md'),
          'utf8'
        );
      } catch {
        emailSampleMarkdown = '';
      }

      let sourcesMarkdown = '';
      try {
        sourcesMarkdown = await fs.readFile(path.join(DATA_DIR, 'sources.md'), 'utf8');
      } catch {
        sourcesMarkdown = '';
      }

      const candidateSummary = allCandidates.reduce<Record<string, number>>((acc, c) => {
        acc[c.status] = (acc[c.status] ?? 0) + 1;
        return acc;
      }, {});

      return res.json({
        startupsCount: allStartups.length,
        foundersCount: allFounders.length,
        sectorCounts,
        candidateSummary,
        emailSampleMarkdown,
        sourcesMarkdown,
        costModel: {
          freeTierInr: 0,
          paidVerifyPer1kUsd: { low: 8, high: 13 },
          top2PatternsPer1kFoundersUsd: { low: 16, high: 26 },
          allPatternsPer1kFoundersUsd: { low: 40, high: 78 },
        },
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
