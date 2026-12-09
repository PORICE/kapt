import { useEffect, useState } from 'react';

interface DonutSegment {
  label: string;
  value: number;
}

// Monochrome grayscale ramp + (line-style as second differentiator); no accent hues.
const PALETTE = [
  'var(--text-primary)',
  'var(--text-secondary)',
  'var(--text-tertiary)',
  'var(--text-disabled)',
  'var(--text-primary)',
  'var(--text-secondary)',
  'var(--text-tertiary)',
  'var(--text-disabled)',
];

const R = 15.915494309; // radius chosen so circumference = 100

export function DonutChart({ segments, size = 176 }: { segments: DonutSegment[]; size?: number }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const r = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(r);
  }, []);

  const total = segments.reduce((a, s) => a + s.value, 0);
  let acc = 0;

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 42 42" className="w-full h-full -rotate-90" role="img" aria-label="Breakdown chart">
        <circle cx="21" cy="21" r={R} fill="none" stroke="var(--bg-muted)" strokeWidth="4" />
        {total > 0 &&
          segments.map((seg, i) => {
            const pct = (seg.value / total) * 100;
            const dashoffset = -acc;
            acc += pct;
            const shown = mounted ? pct : 0;
            return (
              <circle
                key={seg.label}
                cx="21"
                cy="21"
                r={R}
                fill="none"
                stroke={PALETTE[i % PALETTE.length]}
                strokeWidth="4"
                strokeLinecap="butt"
                strokeDasharray={`${shown} ${100 - shown}`}
                strokeDashoffset={dashoffset}
                style={{ transition: 'stroke-dasharray 800ms ease-out' }}
              />
            );
          })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
        <span className="font-mono-tabular text-lg font-bold text-[var(--text-primary)]">{total}</span>
        <span className="text-[10px] uppercase tracking-wide text-[var(--text-tertiary)]">signals</span>
      </div>
    </div>
  );
}
