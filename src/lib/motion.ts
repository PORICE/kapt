/**
 * Shared motion system for the premium polish layer.
 * Durations, easings and springs live here so every micro-animation
 * uses the same values. See the motion brief: animate only `transform`
 * and `opacity`, never layout properties.
 */
export const MOTION = {
  durations: {
    instant: 0,
    hover: 120,
    color: 150,
    button: 150,
    dropdown: 180,
    overlay: 260,
    sheet: 280,
    entrance: 350,
    countUp: 1200,
    chartDraw: 800,
  },
  easings: {
    out: 'cubic-bezier(0.16, 1, 0.3, 1)',
    outStrong: 'cubic-bezier(0.32, 0.72, 0, 1)',
    in: 'cubic-bezier(0, 0, 0.2, 1)',
    sheet: 'cubic-bezier(0.32, 0.72, 0, 1)',
  },
  springs: {
    indicator: { stiffness: 400, damping: 32 },
    sheet: { stiffness: 320, damping: 38 },
  },
} as const;

export const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const formatNumber = (value: number, decimals = 0): string =>
  value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
