import { WorkspaceHeading, WorkspaceMetric } from './ui/WorkspaceDesign';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence, useAnimate } from 'motion/react';
import { MOTION, prefersReducedMotion } from '../lib/motion';
import {
  Search,
  ArrowLeft,
  Download,
  Plus,
  RefreshCw,
  Phone,
  Mail,
  MessageCircle,
  MessageSquare,
  Sparkles,
  Tag,
  Check,
  Trash2,
  ShieldOff,
  X,
  CheckCircle2,
  Clock,
  Bookmark,
  Columns3,
  List,
  ChevronDown,
  Calendar,
  ExternalLink,
  MapPin,
  FileText,
  Upload,
  Pin,
  PinOff,
  StickyNote,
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
import { exportLeadsToPdfReport } from '../lib/pdfLeadReport';
import { localTaskDate, type LeadTaskChange } from '../lib/followUpTasks';
import type { PipelineStageChange } from '../lib/pipelineStageChange';
import {
  MAX_LEAD_TAGS,
  applyBatchTagMutation,
  buildSegmentationOptions,
  buildSuggestedTagGroups,
  dedupeTags,
  getLeadStandLocations,
  matchesSegmentationFilters,
  normalizeTagLabel,
  summarizeSelectionTags,
} from '../lib/leadSegmentation';
import { calculateLeadScore, DEFAULT_SCORING_RULES, formatDuration } from '../lib/scoring';
import { DEFAULT_RESOURCES } from '../lib/templates';
import { Modal, Select, StatusLabel, type ToastAction } from './ui/Primitives';
import { ImportLeadsModal } from './ImportLeadsModal';
import { QuickNotesDrawer } from './QuickNotesDrawer';
import {
  addQuickLeadNote,
  getPrimaryPinnedNote,
  sortLeadNotes,
  togglePinLeadNote,
} from '../lib/leadNotes';

interface LeadsWorkspaceProps {
  workspaceId: string;
  currentUserName?: string;
  taskViewer: { id: string; name: string };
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
  requestedLeadId?: string;
  onSelectLead: (lead: Lead | null) => void;
  onOpenCaptureModal: () => void;
  onImportLeads?: (payload: { leads: Lead[]; newEvents: EventItem[] }) => Promise<void>;
  onUpdateLead: (leadId: string, patch: Partial<Lead>, auditAction?: string) => Promise<void>;
  onChangeLeadStage: (change: PipelineStageChange, audit?: boolean) => Promise<boolean>;
  onChangeTask: (leadId: string, change: LeadTaskChange) => Promise<void>;
  onDeleteLead: (lead: Lead) => Promise<void>;
  onBulkDeleteLeads?: (leadsToDelete: Lead[]) => Promise<void>;
  onAnonymizeLead: (lead: Lead) => Promise<void>;
  googleCalendarConnected?: boolean;
  onConnectGoogleCalendar?: () => Promise<string | null>;
  onOpenCalendarSettings?: () => void;
  defaultMeetingDuration?: number;
  defaultCalendarProvider?: 'google' | 'gmail' | 'ask';
  includeBoothLocation?: boolean;
  onToast: (title: string, kind?: 'success' | 'error' | 'warning' | 'info', description?: string, action?: ToastAction) => void;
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

const SCORE_FILTER_OPTIONS = [
  { value: 'all', label: 'All Scores' },
  { value: 'hot', label: 'Hot (75+)' },
  { value: 'warm', label: 'Warm (45-74)' },
  { value: 'cold', label: 'Cold (<45)' },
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

type BoardArrival = {
  stage: LeadStage;
  directions: Record<string, 'forward' | 'backward'>;
  focusLeadId?: string;
};

function LeadStagePill({ stage, index = 0 }: { stage: LeadStage; index?: number }) {
  const reduceMotion = prefersReducedMotion();
  const [scope, animate] = useAnimate<HTMLSpanElement>();
  const prevStageRef = useRef<LeadStage>(stage);

  useEffect(() => {
    if (prevStageRef.current === stage) return;
    prevStageRef.current = stage;
    if (reduceMotion || !scope.current) return;
    void animate(
      scope.current,
      { scale: [0.92, 1.04, 1] },
      { duration: MOTION.durations.entrance / 1000, ease: [0.16, 1, 0.3, 1] }
    );
  }, [stage, animate, scope, reduceMotion]);

  const enterDelay = reduceMotion ? '0ms' : `${Math.min(index * 18, 160)}ms`;

  return (
    <span
      ref={scope}
      style={{ '--pill-enter-delay': enterDelay } as React.CSSProperties}
      className={`lead-stage-pill lead-stage-${stage}`}
    >
      {STAGE_META[stage].label}
    </span>
  );
}

export function LeadsWorkspace({
  workspaceId,
  currentUserName = 'Team Member',
  taskViewer,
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
  requestedLeadId,
  onSelectLead,
  onOpenCaptureModal,
  onImportLeads,
  onUpdateLead,
  onChangeLeadStage,
  onChangeTask,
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
  const [selectedInterests, setSelectedInterests] = useState<string[]>([]);
  const [selectedLocations, setSelectedLocations] = useState<string[]>([]);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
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
  const [boardArrival, setBoardArrival] = useState<BoardArrival | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const stageUpdates = useRef(new Set<string>());
  const [savedPresetName, setSavedPresetName] = useState('');
  const [presets, setPresets] = useState<{ name: string; stage: string; tier: string }[]>([
    { name: 'Hot Uncontacted', stage: 'new', tier: 'hot' },
    { name: 'Failed Deliveries', stage: 'all', tier: 'all' },
  ]);

  // Lead Profile Drawer & Tagging state
  const [noteText, setNoteText] = useState('');
  const [taskTitle, setTaskTitle] = useState('');
  const [addingTask, setAddingTask] = useState(false);
  const [detailTagInput, setDetailTagInput] = useState('');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [confirmBulkDeleteOpen, setConfirmBulkDeleteOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [quickNotesLeadId, setQuickNotesLeadId] = useState<string | null>(null);
  const [bulkTagModalOpen, setBulkTagModalOpen] = useState(false);
  const [bulkTagsToAdd, setBulkTagsToAdd] = useState<string[]>([]);
  const [bulkTagsToRemove, setBulkTagsToRemove] = useState<string[]>([]);
  const [bulkTagInput, setBulkTagInput] = useState('');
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
  const meetingSectionRef = useRef<HTMLDivElement>(null);
  const resultsSummaryRef = useRef<HTMLParagraphElement>(null);

  const boardVisible = viewMode === 'board' && !selectedLead && !requestedLeadId;
  useLayoutEffect(() => {
    if (!boardVisible || !boardArrival) return;
    const timer = window.setTimeout(() => setBoardArrival((current) => current === boardArrival ? null : current), 700);
    const board = boardRef.current;
    const column = board?.querySelector<HTMLElement>(`[data-board-stage="${boardArrival.stage}"]`);
    if (!board || !column) return () => window.clearTimeout(timer);

    const columnBounds = column.getBoundingClientRect();
    const boardBounds = board.getBoundingClientRect();
    if (columnBounds.left < boardBounds.left) board.scrollLeft += columnBounds.left - boardBounds.left;
    else if (columnBounds.right > boardBounds.right) board.scrollLeft += columnBounds.right - boardBounds.right;

    const cards = Array.from(column.querySelectorAll<HTMLElement>('[data-board-lead]'));
    const card = cards.find((item) => item.dataset.boardLead === boardArrival.focusLeadId)
      ?? cards.find((item) => item.hasAttribute('data-board-arrival'));
    const cardList = card?.parentElement;
    if (card && cardList) {
      const cardBounds = card.getBoundingClientRect();
      const listBounds = cardList.getBoundingClientRect();
      if (cardBounds.top < listBounds.top) cardList.scrollTop += cardBounds.top - listBounds.top;
      else if (cardBounds.bottom > listBounds.bottom) cardList.scrollTop += cardBounds.bottom - listBounds.bottom;
    }
    if (boardArrival.focusLeadId) card?.querySelector('select')?.focus({ preventScroll: true });

    return () => window.clearTimeout(timer);
  }, [boardArrival, boardVisible]);

  useEffect(() => {
    setNoteText('');
    setTaskTitle('');
    setDetailTagInput('');
    setConfirmDeleteOpen(false);
    setPendingSyncConfirmOpen(false);
    setPendingDeleteMeeting(null);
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

  const eventLeads = useMemo(
    () => (eventFilter === 'all' ? leads : leads.filter((l) => l.eventId === eventFilter)),
    [leads, eventFilter]
  );

  const segmentationOptions = useMemo(
    () =>
      buildSegmentationOptions(eventLeads, campaigns, events, {
        interests: selectedInterests,
        locations: selectedLocations,
        tags: selectedTags,
      }),
    [eventLeads, campaigns, events, selectedInterests, selectedLocations, selectedTags]
  );

  const suggestedTagGroups = useMemo(
    () => buildSuggestedTagGroups(leads, campaigns, events),
    [leads, campaigns, events]
  );

  const selectedLeadObjects = useMemo(() => {
    if (selectedIds.length === 0) return [];
    const idSet = new Set(selectedIds);
    return leads.filter((l) => idSet.has(l.id));
  }, [leads, selectedIds]);

  const selectionTagSummary = useMemo(
    () => summarizeSelectionTags(selectedLeadObjects),
    [selectedLeadObjects]
  );

  const quickNotesLead = useMemo(
    () => (quickNotesLeadId ? leads.find((l) => l.id === quickNotesLeadId) || null : null),
    [leads, quickNotesLeadId]
  );

  const toggleSegmentPill = (
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    value: string
  ) => {
    const clean = value.trim();
    if (!clean) return;
    setter((prev) =>
      prev.some((item) => item.toLowerCase() === clean.toLowerCase())
        ? prev.filter((item) => item.toLowerCase() !== clean.toLowerCase())
        : [...prev, clean]
    );
  };

  const clearAllFilters = () => {
    setEventFilter('all');
    setSearch('');
    setStageFilter('all');
    setTierFilter('all');
    setDeliveryFilter('all');
    setCampaignFilter('all');
    setSelectedInterests([]);
    setSelectedLocations([]);
    setSelectedTags([]);
  };

  const activeSegmentCount =
    selectedInterests.length + selectedLocations.length + selectedTags.length;
  const eventScope = eventFilter === 'all'
    ? 'All events'
    : events.find((event) => event.id === eventFilter)?.name || 'Unavailable event';
  const searchQuery = search.trim();
  const activeFilters: { name: string; value: string; remove: () => void }[] = [];
  if (searchQuery) activeFilters.push({ name: 'Search', value: searchQuery, remove: () => setSearch('') });
  if (stageFilter !== 'all') {
    activeFilters.push({ name: 'Stage', value: STAGE_META[stageFilter as LeadStage]?.label || stageFilter, remove: () => setStageFilter('all') });
  }
  if (tierFilter !== 'all') {
    const scoreLabel = SCORE_FILTER_OPTIONS.find(({ value }) => value === tierFilter)?.label || tierFilter;
    activeFilters.push({ name: 'Score', value: scoreLabel, remove: () => setTierFilter('all') });
  }
  if (campaignFilter !== 'all') {
    const campaignName = campaigns.find(({ id }) => id === campaignFilter)?.name || 'Unavailable campaign';
    activeFilters.push({ name: 'Campaign', value: campaignName, remove: () => setCampaignFilter('all') });
  }
  if (deliveryFilter !== 'all') {
    const deliveryLabel = deliveryFilter === 'failed' ? 'Failed' : deliveryFilter.replaceAll('_', ' ');
    activeFilters.push({ name: 'Delivery', value: deliveryLabel, remove: () => setDeliveryFilter('all') });
  }
  for (const value of selectedInterests) activeFilters.push({ name: 'Interest', value, remove: () => toggleSegmentPill(setSelectedInterests, value) });
  for (const value of selectedLocations) activeFilters.push({ name: 'Location', value, remove: () => toggleSegmentPill(setSelectedLocations, value) });
  for (const value of selectedTags) activeFilters.push({ name: 'Tag', value, remove: () => toggleSegmentPill(setSelectedTags, value) });

  const removeResultFilter = (event: React.MouseEvent<HTMLButtonElement>, remove: () => void) => {
    remove();
    if (event.detail === 0) resultsSummaryRef.current?.focus({ preventScroll: true });
  };

  const filteredLeads = useMemo(() => {
    let list = [...eventLeads];
    if (campaignFilter !== 'all') list = list.filter((l) => l.campaignId === campaignFilter);
    if (stageFilter !== 'all') list = list.filter((l) => (optimisticStages[l.id] ?? l.stage) === stageFilter);
    if (tierFilter !== 'all') list = list.filter((l) => l.scoreCategory === tierFilter);
    if (deliveryFilter !== 'all') list = list.filter((l) => l.deliveryStatus === deliveryFilter);

    if (activeSegmentCount > 0) {
      list = list.filter((l) =>
        matchesSegmentationFilters(
          l,
          {
            interests: selectedInterests,
            locations: selectedLocations,
            tags: selectedTags,
          },
          campaigns,
          events
        )
      );
    }

    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      list = list.filter((l) => {
        const standLocs = getLeadStandLocations(l, campaigns, events);
        return (
          l.fullName.toLowerCase().includes(q) ||
          l.company.toLowerCase().includes(q) ||
          l.phone.toLowerCase().includes(q) ||
          l.email.toLowerCase().includes(q) ||
          l.interests.some((i) => i.toLowerCase().includes(q)) ||
          (l.tags || []).some((t) => t.toLowerCase().includes(q)) ||
          standLocs.some((loc) => loc.toLowerCase().includes(q))
        );
      });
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
  }, [
    eventLeads,
    campaigns,
    events,
    optimisticStages,
    campaignFilter,
    stageFilter,
    tierFilter,
    deliveryFilter,
    selectedInterests,
    selectedLocations,
    selectedTags,
    activeSegmentCount,
    searchQuery,
    sortBy,
  ]);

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

  const handleMoveLeadStages = async (leadIds: string[], targetStage: LeadStage, source: 'drag' | 'card' | 'details' | 'bulk') => {
    const leadIdSet = new Set(leadIds);
    const moving = leads.filter((lead) => leadIdSet.has(lead.id) && lead.stage !== targetStage && !stageUpdates.current.has(lead.id));
    if (moving.length === 0) return;
    const toLabel = STAGE_META[targetStage]?.label || targetStage.replace('_', ' ');
    const optimistic = Object.fromEntries(moving.map(({ id }) => [id, targetStage]));
    const arrival: BoardArrival = {
      stage: targetStage,
      directions: Object.fromEntries(moving.map(({ id, stage }) => [id, STAGES.indexOf(stage) < STAGES.indexOf(targetStage) ? 'forward' : 'backward'])),
      focusLeadId: source === 'card' ? moving[0].id : undefined,
    };
    moving.forEach(({ id }) => stageUpdates.current.add(id));
    setOptimisticStages((prev) => ({ ...prev, ...optimistic }));
    setBoardArrival(arrival);
    const failures = new Set<string>();
    const saved: PipelineStageChange[] = [];
    try {
      for (const lead of moving) {
        const change: PipelineStageChange = {
          id: `tl_${crypto.randomUUID()}`,
          leadId: lead.id,
          from: lead.stage,
          to: targetStage,
          fromLabel: STAGE_META[lead.stage]?.label || lead.stage.replace('_', ' '),
          toLabel,
        };
        try {
          if (await onChangeLeadStage(change, source !== 'bulk')) saved.push(change);
          else failures.add(lead.id);
        } catch {
          failures.add(lead.id);
        }
      }
      if (failures.size > 0) {
        setBoardArrival((current) => {
          if (current !== arrival) return current;
          const directions = Object.fromEntries(Object.entries(current.directions).filter(([id]) => !failures.has(id)));
          return Object.keys(directions).length > 0 ? { ...current, directions } : null;
        });
      }
      if (saved.length > 0) {
        let available = saved;
        const undo: ToastAction = {
          label: 'Undo',
          run: async () => {
            const retry: PipelineStageChange[] = [];
            let undone = 0;
            let skipped = 0;
            for (const move of available) {
              try {
                const restored = await onChangeLeadStage({
                  id: `tl_${crypto.randomUUID()}`,
                  leadId: move.leadId,
                  from: move.to,
                  to: move.from,
                  fromLabel: move.toLabel,
                  toLabel: move.fromLabel,
                  undoOf: move.id,
                }, source !== 'bulk');
                if (restored) undone++;
                else skipped++;
              } catch {
                retry.push(move);
              }
            }
            available = retry;
            const messages = [
              undone > 0 && (source === 'bulk' ? `Undid ${undone} stage ${undone === 1 ? 'change' : 'changes'}.` : 'Stage move undone.'),
              skipped > 0 && (source === 'bulk' ? `Skipped ${skipped} changed or unavailable ${skipped === 1 ? 'lead' : 'leads'}.` : 'Undo skipped. The lead changed or is no longer available.'),
              retry.length > 0 && 'Couldn’t save the undo. Try again from the original notification.',
            ].filter((message): message is string => typeof message === 'string');
            onToast(messages[0], retry.length > 0 ? 'error' : skipped > 0 ? 'warning' : 'success', messages.slice(1).join(' '));
            return retry.length === 0;
          },
        };
        const title = failures.size > 0
          ? `Moved ${saved.length} of ${moving.length} leads to ${toLabel}`
          : source === 'bulk'
            ? `Moved ${saved.length} lead${saved.length === 1 ? '' : 's'} to ${toLabel}`
            : `Moved ${moving[0].fullName} to ${toLabel}`;
        onToast(title, failures.size > 0 ? 'warning' : 'success', undefined, undo);
      } else {
        onToast('Couldn’t change the pipeline stage', 'error');
      }
      if (source === 'bulk') setSelectedIds((current) => current.filter((id) => failures.has(id)));
    } finally {
      setOptimisticStages((prev) => {
        const next = { ...prev };
        moving.forEach(({ id }) => delete next[id]);
        return next;
      });
      moving.forEach(({ id }) => stageUpdates.current.delete(id));
    }
  };

  const handleBulkStage = async (stage: LeadStage) => {
    if (selectedIds.length === 0 || bulkProcessing) return;
    setBulkProcessing(true);
    try {
      await handleMoveLeadStages(selectedIds, stage, 'bulk');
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

  const handleOpenBulkTagModal = () => {
    setBulkTagsToAdd([]);
    setBulkTagsToRemove([]);
    setBulkTagInput('');
    setBulkTagModalOpen(true);
  };

  const handleStageBulkCustomTag = () => {
    const clean = normalizeTagLabel(bulkTagInput);
    if (!clean) return;
    setBulkTagsToRemove((prev) => prev.filter((t) => t.toLowerCase() !== clean.toLowerCase()));
    setBulkTagsToAdd((prev) =>
      prev.some((t) => t.toLowerCase() === clean.toLowerCase()) ? prev : [...prev, clean]
    );
    setBulkTagInput('');
  };

  const handleApplyBulkTags = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedLeadObjects.length === 0 || bulkProcessing) return;
    const pendingCustom = normalizeTagLabel(bulkTagInput);
    const effectiveAdds = pendingCustom
      ? dedupeTags([...bulkTagsToAdd, pendingCustom])
      : bulkTagsToAdd;

    if (effectiveAdds.length === 0 && bulkTagsToRemove.length === 0) {
      setBulkTagModalOpen(false);
      return;
    }

    setBulkProcessing(true);
    let truncatedCount = 0;
    try {
      await Promise.all(
        selectedLeadObjects.map(async (lead) => {
          const { nextTags, truncated } = applyBatchTagMutation(
            lead.tags,
            effectiveAdds,
            bulkTagsToRemove
          );
          if (truncated) truncatedCount += 1;
          await onUpdateLead(lead.id, { tags: nextTags }, 'Lead Tags Updated');
        })
      );
      setBulkTagModalOpen(false);
      setBulkTagsToAdd([]);
      setBulkTagsToRemove([]);
      setBulkTagInput('');
      if (truncatedCount > 0) {
        onToast(
          `Updated tags on ${selectedLeadObjects.length} lead(s)`,
          'warning',
          `${truncatedCount} lead(s) reached the maximum of ${MAX_LEAD_TAGS} tags.`
        );
      } else {
        onToast(`Updated tags on ${selectedLeadObjects.length} lead(s)`, 'success');
      }
    } finally {
      setBulkProcessing(false);
    }
  };

  const handleSingleLeadAddTag = async (rawTag: string) => {
    if (!selectedLead) return;
    const clean = normalizeTagLabel(rawTag);
    if (!clean) return;
    const current = dedupeTags(selectedLead.tags || []);
    if (current.some((t) => t.toLowerCase() === clean.toLowerCase())) {
      setDetailTagInput('');
      return;
    }
    if (current.length >= MAX_LEAD_TAGS) {
      onToast(`Maximum ${MAX_LEAD_TAGS} tags per lead`, 'warning');
      return;
    }
    const nextTags = [...current, clean];
    await onUpdateLead(selectedLead.id, { tags: nextTags }, 'Lead Tags Updated');
    setDetailTagInput('');
    onToast(`Added tag "${clean}"`, 'success');
  };

  const handleSingleLeadRemoveTag = async (tagToRemove: string) => {
    if (!selectedLead) return;
    const nextTags = (selectedLead.tags || []).filter(
      (t) => t.toLowerCase() !== tagToRemove.toLowerCase()
    );
    await onUpdateLead(selectedLead.id, { tags: nextTags }, 'Lead Tags Updated');
    onToast(`Removed tag "${tagToRemove}"`, 'info');
  };

  const handleExportSelected = () => {
    const target = selectedIds.length > 0 ? leads.filter((l) => selectedIds.includes(l.id)) : filteredLeads;
    exportLeadsToCsv(target, `kapt-leads-${new Date().toISOString().slice(0, 10)}.csv`);
    onToast(`Exported ${target.length} lead(s) to CSV`, 'success');
  };

  const handleExportPdfReport = () => {
    const target = selectedIds.length > 0 ? leads.filter((l) => selectedIds.includes(l.id)) : filteredLeads;
    if (target.length === 0) {
      onToast('No leads available to export', 'warning');
      return;
    }
    exportLeadsToPdfReport({
      leads: target,
      events,
      campaigns,
      activeEvent,
      eventFilter,
      filename: `kapt-leads-report-${new Date().toISOString().slice(0, 10)}.pdf`,
    });
    onToast(`Exported ${target.length} lead(s) to PDF report`, 'success');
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
    const { nextNotes } = addQuickLeadNote(selectedLead.notes || [], {
      text: noteText,
      author: currentUserName,
      createdAt: 'Just now',
    });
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
    if (!selectedLead || !taskTitle.trim() || addingTask) return;
    const leadMember = members.find((member) => member.id === selectedLead.assignedTo);
    setAddingTask(true);
    try {
      await onChangeTask(selectedLead.id, {
        type: 'add',
        task: {
          id: crypto.randomUUID(),
          title: taskTitle.trim(),
          dueDate: localTaskDate(new Date(), 1),
          done: false,
          assignee: leadMember?.name || selectedLead.assignedName || taskViewer.name,
          assigneeId: selectedLead.assignedTo || taskViewer.id,
        },
      });
      setTaskTitle('');
      onToast('Follow-up task scheduled', 'success');
    } catch {
      onToast('Couldn’t add the follow-up task', 'error');
    } finally {
      setAddingTask(false);
    }
  };

  const summaryCards = (
    <section className="workspace-metrics" aria-label="Lead summary">
      <WorkspaceMetric label="Total leads" value={leadSummary.total} detail={`${filteredLeads.length} in current view`} />
      <WorkspaceMetric label="Hot opportunities" value={leadSummary.hot} detail="Prioritise today" tone="pink" />
      <WorkspaceMetric label="Awaiting follow-up" value={leadSummary.awaitingFollowUp} detail="New or unassigned" tone="sand" />
      <WorkspaceMetric label="Sales-ready" value={`${leadSummary.qualificationRate}%`} detail={`${leadSummary.qualified} qualified leads`} tone="ice" />
    </section>
  );

  return (
    <div className={`workspace-refined leads-refined ${selectedLead || requestedLeadId ? 'lead-page-active' : ''}`} >
      <div className="leads-list-page space-y-3" hidden={Boolean(selectedLead || requestedLeadId)}>
      <WorkspaceHeading title="Leads">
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

              {onImportLeads && (
                <button
                  type="button"
                  onClick={() => setImportModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[var(--dark-surface)] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Import CSV
                </button>
              )}

              <button
                type="button"
                onClick={handleExportSelected}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[var(--dark-surface)] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV ({selectedIds.length > 0 ? selectedIds.length : filteredLeads.length})
              </button>

              <button
                type="button"
                onClick={handleExportPdfReport}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[var(--dark-surface)] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5" />
                Export PDF
              </button>

            </div>
      </WorkspaceHeading>
      {viewMode === 'board' ? (
        <details className="lead-board-summary">
          <summary>
            <span>Lead summary</span>{' '}
            <span className="lead-board-summary-count">{leadSummary.total} total · {leadSummary.hot} hot · {leadSummary.awaitingFollowUp} awaiting follow-up</span>
          </summary>
          {summaryCards}
        </details>
      ) : summaryCards}

      <div className="leads-toolbar no-print" role="region" aria-label="Lead list controls">
        <div className="leads-toolbar-search relative">
          <Search aria-hidden="true" className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            aria-label="Search leads"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search leads…"
            className="w-full pl-9 pr-3 rounded-lg border text-sm outline-none focus:ring-2 focus:ring-[var(--brand)]/30 focus:border-[var(--brand)]"
          />
        </div>
        <div className="leads-toolbar-actions">
          <div
            className="inline-flex rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-surface)] p-0.5"
            role="group"
            aria-label="Leads view mode"
          >
            <button
              type="button"
              onClick={() => handleChangeViewMode('table')}
              aria-pressed={viewMode === 'table'}
              className={`inline-flex items-center gap-1 px-2.5 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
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
              className={`inline-flex items-center gap-1 px-2.5 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                viewMode === 'board'
                  ? 'bg-[var(--brand)] text-[var(--brand-foreground)]'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Columns3 className="w-3.5 h-3.5" />
              Board
            </button>
          </div>
          <button
            type="button"
            onClick={onOpenCaptureModal}
            className="leads-toolbar-capture inline-flex items-center gap-1.5 px-3 rounded-lg bg-[var(--brand)] text-[var(--brand-foreground)] text-xs font-semibold hover:bg-[var(--brand-hover)] whitespace-nowrap"
          >
            <Plus aria-hidden="true" className="w-4 h-4" />
            Capture lead
          </button>
        </div>
      </div>

      <div className="workspace-filter-panel leads-filters rounded-xl space-y-2">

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

        <div className="leads-filter-row">
          <Select ariaLabel="Filter by event" value={eventFilter} onChange={setEventFilter} size="sm" options={[{ value: 'all', label: 'All Events' }, ...events.map((e) => ({ value: e.id, label: e.name }))]} />
          <Select ariaLabel="Filter by stage" value={stageFilter} onChange={setStageFilter} size="sm" options={[{ value: 'all', label: 'All Stages' }, ...STAGES.map((st) => ({ value: st, label: STAGE_META[st].label }))]} />
        </div>

        <details className="lead-filter-details">
          <summary className="cursor-pointer text-xs font-medium text-[var(--text-secondary)] py-1.5">More filters & saved views{(tierFilter !== 'all' || deliveryFilter !== 'all' || campaignFilter !== 'all' || activeSegmentCount > 0) ? ' · Active filters' : ''}</summary>
        {(segmentationOptions.interests.length > 0 ||
          segmentationOptions.standLocations.length > 0 ||
          segmentationOptions.tags.length > 0) && (
          <section className="lead-segment-bar" aria-label="Segment leads by interest, stand location, and tags">
            <div className="lead-segment-bar-header">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                Segment leads{activeSegmentCount > 0 ? ` · ${activeSegmentCount} active` : ''}
              </span>
              {activeSegmentCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedInterests([]);
                    setSelectedLocations([]);
                    setSelectedTags([]);
                  }}
                  className="text-xs font-medium text-[var(--brand)] hover:underline"
                >
                  Clear segments
                </button>
              )}
            </div>

            {segmentationOptions.interests.length > 0 && (
              <div className="lead-segment-row">
                <span className="lead-segment-label">Product interest</span>
                <div className="lead-segment-pills">
                  {segmentationOptions.interests.map((opt) => {
                    const active = selectedInterests.some(
                      (x) => x.toLowerCase() === opt.label.toLowerCase()
                    );
                    return (
                      <button
                        key={opt.label}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleSegmentPill(setSelectedInterests, opt.label)}
                        className="lead-segment-pill"
                      >
                        {active && <Check className="w-3 h-3 shrink-0" />}
                        <span>{opt.label}</span>
                        <span className="lead-segment-count">{opt.count}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {segmentationOptions.standLocations.length > 0 && (
              <div className="lead-segment-row">
                <span className="lead-segment-label">Stand location</span>
                <div className="lead-segment-pills">
                  {segmentationOptions.standLocations.map((opt) => {
                    const active = selectedLocations.some(
                      (x) => x.toLowerCase() === opt.label.toLowerCase()
                    );
                    return (
                      <button
                        key={opt.label}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleSegmentPill(setSelectedLocations, opt.label)}
                        className="lead-segment-pill"
                      >
                        {active ? (
                          <Check className="w-3 h-3 shrink-0" />
                        ) : (
                          <MapPin className="w-3 h-3 shrink-0 opacity-70" />
                        )}
                        <span>{opt.label}</span>
                        <span className="lead-segment-count">{opt.count}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {segmentationOptions.tags.length > 0 && (
              <div className="lead-segment-row">
                <span className="lead-segment-label">Tags</span>
                <div className="lead-segment-pills">
                  {segmentationOptions.tags.map((opt) => {
                    const active = selectedTags.some(
                      (x) => x.toLowerCase() === opt.label.toLowerCase()
                    );
                    return (
                      <button
                        key={opt.label}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleSegmentPill(setSelectedTags, opt.label)}
                        className="lead-segment-pill"
                      >
                        {active ? (
                          <Check className="w-3 h-3 shrink-0" />
                        ) : (
                          <Tag className="w-3 h-3 shrink-0 opacity-70" />
                        )}
                        <span>{opt.label}</span>
                        <span className="lead-segment-count">{opt.count}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 py-3">
          <div><Select ariaLabel="Filter by score tier" value={tierFilter} onChange={setTierFilter} size="sm" options={SCORE_FILTER_OPTIONS} /></div>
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
              onClick={handleOpenBulkTagModal}
              disabled={bulkProcessing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-xs font-medium text-white disabled:opacity-50"
            >
              <Tag className="w-3.5 h-3.5" />
              Tag leads
            </button>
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
              onClick={handleExportPdfReport}
              disabled={bulkProcessing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-xs font-medium text-white disabled:opacity-50"
            >
              <FileText className="w-3.5 h-3.5" />
              Export PDF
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

      <div className="leads-results-bar" role="region" aria-label="Lead results summary">
        <div className="leads-results-scope">
          {eventFilter === 'all' ? (
            <strong>{eventScope}</strong>
          ) : (
            <button
              type="button"
              className="leads-filter-chip"
              aria-label={`Remove event filter ${eventScope}`}
              onClick={(event) => removeResultFilter(event, () => setEventFilter('all'))}
            >
              <strong>{eventScope}</strong>
              <X className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </button>
          )}
          <p className="leads-result-count" role="status" ref={resultsSummaryRef} tabIndex={-1}>
            <span className="sr-only">{eventScope}. </span>
            {filteredLeads.length === eventLeads.length
              ? `${filteredLeads.length} ${filteredLeads.length === 1 ? 'lead' : 'leads'}`
              : `${filteredLeads.length} of ${eventLeads.length} leads`}
          </p>
        </div>
        {(eventFilter !== 'all' || activeFilters.length > 0) && (
          <div className="leads-active-filters" role="group" aria-label="Active filters">
            {activeFilters.map(({ name, value, remove }) => (
              <button
                key={`${name}:${value}`}
                type="button"
                className="leads-filter-chip"
                aria-label={`Remove ${name.toLowerCase()} filter ${value}`}
                onClick={(event) => removeResultFilter(event, remove)}
              >
                <span>{name} <strong>{value}</strong></span>
                <X className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              </button>
            ))}
            <button
              type="button"
              className="leads-clear-filters"
              onClick={(event) => removeResultFilter(event, clearAllFilters)}
            >
              Clear filters
            </button>
          </div>
        )}
      </div>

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
              {onImportLeads && (
                <button
                  type="button"
                  onClick={() => setImportModalOpen(true)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Upload className="w-4 h-4" />
                  Import CSV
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
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>
              Drag cards to change stages. Select cards for bulk actions.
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
            </div>
          </div>

          <div ref={boardRef} className="flex gap-3 overflow-x-auto pb-3 items-start">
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
                  data-board-stage={stage}
                  data-board-highlight={boardArrival?.stage === stage ? '' : undefined}
                  onDragOver={(e) => {
                    if (!draggedLeadId) return;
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
                    if (!draggedLeadId) return;
                    e.preventDefault();
                    setDragOverStage(null);
                    setDraggedLeadId(null);
                    void handleMoveLeadStages([draggedLeadId], stage, 'drag');
                  }}
                  className={`lead-board-column shrink-0 rounded-xl border border-t-4 ${meta.borderTop} flex flex-col transition-colors ${
                    isDropTarget
                      ? 'border-[var(--border-default)] bg-[var(--brand-soft)] dark:bg-blue-950/25 shadow-[var(--shadow-xs)]'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[var(--dark-page)]/70'
                  }`}
                >
                  {/* Column Header */}
                  <div className="px-3 py-2 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2">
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
                  <div className="p-2 space-y-2 overflow-y-auto flex-1">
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
                        const isMoving = optimisticStages[lead.id] !== undefined;
                        return (
                          <div
                            key={lead.id}
                            data-board-lead={lead.id}
                            data-board-arrival={boardArrival?.stage === stage ? boardArrival.directions[lead.id] : undefined}
                            draggable={!isMoving}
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
                              onSelectLead(lead);
                            }}
                            className={`lead-board-card group rounded-lg border bg-white dark:bg-[var(--dark-surface)] p-2.5 cursor-grab active:cursor-grabbing transition-colors select-none ${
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
                                <label className="lead-board-stage-menu" title="Change stage" onClick={(event) => event.stopPropagation()}>
                                  <ChevronDown className="w-4 h-4" aria-hidden="true" />
                                  <select
                                    aria-label={`Change stage for ${lead.fullName}`}
                                    aria-disabled={isMoving}
                                    value={stage}
                                    onChange={(event) => void handleMoveLeadStages([lead.id], event.target.value as LeadStage, 'card')}
                                  >
                                    {STAGES.map((option) => <option key={option} value={option}>{STAGE_META[option].label}</option>)}
                                  </select>
                                </label>
                              </div>
                            </div>

                            {(lead.tags || []).length > 0 && (
                              <div className="lead-inline-tags" onClick={(e) => e.stopPropagation()}>
                                {(lead.tags || []).slice(0, 3).map((tag) => {
                                  const isTagFiltered = selectedTags.some(
                                    (t) => t.toLowerCase() === tag.toLowerCase()
                                  );
                                  return (
                                    <button
                                      key={tag}
                                      type="button"
                                      aria-pressed={isTagFiltered}
                                      onClick={() => toggleSegmentPill(setSelectedTags, tag)}
                                      className="lead-inline-tag"
                                      title={`Filter by tag "${tag}"`}
                                    >
                                      {tag}
                                    </button>
                                  );
                                })}
                                {(lead.tags || []).length > 3 && (
                                  <span className="text-[11px] text-slate-400">
                                    +{(lead.tags || []).length - 3}
                                  </span>
                                )}
                              </div>
                            )}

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
                  <th className="py-3 pr-4">Contact</th>
                  <th className="py-3 pr-4">Owner</th>
                  <th className="py-3 pr-4">Stage</th>
                  <th className="py-3 pr-4">Follow-up note</th>
                  <th className="py-3 pr-4 text-right">Priority</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                <AnimatePresence initial={false}>
                {filteredLeads.map((lead, rowIndex) => {
                  const isSelected = selectedIds.includes(lead.id);
                  const pinnedNote = getPrimaryPinnedNote(lead.notes);
                  const notesCount = (lead.notes || []).length;
                  return (
                  <motion.tr
                    key={lead.id}
                    tabIndex={0}
                    aria-label={`Open ${lead.fullName}`}
                    onClick={(e) => {
                      if ((e.target as HTMLElement).closest('input, button, a, label')) return;
                      onSelectLead(lead);
                    }}
                    onKeyDown={(e) => {
                      if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault();
                        onSelectLead(lead);
                      }
                    }}
                    layout
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.24, ease: [0.32, 0.72, 0, 1] }}
                    className={`cursor-pointer transition-colors lead-highlight ${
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
                    <td className="py-3.5 pr-4">
                      <a href={`#/leads/${encodeURIComponent(lead.id)}`} onClick={(e) => {
                        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                        e.preventDefault(); onSelectLead(lead);
                      }} className="font-medium text-slate-900 dark:text-white">{lead.fullName}</a>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {[
                          lead.company || 'Individual',
                          getLeadStandLocations(lead, campaigns, events)[0],
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                      {(lead.tags || []).length > 0 && (
                        <div className="lead-inline-tags">
                          {(lead.tags || []).slice(0, 3).map((tag) => {
                            const isTagFiltered = selectedTags.some(
                              (t) => t.toLowerCase() === tag.toLowerCase()
                            );
                            return (
                              <button
                                key={tag}
                                type="button"
                                aria-pressed={isTagFiltered}
                                onClick={() => toggleSegmentPill(setSelectedTags, tag)}
                                className="lead-inline-tag"
                                title={`Filter by tag "${tag}"`}
                              >
                                {tag}
                              </button>
                            );
                          })}
                          {(lead.tags || []).length > 3 && (
                            <span className="text-[11px] text-slate-400">
                              +{(lead.tags || []).length - 3}
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 pr-4 text-xs text-slate-700 dark:text-slate-300">
                      {lead.assignedName || 'Unassigned'}
                    </td>
                    <td className="py-3.5 pr-4">
                      <div className="flex flex-col gap-0.5">
                        <LeadStagePill stage={lead.stage} index={rowIndex} />
                        {lead.deliveryStatus === 'failed' && <span className="text-[11px] text-[var(--danger)] mt-1">Delivery needs attention</span>}
                      </div>
                    </td>
                    <td className="py-3.5 pr-4 max-w-[230px]">
                      <button
                        type="button"
                        aria-label={`Quick notes for ${lead.fullName}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setQuickNotesLeadId(lead.id);
                        }}
                        className={`inline-flex items-center gap-1.5 min-h-[34px] max-w-full px-2.5 py-1.5 rounded-lg border text-xs transition-colors ${
                          pinnedNote
                            ? 'border-amber-200 dark:border-amber-800/70 bg-amber-50/75 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 hover:border-amber-300'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                        }`}
                      >
                        {pinnedNote ? (
                          <>
                            <Pin className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                            <span className="truncate">{pinnedNote.text}</span>
                            {notesCount > 1 && (
                              <span className="font-mono-tabular text-[10px] opacity-70 shrink-0">
                                +{notesCount - 1}
                              </span>
                            )}
                          </>
                        ) : (
                          <>
                            <StickyNote className="w-3.5 h-3.5 shrink-0 opacity-75" />
                            <span className="whitespace-nowrap">
                              {notesCount > 0 ? `${notesCount} note${notesCount === 1 ? '' : 's'}` : 'Quick note'}
                            </span>
                          </>
                        )}
                      </button>
                    </td>
                    <td className="py-3.5 pr-4 text-right font-mono-tabular">
                      <span className="text-xs font-medium capitalize text-slate-700 dark:text-slate-300" title={`Score: ${lead.score}`}>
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
                onClick={(e) => {
                  if ((e.target as HTMLElement).closest('input, button, a, label')) return;
                  onSelectLead(lead);
                }}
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
                {(lead.tags || []).length > 0 && (
                  <div className="lead-inline-tags">
                    {(lead.tags || []).map((tag) => {
                      const isTagFiltered = selectedTags.some(
                        (t) => t.toLowerCase() === tag.toLowerCase()
                      );
                      return (
                        <button
                          key={tag}
                          type="button"
                          aria-pressed={isTagFiltered}
                          onClick={() => toggleSegmentPill(setSelectedTags, tag)}
                          className="lead-inline-tag"
                        >
                          {tag}
                        </button>
                      );
                    })}
                  </div>
                )}
                {(() => {
                  const pinnedNote = getPrimaryPinnedNote(lead.notes);
                  if (!pinnedNote) return null;
                  return (
                    <button
                      type="button"
                      onClick={() => setQuickNotesLeadId(lead.id)}
                      className="w-full text-left px-3 py-2 rounded-lg border border-amber-200 dark:border-amber-800/70 bg-amber-50/75 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2"
                    >
                      <Pin className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                      <span className="truncate">{pinnedNote.text}</span>
                    </button>
                  );
                })()}
                <div className="mobile-lead-actions flex flex-wrap items-center justify-between gap-3 text-xs">
                  <StatusLabel
                    tone={lead.deliveryStatus === 'failed' ? 'error' : 'success'}
                    label={`${lead.stage.replace('_', ' ')} · ${lead.deliveryChannel}`}
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setQuickNotesLeadId(lead.id)}
                      className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                      aria-label={`Quick notes for ${lead.fullName}`}
                    >
                      <StickyNote className="w-4 h-4" />
                    </button>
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

      </div>

      {requestedLeadId && !selectedLead && <section className="lead-unavailable">
        <button type="button" className="lead-back-button" onClick={() => onSelectLead(null)}><ArrowLeft className="w-4 h-4" /> Back to leads</button>
        <WorkspaceHeading title="Lead unavailable" description="This lead may have been deleted or is no longer available in this workspace." />
      </section>}

      {selectedLead && (
        <article className="lead-detail-page" aria-label={`${selectedLead.fullName} lead details`}>
          <nav className="lead-page-breadcrumb" aria-label="Lead navigation">
            <button type="button" className="lead-back-button" onClick={() => onSelectLead(null)}><ArrowLeft className="w-4 h-4" /> Back to leads</button>
            <span aria-hidden="true">/</span><span>Lead details</span><span className="ml-auto">{selectedLead.referenceCode}</span>
          </nav>
          <WorkspaceHeading title={selectedLead.fullName} description={[selectedLead.company, selectedLead.position].filter(Boolean).join(' · ') || 'Lead profile'}>
            {selectedLead.phone && <a className="reference-button" href={`tel:${selectedLead.countryCode}${selectedLead.phone}`}><Phone className="w-4 h-4" /> Call</a>}
            {selectedLead.email && <a className="reference-button" href={`mailto:${selectedLead.email}`}><Mail className="w-4 h-4" /> Email</a>}
            {selectedLead.phone && <a className="reference-button reference-button-dark" href={`https://wa.me/${`${selectedLead.countryCode}${selectedLead.phone}`.replace(/\D/g,'')}`} target="_blank" rel="noreferrer"><MessageCircle className="w-4 h-4" /> WhatsApp</a>}
          </WorkspaceHeading>
            <div className="lead-detail-content">
              <section className="space-y-6">
                <h2>At a glance</h2>
                <div className="grid grid-cols-2 sm:grid-cols-4 border border-[var(--border-default)] divide-x divide-[var(--border-default)]">
                  {[['Lead owner', selectedLead.assignedName || 'Unassigned'], ['Company',selectedLead.company || 'Not provided'], ['Campaign',selectedLead.campaignName], ['Score',`${selectedLead.score} · ${selectedLead.scoreCategory}`]].map(([label,value])=><div key={label} className="p-3 min-w-0"><p className="text-[11px] text-[var(--text-tertiary)] mb-2">{label}</p><p className="text-sm truncate" title={value}>{value}</p></div>)}
                </div>
                <div className="border border-[var(--border-default)] p-5">
                  <div className="flex justify-between text-sm mb-4"><span className="font-medium">Pipeline progress</span><span className="text-[var(--text-secondary)]">{STAGE_META[selectedLead.stage].label}</span></div>
                  <div className="h-2 rounded-full bg-emerald-100 dark:bg-emerald-950 overflow-hidden"><div className="h-full rounded-full bg-emerald-500" style={{width:`${['lost','disqualified'].includes(selectedLead.stage) ? 0 : Math.round((STAGES.indexOf(selectedLead.stage)+1)/6*100)}%`}} /></div>
                  <p className="text-[11px] text-[var(--text-tertiary)] mt-3">{selectedLead.position || 'Role not provided'} · {selectedLead.referenceCode}</p>
                </div>
              </section>
              {/* Stage & Assignment Controls */}
              <div className="lead-page-manage grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Pipeline Stage
                  </label>
                  <Select
                    ariaLabel="Pipeline Stage"
                    value={optimisticStages[selectedLead.id] ?? selectedLead.stage}
                    disabled={optimisticStages[selectedLead.id] !== undefined}
                    onChange={(val) => void handleMoveLeadStages([selectedLead.id], val as LeadStage, 'details')}
                    options={STAGES.map((st) => ({
                      value: st,
                      label: STAGE_META[st].label,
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

                <div className="lead-detail-tags space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Lead Tags ({(selectedLead.tags || []).length}/{MAX_LEAD_TAGS})
                    </label>
                    <span className="text-[11px] text-slate-400 dark:text-slate-500">
                      {getLeadStandLocations(selectedLead, campaigns, events).join(' · ')}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {(selectedLead.tags || []).length === 0 ? (
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        No tags yet. Add a custom tag or pick one below.
                      </span>
                    ) : (
                      (selectedLead.tags || []).map((tag) => (
                        <span key={tag} className="lead-tag-chip">
                          <span>{tag}</span>
                          <button
                            type="button"
                            onClick={() => void handleSingleLeadRemoveTag(tag)}
                            aria-label={`Remove tag ${tag}`}
                            className="lead-tag-chip-remove"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))
                    )}
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void handleSingleLeadAddTag(detailTagInput);
                    }}
                    className="flex flex-wrap gap-2"
                  >
                    <input
                      type="text"
                      value={detailTagInput}
                      onChange={(e) => setDetailTagInput(e.target.value)}
                      placeholder="Add tag (e.g. VIP, Solar, Hall A)..."
                      className="flex-1 min-w-[180px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-xs"
                    />
                    <button
                      type="submit"
                      disabled={!detailTagInput.trim()}
                      className="px-4 py-2 rounded-lg bg-[var(--brand)] text-[var(--brand-foreground)] text-xs font-medium disabled:opacity-50"
                    >
                      Add tag
                    </button>
                  </form>

                  {(() => {
                    const currentSet = new Set((selectedLead.tags || []).map((t) => t.toLowerCase()));
                    const quickCandidates = Array.from(
                      new Set([
                        ...suggestedTagGroups.workspaceTags,
                        ...(selectedLead.interests || []),
                        ...getLeadStandLocations(selectedLead, campaigns, events),
                      ])
                    )
                      .filter((t) => t.trim() && !currentSet.has(t.trim().toLowerCase()))
                      .slice(0, 10);
                    if (quickCandidates.length === 0) return null;
                    return (
                      <div className="lead-segment-pills">
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 mr-1">
                          Quick add:
                        </span>
                        {quickCandidates.map((candidate) => (
                          <button
                            key={candidate}
                            type="button"
                            onClick={() => void handleSingleLeadAddTag(candidate)}
                            className="lead-inline-tag"
                          >
                            <Plus className="w-3 h-3" />
                            <span>{candidate}</span>
                          </button>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              </div>

              <details className="lead-detail-extra"><summary>Resources, contact details & scoring</summary>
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

              </details>
              {/* Activity Timeline */}
              <section className="lead-page-activity">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
                  Latest activity <span className="lead-section-count">{selectedLead.timeline?.length || 0}</span>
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
              </section>

              {/* Notes & Follow-Up Tasks */}
              <section className="lead-page-followup space-y-6">
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Notes <span className="lead-section-count">{selectedLead.notes?.length || 0}</span></h3>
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
                    {sortLeadNotes(selectedLead.notes || []).map((n) => (
                      <div
                        key={n.id}
                        className={`p-3 rounded-lg text-xs border ${
                          n.pinned
                            ? 'border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/25'
                            : 'border-transparent bg-slate-50 dark:bg-[var(--dark-page)]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-slate-800 dark:text-slate-200 whitespace-pre-wrap">{n.text}</p>
                          <button
                            type="button"
                            onClick={() => {
                              const { nextNotes, pinned } = togglePinLeadNote(
                                selectedLead.notes || [],
                                n.id
                              );
                              void onUpdateLead(
                                selectedLead.id,
                                { notes: nextNotes },
                                pinned ? 'Remark Pinned' : 'Remark Unpinned'
                              );
                              onToast(pinned ? 'Remark pinned to table row' : 'Remark unpinned', 'info');
                            }}
                            title={n.pinned ? 'Unpin remark' : 'Pin remark'}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white shrink-0"
                          >
                            {n.pinned ? <PinOff className="w-3 h-3 text-amber-600" /> : <Pin className="w-3 h-3" />}
                            {n.pinned ? 'Pinned' : 'Pin'}
                          </button>
                        </div>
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
                      disabled={addingTask || !taskTitle.trim()}
                      className="px-3 py-2 rounded-lg bg-slate-900 dark:bg-[var(--brand)] text-[var(--brand-foreground)] text-xs font-medium disabled:opacity-50"
                    >
                      {addingTask ? 'Adding…' : 'Add'}
                    </button>
                  </form>
                  <div className="space-y-2">
                    {(selectedLead.tasks || []).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={async () => {
                          try {
                            await onChangeTask(selectedLead.id, { type: 'update', taskId: t.id, updates: { done: !t.done } });
                          } catch {
                            onToast('Couldn’t update the follow-up task', 'error');
                          }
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
              </section>

              <details className="lead-detail-extra lead-page-meetings" open><summary>Meetings & calendar</summary>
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

              </details>
              {/* Compliance Controls */}
              <div className="lead-page-privacy flex flex-wrap items-center justify-between gap-3">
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
        </article>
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

      <Modal
        open={bulkTagModalOpen}
        onClose={() => {
          if (!bulkProcessing) setBulkTagModalOpen(false);
        }}
        title={`Tag ${selectedIds.length} Selected Lead${selectedIds.length === 1 ? '' : 's'}`}
        subtitle={`Select multiple tags to add or remove across your ${selectedIds.length} selected lead(s) (max ${MAX_LEAD_TAGS} tags per lead).`}
      >
        <form onSubmit={(e) => void handleApplyBulkTags(e)} className="space-y-5">
          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Create or add a custom tag
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={bulkTagInput}
                onChange={(e) => setBulkTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleStageBulkCustomTag();
                  }
                }}
                placeholder="Type tag name (e.g. Solar Kit, Hall A VIP)..."
                className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm"
              />
              <button
                type="button"
                disabled={!bulkTagInput.trim()}
                onClick={handleStageBulkCustomTag}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
              >
                Add to batch
              </button>
            </div>
          </div>

          {selectionTagSummary.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Tags currently on selected leads
              </p>
              <div className="flex flex-wrap gap-2">
                {selectionTagSummary.map(({ tag, count, total }) => {
                  const stagedRemove = bulkTagsToRemove.some(
                    (t) => t.toLowerCase() === tag.toLowerCase()
                  );
                  const stagedAdd = bulkTagsToAdd.some(
                    (t) => t.toLowerCase() === tag.toLowerCase()
                  );
                  const isPartial = count < total;
                  return (
                    <div
                      key={tag}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-xs ${
                        stagedRemove
                          ? 'border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 line-through'
                          : stagedAdd
                          ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                          : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[var(--dark-page)] text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <span>{tag}</span>
                      <span className="text-[11px] font-mono-tabular opacity-70">
                        {count}/{total}
                      </span>
                      {isPartial && !stagedRemove && (
                        <button
                          type="button"
                          onClick={() =>
                            setBulkTagsToAdd((prev) =>
                              prev.some((t) => t.toLowerCase() === tag.toLowerCase())
                                ? prev.filter((t) => t.toLowerCase() !== tag.toLowerCase())
                                : [...prev, tag]
                            )
                          }
                          className="text-[11px] font-medium text-[var(--brand)] hover:underline ml-1"
                        >
                          {stagedAdd ? 'Undo' : 'Apply to all'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setBulkTagsToAdd((prev) =>
                            prev.filter((t) => t.toLowerCase() !== tag.toLowerCase())
                          );
                          setBulkTagsToRemove((prev) =>
                            prev.some((t) => t.toLowerCase() === tag.toLowerCase())
                              ? prev.filter((t) => t.toLowerCase() !== tag.toLowerCase())
                              : [...prev, tag]
                          );
                        }}
                        className="text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:underline ml-1"
                      >
                        {stagedRemove ? 'Keep' : 'Remove'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {(suggestedTagGroups.workspaceTags.length > 0 ||
            suggestedTagGroups.interestAndLocationTags.length > 0) && (
            <div className="space-y-3">
              {suggestedTagGroups.workspaceTags.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Workspace tags (multi-select to apply)
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {suggestedTagGroups.workspaceTags.map((tag) => {
                      const active = bulkTagsToAdd.some(
                        (t) => t.toLowerCase() === tag.toLowerCase()
                      );
                      return (
                        <button
                          key={tag}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            setBulkTagsToRemove((prev) =>
                              prev.filter((t) => t.toLowerCase() !== tag.toLowerCase())
                            );
                            setBulkTagsToAdd((prev) =>
                              active
                                ? prev.filter((t) => t.toLowerCase() !== tag.toLowerCase())
                                : [...prev, tag]
                            );
                          }}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-medium ${
                            active
                              ? 'border-[var(--brand)] bg-[var(--brand)] text-[var(--brand-foreground)]'
                              : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          {active ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                          <span>{tag}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {suggestedTagGroups.interestAndLocationTags.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Suggested from product interests &amp; stand locations
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {suggestedTagGroups.interestAndLocationTags.map((tag) => {
                      const active = bulkTagsToAdd.some(
                        (t) => t.toLowerCase() === tag.toLowerCase()
                      );
                      return (
                        <button
                          key={tag}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            setBulkTagsToRemove((prev) =>
                              prev.filter((t) => t.toLowerCase() !== tag.toLowerCase())
                            );
                            setBulkTagsToAdd((prev) =>
                              active
                                ? prev.filter((t) => t.toLowerCase() !== tag.toLowerCase())
                                : [...prev, tag]
                            );
                          }}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-medium ${
                            active
                              ? 'border-[var(--brand)] bg-[var(--brand)] text-[var(--brand-foreground)]'
                              : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          {active ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                          <span>{tag}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {(bulkTagsToAdd.length > 0 || bulkTagsToRemove.length > 0 || bulkTagInput.trim()) && (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[var(--dark-page)] p-3 text-xs space-y-1">
              {(bulkTagsToAdd.length > 0 || bulkTagInput.trim()) && (
                <p className="text-slate-700 dark:text-slate-200">
                  <strong>Adding:</strong>{' '}
                  {dedupeTags([
                    ...bulkTagsToAdd,
                    ...(bulkTagInput.trim() ? [bulkTagInput.trim()] : []),
                  ]).join(', ')}
                </p>
              )}
              {bulkTagsToRemove.length > 0 && (
                <p className="text-rose-600 dark:text-rose-400">
                  <strong>Removing:</strong> {bulkTagsToRemove.join(', ')}
                </p>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={bulkProcessing}
              onClick={() => setBulkTagModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={
                bulkProcessing ||
                (bulkTagsToAdd.length === 0 &&
                  bulkTagsToRemove.length === 0 &&
                  !bulkTagInput.trim())
              }
              className="px-4 py-2 rounded-lg bg-[var(--brand)] text-[var(--brand-foreground)] text-sm font-medium hover:bg-[var(--brand-hover)] disabled:opacity-50"
            >
              {bulkProcessing
                ? 'Updating Tags...'
                : `Apply to ${selectedIds.length} Lead${selectedIds.length === 1 ? '' : 's'}`}
            </button>
          </div>
        </form>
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

      {onImportLeads && (
        <ImportLeadsModal
          open={importModalOpen}
          onClose={() => setImportModalOpen(false)}
          workspaceId={workspaceId}
          events={events}
          activeEvent={activeEvent}
          campaigns={campaigns}
          existingLeads={leads}
          scoringRules={scoringRules}
          onImport={async (payload) => {
            await onImportLeads(payload);
            if (
              eventFilter !== 'all' &&
              payload.leads.some((lead) => lead.eventId !== eventFilter)
            ) {
              setEventFilter('all');
            }
          }}
        />
      )}

      <QuickNotesDrawer
        lead={quickNotesLead}
        authorName={currentUserName}
        onClose={() => setQuickNotesLeadId(null)}
        onOpenFullProfile={(lead) => onSelectLead(lead)}
        onUpdateLead={onUpdateLead}
        onToast={onToast}
      />
    </div>
  );
}
