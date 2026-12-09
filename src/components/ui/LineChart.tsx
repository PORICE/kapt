import { useEffect, useState } from 'react';

export interface LinePoint {
  label: string;
  value: number;
}

const W = 640;
const H = 240;
const PAD_L = 36;
const PAD_R = 12;
const PAD_T = 12;
const PAD_B = 28;

/**
 * SVG line chart with area fill: gridlines + axis labels in tokens,
 * series in --brand, area at ~18% opacity, draw-in on view + remount.
 * Fewer gridlines / axis labels on small screens are handled by CSS sizing.
 */
export function LineChart({ series, height = H, ariaLabel = 'Line chart' }: { series: LinePoint[]; height?: number; ariaLabel?: string }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const r = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(r);
  }, []);

  const n = series.length;
  const values = series.map((s) => s.value);
  const max = Math.ceil(Math.max(1, ...values) / 4) * 4;
  const innerW = W - PAD_L - PAD_R;
  const innerH = H - PAD_T - PAD_B;
  const baseline = PAD_T + innerH;

  const x = (i: number) => PAD_L + (n <= 1 ? innerW / 2 : (i / (n - 1)) * innerW);
  const y = (v: number) => PAD_T + innerH - (v / max) * innerH;

  const points = series.map((s, i) => ({ px: x(i), py: y(s.value) }));

  const linePath = points.length
    ? `M ${points[0].px} ${points[0].py} ` + points.slice(1).map((p) => `L ${p.px} ${p.py}`).join(' ')
    : '';

  const areaPath = points.length
    ? `M ${points[0].px} ${baseline} L ${points[0].px} ${points[0].py} ` +
      points.slice(1).map((p) => `L ${p.px} ${p.py}`).join(' ') +
      ` L ${points[points.length - 1].px} ${baseline} Z`
    : '';

  // 4 gridlines + labels (3-4 axis labels per chart guidance)
  const gridCount = 4;
  const gridLines = Array.from({ length: gridCount + 1 }, (_, i) => {
    const gy = PAD_T + (i / gridCount) * innerH;
    const valueAtY = Math.round(max * (1 - i / gridCount));
    return { gy, valueAtY };
  });

  // X labels: pick up to 4 evenly spaced
  const xLabels: { px: number; text: string }[] = [];
  if (n > 0) {
    const wanted = Math.min(4, n);
    for (let k = 0; k < wanted; k++) {
      const i = wanted === 1 ? 0 : Math.round((k / (wanted - 1)) * (n - 1));
      xLabels.push({ px: x(i), text: series[i].label });
    }
  }

  return (
    <div className="w-full overflow-hidden" style={{ height }}>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-full" role="img" aria-label={ariaLabel}>
        {gridLines.map((g, i) => (
          <g key={i}>
            <line x1={PAD_L} y1={g.gy} x2={W - PAD_R} y2={g.gy} stroke="var(--border-subtle)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
            <text x={PAD_L - 8} y={g.gy + 3} textAnchor="end" fontSize={10} fill="var(--text-tertiary)" fontFamily="var(--font-mono)">
              {g.valueAtY}
            </text>
          </g>
        ))}
        {xLabels.map((l, i) => (
          <text key={i} x={l.px} y={H - 8} textAnchor="middle" fontSize={10} fill="var(--text-tertiary)" fontFamily="var(--font-mono)">
            {l.text}
          </text>
        ))}
        {areaPath && (
          <path
            d={areaPath}
            fill="var(--chart-blue)"
            fillOpacity={mounted ? 0.18 : 0}
            style={{ transition: 'fill-opacity 800ms ease-out', transitionDelay: '200ms' }}
          />
        )}
        {linePath && (
          <path
            d={linePath}
            fill="none"
            stroke="var(--chart-blue)"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
            pathLength={1}
            strokeDasharray={1}
            strokeDashoffset={mounted ? 0 : 1}
            style={{ transition: 'stroke-dashoffset 800ms ease-out' }}
          />
        )}
        {points.map((point, index) => (
          <circle key={index} cx={point.px} cy={point.py} r={3} fill="var(--chart-blue)" stroke="var(--bg-surface)" strokeWidth={2}>
            <title>{`${series[index].label}: ${series[index].value} leads`}</title>
          </circle>
        ))}
      </svg>
    </div>
  );
}
