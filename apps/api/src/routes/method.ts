import { Router } from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { emailCandidates, founders, getDb, startups } from '../db/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR_CANDIDATES = [
  path.resolve(__dirname, '../../../../data'),
  path.resolve(__dirname, '../../../data'),
  path.resolve(__dirname, '../../data'),
  path.resolve(__dirname, '../data'),
  path.resolve(process.cwd(), 'data'),
];

async function readDataFile(filename: 'email_sample_report.md' | 'sources.md'): Promise<string> {
  for (const dir of DATA_DIR_CANDIDATES) {
    try {
      return await fs.readFile(path.join(dir, filename), 'utf8');
    } catch {
      // Try next candidate path (monorepo vs Vercel service bundle)
    }
  }
  // Explicit path literals ensure @vercel/nft bundles data/*.md whether built from dist/ or src/.
  const fallbackPaths =
    filename === 'email_sample_report.md'
      ? [
          path.join(__dirname, '../data/email_sample_report.md'),
          path.join(__dirname, '../../dist/data/email_sample_report.md'),
        ]
      : [
          path.join(__dirname, '../data/sources.md'),
          path.join(__dirname, '../../dist/data/sources.md'),
        ];
  for (const filePath of fallbackPaths) {
    try {
      return await fs.readFile(filePath, 'utf8');
    } catch {
      // Continue trying fallback paths
    }
  }
  return '';
}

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

      const emailSampleMarkdown = await readDataFile('email_sample_report.md');

      let sourcesMarkdown = '';
      try {
        sourcesMarkdown = await readDataFile('sources.md');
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
