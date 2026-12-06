import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';

interface GlazeLoaderProps {
  ready: boolean;
  onWipeStart: () => void;
  onDone: () => void;
}

export function GlazeLoader({ ready, onWipeStart, onDone }: GlazeLoaderProps) {
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const lineRef = useRef<HTMLSpanElement | null>(null);
  const [minDelayPassed, setMinDelayPassed] = useState(false);
  const [failsafeReady, setFailsafeReady] = useState(false);
  const exitStartedRef = useRef(false);

  const onWipeStartRef = useRef(onWipeStart);
  onWipeStartRef.current = onWipeStart;
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  // Entrance line slide-up + timers (skipped cleanly when reduced-motion is active)
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      onWipeStartRef.current();
      onDoneRef.current();
      return;
    }

    const line = lineRef.current;
    if (line) {
      gsap.fromTo(
        line,
        { yPercent: 110 },
        { yPercent: 0, duration: 0.65, delay: 0.12, ease: 'expo.out' }
      );
    }

    const minTimer = window.setTimeout(() => setMinDelayPassed(true), 850);
    const failsafeTimer = window.setTimeout(() => {
      setMinDelayPassed(true);
      setFailsafeReady(true);
    }, 2600);

    return () => {
      window.clearTimeout(minTimer);
      window.clearTimeout(failsafeTimer);
    };
  }, []);

  useEffect(() => {
    if (!(ready || failsafeReady) || !minDelayPassed || exitStartedRef.current) return;
    exitStartedRef.current = true;

    const overlay = overlayRef.current;
    const line = lineRef.current;
    if (!overlay || !line) {
      onWipeStartRef.current();
      onDoneRef.current();
      return;
    }

    const tl = gsap.timeline({
      onComplete: () => {
        onDoneRef.current();
      },
    });

    tl.to(line, {
      yPercent: -110,
      duration: 0.45,
      ease: 'expo.in',
    });

    tl.call(
      () => {
        overlay.style.pointerEvents = 'none';
        onWipeStartRef.current();
      },
      [],
      '-=0.15'
    );

    tl.to(
      overlay,
      {
        clipPath: 'inset(0 0 100% 0)',
        duration: 0.72,
        ease: 'expo.inOut',
      },
      '<'
    );
  }, [ready, failsafeReady, minDelayPassed]);

  return (
    <div
      ref={overlayRef}
      data-testid="glaze-loader"
      aria-live="polite"
      style={{ clipPath: 'inset(0 0 0 0)' }}
      className="fixed inset-0 z-50 bg-[#f4f7fb] flex items-center justify-center px-6"
    >
      <p className="overflow-hidden m-0">
        <span
          ref={lineRef}
          className="inline-block font-medium text-[#111418] tracking-[-0.01em] text-[22px] sm:text-[clamp(24px,calc(34*var(--u)),36px)] leading-tight"
          style={{ transform: 'translateY(110%)' }}
        >
          Press play on thoughtful outreach.
        </span>
      </p>
    </div>
  );
}
