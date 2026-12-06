import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { MarkdownReport } from '../components/MarkdownReport';

const RUBRIC_CRITERIA = [
  ['Shipped & live product', '0–2', 'Working product URL with live users or public demos'],
  ['Team size band', '0–2', 'Early to growth teams (2–200) where cold outreach reaches builders'],
  ['Technical / product leadership', '0–2', 'Founder with visible engineering or product track record'],
  ['India HQ or India-first', '0–2', 'Core engineering or founding team operating in India'],
  ['Public product / eng signal', '0–2', 'Docs, GitHub, release notes, or technical blog'],
  ['Hiring / intern signal', '0–2', 'Active careers page or stated engineering/intern roles'],
] as const;

export function MethodPage() {
  const statsQuery = useQuery({
    queryKey: ['method', 'stats'],
    queryFn: api.getMethodStats,
  });

  const data = statsQuery.data;
  const candidateEntries = Object.entries(data?.candidateSummary ?? {});

  return (
    <div className="space-y-8">
      <section className="space-y-2 max-w-3xl">
        <h1 className="text-[30px] font-bold tracking-[-0.01em] text-ink">
          Data &amp; method
        </h1>
        <p className="text-[15px] text-ink-muted leading-relaxed">
          What is verified, where every startup row came from, how email pattern checks work, and
          what this costs at scale.
        </p>
      </section>

      <section
        aria-label="Dataset summary"
        className="sheet-panel px-6 py-5 flex flex-wrap items-center justify-between gap-6"
      >
        <div>
          <div className="text-xs text-ink-muted">Verified startups</div>
          <div className="text-2xl font-bold tabular-nums mt-0.5 text-ink">
            {data?.startupsCount ?? '—'}
          </div>
        </div>
        <div className="h-8 w-px bg-rule hidden sm:block" />
        <div>
          <div className="text-xs text-ink-muted">Verified founders</div>
          <div className="text-2xl font-bold tabular-nums mt-0.5 text-ink">
            {data?.foundersCount ?? '—'}
          </div>
        </div>
        <div className="h-8 w-px bg-rule hidden sm:block" />
        <div>
          <div className="text-xs text-ink-muted">Running cost today</div>
          <div className="text-2xl font-bold tabular-nums mt-0.5 text-ok">₹0</div>
        </div>
        <div className="h-8 w-px bg-rule hidden sm:block" />
        <div>
          <div className="text-xs text-ink-muted">Runtime pattern statuses</div>
          <div className="text-sm font-medium mt-1 text-ink">
            {candidateEntries.length > 0
              ? candidateEntries.map(([k, v]) => `${k}: ${v}`).join(' · ')
              : 'Loading…'}
          </div>
        </div>
      </section>

      <section className="sheet-panel p-6 sm:p-7 space-y-4">
        <div className="space-y-1.5 max-w-3xl">
          <h2 className="text-lg font-semibold text-ink">1. Data sourcing &amp; selection rubric</h2>
          <p className="text-sm text-ink-muted leading-relaxed">
            Every row carries a verified{' '}
            <code className="px-2 py-0.5 text-xs bg-paper border border-rule rounded-full">
              source_url
            </code>{' '}
            and{' '}
            <code className="px-2 py-0.5 text-xs bg-paper border border-rule rounded-full">
              verified_at
            </code>{' '}
            date. Unknown fields (such as college or hometown when not publicly stated) stay{' '}
            <code className="px-2 py-0.5 text-xs bg-paper border border-rule rounded-full">
              null
            </code>
            . We never scrape LinkedIn, Wellfound, Crunchbase, or Tracxn.
          </p>
        </div>

        <div className="overflow-x-auto border border-rule rounded-[12px]">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-rule bg-paper text-ink-muted text-xs font-medium">
                <th className="py-2.5 px-4">Criterion</th>
                <th className="py-2.5 px-4 w-20">Score</th>
                <th className="py-2.5 px-4">What we look for (keep ≥ 8 / 12)</th>
              </tr>
            </thead>
            <tbody>
              {RUBRIC_CRITERIA.map(([name, pts, desc]) => (
                <tr
                  key={name}
                  className="border-b border-[#EDF1F6] last:border-b-0 hover:bg-[#F8FAFC] transition-colors duration-200"
                >
                  <td className="py-3 px-4 font-medium text-ink">{name}</td>
                  <td className="py-3 px-4 text-ink-muted tabular-nums">{pts}</td>
                  <td className="py-3 px-4 text-ink-muted">{desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="sheet-panel p-6 sm:p-7 space-y-4">
        <div className="space-y-1.5 max-w-3xl">
          <h2 className="text-lg font-semibold text-ink">2. Founder email method &amp; cost per 1,000</h2>
          <p className="text-sm text-ink-muted leading-relaxed">
            Seed files never commit guessed personal emails. At runtime, Dakiya generates candidate
            patterns from the verified domain (handling middle names, hyphens, single names, and
            Indian initials) and runs DNS MX + SPF checks without probing individual mailboxes or
            sending cold mail.
          </p>
        </div>

        <div className="overflow-x-auto border border-rule rounded-[12px]">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-rule bg-paper text-ink-muted text-xs font-medium">
                <th className="py-2.5 px-4">Tier</th>
                <th className="py-2.5 px-4">Method</th>
                <th className="py-2.5 px-4">Cost / 1,000 founders</th>
                <th className="py-2.5 px-4">Trade-off</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-[#EDF1F6] hover:bg-[#F8FAFC] transition-colors duration-200">
                <td className="py-3 px-4 font-semibold text-ok">Free (implemented)</td>
                <td className="py-3 px-4 text-ink-muted">
                  DNS MX + SPF + pattern priors
                </td>
                <td className="py-3 px-4 font-semibold tabular-nums">₹0</td>
                <td className="py-3 px-4 text-ink-muted">
                  Confirms domain mail routing; cannot confirm catch-all mailboxes
                </td>
              </tr>
              <tr className="border-b border-[#EDF1F6] hover:bg-[#F8FAFC] transition-colors duration-200">
                <td className="py-3 px-4 font-medium text-ink">Paid top-2 verify</td>
                <td className="py-3 px-4 text-ink-muted">
                  NeverBounce / Bouncer / ZeroBounce ($8–$13 / 1k checks)
                </td>
                <td className="py-3 px-4 font-medium tabular-nums">$16–$26</td>
                <td className="py-3 px-4 text-ink-muted">
                  Checks top 2 patterns (2,000 checks per 1,000 founders)
                </td>
              </tr>
              <tr className="hover:bg-[#F8FAFC] transition-colors duration-200">
                <td className="py-3 px-4 font-medium text-ink">Paid all-6 verify</td>
                <td className="py-3 px-4 text-ink-muted">
                  All 6 standard patterns verified via API
                </td>
                <td className="py-3 px-4 font-medium tabular-nums">$48–$78</td>
                <td className="py-3 px-4 text-ink-muted">
                  Catch-all domains still return unknown (often not billed)
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <p className="text-xs text-ink-muted">
          Compliance: aligned with India&apos;s DPDP Act 2023 and site ToS — public business
          contact data only, rate-limited DNS checks (1 req/sec/domain), and server-enforced
          self-only test-sends.
        </p>
      </section>

      {data?.emailSampleMarkdown && (
        <section className="sheet-panel p-6 sm:p-7 space-y-4">
          <h2 className="text-lg font-semibold text-ink">3. Real domain check sample report</h2>
          <MarkdownReport markdown={data.emailSampleMarkdown} />
        </section>
      )}

      {data?.sourcesMarkdown && (
        <section className="sheet-panel p-6 sm:p-7 space-y-4">
          <h2 className="text-lg font-semibold text-ink">4. Sources &amp; terms log</h2>
          <MarkdownReport markdown={data.sourcesMarkdown} />
        </section>
      )}
    </div>
  );
}
