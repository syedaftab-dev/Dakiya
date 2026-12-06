import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';

const RULER_SECONDS = [0, 1, 2, 3, 4, 5, 6] as const;

interface ClipSpec {
  id: number;
  track: 'V1' | 'V2';
  leftPct: number;
  label: string;
}

const CLIP_SPECS: ClipSpec[] = [
  { id: 0, track: 'V1', leftPct: 9.5, label: 'CV facts' },
  { id: 1, track: 'V2', leftPct: 22.9, label: 'Founder match' },
  { id: 2, track: 'V1', leftPct: 34.1, label: 'Overlap score' },
  { id: 3, track: 'V2', leftPct: 50.6, label: 'Zero fake facts' },
  { id: 4, track: 'V1', leftPct: 66.2, label: 'Test send' },
];

function buildSquirclePath(exponent = 4.2, samples = 160): string {
  const pts: string[] = [];
  for (let i = 0; i < samples; i++) {
    const theta = (i / samples) * Math.PI * 2;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    const x = 0.5 + 0.5 * Math.sign(cos) * Math.pow(Math.abs(cos), 2 / exponent);
    const y = 0.5 + 0.5 * Math.sign(sin) * Math.pow(Math.abs(sin), 2 / exponent);
    pts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(4)} ${y.toFixed(4)}`);
  }
  pts.push('Z');
  return pts.join(' ');
}

function TileVisual({ id }: { id: number }) {
  if (id === 0) {
    // Tile 1: Pale sky pillow with tangerine star & CV badge
    return (
      <div className="w-full h-full bg-[#CBE3FF] relative flex items-center justify-center overflow-hidden p-2">
        <div className="tile-anim-float flex flex-col items-center gap-1">
          <svg viewBox="0 0 40 40" className="w-[46%] h-[46%] drop-shadow-sm">
            <path
              d="M20 2 L24.8 14.2 L38 14.8 L27.6 23.2 L31.2 36 L20 28.6 L8.8 36 L12.4 23.2 L2 14.8 L15.2 14.2 Z"
              fill="#ff5512"
            />
          </svg>
          <span className="px-2 py-0.5 rounded-full bg-white/90 text-[#111418] font-bold text-[clamp(8px,0.9vw,12px)] tracking-tight shadow-sm">
            17 CV
          </span>
        </div>
      </div>
    );
  }
  if (id === 1) {
    // Tile 2: Deep cobalt tile with glowing blurred lowercase "dakiya"
    return (
      <div className="w-full h-full bg-[#0F2A91] relative flex items-center justify-center overflow-hidden">
        <div className="tile-anim-pulse relative flex items-center justify-center">
          <span className="font-serif italic text-white text-[clamp(11px,1.5vw,21px)] font-medium tracking-tight">
            dakiya
          </span>
          <span
            aria-hidden="true"
            className="absolute w-14 h-14 rounded-full border border-white/25 pointer-events-none"
          />
        </div>
      </div>
    );
  }
  if (id === 2) {
    // Tile 3: Orange-and-cobalt halftone dot circle
    return (
      <div
        className="w-full h-full bg-[#131826] relative flex items-center justify-center overflow-hidden"
        style={{
          backgroundImage:
            'radial-gradient(rgba(255,85,18,0.65) 1.5px, transparent 1.5px), radial-gradient(rgba(31,95,191,0.7) 1.5px, transparent 1.5px)',
          backgroundSize: '10px 10px',
          backgroundPosition: '0 0, 5px 5px',
        }}
      >
        <div className="tile-anim-float w-[62%] h-[62%] rounded-full bg-[#ff5512] border-2 border-white/80 flex items-center justify-center shadow-md">
          <span className="text-white font-bold text-[clamp(9px,1.15vw,15px)] tabular-nums">
            94%
          </span>
        </div>
      </div>
    );
  }
  if (id === 3) {
    // Tile 4: Electric-blue streaks behind crisp bold orange "NO FAKE"
    return (
      <div className="w-full h-full bg-[#09184D] relative flex items-center justify-center overflow-hidden">
        <div className="tile-anim-scan absolute inset-y-0 w-1/2 bg-[#1F5FBF]/45 blur-[6px]" />
        <div className="relative text-center leading-[0.9] font-bold tracking-[-0.03em] text-[#ff5512] text-[clamp(9px,1.15vw,16px)]">
          <div>GROUND</div>
          <div>ONLY</div>
        </div>
      </div>
    );
  }
  // Tile 5: Orange tile with stacked kinetic white "MAIL TEST" rows
  return (
    <div className="w-full h-full bg-[#ff5512] relative flex items-center justify-center overflow-hidden">
      <div className="tile-anim-rows flex flex-col items-center leading-[0.95] font-bold tracking-[-0.02em] text-white text-[clamp(8px,1.05vw,14px)] select-none">
        <span>SENT ✓</span>
        <span className="opacity-85">TO ME</span>
        <span className="opacity-70">DAY 5</span>
      </div>
    </div>
  );
}

export function GlazeTimelineSection() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const timelineWrapRef = useRef<HTMLDivElement | null>(null);
  const statementRef = useRef<HTMLDivElement | null>(null);

  const trackSlotRefs = useRef<Array<HTMLDivElement | null>>([]);
  const blockRefs = useRef<Array<HTMLDivElement | null>>([]);
  const blockInnerRefs = useRef<Array<HTMLDivElement | null>>([]);
  const sentenceSlotRefs = useRef<Array<HTMLSpanElement | null>>([]);

  const playheadRef = useRef<HTMLDivElement | null>(null);
  const timecodeRef = useRef<HTMLSpanElement | null>(null);

  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  pausedRef.current = paused;

  const flightStateRef = useRef<'timeline' | 'sentence'>('timeline');
  const activeFlightTlRef = useRef<gsap.core.Timeline | null>(null);
  const firstDropPlayedRef = useRef(false);

  const squirclePath = useMemo(() => buildSquirclePath(4.2, 160), []);

  // Compute exact FLIP delta between trackSlot and sentenceSlot
  const flyClips = useCallback((toSentence: boolean, instant = false) => {
    if (flightStateRef.current === (toSentence ? 'sentence' : 'timeline') && !instant) {
      return;
    }
    flightStateRef.current = toSentence ? 'sentence' : 'timeline';

    if (activeFlightTlRef.current) {
      activeFlightTlRef.current.kill();
    }

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (instant || reducedMotion) {
      CLIP_SPECS.forEach((_, i) => {
        const block = blockRefs.current[i];
        const trackSlot = trackSlotRefs.current[i];
        const sentSlot = sentenceSlotRefs.current[i];
        if (!block || !trackSlot || !sentSlot) return;

        if (!toSentence) {
          gsap.set(block, { x: 0, y: 0, scale: 1, rotation: 0 });
        } else {
          const tRect = trackSlot.getBoundingClientRect();
          const sRect = sentSlot.getBoundingClientRect();
          if (tRect.width === 0) return;
          const scale = sRect.width / tRect.width;
          const x = sRect.left - tRect.left + (sRect.width - tRect.width) / 2;
          const y = sRect.top - tRect.top + (sRect.height - tRect.height) / 2;
          gsap.set(block, { x, y, scale, rotation: 0 });
        }
      });
      return;
    }

    const tl = gsap.timeline();
    activeFlightTlRef.current = tl;

    CLIP_SPECS.forEach((_, i) => {
      const block = blockRefs.current[i];
      const trackSlot = trackSlotRefs.current[i];
      const sentSlot = sentenceSlotRefs.current[i];
      if (!block || !trackSlot || !sentSlot) return;

      const startAt = toSentence ? i * 0.1 : i * 0.05;
      const wobble = (i % 2 === 0 ? 1 : -1) * (8 + ((i * 3) % 7));

      if (toSentence) {
        const tRect = trackSlot.getBoundingClientRect();
        const sRect = sentSlot.getBoundingClientRect();
        if (tRect.width === 0) return;
        const scale = sRect.width / tRect.width;
        const x = sRect.left - tRect.left + (sRect.width - tRect.width) / 2;
        const y = sRect.top - tRect.top + (sRect.height - tRect.height) / 2;

        tl.to(block, { x, y, scale, duration: 1.5, ease: 'power2.inOut' }, startAt);
        tl.to(block, { rotation: wobble, duration: 0.75, ease: 'power2.in' }, startAt);
        tl.to(block, { rotation: 0, duration: 0.75, ease: 'power2.out' }, startAt + 0.75);
      } else {
        tl.to(block, { x: 0, y: 0, scale: 1, duration: 1.5, ease: 'power2.inOut' }, startAt);
        tl.to(block, { rotation: -wobble, duration: 0.75, ease: 'power2.in' }, startAt);
        tl.to(block, { rotation: 0, duration: 0.75, ease: 'power2.out' }, startAt + 0.75);
      }
    });
  }, []);

  // Scroll listener driving playhead + FLIP flight + first clip drop reveal
  useEffect(() => {
    const section = sectionRef.current;
    const timelineWrap = timelineWrapRef.current;
    const statement = statementRef.current;
    if (!section || !timelineWrap || !statement) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let inView = false;
    let lastScrollY = window.scrollY;

    const checkPositions = () => {
      const vh = window.innerHeight || 810;

      // First drop animation on Clip 0 when timeline nears viewport bottom
      if (!firstDropPlayedRef.current && !reducedMotion && flightStateRef.current === 'timeline') {
        const tlRect = timelineWrap.getBoundingClientRect();
        if (tlRect.top <= vh + 300) {
          firstDropPlayedRef.current = true;
          const firstInner = blockInnerRefs.current[0];
          if (firstInner) {
            gsap.fromTo(
              firstInner,
              { y: -240, rotation: 15 },
              { y: 0, rotation: 0, duration: 1.8, ease: 'power1.out' }
            );
          }
        }
      }

      if (!inView) return;

      const curScrollY = window.scrollY;
      const dir = curScrollY - lastScrollY;
      lastScrollY = curScrollY;
      if (Math.abs(dir) < 0.5) return;

      const sRect = statement.getBoundingClientRect();
      const sentenceVisible = sRect.top < vh && sRect.bottom > 0;
      if (sentenceVisible) {
        if (dir > 0) {
          flyClips(true);
        } else if (dir < 0) {
          flyClips(false);
        }
      }
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        inView = entry?.isIntersecting ?? false;
      },
      { rootMargin: '200px 0px' }
    );
    observer.observe(section);

    const onResize = () => {
      flyClips(flightStateRef.current === 'sentence', true);
    };

    window.addEventListener('scroll', checkPositions, { passive: true });
    window.addEventListener('resize', onResize);

    // Sweeping playhead (starts at 2.4s, loops 0..6s)
    let t = 2.4;
    let rafId = 0;
    let lastTime = performance.now();

    const updatePlayhead = (val: number) => {
      const ph = playheadRef.current;
      const tc = timecodeRef.current;
      if (ph) {
        const leftPct = 8 + (89.6 * val) / 6;
        ph.style.left = `${leftPct}%`;
      }
      if (tc) {
        const secs = Math.floor(val);
        const cs = Math.floor((val - secs) * 100);
        tc.textContent = `00:${String(secs).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
      }
    };

    updatePlayhead(t);

    if (!reducedMotion) {
      const tick = (now: number) => {
        rafId = requestAnimationFrame(tick);
        const dt = Math.min((now - lastTime) / 1000, 0.1);
        lastTime = now;
        if (!inView || pausedRef.current) return;
        t = (t + dt) % 6;
        updatePlayhead(t);
      };
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
      window.removeEventListener('scroll', checkPositions);
      window.removeEventListener('resize', onResize);
      if (activeFlightTlRef.current) activeFlightTlRef.current.kill();
    };
  }, [flyClips]);

  return (
    <section
      ref={sectionRef}
      aria-label="Workflow timeline"
      className="relative overflow-hidden"
    >
      <svg width="0" height="0" className="absolute" aria-hidden="true">
        <defs>
          <clipPath id="glaze-squircle-clip" clipPathUnits="objectBoundingBox">
            <path d={squirclePath} />
          </clipPath>
        </defs>
      </svg>

      {/* Timeline Panel */}
      <div
        ref={timelineWrapRef}
        className="pt-[72px] px-3 pb-5 sm:pt-[calc(150*var(--u))] sm:px-[calc(68*var(--u))] sm:pb-[calc(60*var(--u))] relative z-10 flex justify-center"
      >
        <div
          className={`glaze-timeline-panel relative w-full max-w-[1400px] aspect-[1372/640] sm:aspect-[1372/500] rounded-[16px] sm:rounded-[calc(44*var(--u))] select-none ${
            paused ? 'timeline-paused' : ''
          }`}
        >
          {/* Top-left Pause / Play button */}
          <button
            type="button"
            aria-label={paused ? 'Play timeline preview' : 'Pause timeline preview'}
            onClick={() => setPaused((v) => !v)}
            className="absolute left-[1.6%] sm:left-[1.7%] top-[3.4%] sm:top-[4.4%] w-[18px] h-[18px] sm:w-[clamp(28px,calc(40*var(--u)),40px)] sm:h-[clamp(28px,calc(40*var(--u)),40px)] rounded-[5px] sm:rounded-[calc(11*var(--u))] bg-[#2a2f39] hover:bg-[#363c48] grid place-items-center transition-colors duration-200 cursor-pointer z-20"
          >
            {paused ? (
              <svg viewBox="0 0 11 12" className="w-[6px] h-[7px] sm:w-[11px] sm:h-[12px]" fill="#ffffff" aria-hidden="true">
                <polygon points="2,1 10,6 2,11" />
              </svg>
            ) : (
              <svg viewBox="0 0 11 12" className="w-[6px] h-[7px] sm:w-[11px] sm:h-[12px]" fill="#ffffff" aria-hidden="true">
                <rect x="1.5" y="1" width="3" height="10" rx="0.8" />
                <rect x="6.5" y="1" width="3" height="10" rx="0.8" />
              </svg>
            )}
          </button>

          {/* Ruler */}
          <div className="absolute left-[8%] right-[2.4%] top-[4.6%] sm:top-[5.2%] h-[14px] sm:h-[28px] flex justify-between items-center text-[8px] sm:text-[13px] font-semibold text-[#e9edf3] tabular-nums">
            {RULER_SECONDS.map((sec, idx) => (
              <div key={sec} className="relative flex items-center flex-1 last:flex-none">
                <span>{sec}s</span>
                {idx < RULER_SECONDS.length - 1 && (
                  <div className="flex-1 flex justify-evenly items-center px-1 sm:px-2">
                    <span className="w-px h-[5px] sm:h-[10px] bg-white/22" />
                    <span className="hidden sm:inline-block w-px h-[10px] bg-white/22" />
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Track V1 & V2 Labels */}
          <span className="absolute left-[2.4%] sm:left-[2.9%] top-[32.5%] -translate-y-1/2 font-mono text-[8px] sm:text-[13px] font-semibold tracking-[0.04em] text-[#8d97a8]">
            V1
          </span>
          <span className="absolute left-[2.4%] sm:left-[2.9%] top-[72.5%] -translate-y-1/2 font-mono text-[8px] sm:text-[13px] font-semibold tracking-[0.04em] text-[#8d97a8]">
            V2
          </span>

          {/* Track Lanes */}
          <div className="absolute left-[8%] right-[2.4%] top-[16%] h-[33%] rounded-[7px] sm:rounded-[14px] bg-white/5" />
          <div className="absolute left-[8%] right-[2.4%] top-[56%] h-[33%] rounded-[7px] sm:rounded-[14px] bg-white/5" />

          {/* Five Staggered Clip Slots */}
          {CLIP_SPECS.map((clip, i) => (
            <div
              key={clip.id}
              ref={(el) => {
                trackSlotRefs.current[i] = el;
              }}
              style={{
                left: `${clip.leftPct}%`,
                top: clip.track === 'V1' ? '18.5%' : '58.5%',
              }}
              className="absolute h-[28%] aspect-square z-20"
            >
              <div
                ref={(el) => {
                  blockRefs.current[i] = el;
                }}
                title={clip.label}
                className="relative w-full h-full will-change-transform origin-center"
              >
                <div
                  ref={(el) => {
                    blockInnerRefs.current[i] = el;
                  }}
                  className="w-full h-full glaze-squircle glaze-tile-glow relative overflow-hidden"
                >
                  <TileVisual id={clip.id} />
                </div>
              </div>
            </div>
          ))}

          {/* Moving Orange Playhead */}
          <div
            ref={playheadRef}
            style={{ left: '43.8%' }}
            className="absolute top-[12.5%] bottom-[4.5%] w-[2px] bg-[#ff5512] z-30 pointer-events-none"
          >
            <span
              ref={timecodeRef}
              className="absolute -top-[18px] sm:-top-[24px] left-1/2 -translate-x-1/2 px-[4px] py-[2px] sm:px-[7px] sm:py-[4px] rounded-[4px] sm:rounded-[6px] bg-[#ff5512] text-white text-[7.5px] sm:text-[11.5px] font-semibold tabular-nums whitespace-nowrap shadow-sm"
            >
              00:02.40
            </span>
          </div>
        </div>
      </div>

      {/* Centered 3-Line Statement with Inline Target Slots */}
      <div
        ref={statementRef}
        className="pt-14 px-[18px] pb-20 sm:pt-[calc(120*var(--u))] sm:px-[calc(90*var(--u))] sm:pb-[calc(120*var(--u))]"
      >
        <h2 className="text-[clamp(24px,9.2vw,36px)] sm:text-[clamp(32px,calc(57.2*var(--u)),58px)] font-medium leading-[1.12] sm:leading-[1.08] tracking-[-0.012em] text-[#111418] text-center max-w-[31.5ch] mx-auto">
          Dakiya{' '}
          <span
            ref={(el) => {
              sentenceSlotRefs.current[0] = el;
            }}
            aria-hidden="true"
            className="inline-block w-[1.12em] h-[1.12em] sm:w-[1em] sm:h-[1em] align-middle mx-[0.2em] -mt-[0.15em] rounded-[24%] bg-[#DCE8FB]/60"
          />{' '}
          turns your CV into{' '}
          <span
            ref={(el) => {
              sentenceSlotRefs.current[1] = el;
            }}
            aria-hidden="true"
            className="inline-block w-[1.12em] h-[1.12em] sm:w-[1em] sm:h-[1em] align-middle mx-[0.2em] -mt-[0.15em] rounded-[24%] bg-[#DCE8FB]/60"
          />{' '}
          facts, ranks{' '}
          <span
            ref={(el) => {
              sentenceSlotRefs.current[2] = el;
            }}
            aria-hidden="true"
            className="inline-block w-[1.12em] h-[1.12em] sm:w-[1em] sm:h-[1em] align-middle mx-[0.2em] -mt-[0.15em] rounded-[24%] bg-[#DCE8FB]/60"
          />{' '}
          founders, and writes{' '}
          <span
            ref={(el) => {
              sentenceSlotRefs.current[3] = el;
            }}
            aria-hidden="true"
            className="inline-block w-[1.12em] h-[1.12em] sm:w-[1em] sm:h-[1em] align-middle mx-[0.2em] -mt-[0.15em] rounded-[24%] bg-[#DCE8FB]/60"
          />{' '}
          letters{' '}
          <span
            ref={(el) => {
              sentenceSlotRefs.current[4] = el;
            }}
            aria-hidden="true"
            className="inline-block w-[1.12em] h-[1.12em] sm:w-[1em] sm:h-[1em] align-middle mx-[0.2em] -mt-[0.15em] rounded-[24%] bg-[#DCE8FB]/60"
          />{' '}
          grounded in proof.
        </h2>
      </div>
    </section>
  );
}
