import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';

const DEMO_FACTS = [
  { id: 'college', label: 'IIIT-DM Kurnool', source: 'CV' },
  { id: 'project', label: 'Tessera-RAG (GitHub)', source: 'CV' },
  { id: 'founder', label: 'IIIT Hyderabad alum · Cutshort', source: 'Founder page' },
] as const;

export function LandingPage() {
  const [hoveredFact, setHoveredFact] = useState<string | null>('college');
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const demoMutation = useMutation({
    mutationFn: () => api.login('demo@dakiya.local', 'dakiya-demo-2026'),
    onSuccess: () => {
      queryClient.invalidateQueries();
      navigate('/people');
    },
  });

  return (
    <div className="py-4 sm:py-8 space-y-12">
      <section className="max-w-3xl space-y-5">
        <h1 className="font-serif text-4xl sm:text-5xl font-normal tracking-tight text-ink leading-[1.12]">
          Write to founders like you actually read their work.
        </h1>
        <p className="text-base sm:text-lg text-ink-muted leading-relaxed max-w-2xl">
          Dakiya reads your CV into editable facts, ranks verified Indian startup founders by
          genuine overlap, and drafts short letters where every personal claim traces back to a
          source. No invented achievements. No blind blasts.
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Link to="/onboard" className="btn-primary no-underline">
            Start with your CV
          </Link>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => demoMutation.mutate()}
            disabled={demoMutation.isPending}
          >
            {demoMutation.isPending ? 'Loading demo…' : 'Open pre-loaded demo'}
          </button>
          <Link to="/method" className="text-sm text-stamp hover:underline ml-1">
            Read data &amp; email method →
          </Link>
        </div>
        {demoMutation.isError && (
          <p className="text-sm text-postmark">
            {demoMutation.error instanceof Error
              ? demoMutation.error.message
              : 'Could not sign into demo account.'}
          </p>
        )}
      </section>

      <section aria-label="Grounded review preview" className="sheet-panel p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-rule">
          <p className="text-sm font-medium text-ink">
            Hover an underlined phrase in the letter to inspect the fact it came from
          </p>
          <span className="text-xs text-ok font-medium">✓ 3 claims grounded · 0 unverified</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 pt-6 items-start">
          <div className="md:col-span-5 space-y-3">
            <h2 className="text-sm font-semibold text-ink">Evidence</h2>
            <div className="space-y-2.5">
              {DEMO_FACTS.map((fact) => {
                const active = hoveredFact === fact.id;
                return (
                  <button
                    key={fact.id}
                    type="button"
                    onMouseEnter={() => setHoveredFact(fact.id)}
                    onClick={() => setHoveredFact(fact.id)}
                    className={`fact-chip w-full justify-between text-left ${
                      active ? 'fact-chip-active' : ''
                    }`}
                  >
                    <span className="font-medium">{fact.label}</span>
                    <span className="text-xs text-ink-muted shrink-0">← {fact.source}</span>
                  </button>
                );
              })}
            </div>
            <div className="pt-3 text-xs text-ink-muted space-y-1.5 border-t border-rule">
              <p className="text-ok">✓ 68 words · 1 low-friction ask</p>
              <p className="text-postmark">
                Any unsupported claim gets a red dotted underline and blocks approval.
              </p>
            </div>
          </div>

          <div className="md:col-span-7">
            <div className="letter-sheet">
              <p className="text-xs text-ink-muted mb-4 pb-2.5 border-b border-rule">
                Subject: IIIT + Cutshort — Tessera-RAG
              </p>
              <div className="letter-prose text-base">
                <p className="mb-3.5">Hi Nikunj,</p>
                <p className="mb-3.5">
                  <span
                    className={`claim-grounded ${hoveredFact === 'college' ? 'claim-active' : ''}`}
                    onMouseEnter={() => setHoveredFact('college')}
                  >
                    I&apos;m at IIIT-DM Kurnool and noticed your IIIT Hyderabad roots
                  </span>{' '}
                  while reading about Cutshort. I build with TypeScript and recently shipped{' '}
                  <span
                    className={`claim-grounded ${hoveredFact === 'project' ? 'claim-active' : ''}`}
                    onMouseEnter={() => setHoveredFact('project')}
                  >
                    Tessera-RAG
                  </span>
                  .
                </p>
                <p className="mb-3.5">
                  <span
                    className={`claim-grounded ${hoveredFact === 'founder' ? 'claim-active' : ''}`}
                    onMouseEnter={() => setHoveredFact('founder')}
                  >
                    Cutshort&apos;s signal-driven tech hiring network
                  </span>{' '}
                  stood out immediately. Open to a 15-minute chat this week?
                </p>
                <p>Best, Aarav</p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
