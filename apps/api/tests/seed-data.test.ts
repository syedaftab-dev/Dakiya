import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseCsv } from '../../../scripts/csv.js';
import { validateSeedRows } from '../../../scripts/seed.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../../../data');

describe('seed data integrity', () => {
  it('contains >= 100 verified startups with source_url, verified_at, and rubric_score >= 8', async () => {
    const raw = await fs.readFile(path.join(DATA_DIR, 'startups.seed.csv'), 'utf8');
    const rows = parseCsv(raw);
    expect(rows.length).toBeGreaterThanOrEqual(100);

    const slugs = new Set<string>();
    for (const row of rows) {
      expect(row.slug).toBeTruthy();
      expect(slugs.has(row.slug!)).toBe(false);
      slugs.add(row.slug!);
      expect(row.source_url).toMatch(/^https?:\/\//);
      expect(row.verified_at).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Number(row.rubric_score)).toBeGreaterThanOrEqual(8);
    }
  });

  it('contains >= 250 founders linked to valid startups with source_url and no emails', async () => {
    const [startupRaw, founderRaw] = await Promise.all([
      fs.readFile(path.join(DATA_DIR, 'startups.seed.csv'), 'utf8'),
      fs.readFile(path.join(DATA_DIR, 'founders.seed.csv'), 'utf8'),
    ]);
    const startupSlugs = new Set(parseCsv(startupRaw).map((r) => r.slug));
    const founders = parseCsv(founderRaw);

    expect(founders.length).toBeGreaterThanOrEqual(250);
    expect(founderRaw).not.toMatch(/@[a-z0-9.-]+\.[a-z]{2,}/i);

    for (const f of founders) {
      expect(startupSlugs.has(f.startup_slug)).toBe(true);
      expect(f.name).toBeTruthy();
      expect(f.source_url).toMatch(/^https?:\/\//);
    }
  });

  it('fails loudly when source_url or verified_at is missing', () => {
    expect(() =>
      validateSeedRows(
        [
          {
            name: 'Example Co',
            slug: 'example-co',
            website: 'https://example.com',
            domain: 'example.com',
            one_liner: 'Builds tools',
            sector: 'SaaS',
            stage: 'Seed',
            hq_city: 'Bengaluru',
            source_url: '',
            verified_at: '2026-12-05',
          },
        ],
        []
      )
    ).toThrow(/source_url/);

    expect(() =>
      validateSeedRows(
        [
          {
            name: 'Example Co',
            slug: 'example-co',
            website: 'https://example.com',
            domain: 'example.com',
            one_liner: 'Builds tools',
            sector: 'SaaS',
            stage: 'Seed',
            hq_city: 'Bengaluru',
            source_url: 'https://example.com',
            verified_at: '',
          },
        ],
        []
      )
    ).toThrow(/verified_at/);
  });
});
