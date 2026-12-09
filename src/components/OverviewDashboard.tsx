import React, { useState } from 'react';
import {
  ArrowRight,
  Calendar,
  MapPin,
  Plus,
  Copy,
  AlertCircle,
  CheckCircle2,
  UserPlus,
  RefreshCw,
  TrendingUp,
} from './ui/icons';
import type {
  AppSection,
  Campaign,
  EventItem,
  Lead,
  Workspace,
  WorkspaceMember,
} from '../types/expolead';
import { Modal, Select, StatusLabel } from './ui/Primitives';
import { CountUp } from './ui/CountUp';

interface OverviewDashboardProps {
  workspace: Workspace;
  events: EventItem[];
  activeEvent: EventItem | null;
  onSelectEvent: (eventId: string) => void;
  campaigns: Campaign[];
  leads: Lead[];
  members: WorkspaceMember[];
  onNavigate: (section: AppSection) => void;
  onOpenCaptureModal: () => void;
  onCreateEvent: (data: {
    name: string;
    venue: string;
    country: string;
    startDate: string;
    endDate: string;
    boothNumber: string;
    leadGoal: number;
    boothCost: number;
    duplicateFromEventId?: string;
  }) => Promise<void>;
  onRetryDelivery: (lead: Lead) => Promise<void>;
  onQuickAssign: (lead: Lead, member: WorkspaceMember) => Promise<void>;
  onToggleChecklistItem: (key: string) => Promise<void>;
  onOpenLead: (lead: Lead) => void;
}

const CHECKLIST_ITEMS = [
  { key: 'complete_profile', label: 'Complete company profile', section: 'settings' as AppSection },
  { key: 'create_event', label: 'Create first event', section: 'campaigns' as AppSection },
  { key: 'customize_page', label: 'Customize visitor page', section: 'designer' as AppSection },
  { key: 'connect_whatsapp', label: 'Connect WhatsApp Business', section: 'automations' as AppSection },
  { key: 'invite_team', label: 'Invite stand team members', section: 'settings' as AppSection },
  { key: 'download_qr', label: 'Download first print QR code', section: 'campaigns' as AppSection },
  { key: 'submit_test_lead', label: 'Submit a test visitor lead', section: 'leads' as AppSection },
  { key: 'publish_campaign', label: 'Publish live QR campaign', section: 'designer' as AppSection },
];

