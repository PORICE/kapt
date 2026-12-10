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
 * Numbers roll in smoothly when scrolled into view (easeOutExpo, once-only on mount,
 * staggered via delay). On live data updates it animates from the previous value to
 * the new one. Respects prefers-reduced-motion and uses tabular figures so layout stays steady.
 */
export function CountUp({
  value,
  format,
  duration = MOTION.durations.countUp,
  delay = 0,
  className,
}: CountUpProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const fromRef = useRef(0);
  const rafRef = useRef<number>(0);
  const formatRef = useRef<(n: number) => string>(format ?? ((n: number) => formatNumber(n)));
  formatRef.current = format ?? ((n: number) => formatNumber(n));

  const fmt = (n: number): string => formatRef.current(Math.round(n));

  const [started, setStarted] = useState<boolean>(() => prefersReducedMotion());
  const [display, setDisplay] = useState<string>(() =>
    prefersReducedMotion() ? fmt(value) : fmt(0)
  );

  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion() || typeof IntersectionObserver === 'undefined') {
      setStarted(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setStarted(true);
          io.disconnect();
        }
      },
      { threshold: 0.15 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!started) return;
    const from = fromRef.current;
    const to = Number.isFinite(value) ? value : 0;
    fromRef.current = to;

    if (prefersReducedMotion() || duration <= 0 || from === to) {
      setDisplay(fmt(to));
      return;
    }

    const startTime = performance.now() + delay;
    const tick = (now: number) => {
      if (now < startTime) {
        rafRef.current = requestAnimationFrame(tick);
        return;
      }
      const t = Math.min((now - startTime) / duration, 1);
      const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
      setDisplay(fmt(from + (to - from) * eased));
      if (t < 1) {
        rafRef.current = requestAnimationFrame(tick);
      }
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [started, value, duration, delay]);

  const combinedClass = className ? `tabular-nums ${className}` : 'tabular-nums';

  return (
    <span ref={ref} className={combinedClass} aria-label={fmt(value)}>
      {display}
    </span>
  );
}
