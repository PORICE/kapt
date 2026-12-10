import type { CSSProperties, ReactNode } from 'react';
import { formatNumber } from '../../lib/motion';
import { CountUp } from './CountUp';

/** Shared composition for the workspace; visitor branding remains independent. */
export function WorkspaceHeading({ title, description, children }: { title: string; description?: string; children?: ReactNode }) {
  return <header className="workspace-heading">
    <div><p className="reference-eyebrow">Your workspace</p><h1>{title}</h1>{description && <p className="workspace-heading-description">{description}</p>}</div>
    {children && <div className="workspace-heading-actions">{children}</div>}
  </header>;
}

export function WorkspaceMetric({
  label,
  value,
  numericValue,
  format,
  delay = 0,
  detail,
  tone = 'lavender',
}: {
  label: string;
  value?: number | string;
  numericValue?: number;
  format?: (n: number) => string;
  delay?: number;
  detail: string;
  tone?: 'lavender' | 'ice' | 'pink' | 'sand';
}) {
  const countTarget = typeof numericValue === 'number' ? numericValue : typeof value === 'number' ? value : null;
  const formattedValue = countTarget === null ? String(value ?? '') : (format ?? formatNumber)(Math.round(countTarget));
  const metricStyle = { '--metric-characters': Math.max(1, formattedValue.length) } as CSSProperties;

  return (
    <div className={`workspace-metric reference-${tone}`}>
      <p className="workspace-metric-label">{label}</p>
      <div className="workspace-metric-value" style={metricStyle}>
        {countTarget !== null ? (
          <CountUp value={countTarget} format={format} delay={delay} />
        ) : (
          value
        )}
      </div>
      <p className="workspace-metric-detail">{detail}</p>
    </div>
  );
}