export function OverviewDashboard({
  workspace,
  events,
  activeEvent,
  onSelectEvent,
  campaigns,
  leads,
  members,
  onNavigate,
  onOpenCaptureModal,
  onCreateEvent,
  onRetryDelivery,
  onQuickAssign,
  onToggleChecklistItem,
  onOpenLead,
}: OverviewDashboardProps) {
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [duplicateFromId, setDuplicateFromId] = useState<string>('');
  const [newEvt, setNewEvt] = useState({
    name: '',
    venue: '',
    country: 'Kenya',
    startDate: '2026-12-15',
    endDate: '2026-12-18',
    boothNumber: 'Hall B · Stand A-04',
    leadGoal: 100,
    boothCost: 3500,
  });

  const eventCampaigns = activeEvent
    ? campaigns.filter((c) => c.eventId === activeEvent.id)
    : campaigns;
  const eventLeads = activeEvent
    ? leads.filter((l) => l.eventId === activeEvent.id)
    : leads;

  const totalScans = eventCampaigns.reduce((acc, c) => acc + (c.scans || 0), 0);
  const uniqueVisitors = eventCampaigns.reduce((acc, c) => acc + (c.uniqueScans || 0), 0);
  const campaignAverage = uniqueVisitors > 0 ? eventCampaigns.reduce((sum, campaign) => sum + campaign.leadsCount, 0) / uniqueVisitors : 0;
  const leadsCaptured = eventLeads.length;
  const conversionRate = uniqueVisitors > 0 ? Math.round((leadsCaptured / uniqueVisitors) * 100) : 0;
  const qualifiedLeads = eventLeads.filter((l) =>
    ['qualified', 'proposal_sent', 'won'].includes(l.stage)
  ).length;
  const deliveredOk = eventLeads.filter((l) =>
    ['sent', 'delivered', 'read', 'fallback_sent'].includes(l.deliveryStatus)
  ).length;
  const waRate = leadsCaptured > 0 ? Math.round((deliveredOk / leadsCaptured) * 100) : 100;
  const awaitingFollowup = eventLeads.filter((l) => ['new', 'assigned'].includes(l.stage)).length;

  const unassignedLeads = eventLeads.filter((l) => !l.assignedTo);
  const failedDeliveries = eventLeads.filter((l) => l.deliveryStatus === 'failed');
  const pendingInvites = members.filter((m) => m.status === 'invited');

  const bestCampaign = [...eventCampaigns].sort((a, b) => b.leadsCount - a.leadsCount)[0];
  const underperforming = eventCampaigns.filter((c) => c.scans > 40 && c.leadsCount < 25);

  const resourceCounts: Record<string, number> = {};
  eventLeads.forEach((l) => {
    l.requestedResources.forEach((r) => {
      resourceCounts[r] = (resourceCounts[r] || 0) + 1;
    });
  });
  const topResource = Object.entries(resourceCounts).sort((a, b) => b[1] - a[1])[0];

  const firstAssignableMember = members.find((m) => m.status === 'active') || members[0];

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEvt.name.trim()) return;
    await onCreateEvent({
      ...newEvt,
      duplicateFromEventId: duplicateFromId || undefined,
    });
    setEventModalOpen(false);
    setDuplicateFromId('');
    setNewEvt({
      name: '',
      venue: '',
      country: 'Kenya',
      startDate: '2026-12-15',
      endDate: '2026-12-18',
      boothNumber: 'Hall B · Stand A-04',
      leadGoal: 100,
      boothCost: 3500,
    });
  };

  const completedChecklistCount = workspace.checklistCompleted?.length || 0;
  const remainingChecklistItems = CHECKLIST_ITEMS.filter(
    (item) => !workspace.checklistCompleted?.includes(item.key)
  );

  return (
    <div className="overview-refined space-y-6">
      {/* Event Status Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--dark-panel)] p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col 2xl:flex-row 2xl:items-center justify-between gap-5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400 mb-2">
              <StatusLabel
                tone={activeEvent?.status === 'live' ? 'success' : 'info'}
                label={activeEvent?.status === 'live' ? 'Live Exhibition' : activeEvent?.status || 'Event'}
              />
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5" />
                {activeEvent?.boothNumber || 'Stand unassigned'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-mono-tabular">
                <Calendar className="w-3.5 h-3.5" />
                {activeEvent?.startDate} – {activeEvent?.endDate}
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white tracking-tight">
              {activeEvent?.name || workspace.name}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">{activeEvent?.venue} · {activeEvent?.country}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Select
              ariaLabel="Switch active event"
              value={activeEvent?.id || ''}
              onChange={(val) => onSelectEvent(val)}
              options={events.map((evt) => ({ value: evt.id, label: evt.name }))}
              className="min-w-[210px]"
            />

            <button
              type="button"
              onClick={() => {
                setDuplicateFromId(activeEvent?.id || '');
                setNewEvt((prev) => ({
                  ...prev,
                  name: activeEvent ? `${activeEvent.name} (Copy)` : '',
                }));
                setEventModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Copy className="w-4 h-4" />
              Duplicate Event
            </button>

            <button
              type="button"
              onClick={onOpenCaptureModal}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[var(--brand)] text-[var(--brand-foreground)] text-sm font-medium hover:bg-[var(--brand-hover)] whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Capture Lead
            </button>
          </div>
        </div>
        <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center gap-4">
          <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-[var(--brand)] bar-in"
              style={{ width: `${Math.min(100, (leadsCaptured / (activeEvent?.leadGoal || 100)) * 100)}%` }}
            />
          </div>
          <span className="text-xs font-semibold font-mono-tabular text-slate-600 dark:text-slate-300 shrink-0">
            {leadsCaptured} / {activeEvent?.leadGoal || 100} lead goal
          </span>
        </div>
      </section>

      {/* Four essential event signals */}
      <section aria-label="Exhibition metrics">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: 'QR scans', value: totalScans, sub: `${uniqueVisitors} unique visitors`, tone: 'text-[var(--text-primary)]' },
            { label: 'Leads captured', value: leadsCaptured, sub: `${qualifiedLeads} qualified`, tone: 'text-[var(--text-primary)]' },
            { label: 'Conversion', value: conversionRate, sub: 'Visitors who became leads', tone: 'text-[var(--text-primary)]' },
            { label: 'Needs follow-up', value: awaitingFollowup, sub: 'New or unassigned', tone: 'text-[var(--text-primary)]' },
          ].map((metric) => (
            <div
              key={metric.label}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--dark-panel)] px-4 py-4 shadow-sm"
            >
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">{metric.label}</p>
              <CountUp
                className={`block font-mono-tabular text-[36px] leading-[44px] font-medium tracking-[-0.04em] tabular-nums mt-2 ${metric.tone}`}
                value={metric.value}
                format={metric.label === 'Conversion' ? (n: number) => `${n}%` : (n: number) => n.toLocaleString()}
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">{metric.sub}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="analytics-panel grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_260px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--dark-panel)] overflow-hidden">
        <div className="p-6 sm:p-7 min-w-0">
          <div className="flex items-center justify-between gap-4 mb-7">
            <div>
              <h2 className="text-base font-semibold tracking-tight">Campaign performance</h2>
              <p className="text-xs text-[var(--text-tertiary)] mt-1">Unique visitors · colour shows conversion against the event average</p>
            </div>
            <button type="button" onClick={() => onNavigate('reports')} className="text-xs text-[var(--text-secondary)] inline-flex items-center gap-2 shrink-0">View reports <ArrowRight className="w-3.5 h-3.5" /></button>
          </div>
          <div className="h-52 flex items-end gap-3 sm:gap-6 border-b border-[var(--border-default)] pt-5" role="img" aria-label={eventCampaigns.map(c => `${c.name}: ${c.uniqueScans} unique visitors`).join(', ')}>
            {eventCampaigns.length ? eventCampaigns.map((campaign) => {
              const rate = campaign.uniqueScans > 0 ? campaign.leadsCount / campaign.uniqueScans : 0;
              const performance = !campaign.uniqueScans ? 'neutral' : rate >= campaignAverage ? 'good' : rate >= campaignAverage * 0.8 ? 'watch' : 'low';
              const description = !campaign.uniqueScans ? 'No visits yet' : performance === 'good' ? 'At or above average' : performance === 'watch' ? 'Near average' : 'Below average';
              return (
              <div key={campaign.id} className="flex-1 h-full flex flex-col justify-end items-center gap-2 min-w-0">
                <span className="text-xs font-medium tabular-nums">{campaign.uniqueScans.toLocaleString()}</span>
                <div className={`w-full rounded-t-lg performance-bar performance-${performance}`} title={`${campaign.name}: ${Math.round(rate * 100)}% conversion · ${description}`} style={{ height: `${Math.max(3, campaign.uniqueScans / Math.max(1, ...eventCampaigns.map(c => c.uniqueScans)) * 65)}%` }} />
                <span className="text-[10px] text-[var(--text-secondary)]">{Math.round(rate * 100)}% · {description}</span>
              </div>
            );}) : <p className="text-sm text-[var(--text-tertiary)] pb-6">Create a campaign to see visitor activity here.</p>}
          </div>
          <div className="flex gap-3 sm:gap-6 mt-3">{eventCampaigns.map(c => <span key={c.id} className="flex-1 min-w-0 truncate text-[11px] text-[var(--text-tertiary)] text-center" title={c.name}>{c.placement || c.name}</span>)}</div>
          <p className="mt-5 text-[10px] text-[var(--text-tertiary)]">Event average: {Math.round(campaignAverage * 100)}% conversion · Green: at/above average · Amber: within 20% below · Red: more than 20% below</p>
        </div>
        <div className="p-6 sm:p-7 bg-[var(--bg-subtle)] border-t lg:border-t-0 lg:border-l border-[var(--border-default)]">
          <p className="text-sm font-medium text-[var(--text-secondary)]">Qualified pipeline</p>
          <p className="text-[44px] leading-tight font-medium tracking-[-0.05em] tabular-nums mt-4">{qualifiedLeads.toLocaleString()}</p>
          <p className="text-xs text-[var(--text-tertiary)] mt-2">Sales-ready conversations</p>
          <div className="mt-7 space-y-4">
            {[{label:'Qualified', count:eventLeads.filter(l=>l.stage==='qualified').length}, {label:'Proposal sent',count:eventLeads.filter(l=>l.stage==='proposal_sent').length}, {label:'Won',count:eventLeads.filter(l=>l.stage==='won').length}].map(item => (
              <div key={item.label}><div className="flex justify-between text-xs mb-2"><span className="text-[var(--text-secondary)]">{item.label}</span><span className="tabular-nums">{item.count}</span></div><div className="h-1.5 rounded-full bg-[var(--bg-muted)] overflow-hidden"><div className="h-full rounded-full bg-[var(--text-primary)]" style={{width:`${qualifiedLeads ? item.count / qualifiedLeads * 100 : 0}%`}} /></div></div>
            ))}
          </div>
        </div>
      </section>

      {/* Action Centre & Campaign Performance Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Action Centre */}
        <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--dark-panel)] p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                Action Centre
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Only items that need a decision now</p>
            </div>
            <span className="font-mono-tabular text-xs font-medium text-slate-600 dark:text-slate-300">
              {unassignedLeads.length + failedDeliveries.length + pendingInvites.length} open
            </span>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {failedDeliveries.slice(0, 2).map((lead) => (
              <div key={lead.id} className="py-3.5 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      WhatsApp delivery failed · {lead.fullName}
                    </p>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    {lead.deliveryError || 'Send resource pack via email fallback'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onRetryDelivery(lead)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Send Email Fallback
                </button>
              </div>
            ))}

            {unassignedLeads.slice(0, 2).map((lead) => (
              <div key={lead.id} className="py-3.5 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <UserPlus className="w-4 h-4 text-amber-600 shrink-0" />
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      Unassigned {lead.scoreCategory} lead · {lead.fullName}
                    </p>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    {lead.company || 'Visitor'} · {lead.interests.join(', ')}
                  </p>
                </div>
                {firstAssignableMember && (
                  <button
                    type="button"
                    onClick={() => onQuickAssign(lead, firstAssignableMember)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--brand)] text-[var(--brand-foreground)] text-xs font-medium hover:bg-[var(--brand-hover)] whitespace-nowrap shrink-0"
                  >
                    Assign to {firstAssignableMember.name.split(' ')[0]}
                  </button>
                )}
              </div>
            ))}

            {pendingInvites.slice(0, 1).map((m) => (
              <div key={m.id} className="py-3.5 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                    Invitation awaiting acceptance · {m.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    {m.email} · {m.role.replace('_', ' ')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('settings')}
                  className="text-xs font-medium text-[var(--brand)] hover:underline whitespace-nowrap shrink-0"
                >
                  Manage Team
                </button>
              </div>
            ))}

            {failedDeliveries.length === 0 &&
              unassignedLeads.length === 0 &&
              pendingInvites.length === 0 && (
                <div className="py-6 text-center">
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 mx-auto mb-2" />
                  <p className="text-sm font-medium text-slate-900 dark:text-white">
                    All operational follow-ups are clear
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Every captured lead is assigned and resource deliveries are healthy.
                  </p>
                </div>
              )}
          </div>
          {unassignedLeads.length + failedDeliveries.length + pendingInvites.length > 5 && (
            <button type="button" onClick={() => onNavigate('leads')} className="mt-3 text-xs font-semibold text-[var(--brand)] hover:underline">
              View remaining actions
            </button>
          )}
        </section>

        {/* Campaign Performance */}
        <section className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--dark-panel)] p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                Event Pulse
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                The event signals worth checking
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('campaigns')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--brand)] hover:underline"
            >
              Campaigns
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            {[
              { label: 'Best QR', value: bestCampaign?.name || 'No campaign data', meta: bestCampaign ? `${bestCampaign.leadsCount} leads` : '—' },
              { label: 'Top resource', value: topResource?.[0] || 'No requests yet', meta: topResource ? `${topResource[1]} requests` : '—' },
              { label: 'Delivery health', value: `${waRate}%`, meta: 'Successful sends' },
              { label: 'Qualified', value: qualifiedLeads.toString(), meta: 'Sales-ready leads' },
            ].map((item) => (
              <div key={item.label} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[var(--dark-page)]/50 p-3 min-w-0">
                <span className="text-slate-500 dark:text-slate-400">{item.label}</span>
                <p className="font-semibold text-slate-900 dark:text-white mt-1 truncate">{item.value}</p>
                <p className="text-[10px] text-slate-500 mt-0.5 truncate">{item.meta}</p>
              </div>
            ))}
            {underperforming.length > 0 && (
              <div className="col-span-2 flex items-start gap-2 rounded-lg bg-amber-50 dark:bg-amber-950/20 p-3 text-amber-700 dark:text-amber-400">
                <TrendingUp className="w-3.5 h-3.5 shrink-0" />
                <span>{underperforming[0].name} has high scans but low conversion.</span>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Recent Leads + Onboarding Checklist */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--dark-panel)] p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                Recent Leads
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">The latest people to enter your pipeline</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('leads')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--brand)] hover:underline"
            >
              View All Leads
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-4">Visitor</th>
                  <th className="py-2.5 pr-4">Interest</th>
                  <th className="py-2.5 pr-4">Campaign</th>
                  <th className="py-2.5 pr-4">Stage</th>
                  <th className="py-2.5 text-right">Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {eventLeads.slice(0, 4).map((lead) => (
                  <tr
                    key={lead.id}
                    onClick={() => onOpenLead(lead)}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                  >
                    <td className="py-3 pr-4">
                      <p className="font-medium text-slate-900 dark:text-white">{lead.fullName}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {lead.company} · {lead.position}
                      </p>
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-700 dark:text-slate-300">
                      {lead.interests[0] || 'General inquiry'}
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-600 dark:text-slate-400">
                      {lead.campaignName}
                    </td>
                    <td className="py-3 pr-4">
                      <StatusLabel
                        tone={
                          lead.deliveryStatus === 'failed'
                            ? 'error'
                            : lead.stage === 'won'
                            ? 'success'
                            : lead.stage === 'qualified' || lead.stage === 'proposal_sent'
                            ? 'info'
                            : 'neutral'
                        }
                        label={`${lead.stage.replace('_', ' ')} · ${lead.deliveryStatus.replace('_', ' ')}`}
                      />
                    </td>
                    <td className="py-3 text-right font-mono-tabular font-semibold text-slate-900 dark:text-white">
                      {lead.score}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Card List */}
          <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
            {eventLeads.slice(0, 4).map((lead) => (
              <button
                key={lead.id}
                type="button"
                onClick={() => onOpenLead(lead)}
                className="w-full py-3.5 text-left flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                    {lead.fullName}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {lead.company} · {lead.interests[0] || 'Inquiry'}
                  </p>
                </div>
                <span className="font-mono-tabular text-sm font-semibold text-[var(--brand)] shrink-0">
                  {lead.score}
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* Guided Onboarding Checklist */}
        <section className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--dark-panel)] p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Next Steps
            </h2>
            <span className="font-mono-tabular text-xs font-semibold text-[var(--brand)]">
              {completedChecklistCount}/{CHECKLIST_ITEMS.length}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 mb-4 overflow-hidden">
            <div
              className="h-full bg-[var(--brand)] transition-all bar-in"
              style={{ width: `${(completedChecklistCount / CHECKLIST_ITEMS.length) * 100}%` }}
            />
          </div>
          <div className="space-y-2.5">
            {remainingChecklistItems.slice(0, 3).map((item) => {
              const done = false;
              return (
                <div key={item.key} className="flex items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => onToggleChecklistItem(item.key)}
                    className="flex items-center gap-2.5 text-left min-w-0 group"
                  >
                    <span
                      className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                        done
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'border-slate-300 dark:border-slate-600'
                      }`}
                    >
                      {done && <CheckCircle2 className="w-3 h-3" />}
                    </span>
                    <span
                      className={`truncate ${
                        done
                          ? 'line-through text-slate-400 dark:text-slate-500'
                          : 'text-slate-700 dark:text-slate-200 group-hover:text-[var(--brand)]'
                      }`}
                    >
                      {item.label}
                    </span>
                  </button>
                  {!done && (
                    <button
                      type="button"
                      onClick={() => onNavigate(item.section)}
                      className="text-[var(--brand)] hover:underline shrink-0"
                    >
                      Open
                    </button>
                  )}
                </div>
              );
            })}
            {remainingChecklistItems.length === 0 && (
              <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/20 p-3 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                Setup complete. Your workspace is ready.
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Create / Duplicate Event Modal */}
      <Modal
        open={eventModalOpen}
        onClose={() => setEventModalOpen(false)}
        title={duplicateFromId ? 'Duplicate Exhibition Event' : 'Create Exhibition Event'}
        subtitle="Clones visitor page design, form fields, resources, and QR campaign structure."
      >
        <form onSubmit={handleSaveEvent} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Event name</label>
            <input
              type="text"
              required
              value={newEvt.name}
              onChange={(e) => setNewEvt({ ...newEvt, name: e.target.value })}
              placeholder="e.g. East Africa Industrial Expo 2027"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1">Venue</label>
              <input
                type="text"
                value={newEvt.venue}
                onChange={(e) => setNewEvt({ ...newEvt, venue: e.target.value })}
                placeholder="Convention Centre"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Booth number</label>
              <input
                type="text"
                value={newEvt.boothNumber}
                onChange={(e) => setNewEvt({ ...newEvt, boothNumber: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1">From date (Start)</label>
              <input
                type="date"
                required
                value={newEvt.startDate}
                onChange={(e) => {
                  const nextStart = e.target.value;
                  setNewEvt((prev) => ({
                    ...prev,
                    startDate: nextStart,
                    endDate: prev.endDate && prev.endDate < nextStart ? nextStart : prev.endDate,
                  }));
                }}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">To date (End)</label>
              <input
                type="date"
                required
                min={newEvt.startDate}
                value={newEvt.endDate}
                onChange={(e) => setNewEvt({ ...newEvt, endDate: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm font-mono-tabular"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1">Lead goal</label>
              <input
                type="number"
                min={1}
                value={newEvt.leadGoal}
                onChange={(e) => setNewEvt({ ...newEvt, leadGoal: Number(e.target.value) || 50 })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Booth budget (USD)</label>
              <input
                type="number"
                min={0}
                value={newEvt.boothCost}
                onChange={(e) => setNewEvt({ ...newEvt, boothCost: Number(e.target.value) || 0 })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <button
              type="button"
              onClick={() => setEventModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[var(--brand)] text-[var(--brand-foreground)] text-sm font-medium hover:bg-[var(--brand-hover)]"
            >
              {duplicateFromId ? 'Duplicate Event' : 'Create Event'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
