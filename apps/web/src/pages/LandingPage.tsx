import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { StartupBadge } from '../components/Avatar';
import { PostmarkMark } from '../components/PostmarkMark';

const DEMO_FACTS = [
  { id: 'college', num: 1, label: 'IIIT-DM Kurnool', source: 'Your CV' },
  { id: 'founder', num: 2, label: 'IIIT Hyderabad alum · Cutshort', source: 'Founder page' },
  { id: 'project', num: 3, label: 'Tessera-RAG (GitHub)', source: 'Your CV' },
] as const;

const CORPUS_SAMPLE = ['Portkey', 'Kombai', 'TestSigma', 'Cutshort'] as const;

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
    <div className="py-4 sm:py-8 space-y-16">
      <section className="max-w-[820px] mx-auto pt-4 sm:pt-8 text-center">
        <h1 className="text-4xl sm:text-[58px] font-bold tracking-[-0.03em] text-ink leading-[1.06]">
          Write to founders like you actually read their work.
        </h1>
        <p className="text-[17px] sm:text-[19px] text-[#4A5A6E] leading-relaxed max-w-[600px] mx-auto mt-5">
          Dakiya reads your CV into editable facts, ranks Indian startup founders by genuine
          overlap, and drafts short letters where every claim traces back to a source.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3 mt-8">
          <Link
            to="/onboard"
            className="btn-primary min-h-[52px] px-8 text-[16px] no-underline"
          >
            Start with your CV
          </Link>
          <button
            type="button"
            className="btn-secondary min-h-[52px] px-7 text-[15px]"
            onClick={() => demoMutation.mutate()}
            disabled={demoMutation.isPending}
          >
            {demoMutation.isPending ? 'Loading demo…' : 'Open the demo'}
          </button>
        </div>

        <div className="mt-4">
          <Link
            to="/method"
            className="text-sm font-medium text-stamp hover:underline transition-colors duration-200"
          >
            Read data &amp; email method →
          </Link>
        </div>

        {demoMutation.isError && (
          <p className="text-sm font-medium text-[#9F2A1E] mt-3">
            {demoMutation.error instanceof Error
              ? demoMutation.error.message
              : 'Could not sign into demo account.'}
          </p>
        )}
      </section>

      <section
        aria-label="Grounded review preview"
        className="max-w-[1000px] mx-auto"
      >
        <div className="sheet-panel p-3 sm:p-4 rounded-[24px]">
          <div className="bg-sheet border border-rule rounded-[16px] grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_310px] overflow-hidden text-left">
            <div className="p-6 sm:p-9 bg-sheet">
              <p className="text-[13.5px] text-ink-muted mb-4">
                Subject: IIIT + Cutshort, Tessera-RAG
              </p>
              <div className="letter-prose text-[18px] leading-[1.75]">
                <p className="mb-3.5">Hi Nikunj,</p>
                <p className="mb-3.5">
                  I&apos;m at{' '}
                  <span
                    className={`claim-grounded ${hoveredFact === 'college' ? 'claim-active' : ''}`}
                    onMouseEnter={() => setHoveredFact('college')}
                    onClick={() => setHoveredFact('college')}
                  >
                    IIIT-DM Kurnool
                    <sup>1</sup>
                  </span>{' '}
                  and noticed your{' '}
                  <span
                    className={`claim-grounded ${hoveredFact === 'founder' ? 'claim-active' : ''}`}
                    onMouseEnter={() => setHoveredFact('founder')}
                    onClick={() => setHoveredFact('founder')}
                  >
                    IIIT Hyderabad roots
                    <sup>2</sup>
                  </span>
                  . I build with TypeScript and recently shipped{' '}
                  <span
                    className={`claim-grounded ${hoveredFact === 'project' ? 'claim-active' : ''}`}
                    onMouseEnter={() => setHoveredFact('project')}
                    onClick={() => setHoveredFact('project')}
                  >
                    Tessera-RAG
                    <sup>3</sup>
                  </span>
                  .
                </p>
                <p className="mb-3.5">Open to a 15-minute chat this week?</p>
                <p className="m-0">Best, Aarav</p>
              </div>
            </div>

            <div className="bg-[#F8FAFC] border-t md:border-t-0 md:border-l border-rule p-6 sm:p-7 flex flex-col justify-between">
              <div>
                <h2 className="text-[15px] font-semibold text-ink mb-4">
                  Where it comes from
                </h2>
                <div className="space-y-3">
                  {DEMO_FACTS.map((fact) => {
                    const active = hoveredFact === fact.id;
                    return (
                      <button
                        key={fact.id}
                        type="button"
                        onMouseEnter={() => setHoveredFact(fact.id)}
                        onClick={() => setHoveredFact(fact.id)}
                        className={`w-full flex items-start gap-2.5 text-left rounded-[12px] p-2.5 transition-all duration-200 ${
                          active
                            ? 'bg-[#E6EDF8] ring-1 ring-stamp/30'
                            : 'hover:bg-[#EDF1F6]'
                        }`}
                      >
                        <span className="w-[22px] h-[22px] rounded-full bg-stamp text-white text-[12px] font-semibold leading-[22px] text-center shrink-0">
                          {fact.num}
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold text-ink leading-snug">
                            {fact.source}
                          </span>
                          <span className="block text-xs text-ink-muted truncate">
                            {fact.label}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-rule space-y-1.5 text-[13px] text-ink-muted">
                <p className="text-ok font-semibold">✓ 68 words · 1 low-friction ask</p>
                <p>A claim with no source blocks approval.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="max-w-[1100px] mx-auto text-center space-y-3.5">
        <p className="text-[13.5px] text-ink-muted">
          135 startups from official sites, the Y Combinator directory and Wikipedia
        </p>
        <div className="flex flex-wrap justify-center items-center gap-6 sm:gap-9 text-[15px] font-semibold text-[#4A5A6E]">
          {CORPUS_SAMPLE.map((company) => (
            <span key={company} className="inline-flex items-center gap-2">
              <StartupBadge name={company} />
              {company}
            </span>
          ))}
        </div>
      </section>

      <section id="how-it-works" className="max-w-[1100px] mx-auto space-y-7">
        <h2 className="text-[30px] sm:text-[32px] font-bold text-center tracking-[-0.02em] text-ink">
          How it works
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="sheet-panel p-7">
            <span className="w-[22px] h-[22px] rounded-full bg-stamp text-white text-[12px] font-semibold leading-[22px] text-center inline-block">
              1
            </span>
            <h3 className="text-[18px] font-semibold text-ink mt-4 mb-1.5">
              Add your background
            </h3>
            <p className="text-[13.5px] text-ink-muted">
              Upload a CV. Edit what Dakiya read.
            </p>
            <div className="bg-paper rounded-[12px] p-3.5 mt-4 flex flex-wrap gap-1.5">
              <span className="status-pill">IIIT-DM Kurnool</span>
              <span className="status-pill">TypeScript</span>
              <span className="status-pill">Tessera-RAG</span>
            </div>
          </div>

          <div className="sheet-panel p-7">
            <span className="w-[22px] h-[22px] rounded-full bg-stamp text-white text-[12px] font-semibold leading-[22px] text-center inline-block">
              2
            </span>
            <h3 className="text-[18px] font-semibold text-ink mt-4 mb-1.5">
              Find the right people
            </h3>
            <p className="text-[13.5px] text-ink-muted">
              See founders ranked by real overlap.
            </p>
            <div className="bg-paper rounded-[12px] p-3.5 mt-4 space-y-2.5 text-sm font-medium text-ink">
              <div className="flex items-center gap-2.5">
                <PostmarkMark label={1} size={24} />
                <span>Rohit Agarwal</span>
              </div>
              <div className="flex items-center gap-2.5">
                <PostmarkMark label={2} size={24} />
                <span>Ayush Garg</span>
              </div>
            </div>
          </div>

          <div className="sheet-panel p-7">
            <span className="w-[22px] h-[22px] rounded-full bg-stamp text-white text-[12px] font-semibold leading-[22px] text-center inline-block">
              3
            </span>
            <h3 className="text-[18px] font-semibold text-ink mt-4 mb-1.5">
              Review and send
            </h3>
            <p className="text-[13.5px] text-ink-muted">
              Edit the letter. Send a test to yourself.
            </p>
            <div className="bg-paper rounded-[12px] p-3.5 mt-4 font-serif text-[16px] text-ink">
              Open to a <span className="claim-grounded">15-minute chat</span> this week?
            </div>
          </div>
        </div>
      </section>

      <section className="text-center pt-4 pb-10">
        <h2 className="text-[28px] sm:text-[32px] font-bold tracking-[-0.02em] text-ink mb-5">
          Upload your CV and see your list.
        </h2>
        <Link
          to="/onboard"
          className="btn-primary min-h-[52px] px-8 text-[16px] no-underline"
        >
          Get started
        </Link>
      </section>
    </div>
  );
}
