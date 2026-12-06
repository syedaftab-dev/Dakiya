import { useEffect, useRef } from 'react';

const CORPUS_WORDMARKS = [
  { name: 'SARVAM AI', style: 'font-bold tracking-[-0.02em] uppercase' },
  { name: 'PORTKEY', style: 'font-bold tracking-[0.04em] uppercase' },
  { name: 'KILN / KOMBAI', display: 'KOMBAI', style: 'font-semibold tracking-[0.14em] uppercase text-[0.86em]' },
  { name: 'RAZORPAY', style: 'font-bold tracking-[0.08em] uppercase text-[0.88em]' },
  { name: 'TESTSIGMA', style: 'font-normal tracking-[0.34em] uppercase text-[0.85em]' },
  { name: 'Cutshort', style: 'font-semibold tracking-[-0.03em]' },
  { name: 'JUSPAY', style: 'font-bold tracking-[0.03em] uppercase' },
  { name: 'Postman', style: 'font-serif italic font-medium tracking-[-0.02em]' },
] as const;

export function GlazeLogoTicker() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const firstListRef = useRef<HTMLUListElement | null>(null);

  useEffect(() => {
    const section = sectionRef.current;
    const track = trackRef.current;
    const firstList = firstListRef.current;
    if (!section || !track || !firstList) return;

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      track.style.transform = 'translate3d(0, 0, 0)';
      return;
    }

    let x = 0;
    let boost = 0;
    let lastScrollY = window.scrollY;
    let inView = true;

    const onScroll = () => {
      const nextY = window.scrollY;
      const delta = Math.abs(nextY - lastScrollY);
      lastScrollY = nextY;
      boost = Math.min(boost + delta * 2.2, 540);
    };
    window.addEventListener('scroll', onScroll, { passive: true });

    const observer = new IntersectionObserver(
      ([entry]) => {
        inView = entry?.isIntersecting ?? true;
      },
      { threshold: 0.01 }
    );
    observer.observe(section);

    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      rafId = requestAnimationFrame(step);
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;
      if (!inView) return;

      const vw = window.innerWidth || 1536;
      const isPhone = vw <= 820;
      const scale = vw / 1536;
      const speedMul = isPhone ? 2.4 : 1;
      const dx = (70 + boost) * dt * scale * speedMul;

      const listWidth = firstList.offsetWidth;
      if (listWidth > 0) {
        x -= dx;
        if (Math.abs(x) >= listWidth) {
          x += listWidth;
        }
        track.style.transform = `translate3d(${x.toFixed(2)}px, 0, 0)`;
      }

      boost *= Math.pow(0.04, dt);
    };

    rafId = requestAnimationFrame(step);

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  return (
    <section
      ref={sectionRef}
      aria-label="Verified Indian startups"
      className="pt-11 pb-4 sm:pt-[72px] sm:pb-[40px]"
    >
      <p className="text-center text-[14px] sm:text-[clamp(15px,calc(20.66*var(--u)),21px)] tracking-[0.033em] text-[rgba(15,20,30,0.42)] px-6">
        135 startups from official sites, the Y Combinator directory and Wikipedia
      </p>

      <div className="glaze-marquee-mask overflow-hidden mt-7 sm:mt-[52px]">
        <div ref={trackRef} className="flex w-max will-change-transform">
          {[0, 1].map((dupIdx) => (
            <ul
              key={dupIdx}
              ref={dupIdx === 0 ? firstListRef : undefined}
              aria-hidden={dupIdx === 1}
              className="flex items-center gap-[48px] sm:gap-[96px] pr-[48px] sm:pr-[96px] list-none m-0 p-0 text-[#0c0e12]"
            >
              {CORPUS_WORDMARKS.map((logo) => (
                <li
                  key={`${dupIdx}-${logo.name}`}
                  className={`h-[32px] sm:h-[48px] flex items-center text-[20px] sm:text-[clamp(22px,calc(30*var(--u)),30px)] leading-none whitespace-nowrap select-none ${logo.style}`}
                >
                  {'display' in logo ? logo.display : logo.name}
                </li>
              ))}
            </ul>
          ))}
        </div>
      </div>
    </section>
  );
}
