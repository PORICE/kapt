import { useEffect, useRef, useState } from 'react';
import { MOTION, prefersReducedMotion, formatNumber } from '../../lib/motion';

interface CountUpProps {
  value: number;
  format?: (n: number) => string;
  duration?: number;
  delay?: number;
  className?: string;
}

/**
 * Numbers roll in once when scrolled into view (easeOutExpo, once-only,
 * staggered via delay). On live data updates it animates from the previous
 * value to the new one. Respects prefers-reduced-motion and uses tabular
 * figures so columns stay aligned. Final value is exposed for screen readers.
 */
export function CountUp({ value, format, duration = MOTION.durations.countUp, delay = 0, className }: CountUpProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const fromRef = useRef(0);
  const rafRef = useRef<number>(0);
  const formatRef = useRef<(n: number) => string>(format ?? ((n: number) => formatNumber(n)));
  const [display, setDisplay] = useState<string>(() => formatRef.current(Math.round(value)));
  const [started, setStarted] = useState(false);

  const fmt = (n: number): string => formatRef.current(Math.round(n));

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (prefersReducedMotion()) {
      setDisplay(fmt(value));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setStarted(true);
          io.disconnect();
        }
      },
      { threshold: 0.3 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [value]);

  useEffect(() => {
    if (!started) return;
    const from = fromRef.current;
    const to = value;
    fromRef.current = to;
    if (prefersReducedMotion()) {
      setDisplay(fmt(to));
      return;
    }
    const t0 = performance.now() + delay;
    const tick = (now: number) => {
      const t = Math.min((now - t0) / duration, 1);
      const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
      setDisplay(fmt(from + (to - from) * eased));
      if (t < 1) rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [started, value, duration, delay]);

  return (
    <span ref={ref} className={className} aria-label={fmt(value)}>
      {display}
    </span>
  );
}
