import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import gsap from 'gsap';
import { api } from '../lib/api';
import { GlazeLoader } from '../components/GlazeLoader';
import { HeroKeychainCanvas } from '../components/HeroKeychainCanvas';
import { GlazeLogoTicker } from '../components/GlazeLogoTicker';
import { GlazeTimelineSection } from '../components/GlazeTimelineSection';

const DEMO_FACTS = [
  { id: 'college', num: 1, label: 'IIIT-DM Kurnool', source: 'Your CV' },
  { id: 'founder', num: 2, label: 'IIIT Hyderabad alum · Cutshort', source: 'Founder page' },
  { id: 'project', num: 3, label: 'Tessera-RAG (GitHub)', source: 'Your CV' },
] as const;

export function LandingPage() {
  const [hoveredFact, setHoveredFact] = useState<string | null>('college');
  const [heroReady, setHeroReady] = useState(false);
  const [wipeStarted, setWipeStarted] = useState(false);
  const [loaderDone, setLoaderDone] = useState(false);

  const headlineRef = useRef<HTMLSpanElement | null>(null);
  const subRef = useRef<HTMLParagraphElement | null>(null);
  const ctaRef = useRef<HTMLDivElement | null>(null);
  const entrancePlayedRef = useRef(false);

  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const demoMutation = useMutation({
    mutationFn: () => api.login('demo@dakiya.local', 'dakiya-demo-2026'),
    onSuccess: () => {
      queryClient.invalidateQueries();
      navigate('/people');
    },
  });

  const handleReady = useCallback(() => {
    setHeroReady(true);
  }, []);

  const handleWipeStart = useCallback(() => {
    setWipeStarted(true);
  }, []);

  const handleLoaderDone = useCallback(() => {
    setLoaderDone(true);
  }, []);

  useEffect(() => {
    if (!wipeStarted || entrancePlayedRef.current) return;
    entrancePlayedRef.current = true;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) return;

    const hl = headlineRef.current;
    const sub = subRef.current;
    const cta = ctaRef.current;
    const headerPills = document.querySelectorAll('[data-glaze-header] > div');

    if (hl) {
      gsap.fromTo(
        hl,
        { yPercent: 105 },
        { yPercent: 0, duration: 1.2, delay: 0.35, ease: 'expo.out' }
      );
    }
    const rightEls = [sub, cta].filter(Boolean);
    if (rightEls.length > 0) {
      gsap.fromTo(
        rightEls,
        { y: 24, opacity: 0 },
        { y: 0, opacity: 1, duration: 1.0, delay: 0.55, stagger: 0.1, ease: 'expo.out' }
      );
    }
    if (headerPills.length > 0) {
      gsap.fromTo(
        headerPills,
        { y: -20, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.9, delay: 0.4, stagger: 0.08, ease: 'expo.out' }
      );
    }
  }, [wipeStarted]);

  return (
    <div className="w-full">
      {!loaderDone && (
        <GlazeLoader
          ready={heroReady}
          onWipeStart={handleWipeStart}
          onDone={handleLoaderDone}
        />
      )}

      {/* Section 1: Hero with live 3D physics keychain & bottom-anchored typography */}
      <section className="glaze-hero relative w-full h-[100svh] md:h-screen min-h-[560px] overflow-hidden flex flex-col justify-end">
        <HeroKeychainCanvas playEntrance={wipeStarted} onReady={handleReady} />

        <div className="relative z-10 pointer-events-none flex flex-col md:flex-row md:items-end md:justify-between gap-4 md:gap-10 px-5 pb-[14svh] sm:px-[max(24px,calc(90*var(--u)))] sm:pb-[calc(64*var(--u))]">
          <h1 className="m-0 overflow-hidden pb-[0.08em] -mb-[0.08em] text-[#111418] font-medium text-[clamp(38px,11.5vw,56px)] sm:text-[clamp(52px,calc(92*var(--u)),98px)] leading-[0.96] tracking-[-0.03em] max-w-[14ch]">
            <span ref={headlineRef} className="inline-block">
              Write to founders like you actually read their work.
            </span>
          </h1>

          <div className="flex flex-col items-start md:pb-[calc(10*var(--u))] shrink-0">
            <p
              ref={subRef}
              className="text-[16px] sm:text-[clamp(18px,calc(23.5*var(--u)),24px)] leading-[1.18] tracking-[0.01em] text-[#111418] max-w-[30ch]"
            >
              Dakiya reads your CV into editable facts and drafts letters with zero invented
              claims.
            </p>

            <div
              ref={ctaRef}
              className="pointer-events-auto flex flex-wrap items-center gap-3 mt-5 sm:mt-[calc(28*var(--u))]"
            >
              <Link
                to="/onboard"
                className="glaze-cta inline-flex items-center justify-center min-h-[44px] sm:min-h-[48px] px-6 sm:px-[29px] rounded-[12px] sm:rounded-[13px] text-[15px] sm:text-[16px] font-medium tracking-[0.02em] no-underline"
              >
                Start with your CV
              </Link>
              <button
                type="button"
                className="btn-secondary bg-white/80 backdrop-blur-sm min-h-[44px] sm:min-h-[48px] px-5 text-[15px]"
                onClick={() => demoMutation.mutate()}
                disabled={demoMutation.isPending}
              >
                {demoMutation.isPending ? 'Loading demo…' : 'Open demo'}
              </button>
            </div>

            {demoMutation.isError && (
              <p className="pointer-events-auto text-xs font-medium text-[#9F2A1E] mt-2.5">
                {demoMutation.error instanceof Error
                  ? demoMutation.error.message
                  : 'Could not sign into demo account.'}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Section 2: Endlessly drifting scroll-reactive startup ticker */}
      <GlazeLogoTicker />

      {/* Section 3: Dark V1/V2 Timeline -> Centered Statement FLIP Flight */}
      <GlazeTimelineSection />

      {/* Grounded evidence demo card + Method link */}
      <section
        aria-label="Grounded review preview"
        className="max-w-[1000px] mx-auto px-4 sm:px-8 pb-20 space-y-6"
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
                <h3 className="text-[15px] font-semibold text-ink mb-4">
                  Where it comes from
                </h3>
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

        <div className="text-center pt-2">
          <Link
            to="/method"
            className="text-sm font-medium text-stamp hover:underline transition-colors duration-200"
          >
            Read data &amp; email verification method →
          </Link>
        </div>
      </section>
    </div>
  );
}
