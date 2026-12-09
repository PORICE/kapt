import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Search,
  Download,
  Plus,
  RefreshCw,
  Phone,
  Mail,
  MessageCircle,
  MessageSquare,
  Sparkles,
  Check,
  Trash2,
  ShieldOff,
  X,
  CheckCircle2,
  Clock,
  Bookmark,
  Columns3,
  List,
  GripVertical,
  Calendar,
  ExternalLink,
  MapPin,
} from './ui/icons';
import type {
  CalendarProvider,
  Campaign,
  EventItem,
  Lead,
  LeadMeeting,
  LeadStage,
  ResourceLink,
  ScoringRules,
  WorkspaceMember,
} from '../types/expolead';
import {
  buildGmailComposeUrl,
  buildGoogleCalendarTemplateUrl,
  createGoogleCalendarEvent,
  deleteGoogleCalendarEvent,
  downloadMeetingIcs,
  openGmailOrPhoneChooser,
} from '../lib/calendarSync';
import { getGoogleCalendarToken } from '../lib/firebase';
import { exportLeadsToCsv } from '../lib/exportUtils';
import { calculateLeadScore, DEFAULT_SCORING_RULES, formatDuration } from '../lib/scoring';
import { DEFAULT_RESOURCES } from '../lib/templates';
import { Modal, Select, StatusLabel } from './ui/Primitives';

interface LeadsWorkspaceProps {
  leads: Lead[];
  events: EventItem[];
  campaigns: Campaign[];
  members: WorkspaceMember[];
  activeEvent: EventItem | null;
  scoringRules?: ScoringRules;
  availableResources?: ResourceLink[];
  offlineQueue: Lead[];
  isOfflineMode: boolean;
  onToggleOfflineMode: () => void;
  onSyncOfflineQueue: () => Promise<void>;
  selectedLead: Lead | null;
  onSelectLead: (lead: Lead | null) => void;
  onOpenCaptureModal: () => void;
  onUpdateLead: (leadId: string, patch: Partial<Lead>, auditAction?: string) => Promise<void>;
  onDeleteLead: (lead: Lead) => Promise<void>;
  onBulkDeleteLeads?: (leadsToDelete: Lead[]) => Promise<void>;
  onAnonymizeLead: (lead: Lead) => Promise<void>;
  googleCalendarConnected?: boolean;
  onConnectGoogleCalendar?: () => Promise<string | null>;
  onOpenCalendarSettings?: () => void;
  defaultMeetingDuration?: number;
  defaultCalendarProvider?: 'google' | 'gmail' | 'ask';
  includeBoothLocation?: boolean;
  onToast: (title: string, kind?: 'success' | 'error' | 'warning' | 'info', description?: string) => void;
}

const STAGES: LeadStage[] = [
  'new',
  'assigned',
  'contacted',
  'qualified',
  'proposal_sent',
  'won',
  'lost',
  'disqualified',
];

const STAGE_META: Record<
  LeadStage,
  { label: string; dot: string; borderTop: string }
> = {
  new: { label: 'New', dot: 'bg-blue-500', borderTop: 'border-t-blue-500' },
  assigned: { label: 'Assigned', dot: 'bg-indigo-500', borderTop: 'border-t-indigo-500' },
  contacted: { label: 'Contacted', dot: 'bg-sky-500', borderTop: 'border-t-sky-500' },
  qualified: { label: 'Qualified', dot: 'bg-amber-500', borderTop: 'border-t-amber-500' },
  proposal_sent: { label: 'Proposal Sent', dot: 'bg-violet-500', borderTop: 'border-t-violet-500' },
  won: { label: 'Closed Won', dot: 'bg-emerald-500', borderTop: 'border-t-emerald-500' },
  lost: { label: 'Lost', dot: 'bg-rose-500', borderTop: 'border-t-rose-500' },
  disqualified: { label: 'Disqualified', dot: 'bg-slate-400', borderTop: 'border-t-slate-400' },
};

