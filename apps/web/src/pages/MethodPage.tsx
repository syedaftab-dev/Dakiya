import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';

export function MethodPage() {
  const statsQuery = useQuery({
    queryKey: ['method', 'stats'],
    queryFn: api.getMethodStats,
  });

  const data = statsQuery.data;

  return (
    <div className="space-y-6 max-w-4xl">
      <section className="space-y-2">
        <h1 className="text-2xl font-semibold">Data &amp; method</h1>
        <p className="text-sm text-ink-muted">
          What is verified, where every startup row came from, how email pattern checks work, and
          what this costs at scale.
        </p>
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="sheet-panel p-4">
          <div className="text-xs text-ink-muted">Verified startups</div>
          <div className="text-2xl font-semibold mt-1">{data?.startupsCount ?? '—'}</div>
        </div>
        <div className="sheet-panel p-4">
          <div className="text-xs text-ink-muted">Verified founders</div>
          <div className="text-2xl font-semibold mt-1">{data?.foundersCount ?? '—'}</div>
        </div>
        <div className="sheet-panel p-4">
          <div className="text-xs text-ink-muted">Running cost today</div>
          <div className="text-2xl font-semibold mt-1">₹0</div>
        </div>
      </section>

      <section className="sheet-panel p-5 space-y-3 text-sm">
        <h2 className="text-base font-semibold">1. Data sourcing &amp; selection rubric</h2>
        <p className="text-ink-muted">
          Every row in Dakiya has a verified <code>source_url</code> and <code>verified_at</code>{' '}
          date. Unknown fields (such as college or hometown when not publicly stated) are left{' '}
          <code>null</code> rather than guessed. We strictly avoid scraping LinkedIn, Wellfound,
          Crunchbase, or Tracxn where terms prohibit automated collection.
        </p>
        <p className="text-ink-muted">
          Startups are scored 0–2 across 6 criteria (cutoff ≥ 8/12): shipped live product, 2–200
          team band, technical/product-led founder, India HQ or India-first, public engineering or
          product signal, and hiring/intern-friendly signal.
        </p>
      </section>

      <section className="sheet-panel p-5 space-y-3 text-sm">
        <h2 className="text-base font-semibold">2. Founder email method &amp; cost per 1,000</h2>
        <p className="text-ink-muted">
          Seed files never store guessed personal emails. At runtime, Dakiya generates 6 standard
          pattern candidates (<code>first@</code>, <code>first.last@</code>, <code>f.last@</code>,{' '}
          <code>firstl@</code>, <code>first_last@</code>, <code>last@</code>) from the verified
          domain and runs free DNS checks (MX + SPF + disposable filter). It never probes individual
          real mailboxes or sends cold mail.
        </p>
        <ul className="list-disc pl-5 text-ink-muted space-y-1">
          <li>
            <strong>Free tier (implemented):</strong> DNS + pattern priors = ₹0. Catch-all domains
            cannot be confirmed at mailbox level without a verification API.
          </li>
          <li>
            <strong>Paid verification (projected):</strong> Published list pricing is roughly $8–13
            per 1,000 checks. Verifying the top 2 patterns per founder costs ~$16–26 per 1,000
            founders; verifying all 5–6 patterns costs ~$40–78 per 1,000 founders.
          </li>
          <li>
            <strong>Compliance:</strong> Aligned with India&apos;s DPDP Act 2023 and site ToS —
            public business contact data only, rate-limited checks, zero automated real-world sends.
          </li>
        </ul>
      </section>

      {data?.emailSampleMarkdown && (
        <section className="sheet-panel p-5 space-y-2">
          <h2 className="text-base font-semibold">3. Real domain check sample report</h2>
          <pre className="text-xs bg-paper border border-rule rounded-chip p-3 overflow-x-auto whitespace-pre-wrap font-mono">
            {data.emailSampleMarkdown}
          </pre>
        </section>
      )}

      {data?.sourcesMarkdown && (
        <section className="sheet-panel p-5 space-y-2">
          <h2 className="text-base font-semibold">4. Sources &amp; terms log</h2>
          <pre className="text-xs bg-paper border border-rule rounded-chip p-3 overflow-x-auto whitespace-pre-wrap font-mono">
            {data.sourcesMarkdown}
          </pre>
        </section>
      )}
    </div>
  );
}
