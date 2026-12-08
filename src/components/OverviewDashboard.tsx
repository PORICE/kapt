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
  QrCode,
  TrendingUp,
} from 'lucide-react';
import type {
  AppSection,
  Campaign,
  EventItem,
  Lead,
  Workspace,
  WorkspaceMember,
} from '../types/expolead';
import { Modal, Select, StatusLabel } from './ui/Primitives';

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
  const leadsCaptured = eventLeads.length;
  const conversionRate = uniqueVisitors > 0 ? Math.round((leadsCaptured / uniqueVisitors) * 100) : 0;
  const qualifiedLeads = eventLeads.filter((l) =>
    ['qualified', 'proposal_sent', 'won'].includes(l.stage)
  ).length;
  const resourcesDelivered = eventLeads.reduce(
    (acc, l) => acc + (l.deliveryStatus !== 'failed' ? l.requestedResources.length : 0),
    0
  );
  const deliveredOk = eventLeads.filter((l) =>
    ['sent', 'delivered', 'read', 'fallback_sent'].includes(l.deliveryStatus)
  ).length;
  const waRate = leadsCaptured > 0 ? Math.round((deliveredOk / leadsCaptured) * 100) : 100;
  const awaitingFollowup = eventLeads.filter((l) => ['new', 'assigned'].includes(l.stage)).length;
  const activeCampaignCount = eventCampaigns.filter((c) => c.status === 'active').length;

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

  return (
    <div className="space-y-8">
      {/* Event Status Banner */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E32] p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div>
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
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
              {activeEvent?.venue} · {activeEvent?.country} · Goal:{' '}
              <span className="font-mono-tabular font-semibold text-slate-900 dark:text-white">
                {leadsCaptured} / {activeEvent?.leadGoal || 100}
              </span>{' '}
              leads captured
            </p>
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
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1324] text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Copy className="w-4 h-4" />
              Duplicate Event
            </button>

            <button
              type="button"
              onClick={onOpenCaptureModal}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#2563EB] text-white text-sm font-medium hover:bg-[#1D4ED8] whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Capture Lead
            </button>
          </div>
        </div>
      </section>

      {/* 10 Core Metrics answering: Scans, Leads, Requested, Follow-up */}
      <section aria-label="Exhibition metrics">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {[
            { label: 'Total QR Scans', value: totalScans.toLocaleString(), sub: 'Across active placements' },
            { label: 'Unique Visitors', value: uniqueVisitors.toLocaleString(), sub: 'Deduplicated devices' },
            { label: 'Leads Captured', value: leadsCaptured.toLocaleString(), sub: 'With verified consent' },
            { label: 'Conversion Rate', value: `${conversionRate}%`, sub: 'Visitors to leads' },
            { label: 'Qualified Leads', value: qualifiedLeads.toLocaleString(), sub: 'Qualified, Proposal, Won' },
            { label: 'Resources Delivered', value: resourcesDelivered.toLocaleString(), sub: 'Catalogues & price guides' },
            { label: 'Delivery Success', value: `${waRate}%`, sub: 'WhatsApp & email packs' },
            { label: 'Avg Response Time', value: '18m', sub: 'First sales touch' },
            { label: 'Awaiting Follow-Up', value: awaitingFollowup.toLocaleString(), sub: 'New or assigned stage' },
            { label: 'Active Campaigns', value: activeCampaignCount.toLocaleString(), sub: 'Live QR touchpoints' },
          ].map((metric) => (
            <div
              key={metric.label}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E32] p-4"
            >
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{metric.label}</p>
              <p className="font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white mt-1">
                {metric.value}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 truncate">{metric.sub}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Action Centre & Campaign Performance Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Action Centre */}
        <section className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E32] p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                Action Centre
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Immediate tasks requiring stand or manager intervention
              </p>
            </div>
            <span className="font-mono-tabular text-xs font-medium text-slate-600 dark:text-slate-300">
              {unassignedLeads.length + failedDeliveries.length + pendingInvites.length} open
            </span>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {failedDeliveries.map((lead) => (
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

            {unassignedLeads.map((lead) => (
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
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2563EB] text-white text-xs font-medium hover:bg-[#1D4ED8] whitespace-nowrap shrink-0"
                  >
                    Assign to {firstAssignableMember.name.split(' ')[0]}
                  </button>
                )}
              </div>
            ))}

            {pendingInvites.map((m) => (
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
                  className="text-xs font-medium text-[#2563EB] hover:underline whitespace-nowrap shrink-0"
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
        </section>

        {/* Campaign Performance */}
        <section className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E32] p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                Campaign Performance
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Scans and lead conversion by QR placement
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('campaigns')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline"
            >
              Manage QR Campaigns
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-4">
            {eventCampaigns.map((camp) => {
              const rate = camp.uniqueScans > 0 ? Math.round((camp.leadsCount / camp.uniqueScans) * 100) : 0;
              return (
                <div key={camp.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2 min-w-0">
                      <QrCode className="w-4 h-4 text-slate-400 shrink-0" />
                      <span className="font-medium text-slate-900 dark:text-white truncate">
                        {camp.name}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 hidden sm:inline">
                        · {camp.placement}
                      </span>
                    </div>
                    <span className="font-mono-tabular text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {camp.scans} scans · {camp.leadsCount} leads ({rate}%)
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#2563EB]"
                      style={{ width: `${Math.min(100, Math.max(8, rate * 2))}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <span className="text-slate-500 dark:text-slate-400">Best-performing QR</span>
              <p className="font-medium text-slate-900 dark:text-white mt-0.5 truncate">
                {bestCampaign ? `${bestCampaign.name} (${bestCampaign.leadsCount} leads)` : '—'}
              </p>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400">Most requested resource</span>
              <p className="font-medium text-slate-900 dark:text-white mt-0.5 truncate">
                {topResource ? `${topResource[0]} (${topResource[1]})` : '—'}
              </p>
            </div>
            {underperforming.length > 0 && (
              <div className="sm:col-span-2 flex items-center gap-2 text-amber-700 dark:text-amber-400">
                <TrendingUp className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Underperforming placement: {underperforming[0].name} has high scans but lower form completion.
                </span>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Recent Leads + Onboarding Checklist */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E32] p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                Recent Leads
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Latest exhibition captures with real-time follow-up status
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('leads')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline"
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
                {eventLeads.slice(0, 5).map((lead) => (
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
            {eventLeads.slice(0, 5).map((lead) => (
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
                <span className="font-mono-tabular text-sm font-semibold text-[#2563EB] shrink-0">
                  {lead.score}
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* Guided Onboarding Checklist */}
        <section className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E32] p-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Launch Checklist
            </h2>
            <span className="font-mono-tabular text-xs font-semibold text-[#2563EB]">
              {completedChecklistCount}/{CHECKLIST_ITEMS.length}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 mb-4 overflow-hidden">
            <div
              className="h-full bg-[#2563EB] transition-all"
              style={{ width: `${(completedChecklistCount / CHECKLIST_ITEMS.length) * 100}%` }}
            />
          </div>
          <div className="space-y-2.5">
            {CHECKLIST_ITEMS.map((item) => {
              const done = workspace.checklistCompleted?.includes(item.key);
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
                          : 'text-slate-700 dark:text-slate-200 group-hover:text-[#2563EB]'
                      }`}
                    >
                      {item.label}
                    </span>
                  </button>
                  {!done && (
                    <button
                      type="button"
                      onClick={() => onNavigate(item.section)}
                      className="text-[#2563EB] hover:underline shrink-0"
                    >
                      Open
                    </button>
                  )}
                </div>
              );
            })}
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
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1324] text-sm"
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
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1324] text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Booth number</label>
              <input
                type="text"
                value={newEvt.boothNumber}
                onChange={(e) => setNewEvt({ ...newEvt, boothNumber: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1324] text-sm"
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
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1324] text-sm font-mono-tabular"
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
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1324] text-sm font-mono-tabular"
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
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1324] text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Booth budget (USD)</label>
              <input
                type="number"
                min={0}
                value={newEvt.boothCost}
                onChange={(e) => setNewEvt({ ...newEvt, boothCost: Number(e.target.value) || 0 })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1324] text-sm"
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
              className="px-4 py-2 rounded-lg bg-[#2563EB] text-white text-sm font-medium hover:bg-[#1D4ED8]"
            >
              {duplicateFromId ? 'Duplicate Event' : 'Create Event'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