export function LeadsWorkspace({
  leads,
  events,
  campaigns,
  members,
  activeEvent,
  scoringRules = DEFAULT_SCORING_RULES,
  availableResources = DEFAULT_RESOURCES,
  offlineQueue,
  isOfflineMode,
  onToggleOfflineMode,
  onSyncOfflineQueue,
  selectedLead,
  onSelectLead,
  onOpenCaptureModal,
  onUpdateLead,
  onDeleteLead,
  onBulkDeleteLeads,
  onAnonymizeLead,
  googleCalendarConnected = false,
  onConnectGoogleCalendar,
  onOpenCalendarSettings,
  defaultMeetingDuration = 30,
  defaultCalendarProvider = 'google',
  includeBoothLocation = true,
  onToast,
}: LeadsWorkspaceProps) {
  const [search, setSearch] = useState('');
  const [eventFilter, setEventFilter] = useState<string>(activeEvent?.id || 'all');
  const [campaignFilter, setCampaignFilter] = useState<string>('all');
  const [stageFilter, setStageFilter] = useState<string>('all');
  const [tierFilter, setTierFilter] = useState<string>('all');
  const [deliveryFilter, setDeliveryFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'hottest' | 'uncontacted'>('newest');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [viewMode, setViewMode] = useState<'table' | 'board'>(() => {
    try {
      return (localStorage.getItem('kapt_leads_view') || localStorage.getItem('expolead_leads_view')) === 'board' ? 'board' : 'table';
    } catch {
      return 'table';
    }
  });
  const [draggedLeadId, setDraggedLeadId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<LeadStage | null>(null);
  const [offlineSyncing, setOfflineSyncing] = useState(false);
  const [offlineSynced, setOfflineSynced] = useState(false);
  const [optimisticStages, setOptimisticStages] = useState<Record<string, LeadStage>>({});
  const [savedPresetName, setSavedPresetName] = useState('');
  const [presets, setPresets] = useState<{ name: string; stage: string; tier: string }[]>([
    { name: 'Hot Uncontacted', stage: 'new', tier: 'hot' },
    { name: 'Failed Deliveries', stage: 'all', tier: 'all' },
  ]);

  // Lead Profile Drawer state
  const [noteText, setNoteText] = useState('');
  const [taskTitle, setTaskTitle] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiSummary, setAiSummary] = useState<{ summary: string; nextAction: string } | null>(null);
  const [aiDraft, setAiDraft] = useState<{ subject: string; message: string; channel: 'whatsapp' | 'email' } | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [confirmBulkDeleteOpen, setConfirmBulkDeleteOpen] = useState(false);
  const [bulkProcessing, setBulkProcessing] = useState(false);
  const [meetingForm, setMeetingForm] = useState({
    title: '',
    date: new Date(Date.now() + 86400000).toLocaleDateString('en-CA'),
    time: '10:00',
    durationMinutes: defaultMeetingDuration || 30,
    location: '',
    provider: (defaultCalendarProvider === 'ask' ? 'google' : defaultCalendarProvider) as CalendarProvider,
    notes: '',
  });
  const [pendingSyncConfirmOpen, setPendingSyncConfirmOpen] = useState(false);
  const [pendingDeleteMeeting, setPendingDeleteMeeting] = useState<LeadMeeting | null>(null);
  const [calendarSyncBusy, setCalendarSyncBusy] = useState(false);
  const drawerRef = useRef<HTMLDivElement>(null);
  const meetingSectionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (selectedLead && drawerRef.current) {
      drawerRef.current.scrollTop = 0;
    }
    if (selectedLead) {
      const evt = events.find((e) => e.id === selectedLead.eventId) || activeEvent;
      const boothLoc =
        includeBoothLocation && evt
          ? [evt.boothNumber ? `Booth ${evt.boothNumber}` : '', evt.venue || evt.name]
              .filter(Boolean)
              .join(' · ')
          : 'Video Call / Follow-Up';
      const defaultProv: CalendarProvider =
        defaultCalendarProvider === 'gmail' ? 'gmail' : 'google';
      setMeetingForm({
        title: `${selectedLead.company || selectedLead.fullName} — Exhibition Follow-Up`,
        date: new Date(Date.now() + 86400000).toLocaleDateString('en-CA'),
        time: '10:00',
        durationMinutes: defaultMeetingDuration || 30,
        location: boothLoc,
        provider: defaultProv,
        notes: selectedLead.interests.length > 0 ? `Topics: ${selectedLead.interests.join(', ')}` : '',
      });
    }
  }, [selectedLead?.id]);

  useEffect(() => {
    setSelectedIds((prev) => {
      if (prev.length === 0) return prev;
      const validIds = new Set(leads.map((l) => l.id));
      const next = prev.filter((id) => validIds.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [leads]);

  const filteredLeads = useMemo(() => {
    let list = [...leads];
    if (eventFilter !== 'all') list = list.filter((l) => l.eventId === eventFilter);
    if (campaignFilter !== 'all') list = list.filter((l) => l.campaignId === campaignFilter);
    if (stageFilter !== 'all') list = list.filter((l) => l.stage === stageFilter);
    if (tierFilter !== 'all') list = list.filter((l) => l.scoreCategory === tierFilter);
    if (deliveryFilter !== 'all') list = list.filter((l) => l.deliveryStatus === deliveryFilter);

    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (l) =>
          l.fullName.toLowerCase().includes(q) ||
          l.company.toLowerCase().includes(q) ||
          l.phone.toLowerCase().includes(q) ||
          l.email.toLowerCase().includes(q) ||
          l.interests.some((i) => i.toLowerCase().includes(q))
      );
    }

    if (sortBy === 'hottest') {
      list.sort((a, b) => b.score - a.score);
    } else if (sortBy === 'uncontacted') {
      list.sort((a, b) => {
        const aUn = a.stage === 'new' || a.stage === 'assigned' ? 0 : 1;
        const bUn = b.stage === 'new' || b.stage === 'assigned' ? 0 : 1;
        return aUn - bUn || b.score - a.score;
      });
    } else if (sortBy === 'oldest') {
      list.reverse();
    }

    return list;
  }, [leads, eventFilter, campaignFilter, stageFilter, tierFilter, deliveryFilter, search, sortBy]);

  const leadSummary = useMemo(() => {
    const hot = leads.filter((lead) => lead.scoreCategory === 'hot').length;
    const awaitingFollowUp = leads.filter(
      (lead) => lead.stage === 'new' || lead.stage === 'assigned'
    ).length;
    const qualified = leads.filter((lead) =>
      ['qualified', 'proposal_sent', 'won'].includes(lead.stage)
    ).length;
    const deliveryIssues = leads.filter((lead) => lead.deliveryStatus === 'failed').length;

    return {
      total: leads.length,
      hot,
      awaitingFollowUp,
      qualified,
      deliveryIssues,
      qualificationRate: leads.length > 0 ? Math.round((qualified / leads.length) * 100) : 0,
    };
  }, [leads]);

  const toggleSelectAll = () => {
    if (selectedIds.length === filteredLeads.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredLeads.map((l) => l.id));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleChangeViewMode = (mode: 'table' | 'board') => {
    setViewMode(mode);
    try {
      localStorage.setItem('kapt_leads_view', mode);
    } catch {
      // Ignore storage errors
    }
  };

  const handleMoveLeadStage = async (leadId: string, targetStage: LeadStage) => {
    const lead = leads.find((l) => l.id === leadId);
    if (!lead) return;
    const currentStage = optimisticStages[lead.id] ?? lead.stage;
    if (currentStage === targetStage) return;

    const fromLabel = STAGE_META[currentStage]?.label || currentStage.replace('_', ' ');
    const toLabel = STAGE_META[targetStage]?.label || targetStage.replace('_', ' ');

    setOptimisticStages((prev) => ({ ...prev, [lead.id]: targetStage }));

    const nextTimeline = [
      ...(lead.timeline || []),
      {
        id: `tl_${Date.now()}`,
        label: 'Pipeline Stage Updated',
        detail: `Moved from ${fromLabel} to ${toLabel}`,
        timestamp: 'Just now',
      },
    ];

    try {
      await onUpdateLead(
        lead.id,
        { stage: targetStage, timeline: nextTimeline },
        'Stage Updated'
      );
      onToast(`Moved ${lead.fullName} to ${toLabel}`, 'success');
    } finally {
      setOptimisticStages((prev) => {
        const next = { ...prev };
        delete next[lead.id];
        return next;
      });
    }
  };

  const handleBulkStage = async (stage: LeadStage) => {
    if (selectedIds.length === 0 || bulkProcessing) return;
    setBulkProcessing(true);
    try {
      for (const id of selectedIds) {
        await onUpdateLead(id, { stage });
      }
      onToast(`Updated ${selectedIds.length} lead(s) to ${STAGE_META[stage]?.label || stage.replace('_', ' ')}`, 'success');
      setSelectedIds([]);
    } finally {
      setBulkProcessing(false);
    }
  };

  const handleBulkAssign = async (memberId: string) => {
    const m = members.find((x) => x.id === memberId);
    if (!m || selectedIds.length === 0 || bulkProcessing) return;
    setBulkProcessing(true);
    try {
      for (const id of selectedIds) {
        const existing = leads.find((l) => l.id === id);
        const patch: Partial<Lead> = { assignedTo: m.id, assignedName: m.name };
        if (existing?.stage === 'new') {
          patch.stage = 'assigned';
        }
        await onUpdateLead(id, patch);
      }
      onToast(`Assigned ${selectedIds.length} lead(s) to ${m.name}`, 'success');
      setSelectedIds([]);
    } finally {
      setBulkProcessing(false);
    }
  };

  const handleBulkDeleteConfirmed = async () => {
    const targetLeads = leads.filter((l) => selectedIds.includes(l.id));
    if (targetLeads.length === 0 || bulkProcessing) return;
    setBulkProcessing(true);
    try {
      if (onBulkDeleteLeads) {
        await onBulkDeleteLeads(targetLeads);
      } else {
        for (const lead of targetLeads) {
          await onDeleteLead(lead);
        }
      }
      if (selectedLead && selectedIds.includes(selectedLead.id)) {
        onSelectLead(null);
      }
      setSelectedIds([]);
      setConfirmBulkDeleteOpen(false);
    } finally {
      setBulkProcessing(false);
    }
  };

  const handleExportSelected = () => {
    const target = selectedIds.length > 0 ? leads.filter((l) => selectedIds.includes(l.id)) : filteredLeads;
    exportLeadsToCsv(target, `kapt-leads-${new Date().toISOString().slice(0, 10)}.csv`);
    onToast(`Exported ${target.length} lead(s) to CSV`, 'success');
  };

  const handleSavePreset = () => {
    if (!savedPresetName.trim()) return;
    setPresets((prev) => [...prev, { name: savedPresetName.trim(), stage: stageFilter, tier: tierFilter }]);
    setSavedPresetName('');
    onToast('Saved custom filter preset', 'success');
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLead || !noteText.trim()) return;
    const nextNotes = [
      ...(selectedLead.notes || []),
      {
        id: `n_${Date.now()}`,
        author: 'Workspace User',
        text: noteText.trim(),
        createdAt: 'Just now',
      },
    ];
    const nextTimeline = [
      ...(selectedLead.timeline || []),
      {
        id: `tl_${Date.now()}`,
        label: 'Note Added',
        detail: noteText.trim().slice(0, 80),
        timestamp: 'Just now',
      },
    ];
    await onUpdateLead(selectedLead.id, { notes: nextNotes, timeline: nextTimeline });
    setNoteText('');
    onToast('Note added to lead profile', 'success');
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLead || !taskTitle.trim()) return;
    const nextTasks = [
      ...(selectedLead.tasks || []),
      {
        id: `t_${Date.now()}`,
        title: taskTitle.trim(),
        dueDate: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
        done: false,
        assignee: selectedLead.assignedName || 'Sales Team',
      },
    ];
    await onUpdateLead(selectedLead.id, { tasks: nextTasks });
    setTaskTitle('');
    onToast('Follow-up task scheduled', 'success');
  };

  const handleAiSummarize = async (lead: Lead) => {
    setAiLoading(true);
    try {
      const evtName = events.find((e) => e.id === lead.eventId)?.name;
      const res = await fetch('/api/ai/summarize-lead', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          leadName: lead.fullName,
          company: lead.company,
          position: lead.position,
          interests: lead.interests,
          requestedResources: lead.requestedResources,
          notes: lead.notes.map((n) => n.text),
          scoreCategory: lead.scoreCategory,
          eventName: evtName,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI summarization failed');
      setAiSummary(data);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to reach AI assistant', 'error');
    } finally {
      setAiLoading(false);
    }
  };

  const handleAiDraftMessage = async (lead: Lead, channel: 'whatsapp' | 'email') => {
    setAiLoading(true);
    try {
      const evt = events.find((e) => e.id === lead.eventId);
      const res = await fetch('/api/ai/draft-followup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          leadName: lead.fullName,
          company: lead.company,
          position: lead.position,
          eventName: evt?.name,
          boothNumber: evt?.boothNumber,
          interests: lead.interests,
          requestedResources: lead.requestedResources,
          channel,
          notes: lead.notes.map((n) => n.text).join(' '),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI draft failed');
      setAiDraft({ subject: data.subject, message: data.message, channel });
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to generate AI draft', 'error');
    } finally {
      setAiLoading(false);
    }
  };

  const handleApproveAndSendDraft = async () => {
    if (!selectedLead || !aiDraft) return;
    const isEmail = aiDraft.channel === 'email';
    const nextTimeline = [
      ...(selectedLead.timeline || []),
      {
        id: `tl_${Date.now()}`,
        label: aiDraft.channel === 'whatsapp' ? 'Approved WhatsApp Sent' : 'Approved Email Sent',
        detail: aiDraft.message.slice(0, 90),
        timestamp: 'Just now',
      },
    ];
    await onUpdateLead(
      selectedLead.id,
      {
        stage: selectedLead.stage === 'new' || selectedLead.stage === 'assigned' ? 'contacted' : selectedLead.stage,
        deliveryStatus: 'sent',
        deliveryChannel: aiDraft.channel,
        timeline: nextTimeline,
      },
      'Follow-up Message Approved & Sent'
    );
    if (isEmail) {
      await openGmailOrPhoneChooser({
        to: selectedLead.email,
        subject: aiDraft.subject,
        body: aiDraft.message,
      });
    }
    setAiDraft(null);
    onToast(
      isEmail
        ? `Opened email handoff for ${selectedLead.fullName}`
        : `Approved whatsapp follow-up queued for ${selectedLead.fullName}`,
      'success'
    );
  };

  return (
    <div className="workspace-refined leads-refined space-y-6">
      {/* Compact lead actions and summary */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--dark-panel)] shadow-sm">
        <div className="lead-actions relative px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-5">
            <div className="hidden">
              <div className="flex items-center gap-2 mb-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 dark:bg-blue-950/40 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-blue-700 dark:text-blue-300">
                  <Sparkles className="w-3 h-3" />
                  Lead workspace
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {activeEvent?.name || 'All exhibitions'}
                </span>
              </div>
              <h1 className="font-display text-h1 font-bold text-slate-950 dark:text-white tracking-tight">
                Leads & Follow-Up
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 max-w-xl leading-6">
                Prioritise leads, track conversations, and plan the next follow-up.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onToggleOfflineMode}
                className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg border text-xs font-semibold whitespace-nowrap transition-colors ${
                  isOfflineMode
                    ? 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[var(--dark-surface)] text-slate-600 dark:text-slate-300 hover:border-slate-300'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${isOfflineMode ? 'bg-amber-500' : 'bg-emerald-500'}`} />
                {isOfflineMode ? 'Venue mode offline' : 'Live sync active'}
              </button>

              <button
                type="button"
                onClick={handleExportSelected}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[var(--dark-surface)] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Export {selectedIds.length > 0 ? selectedIds.length : filteredLeads.length}
              </button>

              <button
                type="button"
                onClick={onOpenCaptureModal}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[var(--brand)] text-[var(--brand-foreground)] text-sm font-semibold hover:bg-[var(--brand-hover)] shadow-sm shadow-blue-900/20 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Capture lead
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-slate-200 dark:divide-slate-800">
          {[
            {
              label: 'Total leads',
              value: leadSummary.total,
              detail: `${filteredLeads.length} in current view`,
              icon: <MessageSquare className="w-4 h-4" />,
              tone: 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40',
            },
            {
              label: 'Hot opportunities',
              value: leadSummary.hot,
              detail: 'Prioritise today',
              icon: <Sparkles className="w-4 h-4" />,
              tone: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40',
            },
            {
              label: 'Awaiting follow-up',
              value: leadSummary.awaitingFollowUp,
              detail: 'New or unassigned',
              icon: <Clock className="w-4 h-4" />,
              tone: 'text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-950/40',
            },
            {
              label: 'Qualified pipeline',
              value: `${leadSummary.qualificationRate}%`,
              detail:
                leadSummary.deliveryIssues > 0
                  ? `${leadSummary.deliveryIssues} delivery issue${leadSummary.deliveryIssues === 1 ? '' : 's'}`
                  : `${leadSummary.qualified} sales-ready`,
              icon: <CheckCircle2 className="w-4 h-4" />,
              tone: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40',
            },
          ].map((metric) => (
            <div key={metric.label} className="px-4 py-4 sm:px-5 flex items-center gap-3 min-w-0">
              <span className={`w-9 h-9 rounded-lg inline-flex items-center justify-center shrink-0 ${metric.tone}`}>
                {metric.icon}
              </span>
              <div className="min-w-0">
                <div className="flex items-baseline gap-2">
                  <span className="text-xl font-semibold font-mono-tabular text-slate-950 dark:text-white">
                    {metric.value}
                  </span>
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300 truncate">
                    {metric.label}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-500 truncate">{metric.detail}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* View and filter controls */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--dark-panel)] p-3.5 sm:p-4 shadow-sm space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="text-xs font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">
              View
            </span>
          <div
            className="inline-flex rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-surface)] p-0.5"
            role="group"
            aria-label="Leads view mode"
          >
            <button
              type="button"
              onClick={() => handleChangeViewMode('table')}
              aria-pressed={viewMode === 'table'}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                viewMode === 'table'
                  ? 'bg-[var(--brand)] text-[var(--brand-foreground)]'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              Table
            </button>
            <button
              type="button"
              onClick={() => handleChangeViewMode('board')}
              aria-pressed={viewMode === 'board'}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                viewMode === 'board'
                  ? 'bg-[var(--brand)] text-[var(--brand-foreground)]'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Columns3 className="w-3.5 h-3.5" />
              Board
            </button>
          </div>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Showing <strong className="text-slate-800 dark:text-slate-200">{filteredLeads.length}</strong> of {leads.length} leads
          </span>
        </div>

      {/* Offline Sync Queue Banner */}
      {(offlineQueue.length > 0 || offlineSynced) && (
        <div className={`rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${offlineSynced ? 'fade-out' : 'toast-in'}`}>
          {offlineSynced ? (
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">
                All leads synced
              </p>
            </div>
          ) : (
            <div className="flex items-start gap-2.5">
              <RefreshCw className={`w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0 mt-0.5 ${offlineSyncing ? 'animate-spin' : ''}`} />
              <div>
                <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">
                  {offlineQueue.length} lead{offlineQueue.length === 1 ? '' : 's'} waiting to sync
                </p>
                <p className="text-xs text-amber-800 dark:text-amber-300 mt-0.5">
                  Original capture timestamps and idempotency keys are preserved to prevent duplicates.
                </p>
              </div>
            </div>
          )}
          {!offlineSynced && (
            <button
              type="button"
              onClick={async () => {
                if (offlineSyncing) return;
                setOfflineSyncing(true);
                try {
                  await onSyncOfflineQueue();
                  setOfflineSynced(true);
                  window.setTimeout(() => setOfflineSynced(false), 1400);
                } catch {
                  /* leads are kept in the queue for retry */
                } finally {
                  setOfflineSyncing(false);
                }
              }}
              disabled={isOfflineMode || offlineSyncing}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-700 text-white text-xs font-medium hover:bg-amber-800 disabled:opacity-50 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${offlineSyncing ? 'animate-spin' : ''}`} />
              {offlineSyncing ? 'Syncing...' : isOfflineMode ? 'Reconnect to Sync' : 'Sync Queued Leads Now'}
            </button>
          )}
        </div>
      )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
          <div className="sm:col-span-2 lg:col-span-4 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, company, phone, interest..."
              className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-[var(--dark-page)] text-sm outline-none focus:ring-2 focus:ring-[var(--brand)]/30 focus:border-[var(--brand)]"
            />
          </div>
          <div className="lg:col-span-2"><Select ariaLabel="Filter by event" value={eventFilter} onChange={setEventFilter} size="sm" options={[{ value: 'all', label: 'All Events' }, ...events.map((e) => ({ value: e.id, label: e.name }))]} /></div>
          <div className="lg:col-span-2"><Select ariaLabel="Filter by stage" value={stageFilter} onChange={setStageFilter} size="sm" options={[{ value: 'all', label: 'All Stages' }, ...STAGES.map((st) => ({ value: st, label: STAGE_META[st].label }))]} /></div>
        </div>

        <details className="lead-filter-details">
          <summary className="cursor-pointer text-xs font-medium text-[var(--text-secondary)] py-2">More filters & saved views{(tierFilter !== 'all' || deliveryFilter !== 'all' || campaignFilter !== 'all') ? ' · Active filters' : ''}</summary>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 py-3">
          <div><Select ariaLabel="Filter by score tier" value={tierFilter} onChange={setTierFilter} size="sm" options={[{ value: 'all', label: 'All Scores' }, { value: 'hot', label: 'Hot (75+)' }, { value: 'warm', label: 'Warm (45-74)' }, { value: 'cold', label: 'Cold (<45)' }]} /></div>
          <div><Select ariaLabel="Sort leads" value={sortBy} onChange={(val) => setSortBy(val as typeof sortBy)} size="sm" options={[{ value: 'newest', label: 'Newest first' }, { value: 'hottest', label: 'Hottest score' }, { value: 'uncontacted', label: 'Uncontacted first' }, { value: 'oldest', label: 'Oldest first' }]} /></div>
        </div>

        {/* Saved Filter Presets & Secondary Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
              <Bookmark className="w-3.5 h-3.5" />
              Saved views:
            </span>
            {presets.map((p) => (
              <button
                key={p.name}
                type="button"
                onClick={() => {
                  setStageFilter(p.stage);
                  setTierFilter(p.tier);
                  if (p.name === 'Failed Deliveries') setDeliveryFilter('failed');
                  else setDeliveryFilter('all');
                }}
                className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
              >
                {p.name}
              </button>
            ))}
            {(stageFilter !== 'all' || tierFilter !== 'all' || deliveryFilter !== 'all' || campaignFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setStageFilter('all');
                  setTierFilter('all');
                  setDeliveryFilter('all');
                  setCampaignFilter('all');
                }}
                className="text-[var(--brand)] hover:underline ml-1"
              >
                Reset filters
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Select
              ariaLabel="Filter by campaign"
              value={campaignFilter}
              onChange={setCampaignFilter}
              size="xs"
              className="min-w-[160px]"
              options={[
                { value: 'all', label: 'All QR Campaigns' },
                ...campaigns.map((c) => ({ value: c.id, label: c.name })),
              ]}
            />
            <input
              type="text"
              value={savedPresetName}
              onChange={(e) => setSavedPresetName(e.target.value)}
              placeholder="Preset name..."
              className="w-28 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-transparent text-xs"
            />
            <button
              type="button"
              onClick={handleSavePreset}
              className="px-2.5 py-1.5 rounded-md bg-slate-100 dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200"
            >
              Save
            </button>
          </div>
        </div>
        </details>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="rounded-lg bg-[var(--dark-page)] text-white px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="text-xs font-medium font-mono-tabular">
              {selectedIds.length} lead(s) selected
            </span>
            {filteredLeads.length > selectedIds.length && (
              <button
                type="button"
                onClick={toggleSelectAll}
                className="text-xs text-blue-400 hover:text-blue-300 underline"
              >
                Select all ({filteredLeads.length})
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              ariaLabel="Bulk change stage"
              value=""
              placeholder="Set stage..."
              disabled={bulkProcessing}
              onChange={(val) => {
                if (val) void handleBulkStage(val as LeadStage);
              }}
              variant="dark"
              size="sm"
              className="min-w-[140px]"
              options={STAGES.map((st) => ({
                value: st,
                label: STAGE_META[st].label,
              }))}
            />
            <Select
              ariaLabel="Bulk assign team member"
              value=""
              placeholder="Assign to..."
              disabled={bulkProcessing}
              onChange={(val) => {
                if (val) void handleBulkAssign(val);
              }}
              variant="dark"
              size="sm"
              className="min-w-[160px]"
              options={(members.filter((m) => m.status !== 'suspended').length > 0
                ? members.filter((m) => m.status !== 'suspended')
                : members
              ).map((m) => ({
                value: m.id,
                label: m.name,
              }))}
            />
            <button
              type="button"
              onClick={handleExportSelected}
              disabled={bulkProcessing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-xs font-medium text-white disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => setConfirmBulkDeleteOpen(true)}
              disabled={bulkProcessing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-red-600/90 hover:bg-red-600 text-xs font-medium text-white disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              disabled={bulkProcessing}
              className="px-2.5 py-1.5 text-xs text-slate-300 hover:text-white disabled:opacity-50"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Leads Kanban Board or Data Table */}
      {filteredLeads.length === 0 ? (
        <div className="relative overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--dark-panel)] px-6 py-10 sm:px-10 sm:py-12 text-center shadow-sm">
          <div className="absolute inset-x-0 top-0 h-36 bg-gradient-to-b from-blue-50/80 to-transparent dark:from-blue-950/20 pointer-events-none" />
          <div className="relative max-w-2xl mx-auto">
            <div className="mx-auto w-12 h-12 rounded-xl bg-[var(--brand)] text-[var(--brand-foreground)] inline-flex items-center justify-center shadow-[var(--shadow-xs)]">
              <MessageSquare className="w-5 h-5" />
            </div>
            <h2 className="font-display text-2xl font-semibold text-slate-950 dark:text-white mt-4">
              {leads.length === 0 ? 'Your lead inbox is ready' : 'No leads match this view'}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 max-w-lg mx-auto leading-6">
              {leads.length === 0
                ? 'Capture your first exhibition visitor and Kapt will organise qualification, resource delivery, and follow-up in one place.'
                : 'Try another saved view or clear the active filters to return to your full lead list.'}
            </p>

            {leads.length === 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-7 text-left">
                {[
                  ['01', 'Capture', 'Record the visitor and their interest.'],
                  ['02', 'Qualify', 'Score intent and assign an owner.'],
                  ['03', 'Follow up', 'Send resources and book the next step.'],
                ].map(([step, title, description]) => (
                  <div key={step} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[var(--dark-page)]/60 p-3.5">
                    <span className="text-[10px] font-bold tracking-[0.14em] text-[var(--brand)]">{step}</span>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white mt-1">{title}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-5">{description}</p>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap justify-center gap-2.5 mt-7">
              {leads.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setStageFilter('all');
                    setTierFilter('all');
                    setDeliveryFilter('all');
                    setCampaignFilter('all');
                    setEventFilter('all');
                  }}
                  className="px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Clear filters
                </button>
              )}
              <button
                type="button"
                onClick={onOpenCaptureModal}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[var(--brand)] text-[var(--brand-foreground)] text-sm font-semibold hover:bg-[var(--brand-hover)] shadow-sm shadow-blue-900/20"
              >
                <Plus className="w-4 h-4" />
                Capture first lead
              </button>
            </div>
          </div>
        </div>
      ) : viewMode === 'board' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>
              Drag any lead card across columns to update its pipeline stage. Use checkboxes for bulk actions or click a card to inspect.
            </span>
            <div className="flex items-center gap-3">
              {filteredLeads.length > 0 && (
                <button
                  type="button"
                  onClick={toggleSelectAll}
                  className="text-[var(--brand)] font-medium hover:underline"
                >
                  {selectedIds.length === filteredLeads.length ? 'Deselect all' : `Select all (${filteredLeads.length})`}
                </button>
              )}
              {stageFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setStageFilter('all')}
                  className="text-[var(--brand)] font-medium hover:underline"
                >
                  Filtered to {STAGE_META[stageFilter as LeadStage]?.label || stageFilter} · Show all stages
                </button>
              )}
            </div>
          </div>

          <div className="flex gap-4 overflow-x-auto pb-4 items-start">
            {STAGES.map((stage) => {
              const meta = STAGE_META[stage];
              const columnLeads = filteredLeads.filter(
                (l) => (optimisticStages[l.id] ?? l.stage) === stage
              );
              const columnValue = columnLeads.reduce((sum, l) => sum + (l.estimatedValue || 0), 0);
              const isDropTarget = dragOverStage === stage && draggedLeadId !== null;

              return (
                <div
                  key={stage}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (dragOverStage !== stage) setDragOverStage(stage);
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                      setDragOverStage((prev) => (prev === stage ? null : prev));
                    }
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const droppedId = e.dataTransfer.getData('text/plain') || draggedLeadId;
                    setDragOverStage(null);
                    setDraggedLeadId(null);
                    if (droppedId) {
                      void handleMoveLeadStage(droppedId, stage);
                    }
                  }}
                  className={`w-[292px] shrink-0 rounded-xl border border-t-4 ${meta.borderTop} flex flex-col max-h-[calc(100vh-290px)] min-h-[380px] transition-all ${
                    isDropTarget
                      ? 'border-[var(--border-default)] bg-[var(--brand-soft)] dark:bg-blue-950/25 shadow-[var(--shadow-xs)]'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[var(--dark-page)]/70'
                  }`}
                >
                  {/* Column Header */}
                  <div className="px-3.5 py-3 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={`w-2 h-2 rounded-full shrink-0 ${meta.dot}`} />
                        <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-800 dark:text-slate-100 truncate">
                          {meta.label}
                        </h2>
                      </div>
                      {columnValue > 0 && (
                        <p className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400 mt-0.5 pl-4">
                          ${columnValue.toLocaleString()} est.
                        </p>
                      )}
                    </div>
                    <span className="px-2 py-0.5 rounded-md bg-white dark:bg-[var(--dark-surface)] border border-slate-200 dark:border-slate-700 text-xs font-semibold font-mono-tabular text-slate-700 dark:text-slate-200">
                      {columnLeads.length}
                    </span>
                  </div>

                  {/* Column Cards */}
                  <div className="p-2.5 space-y-2.5 overflow-y-auto flex-1">
                    {columnLeads.length === 0 ? (
                      <div
                        className={`h-24 rounded-lg border border-dashed flex items-center justify-center text-xs transition-colors ${
                          isDropTarget
                            ? 'border-[var(--brand)] text-[var(--brand)] bg-white/70 dark:bg-[var(--dark-surface)]/70 font-medium'
                            : 'border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {isDropTarget ? `Drop to move to ${meta.label}` : 'Drop lead here'}
                      </div>
                    ) : (
                      columnLeads.map((lead) => {
                        const isDragging = draggedLeadId === lead.id;
                        const isSelected = selectedIds.includes(lead.id);
                        return (
                          <div
                            key={lead.id}
                            draggable
                            onDragStart={(e) => {
                              e.dataTransfer.setData('text/plain', lead.id);
                              e.dataTransfer.effectAllowed = 'move';
                              setDraggedLeadId(lead.id);
                            }}
                            onDragEnd={() => {
                              setDraggedLeadId(null);
                              setDragOverStage(null);
                            }}
                            onClick={() => {
                              setAiSummary(null);
                              setAiDraft(null);
                              onSelectLead(lead);
                            }}
                            className={`group rounded-lg border bg-white dark:bg-[var(--dark-surface)] p-3 cursor-grab active:cursor-grabbing transition-all select-none ${
                              isDragging
                                ? 'opacity-45 border-[var(--brand)] scale-[0.98]'
                                : isSelected
                                ? 'border-[var(--brand)] ring-1 ring-[var(--brand)]/30'
                                : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 shadow-xs'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-start gap-2 min-w-0">
                                <input
                                  type="checkbox"
                                  aria-label={`Select ${lead.fullName}`}
                                  checked={isSelected}
                                  onClick={(e) => e.stopPropagation()}
                                  onChange={() => toggleSelectOne(lead.id)}
                                  className="mt-0.5 shrink-0"
                                />
                                <div className="min-w-0">
                                  <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                    {lead.fullName}
                                  </p>
                                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                    {lead.company || 'Individual'}
                                    {lead.position ? ` · ${lead.position}` : ''}
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[11px] font-semibold font-mono-tabular ${
                                    lead.scoreCategory === 'hot'
                                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60'
                                      : lead.scoreCategory === 'warm'
                                      ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60'
                                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                                  }`}
                                >
                                  {lead.score}
                                </span>
                                <GripVertical className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 group-hover:text-slate-500" />
                              </div>
                            </div>

                            <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-medium truncate max-w-[160px]">
                                {lead.interests[0] || 'General'}
                              </span>
                              <span className="text-slate-400">·</span>
                              <span className="text-slate-500 dark:text-slate-400">
                                {lead.requestedResources.length} pack(s)
                              </span>
                              {lead.interactionDurationSeconds !== undefined && (
                                <>
                                  <span className="text-slate-400">·</span>
                                  <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
                                    {formatDuration(lead.interactionDurationSeconds)}
                                  </span>
                                </>
                              )}
                            </div>

                            <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-[11px]">
                              <span className="text-slate-500 dark:text-slate-400 truncate">
                                {lead.assignedName || 'Unassigned'}
                              </span>
                              <StatusLabel
                                tone={
                                  lead.deliveryStatus === 'failed'
                                    ? 'error'
                                    : lead.deliveryStatus === 'read' || lead.deliveryStatus === 'delivered'
                                    ? 'success'
                                    : lead.deliveryStatus === 'fallback_sent'
                                    ? 'info'
                                    : 'neutral'
                                }
                                label={`${lead.deliveryChannel} · ${lead.deliveryStatus.replace('_', ' ')}`}
                              />
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--dark-surface)] overflow-hidden">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-[var(--dark-page)]/40">
                  <th className="py-3 pl-4 pr-2 w-10">
                    <input
                      type="checkbox"
                      aria-label="Select all leads"
                      checked={selectedIds.length === filteredLeads.length && filteredLeads.length > 0}
                      onChange={toggleSelectAll}
                    />
                  </th>
                  <th className="py-3 pr-4">Visitor & Company</th>
                  <th className="py-3 pr-4">Interest & Pack</th>
                  <th className="py-3 pr-4">Source QR</th>
                  <th className="py-3 pr-4">Assigned</th>
                  <th className="py-3 pr-4">Stage & Delivery</th>
                  <th className="py-3 pr-4 text-right">Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                <AnimatePresence initial={false}>
                {filteredLeads.map((lead) => {
                  const isSelected = selectedIds.includes(lead.id);
                  return (
                  <motion.tr
                    key={lead.id}
                    layout
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.24, ease: [0.32, 0.72, 0, 1] }}
                    className={`transition-colors lead-highlight ${
                      isSelected
                        ? 'bg-blue-50/50 dark:bg-blue-950/25'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <td className="py-3.5 pl-4 pr-2">
                      <input
                        type="checkbox"
                        aria-label={`Select ${lead.fullName}`}
                        checked={isSelected}
                        onChange={() => toggleSelectOne(lead.id)}
                      />
                    </td>
                    <td
                      onClick={() => {
                        setAiSummary(null);
                        setAiDraft(null);
                        onSelectLead(lead);
                      }}
                      className="py-3.5 pr-4 cursor-pointer"
                    >
                      <p className="font-medium text-slate-900 dark:text-white">{lead.fullName}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {lead.company || 'Individual'} · {lead.position || 'Visitor'} ·{' '}
                        <span className="font-mono-tabular">{lead.referenceCode}</span>
                      </p>
                    </td>
                    <td
                      onClick={() => onSelectLead(lead)}
                      className="py-3.5 pr-4 cursor-pointer text-xs text-slate-700 dark:text-slate-300"
                    >
                      <p className="font-medium">{lead.interests[0] || 'General'}</p>
                      <p className="text-slate-500 dark:text-slate-400">
                        {lead.requestedResources.length} resource(s)
                        {lead.interactionDurationSeconds !== undefined
                          ? ` · ${formatDuration(lead.interactionDurationSeconds)}`
                          : ''}
                      </p>
                    </td>
                    <td className="py-3.5 pr-4 text-xs text-slate-600 dark:text-slate-400">
                      {lead.campaignName}
                    </td>
                    <td className="py-3.5 pr-4 text-xs text-slate-700 dark:text-slate-300">
                      {lead.assignedName || 'Unassigned'}
                    </td>
                    <td className="py-3.5 pr-4">
                      <div className="flex flex-col gap-0.5">
                        <span className="text-xs font-medium capitalize text-slate-900 dark:text-white">
                          {lead.stage.replace('_', ' ')}
                        </span>
                        <StatusLabel
                          tone={
                            lead.deliveryStatus === 'failed'
                              ? 'error'
                              : lead.deliveryStatus === 'read' || lead.deliveryStatus === 'delivered'
                              ? 'success'
                              : lead.deliveryStatus === 'fallback_sent'
                              ? 'info'
                              : 'neutral'
                          }
                          label={`${lead.deliveryChannel} · ${lead.deliveryStatus.replace('_', ' ')}`}
                        />
                      </div>
                    </td>
                    <td className="py-3.5 pr-4 text-right font-mono-tabular">
                      <span className="font-semibold text-slate-900 dark:text-white">{lead.score}</span>
                      <span className="block text-[11px] uppercase text-slate-500 dark:text-slate-400">
                        {lead.scoreCategory}
                      </span>
                    </td>
                  </motion.tr>
                  );
                })}
                </AnimatePresence>
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
            <div className="px-4 py-2.5 bg-slate-50/70 dark:bg-[var(--dark-page)]/40 flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
              <label className="inline-flex items-center gap-2 font-medium cursor-pointer">
                <input
                  type="checkbox"
                  aria-label="Select all leads"
                  checked={selectedIds.length === filteredLeads.length && filteredLeads.length > 0}
                  onChange={toggleSelectAll}
                />
                Select all ({filteredLeads.length})
              </label>
              {selectedIds.length > 0 && (
                <span className="font-mono-tabular text-[var(--brand)] font-semibold">
                  {selectedIds.length} selected
                </span>
              )}
            </div>
            <AnimatePresence initial={false}>
            {filteredLeads.map((lead) => {
              const isSelected = selectedIds.includes(lead.id);
              return (
              <motion.div
                key={lead.id}
                layout
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.24, ease: [0.32, 0.72, 0, 1] }}
                className={`p-4 space-y-3 transition-colors lead-highlight ${
                  isSelected ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <input
                      type="checkbox"
                      aria-label={`Select ${lead.fullName}`}
                      checked={isSelected}
                      onChange={() => toggleSelectOne(lead.id)}
                      className="mt-1 shrink-0"
                    />
                    <button
                      type="button"
                      onClick={() => onSelectLead(lead)}
                      className="text-left min-w-0 flex-1"
                    >
                      <p className="font-semibold text-slate-900 dark:text-white truncate">
                        {lead.fullName}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {lead.company || 'Individual'} · {lead.position || 'Visitor'}
                      </p>
                    </button>
                  </div>
                  <div className="text-right font-mono-tabular shrink-0">
                    <span className="text-base font-bold text-[var(--brand)]">{lead.score}</span>
                    <span className="block text-[10px] uppercase text-slate-500">{lead.scoreCategory}</span>
                  </div>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <StatusLabel
                    tone={lead.deliveryStatus === 'failed' ? 'error' : 'success'}
                    label={`${lead.stage.replace('_', ' ')} · ${lead.deliveryChannel}`}
                  />
                  <div className="flex items-center gap-2">
                    {lead.phone && (
                      <a
                        href={`tel:${lead.countryCode}${lead.phone}`}
                        className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                        aria-label="Call lead"
                      >
                        <Phone className="w-4 h-4" />
                      </a>
                    )}
                    {lead.phone && (
                      <a
                        href={`https://wa.me/${lead.countryCode}${lead.phone}?text=${encodeURIComponent(`Hi, this is Kapt. I'm following up on the resource pack for ${lead.company || lead.fullName}.`)}`}
                        className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg bg-emerald-600 text-white"
                        aria-label="WhatsApp lead"
                      >
                        <MessageCircle className="w-4 h-4" />
                      </a>
                    )}
                    {lead.email && (
                      <a
                        href={`mailto:${lead.email}`}
                        className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                        aria-label="Email lead"
                      >
                        <Mail className="w-4 h-4" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => onSelectLead(lead)}
                      className="min-h-[40px] px-3 rounded-lg bg-[var(--brand)] text-[var(--brand-foreground)] font-medium"
                    >
                      Open
                    </button>
                  </div>
                </div>
              </motion.div>
              );
            })}
            </AnimatePresence>
          </div>
        </div>
      )}

      {/* Lead Profile Slide-Over Drawer */}
      {selectedLead && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div
            ref={drawerRef}
            className="w-full max-w-2xl bg-white dark:bg-[var(--dark-surface)] h-full overflow-y-auto border-l border-slate-200 dark:border-slate-800 flex flex-col drawer-in"
          >
            {/* Drawer Header */}
            <div className="sticky top-0 z-10 bg-white dark:bg-[var(--dark-surface)] border-b border-slate-200 dark:border-slate-800 px-6 py-4 flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                  <span>{selectedLead.referenceCode}</span>
                  <span>·</span>
                  <span className="uppercase font-semibold text-[var(--brand)]">
                    Score {selectedLead.score} ({selectedLead.scoreCategory})
                  </span>
                  <span>·</span>
                  <span>Consent {selectedLead.consentVersion}</span>
                </div>
                <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white mt-0.5">
                  {selectedLead.fullName}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  {selectedLead.position} {selectedLead.company ? `at ${selectedLead.company}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSelectLead(null)}
                aria-label="Close lead profile"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              {/* Quick Actions */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                <a
                  href={`tel:${selectedLead.countryCode}${selectedLead.phone}`}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Phone className="w-3.5 h-3.5" />
                  Call
                </a>
                <button
                  type="button"
                  onClick={() => handleAiDraftMessage(selectedLead, 'whatsapp')}
                  disabled={aiLoading}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-[var(--brand)] text-[var(--brand-foreground)] text-xs font-medium hover:bg-[var(--brand-hover)] disabled:opacity-60"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  WhatsApp
                </button>
                <button
                  type="button"
                  onClick={() => handleAiDraftMessage(selectedLead, 'email')}
                  disabled={aiLoading}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60"
                >
                  <Mail className="w-3.5 h-3.5" />
                  Email
                </button>
                <button
                  type="button"
                  onClick={() => {
                    meetingSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Calendar className="w-3.5 h-3.5 text-[var(--brand)]" />
                  Meeting
                </button>
                <button
                  type="button"
                  onClick={() => handleAiSummarize(selectedLead)}
                  disabled={aiLoading}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border border-violet-300 dark:border-violet-800 text-violet-700 dark:text-violet-300 text-xs font-medium hover:bg-violet-50 dark:hover:bg-violet-950/30 disabled:opacity-60"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  AI Brief
                </button>
              </div>

              {/* AI Summary Output */}
              {aiSummary && (
                <div className="rounded-xl border border-violet-200 dark:border-violet-800 bg-violet-50/70 dark:bg-violet-950/20 p-4 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-violet-800 dark:text-violet-300">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Gemini Lead Brief</span>
                  </div>
                  <p className="text-sm text-slate-800 dark:text-slate-200">{aiSummary.summary}</p>
                  <p className="text-xs font-medium text-violet-900 dark:text-violet-200">
                    Recommended next action: {aiSummary.nextAction}
                  </p>
                </div>
              )}

              {/* AI Draft Requiring Human Approval */}
              {aiDraft && (
                <div className="rounded-xl border border-[var(--brand)]/40 bg-blue-50/60 dark:bg-blue-950/20 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[var(--brand)] dark:text-[var(--brand-light)]">
                      AI Draft ({aiDraft.channel.toUpperCase()}) · Human Approval Required
                    </span>
                    <button
                      type="button"
                      onClick={() => setAiDraft(null)}
                      className="text-xs text-slate-500 hover:text-slate-700"
                    >
                      Discard
                    </button>
                  </div>
                  <input
                    type="text"
                    value={aiDraft.subject}
                    onChange={(e) => setAiDraft({ ...aiDraft, subject: e.target.value })}
                    className="w-full px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-xs font-medium"
                  />
                  <textarea
                    rows={4}
                    value={aiDraft.message}
                    onChange={(e) => setAiDraft({ ...aiDraft, message: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={handleApproveAndSendDraft}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--brand)] text-[var(--brand-foreground)] text-xs font-medium hover:bg-[var(--brand-hover)]"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Approve & Send
                    </button>
                  </div>
                </div>
              )}

              {/* Stage & Assignment Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl border border-slate-200 dark:border-slate-800 p-4">
                <div>
                  <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Pipeline Stage
                  </label>
                  <Select
                    ariaLabel="Pipeline Stage"
                    value={selectedLead.stage}
                    onChange={(val) =>
                      onUpdateLead(selectedLead.id, { stage: val as LeadStage }, 'Stage Updated')
                    }
                    options={STAGES.map((st) => ({
                      value: st,
                      label: st.replace('_', ' '),
                    }))}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Assigned Salesperson
                  </label>
                  <Select
                    ariaLabel="Assigned Salesperson"
                    value={selectedLead.assignedTo || ''}
                    onChange={(val) => {
                      const m = members.find((x) => x.id === val);
                      onUpdateLead(selectedLead.id, {
                        assignedTo: m?.id || '',
                        assignedName: m?.name || '',
                        stage: selectedLead.stage === 'new' && m ? 'assigned' : selectedLead.stage,
                      });
                    }}
                    options={[
                      { value: '', label: 'Unassigned' },
                      ...members.map((m) => ({
                        value: m.id,
                        label: `${m.name} (${m.role.replace('_', ' ')})`,
                      })),
                    ]}
                  />
                </div>
              </div>

              {/* Smart Lead Score & Engagement Breakdown */}
              {(() => {
                const liveCalc = calculateLeadScore(
                  {
                    position: selectedLead.position,
                    company: selectedLead.company,
                    interests: selectedLead.interests,
                    requestedResources: selectedLead.requestedResources,
                    answers: selectedLead.answers,
                    interactionDurationSeconds: selectedLead.interactionDurationSeconds,
                    resourceCatalog: availableResources,
                  },
                  scoringRules
                );
                const breakdownItems =
                  selectedLead.scoreBreakdown && selectedLead.scoreBreakdown.length > 0
                    ? selectedLead.scoreBreakdown
                    : liveCalc.breakdown;

                const applySmartRecalculation = async (
                  nextResources: string[],
                  nextDuration?: number
                ) => {
                  const res = calculateLeadScore(
                    {
                      position: selectedLead.position,
                      company: selectedLead.company,
                      interests: selectedLead.interests,
                      requestedResources: nextResources,
                      answers: selectedLead.answers,
                      interactionDurationSeconds: nextDuration,
                      resourceCatalog: availableResources,
                    },
                    scoringRules
                  );
                  await onUpdateLead(
                    selectedLead.id,
                    {
                      requestedResources: nextResources,
                      ...(nextDuration !== undefined
                        ? { interactionDurationSeconds: Math.max(0, Math.min(86400, Math.round(nextDuration))) }
                        : {}),
                      score: res.score,
                      scoreCategory: res.category,
                      scoreBreakdown: res.breakdown,
                    },
                    'Smart Lead Score Recalculated'
                  );
                  onToast(`Smart score updated to ${res.score} (${res.category})`, 'info');
                };

                const resourceLabels = Array.from(
                  new Set([
                    ...availableResources.map((r) => r.label),
                    ...selectedLead.requestedResources,
                  ])
                );

                return (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[var(--dark-page)] p-4 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-slate-900 dark:text-white">
                          Smart Lead Score Breakdown
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Automatically adjusts from specific requested resources and interaction duration.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          applySmartRecalculation(
                            selectedLead.requestedResources,
                            selectedLead.interactionDurationSeconds
                          )
                        }
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-surface)] text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        Recalculate ({liveCalc.score})
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {breakdownItems.map((item, idx) => (
                        <span
                          key={idx}
                          className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[var(--dark-surface)] text-[11px] text-slate-700 dark:text-slate-300"
                        >
                          {item}
                        </span>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                            Interaction Duration
                          </span>
                          <span className="text-xs font-mono-tabular font-semibold text-[var(--brand)]">
                            {formatDuration(selectedLead.interactionDurationSeconds)}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {[
                            { label: '15s', sec: 15 },
                            { label: '1m', sec: 60 },
                            { label: '3m', sec: 180 },
                            { label: '5m+', sec: 300 },
                          ].map((p) => {
                            const active = selectedLead.interactionDurationSeconds === p.sec;
                            return (
                              <button
                                key={p.label}
                                type="button"
                                onClick={() =>
                                  applySmartRecalculation(selectedLead.requestedResources, p.sec)
                                }
                                className={`px-2.5 py-1 rounded border text-xs font-mono-tabular ${
                                  active
                                    ? 'border-[var(--brand)] bg-[var(--brand)] text-[var(--brand-foreground)]'
                                    : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-surface)] text-slate-700 dark:text-slate-300'
                                }`}
                              >
                                {p.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                          Requested Resources (Toggle to Adjust)
                        </span>
                        <div className="space-y-1">
                          {resourceLabels.map((label) => {
                            const checked = selectedLead.requestedResources.includes(label);
                            return (
                              <label
                                key={label}
                                className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => {
                                    const next = checked
                                      ? selectedLead.requestedResources.filter((r) => r !== label)
                                      : [...selectedLead.requestedResources, label];
                                    void applySmartRecalculation(
                                      next,
                                      selectedLead.interactionDurationSeconds
                                    );
                                  }}
                                />
                                <span className="truncate">{label}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Contact & Consent Record */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm border-b border-slate-200 dark:border-slate-800 pb-5">
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400">WhatsApp / Phone</span>
                  <p className="font-mono-tabular font-medium text-slate-900 dark:text-white mt-0.5">
                    {selectedLead.countryCode} {selectedLead.phone || 'Not provided'}
                  </p>
                </div>
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400">Work Email</span>
                  <p className="font-medium text-slate-900 dark:text-white mt-0.5 break-all">
                    {selectedLead.email || 'Not provided'}
                  </p>
                </div>
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400">Campaign Source</span>
                  <p className="text-slate-800 dark:text-slate-200 mt-0.5">{selectedLead.campaignName}</p>
                </div>
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400">Requested Resources</span>
                  <p className="text-slate-800 dark:text-slate-200 mt-0.5">
                    {selectedLead.requestedResources.join(', ') || 'None'}
                  </p>
                </div>
              </div>

              {/* Notes & Follow-Up Tasks */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Notes</h3>
                  <form onSubmit={handleAddNote} className="flex gap-2">
                    <input
                      type="text"
                      value={noteText}
                      onChange={(e) => setNoteText(e.target.value)}
                      placeholder="Add stand note..."
                      className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-xs"
                    />
                    <button
                      type="submit"
                      className="px-3 py-2 rounded-lg bg-slate-900 dark:bg-[var(--brand)] text-[var(--brand-foreground)] text-xs font-medium"
                    >
                      Save
                    </button>
                  </form>
                  <div className="space-y-2">
                    {(selectedLead.notes || []).map((n) => (
                      <div key={n.id} className="p-3 rounded-lg bg-slate-50 dark:bg-[var(--dark-page)] text-xs">
                        <p className="text-slate-800 dark:text-slate-200">{n.text}</p>
                        <p className="text-slate-500 mt-1">
                          {n.author} · {n.createdAt}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Follow-Up Tasks</h3>
                  <form onSubmit={handleAddTask} className="flex gap-2">
                    <input
                      type="text"
                      value={taskTitle}
                      onChange={(e) => setTaskTitle(e.target.value)}
                      placeholder="Schedule task..."
                      className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-xs"
                    />
                    <button
                      type="submit"
                      className="px-3 py-2 rounded-lg bg-slate-900 dark:bg-[var(--brand)] text-[var(--brand-foreground)] text-xs font-medium"
                    >
                      Add
                    </button>
                  </form>
                  <div className="space-y-2">
                    {(selectedLead.tasks || []).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          const updated = selectedLead.tasks.map((x) =>
                            x.id === t.id ? { ...x, done: !x.done } : x
                          );
                          onUpdateLead(selectedLead.id, { tasks: updated });
                        }}
                        className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center gap-2.5 text-left text-xs"
                      >
                        {t.done ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        ) : (
                          <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                        <span className={t.done ? 'line-through text-slate-400' : 'text-slate-800 dark:text-slate-200'}>
                          {t.title}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Exhibition Meetings & Calendar Sync */}
              <div
                ref={meetingSectionRef}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[var(--dark-page)] p-4 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Calendar className="w-4 h-4 text-[var(--brand)]" />
                      Exhibition Meetings & Calendar Sync
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Schedule a stand or follow-up meeting and sync to Google Calendar, or send via Gmail / your phone’s app chooser.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <StatusLabel
                      tone={googleCalendarConnected ? 'success' : 'neutral'}
                      label={googleCalendarConnected ? 'Google Ready' : 'Google Not Linked'}
                    />
                    <StatusLabel
                      tone="info"
                      label="Gmail & Phone Ready"
                    />
                    {onOpenCalendarSettings && (
                      <button
                        type="button"
                        onClick={onOpenCalendarSettings}
                        className="text-[var(--brand)] font-medium hover:underline"
                      >
                        Settings
                      </button>
                    )}
                  </div>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!meetingForm.title.trim() || !meetingForm.date || !meetingForm.time) return;
                    setPendingSyncConfirmOpen(true);
                  }}
                  className="space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Meeting Title
                      </label>
                      <input
                        type="text"
                        required
                        value={meetingForm.title}
                        onChange={(e) => setMeetingForm({ ...meetingForm, title: e.target.value })}
                        placeholder="Booth demo or follow-up call"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-surface)] text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Date
                      </label>
                      <input
                        type="date"
                        required
                        value={meetingForm.date}
                        onChange={(e) => setMeetingForm({ ...meetingForm, date: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-surface)] text-xs font-mono-tabular"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                          Start Time
                        </label>
                        <input
                          type="time"
                          required
                          value={meetingForm.time}
                          onChange={(e) => setMeetingForm({ ...meetingForm, time: e.target.value })}
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-surface)] text-xs font-mono-tabular"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                          Duration
                        </label>
                        <Select
                          ariaLabel="Meeting duration"
                          size="sm"
                          value={String(meetingForm.durationMinutes)}
                          onChange={(val) =>
                            setMeetingForm({ ...meetingForm, durationMinutes: Number(val) || 30 })
                          }
                          options={[
                            { value: '15', label: '15m' },
                            { value: '30', label: '30m' },
                            { value: '45', label: '45m' },
                            { value: '60', label: '60m' },
                          ]}
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Location / Booth
                      </label>
                      <div className="relative">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={meetingForm.location}
                          onChange={(e) => setMeetingForm({ ...meetingForm, location: e.target.value })}
                          placeholder="Booth B-14 or Video Call"
                          className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-surface)] text-xs"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Sync To Staff Calendar
                      </label>
                      <Select
                        ariaLabel="Sync target calendar"
                        size="sm"
                        value={meetingForm.provider}
                        onChange={(val) =>
                          setMeetingForm({ ...meetingForm, provider: val as CalendarProvider })
                        }
                        options={[
                          {
                            value: 'google',
                            label: googleCalendarConnected
                              ? 'Google Calendar (Connected)'
                              : 'Google Calendar (Connect & Sync)',
                          },
                          { value: 'gmail', label: 'Gmail / Phone App Chooser' },
                          { value: 'local', label: 'Lead Record Only' },
                        ]}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Agenda / Notes
                    </label>
                    <input
                      type="text"
                      value={meetingForm.notes}
                      onChange={(e) => setMeetingForm({ ...meetingForm, notes: e.target.value })}
                      placeholder="Product demo, pricing walkthrough, decision-maker intro..."
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-surface)] text-xs"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Invitee: {selectedLead.email || 'No visitor email on record'}
                    </span>
                    <button
                      type="submit"
                      disabled={calendarSyncBusy}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--brand)] text-[var(--brand-foreground)] text-xs font-medium hover:bg-[var(--brand-hover)] disabled:opacity-60"
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      Schedule & Sync Meeting
                    </button>
                  </div>
                </form>

                {/* Scheduled Meetings List */}
                {(selectedLead.meetings || []).length > 0 && (
                  <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Scheduled Meetings ({selectedLead.meetings?.length})
                    </p>
                    {(selectedLead.meetings || []).map((mtg) => (
                      <div
                        key={mtg.id}
                        className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--dark-surface)] p-3 space-y-2 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 dark:text-white truncate">
                              {mtg.title}
                            </p>
                            <p className="text-slate-500 dark:text-slate-400 font-mono-tabular mt-0.5">
                              {new Date(mtg.startIso).toLocaleString([], {
                                dateStyle: 'medium',
                                timeStyle: 'short',
                              })}{' '}
                              · {mtg.location || 'Exhibition Stand'}
                            </p>
                          </div>
                          <StatusLabel
                            tone={
                              mtg.syncStatus === 'synced'
                                ? 'success'
                                : mtg.syncStatus === 'ics_exported'
                                ? 'info'
                                : 'neutral'
                            }
                            label={
                              mtg.provider === 'google'
                                ? 'Google Synced'
                                : mtg.provider === 'gmail'
                                ? 'Gmail / Mobile'
                                : 'Saved Locally'
                            }
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-3 pt-1">
                          {mtg.provider === 'google' && mtg.externalEventUrl && (
                            <a
                              href={mtg.externalEventUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[var(--brand)] font-medium hover:underline"
                            >
                              Open in Google Calendar
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              const mtgCalUrl = buildGoogleCalendarTemplateUrl({
                                title: mtg.title,
                                description: mtg.notes,
                                location: mtg.location,
                                startIso: mtg.startIso,
                                endIso: mtg.endIso,
                                timezone: mtg.timezone,
                                attendeeEmail: mtg.attendeeEmail,
                                attendeeName: selectedLead.fullName,
                              });
                              const formattedTime = new Date(mtg.startIso).toLocaleString([], {
                                dateStyle: 'medium',
                                timeStyle: 'short',
                              });
                              void openGmailOrPhoneChooser({
                                to: mtg.attendeeEmail,
                                subject: `Meeting Invitation: ${mtg.title}`,
                                body: `Hi ${selectedLead.fullName},\n\nLooking forward to our meeting:\n${mtg.title}\nWhen: ${formattedTime} (${mtg.timezone})\nLocation: ${mtg.location || 'Exhibition Stand'}\n${mtg.notes ? `\nAgenda: ${mtg.notes}` : ''}`,
                                calendarUrl: mtgCalUrl,
                              });
                            }}
                            className="inline-flex items-center gap-1 text-[var(--brand)] font-medium hover:underline"
                          >
                            <Mail className="w-3 h-3" />
                            Open in Gmail / Phone App
                          </button>
                          {mtg.provider !== 'google' && (
                            <a
                              href={buildGoogleCalendarTemplateUrl({
                                title: mtg.title,
                                description: mtg.notes,
                                location: mtg.location,
                                startIso: mtg.startIso,
                                endIso: mtg.endIso,
                                timezone: mtg.timezone,
                                attendeeEmail: mtg.attendeeEmail,
                                attendeeName: selectedLead.fullName,
                              })}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                            >
                              <Calendar className="w-3 h-3" />
                              Add to Google Calendar
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              downloadMeetingIcs({
                                uid: mtg.id,
                                title: mtg.title,
                                description: mtg.notes,
                                location: mtg.location,
                                startIso: mtg.startIso,
                                endIso: mtg.endIso,
                                timezone: mtg.timezone,
                                attendeeEmail: mtg.attendeeEmail,
                                attendeeName: selectedLead.fullName,
                                organizerEmail: mtg.organizerEmail,
                                organizerName: mtg.organizerName,
                              });
                              onToast('Downloaded .ics calendar invite', 'success');
                            }}
                            className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                          >
                            <Download className="w-3 h-3" />
                            Download .ics
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDeleteMeeting(mtg)}
                            className="inline-flex items-center gap-1 text-red-600 hover:text-red-700 ml-auto"
                          >
                            <Trash2 className="w-3 h-3" />
                            Cancel Meeting
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Activity Timeline */}
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
                  Activity & Delivery Timeline
                </h3>
                <div className="space-y-2.5 border-l border-slate-200 dark:border-slate-700 pl-4">
                  {(selectedLead.timeline || []).map((item) => (
                    <div key={item.id} className="text-xs">
                      <p className="font-medium text-slate-900 dark:text-white">{item.label}</p>
                      <p className="text-slate-600 dark:text-slate-400">{item.detail}</p>
                      <p className="text-slate-400 dark:text-slate-500 mt-0.5">{item.timestamp}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Compliance Controls */}
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => onAnonymizeLead(selectedLead)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900"
                >
                  <ShieldOff className="w-3.5 h-3.5" />
                  Anonymize PII (GDPR/KDPA)
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteOpen(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600 hover:text-red-700"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete Lead
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <Modal
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        title="Delete Lead Record"
        subtitle="This action permanently removes the lead and writes an immutable audit log entry."
      >
        <p className="text-sm text-slate-600 dark:text-slate-300 mb-6">
          Are you sure you want to permanently delete <strong>{selectedLead?.fullName}</strong>? Consider using Anonymize PII if you want to retain anonymized event conversion counts.
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setConfirmDeleteOpen(false)}
            className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={async () => {
              if (selectedLead) {
                await onDeleteLead(selectedLead);
                onSelectLead(null);
                setConfirmDeleteOpen(false);
              }
            }}
            className="px-4 py-2 rounded-lg bg-red-600 text-white text-sm font-medium hover:bg-red-700"
          >
            Delete Permanently
          </button>
        </div>
      </Modal>

      <Modal
        open={confirmBulkDeleteOpen}
        onClose={() => {
          if (!bulkProcessing) setConfirmBulkDeleteOpen(false);
        }}
        title={`Delete ${selectedIds.length} Selected Lead(s)`}
        subtitle="This action permanently removes the selected lead records and logs the deletion in the audit trail."
      >
        <p className="text-sm text-slate-600 dark:text-slate-300 mb-6">
          Are you sure you want to permanently delete{' '}
          <strong>{selectedIds.length}</strong> selected lead(s)
          {selectedIds.length > 0 && (
            <>
              {' '}(
              {leads
                .filter((l) => selectedIds.includes(l.id))
                .slice(0, 3)
                .map((l) => l.fullName)
                .join(', ')}
              {selectedIds.length > 3 ? `, and ${selectedIds.length - 3} more` : ''})
            </>
          )}
          ? This cannot be undone.
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            disabled={bulkProcessing}
            onClick={() => setConfirmBulkDeleteOpen(false)}
            className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={bulkProcessing}
            onClick={() => void handleBulkDeleteConfirmed()}
            className="px-4 py-2 rounded-lg bg-red-600 text-white text-sm font-medium hover:bg-red-700 disabled:opacity-50"
          >
            {bulkProcessing ? 'Deleting...' : `Delete ${selectedIds.length} Lead(s)`}
          </button>
        </div>
      </Modal>

      {/* Confirm Calendar Sync Modal */}
      <Modal
        open={pendingSyncConfirmOpen}
        onClose={() => {
          if (!calendarSyncBusy) setPendingSyncConfirmOpen(false);
        }}
        title="Confirm Calendar Event Sync"
        subtitle="Verify meeting details before creating this event on the staff calendar."
      >
        {selectedLead && (() => {
          const startDt = new Date(`${meetingForm.date}T${meetingForm.time}`);
          const validStart = !Number.isNaN(startDt.getTime());
          const endDt = validStart
            ? new Date(startDt.getTime() + meetingForm.durationMinutes * 60000)
            : new Date();
          const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
          const targetLabel =
            meetingForm.provider === 'google'
              ? 'Google Calendar'
              : meetingForm.provider === 'gmail'
              ? 'Gmail / Phone App Chooser'
              : 'Lead Record Only (No External Calendar)';

          return (
            <div className="space-y-4">
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[var(--dark-page)] p-4 space-y-2 text-xs">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  {meetingForm.title}
                </p>
                <p className="text-slate-600 dark:text-slate-300">
                  When:{' '}
                  <span className="font-mono-tabular font-medium">
                    {validStart ? startDt.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : 'Invalid date'} ({meetingForm.durationMinutes} min, {tz})
                  </span>
                </p>
                <p className="text-slate-600 dark:text-slate-300">
                  Location: <span className="font-medium">{meetingForm.location || 'Exhibition Stand'}</span>
                </p>
                <p className="text-slate-600 dark:text-slate-300">
                  Attendee: <span className="font-medium">{selectedLead.fullName}</span>
                  {selectedLead.email ? ` (${selectedLead.email})` : ' (No email invite will be sent)'}
                </p>
                <p className="text-slate-600 dark:text-slate-300">
                  Destination: <span className="font-semibold text-[var(--brand)]">{targetLabel}</span>
                </p>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={calendarSyncBusy}
                  onClick={() => setPendingSyncConfirmOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={calendarSyncBusy || !validStart}
                  onClick={async () => {
                    setCalendarSyncBusy(true);
                    try {
                      const startIso = startDt.toISOString();
                      const endIso = endDt.toISOString();
                      const meetingId = `mtg_${Date.now().toString(36)}`;
                      const organizer = members.find((m) => m.id === selectedLead.assignedTo) || members[0];
                      const payload = {
                        title: meetingForm.title.trim(),
                        description: [
                          meetingForm.notes.trim(),
                          `Lead Ref: ${selectedLead.referenceCode}`,
                          `Visitor: ${selectedLead.fullName}${selectedLead.company ? ` (${selectedLead.company})` : ''}`,
                          selectedLead.phone ? `Phone: ${selectedLead.countryCode} ${selectedLead.phone}` : '',
                        ]
                          .filter(Boolean)
                          .join('\n'),
                        location: meetingForm.location.trim() || 'Exhibition Booth',
                        startIso,
                        endIso,
                        timezone: tz,
                        attendeeEmail: selectedLead.email || undefined,
                        attendeeName: selectedLead.fullName,
                      };

                      let externalEventId = '';
                      let externalEventUrl = '';
                      let syncStatus: LeadMeeting['syncStatus'] = 'local_only';
                      const finalProvider: CalendarProvider = meetingForm.provider;

                      if (finalProvider === 'google') {
                        let token = getGoogleCalendarToken();
                        if (!token && onConnectGoogleCalendar) {
                          token = await onConnectGoogleCalendar();
                        }
                        if (!token) {
                          throw new Error('Connect Google Calendar first to sync this meeting.');
                        }
                        const created = await createGoogleCalendarEvent(token, payload);
                        externalEventId = created.id;
                        externalEventUrl = created.htmlLink;
                        syncStatus = 'synced';
                      } else if (finalProvider === 'gmail') {
                        const calendarUrl = buildGoogleCalendarTemplateUrl(payload);
                        const formattedWhen = startDt.toLocaleString([], {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        });
                        const emailBody = [
                          `Hi ${selectedLead.fullName},`,
                          '',
                          `Looking forward to our meeting: ${payload.title}`,
                          `When: ${formattedWhen} (${tz})`,
                          `Location: ${payload.location}`,
                          meetingForm.notes.trim() ? `Agenda: ${meetingForm.notes.trim()}` : '',
                        ]
                          .filter(Boolean)
                          .join('\n');

                        externalEventUrl = buildGmailComposeUrl({
                          to: payload.attendeeEmail,
                          subject: `Meeting Invitation: ${payload.title}`,
                          body: `${emailBody}\n\nAdd to Google Calendar: ${calendarUrl}`,
                        });
                        syncStatus = 'ics_exported';

                        await openGmailOrPhoneChooser({
                          to: payload.attendeeEmail,
                          subject: `Meeting Invitation: ${payload.title}`,
                          body: emailBody,
                          calendarUrl,
                        });
                      }

                      const newMeeting: LeadMeeting = {
                        id: meetingId,
                        title: payload.title,
                        startIso,
                        endIso,
                        timezone: tz,
                        location: payload.location,
                        notes: meetingForm.notes.trim(),
                        attendeeEmail: selectedLead.email || '',
                        organizerName: organizer?.name || 'Exhibition Team',
                        organizerEmail: organizer?.email || '',
                        provider: finalProvider,
                        externalEventId,
                        externalEventUrl,
                        syncStatus,
                        createdAt: new Date().toISOString(),
                      };

                      const nextMeetings = [...(selectedLead.meetings || []), newMeeting];
                      const nextTimeline = [
                        ...(selectedLead.timeline || []),
                        {
                          id: `tl_${Date.now()}`,
                          label: 'Exhibition Meeting Scheduled',
                          detail: `${payload.title} · ${targetLabel}`,
                          timestamp: 'Just now',
                        },
                      ];

                      await onUpdateLead(
                        selectedLead.id,
                        { meetings: nextMeetings, timeline: nextTimeline },
                        'Meeting Scheduled & Synced'
                      );
                      setPendingSyncConfirmOpen(false);
                      onToast(
                        syncStatus === 'synced'
                          ? `Meeting synced to ${targetLabel}`
                          : finalProvider === 'gmail'
                          ? 'Meeting saved & Gmail / device app chooser opened'
                          : 'Meeting saved to lead record',
                        'success'
                      );
                    } catch (err) {
                      onToast(
                        err instanceof Error ? err.message : 'Unable to sync calendar event',
                        'error'
                      );
                    } finally {
                      setCalendarSyncBusy(false);
                    }
                  }}
                  className="px-4 py-2 rounded-lg bg-[var(--brand)] text-[var(--brand-foreground)] text-sm font-medium hover:bg-[var(--brand-hover)] disabled:opacity-50"
                >
                  {calendarSyncBusy ? 'Syncing...' : 'Confirm & Sync Meeting'}
                </button>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* Confirm Meeting Cancellation / Calendar Deletion Modal */}
      <Modal
        open={Boolean(pendingDeleteMeeting)}
        onClose={() => {
          if (!calendarSyncBusy) setPendingDeleteMeeting(null);
        }}
        title="Cancel Scheduled Meeting"
        subtitle="Confirm removing this meeting from the lead record and any connected calendar."
      >
        {pendingDeleteMeeting && selectedLead && (
          <div className="space-y-5">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Cancel <strong>{pendingDeleteMeeting.title}</strong> scheduled for{' '}
              <span className="font-mono-tabular">
                {new Date(pendingDeleteMeeting.startIso).toLocaleString([], {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </span>
              ?
              {pendingDeleteMeeting.syncStatus === 'synced' &&
                pendingDeleteMeeting.provider === 'google' &&
                ' This will also attempt to delete the event from Google Calendar.'}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={calendarSyncBusy}
                onClick={() => setPendingDeleteMeeting(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm disabled:opacity-50"
              >
                Keep Meeting
              </button>
              <button
                type="button"
                disabled={calendarSyncBusy}
                onClick={async () => {
                  setCalendarSyncBusy(true);
                  try {
                    if (
                      pendingDeleteMeeting.provider === 'google' &&
                      pendingDeleteMeeting.externalEventId
                    ) {
                      const token = getGoogleCalendarToken();
                      if (token) {
                        await deleteGoogleCalendarEvent(token, pendingDeleteMeeting.externalEventId);
                      }
                    }

                    const nextMeetings = (selectedLead.meetings || []).filter(
                      (m) => m.id !== pendingDeleteMeeting.id
                    );
                    const nextTimeline = [
                      ...(selectedLead.timeline || []),
                      {
                        id: `tl_${Date.now()}`,
                        label: 'Meeting Cancelled',
                        detail: pendingDeleteMeeting.title,
                        timestamp: 'Just now',
                      },
                    ];
                    await onUpdateLead(
                      selectedLead.id,
                      { meetings: nextMeetings, timeline: nextTimeline },
                      'Meeting Cancelled'
                    );
                    setPendingDeleteMeeting(null);
                    onToast('Meeting cancelled and calendar updated', 'info');
                  } catch (err) {
                    onToast(
                      err instanceof Error ? err.message : 'Failed to cancel calendar event',
                      'error'
                    );
                  } finally {
                    setCalendarSyncBusy(false);
                  }
                }}
                className="px-4 py-2 rounded-lg bg-red-600 text-white text-sm font-medium hover:bg-red-700 disabled:opacity-50"
              >
                {calendarSyncBusy ? 'Cancelling...' : 'Confirm Cancellation'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
