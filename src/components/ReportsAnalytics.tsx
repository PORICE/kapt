import React, { useState } from 'react';
import { Download, Printer, Sparkles, TrendingUp, BarChart2 } from 'lucide-react';
import type { Campaign, EventItem, Lead, WorkspaceMember } from '../types/expolead';
import { exportLeadsToCsv } from '../lib/exportUtils';
import { DonutChart } from './ui/DonutChart';
import { LineChart, type LinePoint } from './ui/LineChart';

interface ReportsAnalyticsProps {
  events: EventItem[];
  activeEvent: EventItem | null;
  campaigns: Campaign[];
  leads: Lead[];
  members: WorkspaceMember[];
  onToast: (title: string, kind?: 'success' | 'error' | 'warning' | 'info') => void;
}

export function ReportsAnalytics({
  events,
  activeEvent,
  campaigns,
  leads,
  members,
  onToast,
}: ReportsAnalyticsProps) {
  const [compareMode, setCompareMode] = useState<'campaigns' | 'placements' | 'salespeople'>('campaigns');
  const [aiQuestion, setAiQuestion] = useState('');
  const [aiAnswer, setAiAnswer] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const eventCampaigns = activeEvent
    ? campaigns.filter((c) => c.eventId === activeEvent.id)
    : campaigns;
  const eventLeads = activeEvent
    ? leads.filter((l) => l.eventId === activeEvent.id)
    : leads;

  const totalScans = eventCampaigns.reduce((a, c) => a + c.scans, 0);
  const pageVisits = eventCampaigns.reduce((a, c) => a + c.uniqueScans, 0);
  const formStarts = eventCampaigns.reduce((a, c) => a + c.formStarts, 0);
  const formsCompleted = eventLeads.length;
  const contacted = eventLeads.filter((l) =>
    ['contacted', 'qualified', 'proposal_sent', 'won'].includes(l.stage)
  ).length;
  const qualified = eventLeads.filter((l) =>
    ['qualified', 'proposal_sent', 'won'].includes(l.stage)
  ).length;
  const proposalSent = eventLeads.filter((l) =>
    ['proposal_sent', 'won'].includes(l.stage)
  ).length;
  const dealsWon = eventLeads.filter((l) => l.stage === 'won').length;

  const funnelStages = [
    { label: 'QR Scans', count: totalScans },
    { label: 'Page Visits', count: pageVisits },
    { label: 'Form Starts', count: formStarts },
    { label: 'Forms Completed', count: formsCompleted },
    { label: 'Leads Contacted', count: contacted },
    { label: 'Leads Qualified', count: qualified },
    { label: 'Proposals Sent', count: proposalSent },
    { label: 'Deals Won', count: dealsWon },
  ];

  const maxFunnel = Math.max(1, totalScans);

  // Leads captured per day (last 14 days)
  const createdAtTime = (v: unknown): number | null => {
    if (!v) return null;
    if (v instanceof Date) return v.getTime();
    if (typeof v === 'number') return v;
    if (typeof v === 'string') {
      const t = Date.parse(v);
      return Number.isNaN(t) ? null : t;
    }
    if (typeof v === 'object') {
      const anyV = v as { toDate?: () => Date; seconds?: number };
      if (typeof anyV.toDate === 'function') {
        try { return anyV.toDate().getTime(); } catch { return null; }
      }
      if (typeof anyV.seconds === 'number') return anyV.seconds * 1000;
    }
    return null;
  };

  const days = 14;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const dayKey = (d: Date) => `${d.getMonth() + 1}/${d.getDate()}`;
  const leadsOverTime: LinePoint[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    leadsOverTime.push({ label: dayKey(d), value: 0 });
  }
  const dayIndex = new Map(leadsOverTime.map((s, i) => [s.label, i]));
  eventLeads.forEach((l) => {
    const t = createdAtTime(l.createdAt);
    if (t === null) return;
    const d = new Date(t);
    d.setHours(0, 0, 0, 0);
    const idx = dayIndex.get(dayKey(d));
    if (idx !== undefined) leadsOverTime[idx].value += 1;
  });

  // Interest breakdown
  const interestMap: Record<string, number> = {};
  eventLeads.forEach((l) =>
    l.interests.forEach((i) => {
      interestMap[i] = (interestMap[i] || 0) + 1;
    })
  );
  const interestRows = Object.entries(interestMap).sort((a, b) => b[1] - a[1]);

  // ROI metrics
  const boothCost = activeEvent?.boothCost || 4800;
  const pipelineValue = eventLeads.reduce((a, l) => a + (l.estimatedValue || 0), 0);
  const wonValue = eventLeads
    .filter((l) => l.stage === 'won')
    .reduce((a, l) => a + (l.estimatedValue || 0), 0);
  const costPerLead = formsCompleted > 0 ? Math.round(boothCost / formsCompleted) : boothCost;
  const roiPct = boothCost > 0 ? Math.round(((wonValue - boothCost) / boothCost) * 100) : 0;

  const handleAskAi = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setAiLoading(true);
    try {
      const res = await fetch('/api/ai/event-summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventName: activeEvent?.name || 'All Events',
          question: aiQuestion.trim() || undefined,
          metrics: {
            totalScans,
            pageVisits,
            formsCompleted,
            qualified,
            dealsWon,
            boothCost,
            pipelineValue,
            wonValue,
            campaigns: eventCampaigns.map((c) => ({
              name: c.name,
              placement: c.placement,
              scans: c.scans,
              leads: c.leadsCount,
            })),
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI analysis failed');
      setAiAnswer(data.answer);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to analyze report', 'error');
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="workspace-refined reports-refined space-y-6">
      <div className="workspace-page-heading flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-h1 font-bold text-slate-900 dark:text-white tracking-tight">
            Reports & event performance
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Understand conversion, campaign performance, and the return on your event.
          </p>
        </div>

        <div className="flex items-center gap-2.5 no-print">
          <button
            type="button"
            onClick={() => {
              exportLeadsToCsv(eventLeads, 'kapt-report.csv');
              onToast('Report exported as CSV', 'success');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-surface)] text-xs font-medium"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-[var(--brand)] text-[var(--brand-foreground)] text-xs font-medium hover:bg-[var(--brand-hover)]"
          >
            <Printer className="w-3.5 h-3.5" />
            Print / PDF Report
          </button>
        </div>
      </div>

      {/* ROI Summary Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--dark-surface)] p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Stand & Event Budget</p>
          <p className="font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white mt-1">
            ${boothCost.toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 mt-1">{events.length} total event(s)</p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--dark-surface)] p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Pipeline Generated</p>
          <p className="font-mono-tabular text-2xl font-semibold text-[var(--brand)] mt-1">
            ${pipelineValue.toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 mt-1">Across {formsCompleted} captured leads</p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--dark-surface)] p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Cost Per Captured Lead</p>
          <p className="font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white mt-1">
            ${costPerLead.toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 mt-1">Qualified rate: {formsCompleted > 0 ? Math.round((qualified / formsCompleted) * 100) : 0}%</p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--dark-surface)] p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Closed-Won ROI</p>
          <p className="font-mono-tabular text-2xl font-semibold text-emerald-600 dark:text-emerald-400 mt-1">
            {roiPct >= 0 ? `+${roiPct}%` : `${roiPct}%`}
          </p>
          <p className="text-xs text-slate-500 mt-1">${wonValue.toLocaleString()} closed revenue</p>
        </div>
      </section>

      {/* Leads captured over time */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--dark-surface)] p-6">
        <h2 className="font-display text-h2 font-semibold text-slate-900 dark:text-white">
          Leads Captured Over Time
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
          Daily captures over the last 14 days
        </p>
        <LineChart series={leadsOverTime} height={240} ariaLabel="Leads captured per day" />
      </section>

      {/* Funnel + Interest Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--dark-surface)] p-6">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="font-display text-h2 font-semibold text-slate-900 dark:text-white">
                8-Stage Lead Funnel
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                End-to-end progression from physical QR scan to closed commercial deal
              </p>
            </div>
            <BarChart2 className="w-5 h-5 text-slate-400" />
          </div>

          <div className="space-y-3.5">
            {funnelStages.map((stage, idx) => {
              const widthPct = Math.max(4, Math.round((stage.count / maxFunnel) * 100));
              const prevCount = idx > 0 ? funnelStages[idx - 1].count : stage.count;
              const stepConv = prevCount > 0 ? Math.round((stage.count / prevCount) * 100) : 0;

              return (
                <div key={stage.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800 dark:text-slate-200">{stage.label}</span>
                    <span className="font-mono-tabular text-slate-600 dark:text-slate-400">
                      <strong className="text-slate-900 dark:text-white">{stage.count}</strong>
                      {idx > 0 ? ` (${stepConv}% of prev)` : ''}
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded bg-[var(--brand)] bar-in"
                      style={{ width: `${widthPct}%`, opacity: 1 - idx * 0.08 }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--dark-surface)] p-6 space-y-6">
          <div>
            <h2 className="font-display text-h2 font-semibold text-slate-900 dark:text-white">
              Interest Breakdown
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Primary reasons visitors scanned at your stand
            </p>
          </div>

          <div className="flex items-center gap-5">
            <DonutChart segments={interestRows.map(([label, value]) => ({ label, value }))} />
            <div className="space-y-3 flex-1 min-w-0">
            {interestRows.map(([label, count]) => {
              const pct = formsCompleted > 0 ? Math.round((count / formsCompleted) * 100) : 0;
              return (
                <div key={label} className="flex items-center justify-between text-sm">
                  <span className="text-slate-800 dark:text-slate-200 truncate pr-4">{label}</span>
                  <span className="font-mono-tabular text-xs font-medium text-slate-600 dark:text-slate-400 shrink-0">
                    {count} ({pct}%)
                  </span>
                </div>
              );
            })}
            </div>
          </div>

          <div className="pt-5 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white mb-2">
              <Sparkles className="w-4 h-4 text-violet-600" />
              <span>AI Exhibition Analyst</span>
            </div>
            <form onSubmit={handleAskAi} className="space-y-2.5">
              <input
                type="text"
                value={aiQuestion}
                onChange={(e) => setAiQuestion(e.target.value)}
                placeholder="Ask e.g. Which placement converts best?"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[var(--dark-page)] text-xs"
              />
              <button
                type="submit"
                disabled={aiLoading}
                className="w-full py-2 rounded-lg bg-[var(--dark-page)] dark:bg-[var(--brand)] text-[var(--brand-foreground)] text-xs font-medium hover:opacity-90 disabled:opacity-60"
              >
                {aiLoading ? 'Analyzing Exhibition Metrics...' : 'Generate Executive Summary'}
              </button>
            </form>
            {aiAnswer && (
              <div className="mt-3 p-3.5 rounded-lg bg-slate-50 dark:bg-[var(--dark-page)] border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                {aiAnswer}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Comparison Matrix */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--dark-surface)] p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="font-display text-h2 font-semibold text-slate-900 dark:text-white">
              Performance Comparison
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Benchmark campaigns, physical placements, and sales representative velocity
            </p>
          </div>
          <div className="inline-flex p-1 rounded-lg bg-slate-100 dark:bg-[var(--dark-page)] self-start">
            {(['campaigns', 'placements', 'salespeople'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setCompareMode(tab)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize transition-colors ${
                  compareMode === tab
                    ? 'bg-[var(--brand-soft)] text-[var(--brand)] dark:bg-[var(--dark-surface)] dark:text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        {compareMode === 'campaigns' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                  <th className="py-2.5 pr-4">Campaign</th>
                  <th className="py-2.5 pr-4">Placement</th>
                  <th className="py-2.5 pr-4 text-right">Scans</th>
                  <th className="py-2.5 pr-4 text-right">Form Starts</th>
                  <th className="py-2.5 pr-4 text-right">Leads</th>
                  <th className="py-2.5 text-right">Conversion</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {eventCampaigns.map((c) => (
                  <tr key={c.id}>
                    <td className="py-3 pr-4 font-medium text-slate-900 dark:text-white">{c.name}</td>
                    <td className="py-3 pr-4 text-xs text-slate-600 dark:text-slate-400">{c.placement}</td>
                    <td className="py-3 pr-4 text-right font-mono-tabular">{c.scans}</td>
                    <td className="py-3 pr-4 text-right font-mono-tabular">{c.formStarts}</td>
                    <td className="py-3 pr-4 text-right font-mono-tabular">{c.leadsCount}</td>
                    <td className="py-3 text-right font-mono-tabular text-[var(--brand)] font-semibold">
                      {c.uniqueScans > 0 ? Math.round((c.leadsCount / c.uniqueScans) * 100) : 0}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {compareMode === 'placements' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {eventCampaigns.map((c) => (
              <div key={c.id} className="p-4 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-medium text-[var(--brand)]">{c.placement}</span>
                  <TrendingUp className="w-3.5 h-3.5 text-slate-400" />
                </div>
                <p className="font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white">
                  {c.leadsCount} leads
                </p>
                <p className="text-xs text-slate-500 mt-1">From {c.scans} physical scans</p>
              </div>
            ))}
          </div>
        )}

        {compareMode === 'salespeople' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                  <th className="py-2.5 pr-4">Team Member</th>
                  <th className="py-2.5 pr-4">Role</th>
                  <th className="py-2.5 pr-4 text-right">Assigned Leads</th>
                  <th className="py-2.5 pr-4 text-right">Qualified / Won</th>
                  <th className="py-2.5 text-right">Pipeline Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {members.map((m) => {
                  const mLeads = eventLeads.filter((l) => l.assignedTo === m.id);
                  const mQual = mLeads.filter((l) =>
                    ['qualified', 'proposal_sent', 'won'].includes(l.stage)
                  ).length;
                  const mVal = mLeads.reduce((a, l) => a + (l.estimatedValue || 0), 0);
                  return (
                    <tr key={m.id}>
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-2.5">
                          {m.avatarUrl ? (
                            <img
                              src={m.avatarUrl}
                              alt={m.name}
                              className="w-7 h-7 rounded-full object-cover"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <div className="w-7 h-7 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center text-xs font-semibold">
                              {m.name.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <span className="font-medium text-slate-900 dark:text-white">{m.name}</span>
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-xs capitalize text-slate-600 dark:text-slate-400">
                        {m.role.replace('_', ' ')}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono-tabular">{mLeads.length}</td>
                      <td className="py-3 pr-4 text-right font-mono-tabular">{mQual}</td>
                      <td className="py-3 text-right font-mono-tabular font-semibold">
                        ${mVal.toLocaleString()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
