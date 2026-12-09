import type { ReactNode } from 'react';
import { CountUp } from './CountUp';

/** Shared composition for the workspace; visitor branding remains independent. */
export function WorkspaceHeading({ title, description, children }: { title: string; description: string; children?: ReactNode }) {
  return <header className="workspace-heading">
    <div><p className="reference-eyebrow">Your workspace</p><h1>{title}</h1><p className="workspace-heading-description">{description}</p></div>
    {children && <div className="workspace-heading-actions">{children}</div>}
  </header>;
}

export function WorkspaceMetric({ label, value, detail, tone = 'lavender' }: { label: string; value: number | string; detail: string; tone?: 'lavender' | 'ice' | 'pink' | 'sand' }) {
  return <div className={`workspace-metric reference-${tone}`}>
    <p className="workspace-metric-label">{label}</p>
    <div className="workspace-metric-value">{typeof value === 'number' ? <CountUp value={value} /> : value}</div>
    <p className="workspace-metric-detail">{detail}</p>
  </div>;
}
