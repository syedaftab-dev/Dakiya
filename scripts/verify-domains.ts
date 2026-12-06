import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkDomainDns, type DomainCheckResult } from '../apps/api/src/services/emailfind/finder.js';
import { parseCsv } from './csv.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../data');
const CONCURRENCY = 3;
const PER_DOMAIN_INTERVAL_MS = 1000;
const CHECK_TIMEOUT_MS = 6000;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
  ]);
}

async function main() {
  const csv = await fs.readFile(path.join(DATA_DIR, 'startups.seed.csv'), 'utf8');
  const rows = parseCsv(csv).slice(0, 25);

  console.log(
    `Running real DNS checks (concurrency=${CONCURRENCY}, 1 req/sec/domain, timeout=${CHECK_TIMEOUT_MS}ms) on ${rows.length} domains...`
  );

  const lastHitByDomain = new Map<string, number>();
  const results: Array<DomainCheckResult & { name: string }> = new Array(rows.length);
  let cursor = 0;

  async function worker() {
    while (true) {
      const idx = cursor++;
      if (idx >= rows.length) break;
      const row = rows[idx]!;
      const domain = row.domain!;

      const lastHit = lastHitByDomain.get(domain) ?? 0;
      const elapsed = Date.now() - lastHit;
      if (elapsed < PER_DOMAIN_INTERVAL_MS) {
        await sleep(PER_DOMAIN_INTERVAL_MS - elapsed);
      }
      lastHitByDomain.set(domain, Date.now());

      const fallback: DomainCheckResult = {
        domain,
        mxOk: false,
        mxRecords: [],
        spfOk: false,
        isFreeOrDisposable: false,
        catchAll: null,
        status: 'unverified',
        notes: 'Check timed out',
      };

      const check = await withTimeout(
        checkDomainDns(domain, { probeCatchAll: true }),
        CHECK_TIMEOUT_MS,
        fallback
      );
      results[idx] = { name: row.name!, ...check };
      console.log(
        `[${check.status}] ${domain} -> MX=${check.mxOk} SPF=${check.spfOk} catchAll=${check.catchAll}`
      );
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

  const mxOkCount = results.filter((r) => r.mxOk).length;
  const spfOkCount = results.filter((r) => r.spfOk).length;
  const catchAllYes = results.filter((r) => r.catchAll === true).length;
  const catchAllNo = results.filter((r) => r.catchAll === false).length;
  const catchAllUnknown = results.filter((r) => r.catchAll === null).length;

  const lines = [
    '# Email Sample Verification Report (25 Real Indian Startup Domains)',
    '',
    `Run timestamp: \`${new Date().toISOString()}\``,
    '',
    '## Summary',
    `- Domains tested: **${results.length}** (concurrency ${CONCURRENCY}, 1 req/sec per domain)`,
    `- MX records found: **${mxOkCount}/${results.length}**`,
    `- SPF TXT present: **${spfOkCount}/${results.length}**`,
    `- Catch-all SMTP probe: **${catchAllYes}** catch-all, **${catchAllNo}** rejected random alias, **${catchAllUnknown}** unprobed/port-25 blocked`,
    '',
    '> Note: No real founder mailboxes were probed or emailed. The catch-all probe tests only a synthetic nonexistent alias (`dakiya-nonexistent-<ts>@domain`) when TCP port 25 is reachable.',
    '',
    '## Results Table',
    '',
    '| Startup | Domain | MX OK | Primary MX | SPF | Catch-all | Status | Pattern Prior |',
    '|---|---|---|---|---|---|---|---|',
    ...results.map((r) => {
      const mxHost = r.mxRecords[0] ?? '—';
      const catchStr =
        r.catchAll === null ? 'unprobed (port 25 blocked/timeout)' : r.catchAll ? 'yes' : 'no';
      return `| ${r.name} | \`${r.domain}\` | ${r.mxOk ? 'yes' : 'no'} | \`${mxHost}\` | ${r.spfOk ? 'yes' : 'no'} | ${catchStr} | \`${r.status}\` | \`first@\` (48%), \`first.last@\` (30%) |`;
    }),
    '',
    '## Cost per 1,000 Founders (Arithmetic)',
    '- **Free tier (implemented here):** DNS MX/SPF + pattern priors = **₹0** (hosting cost only). Catch-all domains cannot confirm individual mailboxes.',
    '- **Paid verification tier (described):** Published pay-as-you-go verification list prices (NeverBounce / Bouncer / ZeroBounce class) are roughly **$8–$13 per 1,000 checks**.',
    '- Checking the top 2 patterns (`first@`, `first.last@`) per founder = 2,000 checks per 1,000 founders = **$16–$26**.',
    '- Checking all 6 patterns per founder = 6,000 checks per 1,000 founders = **$48–$78** (many vendors refund or skip catch-all unknowns).',
  ];

  const reportPath = path.join(DATA_DIR, 'email_sample_report.md');
  await fs.writeFile(reportPath, lines.join('\n') + '\n', 'utf8');
  console.log(`Saved report to ${reportPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
