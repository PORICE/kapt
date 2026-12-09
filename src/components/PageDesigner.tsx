import React, { useEffect, useState } from 'react';
import {
  Undo2,
  Redo2,
  ExternalLink,
  Lock,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Sparkles,
  History,
  Check,
  Eye,
  SlidersHorizontal,
  LayoutTemplate,
  Palette,
  Type,
  ListChecks,
  Files,
  BadgeCheck,
  Smartphone,
  Upload,
  Link2,
  CalendarClock,
  Copy,
} from 'lucide-react';
import type {
  Campaign,
  EventItem,
  FormField,
  FormFieldType,
  PublicPage,
  ResourceLink,
  VisitorPage,
  Workspace,
} from '../types/expolead';
import { VISITOR_TEMPLATES } from '../lib/templates';
import { PublicVisitorPage } from './PublicVisitorPage';
import { Modal, Select, scrollPageToTop } from './ui/Primitives';

interface PageDesignerProps {
  workspace: Workspace;
  activeEvent: EventItem | null;
  page: VisitorPage;
  campaigns: Campaign[];
  onSavePage: (updated: VisitorPage, publish: boolean) => Promise<void>;
  onOpenPublicSlug: (slug: string) => void;
  onToast: (title: string, kind?: 'success' | 'error' | 'warning' | 'info') => void;
}

type DesignerSection = 'schedule' | 'templates' | 'branding' | 'content' | 'form' | 'resources' | 'thankyou';

const DESIGNER_SECTIONS: { id: DesignerSection; label: string; description: string; icon: typeof LayoutTemplate }[] = [
  { id: 'schedule', label: 'Smart link', description: 'Meeting and event-hour switching', icon: CalendarClock },
  { id: 'templates', label: 'Template', description: 'Choose the starting layout', icon: LayoutTemplate },
  { id: 'branding', label: 'Brand', description: 'Colours, type and logo mark', icon: Palette },
  { id: 'content', label: 'Page copy', description: 'Headline, offer and call to action', icon: Type },
  { id: 'form', label: 'Form fields', description: 'Questions visitors will answer', icon: ListChecks },
  { id: 'resources', label: 'Resources', description: 'Files and links visitors receive', icon: Files },
  { id: 'thankyou', label: 'Thank you', description: 'Confirmation and contact details', icon: BadgeCheck },
];

const FIELD_TYPES: { type: FormFieldType; label: string }[] = [
  { type: 'short_text', label: 'Short text' },
  { type: 'long_text', label: 'Long text' },
  { type: 'email', label: 'Email' },
  { type: 'phone', label: 'Phone number' },
  { type: 'company', label: 'Company' },
  { type: 'job_title', label: 'Job title' },
  { type: 'dropdown', label: 'Dropdown' },
  { type: 'multiple_choice', label: 'Multiple choice' },
  { type: 'checkboxes', label: 'Checkboxes' },
  { type: 'yes_no', label: 'Yes or no' },
  { type: 'number', label: 'Number' },
  { type: 'date', label: 'Date' },
  { type: 'country', label: 'Country' },
  { type: 'hidden_campaign', label: 'Hidden campaign field' },
];

export function PageDesigner({
  workspace,
  activeEvent,
  page,
  campaigns,
  onSavePage,
  onOpenPublicSlug,
  onToast,
}: PageDesignerProps) {
  const initialPage: VisitorPage = {
    ...page,
    schedule: page.schedule || {
      enabled: true,
      timezone: activeEvent?.timezone || 'Africa/Nairobi',
      eventStartDate: activeEvent?.startDate || new Date().toISOString().slice(0, 10),
      eventEndDate: activeEvent?.endDate || new Date().toISOString().slice(0, 10),
      dailyStartTime: '09:00',
      dailyEndTime: '17:00',
      meetingHeadline: `Meet ${page.content.companyName} at ${page.content.eventName}`,
      meetingDescription: 'Reserve a convenient time before the exhibition. We will confirm the meeting and welcome you at our stand.',
      meetingButtonText: 'Choose a meeting time',
    },
  };
  const [draft, setDraft] = useState<VisitorPage>(initialPage);
  const [history, setHistory] = useState<VisitorPage[]>([initialPage]);
  const [historyIdx, setHistoryIdx] = useState(0);
  const [section, setSection] = useState<DesignerSection>('schedule');
  const [mobileMode, setMobileMode] = useState<'edit' | 'preview'>('edit');
  const [previewMode, setPreviewMode] = useState<'meetings' | 'visitor'>('meetings');
  const [showAdvancedSchedule, setShowAdvancedSchedule] = useState(false);
  const [showMeetingCopy, setShowMeetingCopy] = useState(false);

  useEffect(() => {
    scrollPageToTop();
  }, [section, mobileMode]);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);

  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [newFieldType, setNewFieldType] = useState<FormFieldType>('short_text');
  const [newResLabel, setNewResLabel] = useState('');
  const [newResType, setNewResType] = useState<ResourceLink['type']>('brochure');
  const [newResUrl, setNewResUrl] = useState('');

  const commitDraft = (next: VisitorPage) => {
    const sliced = history.slice(0, historyIdx + 1);
    setHistory([...sliced, next]);
    setHistoryIdx(sliced.length);
    setDraft(next);
    setDirty(true);
  };

  const handleUndo = () => {
    if (historyIdx <= 0) return;
    const nextIdx = historyIdx - 1;
    setHistoryIdx(nextIdx);
    setDraft(history[nextIdx]);
    setDirty(true);
  };

  const handleRedo = () => {
    if (historyIdx >= history.length - 1) return;
    const nextIdx = historyIdx + 1;
    setHistoryIdx(nextIdx);
    setDraft(history[nextIdx]);
    setDirty(true);
  };

  const handleSave = async (publish: boolean) => {
    setSaving(true);
    try {
      const next: VisitorPage = {
        ...draft,
        status: publish ? 'published' : 'draft',
        version: publish ? (draft.version || 1) + 1 : draft.version || 1,
        publishedAt: publish ? new Date().toISOString() : draft.publishedAt,
      };
      await onSavePage(next, publish);
      setDraft(next);
      setDirty(false);
    } finally {
      setSaving(false);
    }
  };

  const handleAiSuggestCopy = async () => {
    setAiLoading(true);
    try {
      const res = await fetch('/api/ai/suggest-copy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyName: draft.content.companyName,
          industry: workspace.industry,
          eventName: draft.content.eventName,
          offerGoal: draft.content.offerLabel,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI copy failed');

      const extraFields: FormField[] = (data.qualifyingQuestions || [])
        .slice(0, 2)
        .map((q: string, idx: number) => ({
          id: `fld_ai_${Date.now()}_${idx}`,
          type: 'short_text' as FormFieldType,
          label: q,
          placeholder: 'Tap to answer',
          required: false,
          isQualifying: true,
        }));

      commitDraft({
        ...draft,
        content: {
          ...draft.content,
          offerLabel: data.offerLabel || draft.content.offerLabel,
          headline: data.headline || draft.content.headline,
          description: data.description || draft.content.description,
          buttonText: data.buttonText || draft.content.buttonText,
        },
        fields: [...draft.fields.filter((f) => !f.id.startsWith('fld_ai_')), ...extraFields],
      });
      onToast('AI suggested fresh visitor copy and qualifying questions', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to reach AI copywriter', 'error');
    } finally {
      setAiLoading(false);
    }
  };

  const handleAddField = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFieldLabel.trim()) return;
    const fld: FormField = {
      id: `fld_${Date.now()}`,
      type: newFieldType,
      label: newFieldLabel.trim(),
      placeholder: 'Enter response',
      required: false,
      isQualifying: true,
    };
    commitDraft({ ...draft, fields: [...draft.fields, fld] });
    setNewFieldLabel('');
  };

  const moveField = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= draft.fields.length) return;
    const copy = [...draft.fields];
    const [removed] = copy.splice(index, 1);
    copy.splice(target, 0, removed);
    commitDraft({ ...draft, fields: copy });
  };

  const handleAddResource = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newResLabel.trim() || !newResUrl.trim()) return;
    const res: ResourceLink = {
      id: `res_${Date.now()}`,
      type: newResType,
      label: newResLabel.trim(),
      url: newResUrl.trim(),
      visible: true,
      clicks: 0,
      availability: 'after_submit',
    };
    commitDraft({ ...draft, resources: [...draft.resources, res] });
    setNewResLabel('');
    setNewResUrl('');
  };

  const handleResourceFile = (file: File | undefined) => {
    if (!file) return;
    if (file.size > 500 * 1024) {
      onToast('For this preview, upload a file smaller than 500 KB or add a hosted resource link.', 'warning');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const label = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
      const resource: ResourceLink = {
        id: `res_${Date.now()}`,
        type: file.type === 'application/pdf' ? 'brochure' : 'custom',
        label,
        url: String(reader.result || ''),
        visible: true,
        clicks: 0,
        availability: 'after_submit',
      };
      commitDraft({ ...draft, resources: [...draft.resources, resource] });
      onToast(`${file.name} added to this page`, 'success');
    };
    reader.onerror = () => onToast('Unable to read that resource file', 'error');
    reader.readAsDataURL(file);
  };

  const previewCampaign = campaigns.find((c) => c.eventId === activeEvent?.id) || campaigns[0];

  const previewPublicPage: PublicPage = {
    slug: previewCampaign?.slug || 'preview',
    workspaceId: workspace.id,
    eventId: draft.eventId,
    campaignId: previewCampaign?.id || 'preview',
    campaignName: previewCampaign?.name || 'Stand QR',
    eventName: draft.content.eventName,
    boothNumber: draft.content.boothNumber,
    companyName: draft.content.companyName,
    templateId: draft.templateId,
    status: 'active',
    branding: draft.branding,
    content: draft.content,
    fields: draft.fields,
    resources: draft.resources,
    socialLinks: draft.socialLinks,
    schedule: draft.schedule,
    thankYou: draft.thankYou,
  };
  const activeDesignerSection = DESIGNER_SECTIONS.find((item) => item.id === section) || DESIGNER_SECTIONS[0];
  const ActiveDesignerIcon = activeDesignerSection.icon;
  const schedule = draft.schedule!;
  const publicLink = `${window.location.origin}/?visit=${previewCampaign?.slug || 'your-campaign'}`;

  return (
    <div className="workspace-refined designer-refined space-y-6">
      {/* Designer Top Bar */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--dark-panel)] px-5 sm:px-6 py-5 flex flex-wrap items-center justify-between gap-4 relative z-20">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-[var(--brand)] dark:text-blue-400 flex items-center justify-center">
            <LayoutTemplate className="w-4.5 h-4.5" />
          </div>
          <div>
            <h1 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Page Designer
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {dirty ? 'Unsaved changes' : 'Saved'} · {draft.fields.length} fields · {draft.resources.length} resources
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Mobile Edit / Preview Switch */}
          <div className="lg:hidden inline-flex p-1 rounded-lg bg-slate-100 dark:bg-[var(--dark-page)]">
            <button
              type="button"
              onClick={() => setMobileMode('edit')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-medium ${
                mobileMode === 'edit' ? 'bg-white dark:bg-[var(--dark-surface)] shadow-xs' : ''
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Edit
            </button>
            <button
              type="button"
              onClick={() => setMobileMode('preview')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-medium ${
                mobileMode === 'preview' ? 'bg-white dark:bg-[var(--dark-surface)] shadow-xs' : ''
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              Preview
            </button>
          </div>

          <button
            type="button"
            onClick={handleUndo}
            disabled={historyIdx <= 0}
            aria-label="Undo"
            className="p-2 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={historyIdx >= history.length - 1}
            aria-label="Redo"
            className="p-2 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40"
          >
            <Redo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setVersionsOpen(true)}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
          >
            <History className="w-3.5 h-3.5" />
            Versions
          </button>
          {previewCampaign && (
            <button
              type="button"
              onClick={() => onOpenPublicSlug(previewCampaign.slug)}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Preview Live
            </button>
          )}
          <button
            type="button"
            onClick={() => handleSave(false)}
            disabled={saving}
            className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Save Draft
          </button>
          <button
            type="button"
            onClick={() => handleSave(true)}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--brand)] text-[var(--brand-foreground)] text-xs font-semibold hover:bg-[var(--brand-hover)] disabled:opacity-60"
          >
            <Check className="w-3.5 h-3.5" />
            {saving ? 'Publishing...' : 'Publish Live'}
          </button>
        </div>
      </div>

      {/* Desktop Split / Mobile Mode Switch */}
      <div className="grid grid-cols-1 lg:grid-cols-[420px_minmax(0,1fr)] gap-5 items-start">
        {/* Left Controls */}
        <div
          className={`rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--dark-panel)] overflow-hidden shadow-sm lg:max-h-[calc(100vh-164px)] lg:overflow-y-auto ${
            mobileMode === 'preview' ? 'hidden lg:block' : 'block'
          }`}
        >
          {/* Simple section picker */}
          <div className="border-b border-slate-200 dark:border-slate-800 p-4 bg-slate-50/70 dark:bg-[var(--dark-page)]/35">
            <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400 mb-2">
              Edit section
            </label>
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-[var(--brand)] dark:text-blue-400 inline-flex items-center justify-center shrink-0">
                <ActiveDesignerIcon className="w-4.5 h-4.5" />
              </span>
              <div className="min-w-0 flex-1">
                <Select
                  ariaLabel="Page section to edit"
                  value={section}
                  onChange={(value) => setSection(value as DesignerSection)}
                  size="sm"
                  options={DESIGNER_SECTIONS.map((item) => ({ value: item.id, label: item.label }))}
                />
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1.5 truncate">{activeDesignerSection.description}</p>
              </div>
              <span className="text-[10px] font-mono-tabular text-slate-400 shrink-0">
                {DESIGNER_SECTIONS.findIndex((item) => item.id === section) + 1}/{DESIGNER_SECTIONS.length}
              </span>
            </div>
          </div>

          <div className="p-4 sm:p-5 space-y-5">
            {section === 'schedule' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h2 className="text-base font-semibold text-slate-950 dark:text-white">Smart event link</h2>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">Bookings before the show. Visitor capture while your stand is open.</p>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={schedule.enabled}
                      onChange={(event) => commitDraft({ ...draft, schedule: { ...schedule, enabled: event.target.checked } })}
                      className="w-4 h-4"
                    />
                    On
                  </label>
                </div>

                <div className="rounded-xl border border-[var(--border-default)] dark:border-slate-800 bg-[var(--bg-surface)] dark:bg-[var(--dark-page)] overflow-hidden shadow-[var(--shadow-xs)]">
                  <div className="flex gap-3 p-4 border-b border-slate-200 dark:border-slate-800">
                    <span className="w-7 h-7 rounded-full bg-[var(--brand)] text-[var(--brand-foreground)] text-xs font-bold flex items-center justify-center shrink-0">1</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-950 dark:text-white">When is your stand open?</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">{schedule.eventStartDate} → {schedule.eventEndDate} · Nairobi time</p>
                      <div className="grid grid-cols-2 gap-3 mt-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Opens</label>
                          <input type="time" value={schedule.dailyStartTime} onChange={(event) => commitDraft({ ...draft, schedule: { ...schedule, dailyStartTime: event.target.value } })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm" />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Closes</label>
                          <input type="time" value={schedule.dailyEndTime} onChange={(event) => commitDraft({ ...draft, schedule: { ...schedule, dailyEndTime: event.target.value } })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm" />
                        </div>
                      </div>
                      <button type="button" onClick={() => setShowAdvancedSchedule((value) => !value)} className="mt-3 text-[11px] font-semibold text-[var(--brand)] hover:underline">
                        {showAdvancedSchedule ? 'Hide dates and timezone' : 'Change dates or timezone'}
                      </button>
                      {showAdvancedSchedule && (
                        <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                          <div className="grid grid-cols-2 gap-3">
                            <input aria-label="Event starts" type="date" value={schedule.eventStartDate} onChange={(event) => commitDraft({ ...draft, schedule: { ...schedule, eventStartDate: event.target.value } })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-xs" />
                            <input aria-label="Event ends" type="date" min={schedule.eventStartDate} value={schedule.eventEndDate} onChange={(event) => commitDraft({ ...draft, schedule: { ...schedule, eventEndDate: event.target.value } })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-xs" />
                          </div>
                          <Select ariaLabel="Event timezone" value={schedule.timezone} size="sm" onChange={(value) => commitDraft({ ...draft, schedule: { ...schedule, timezone: value } })} options={[
                            { value: 'Africa/Nairobi', label: 'Nairobi · EAT (UTC+3)' }, { value: 'Europe/London', label: 'London' }, { value: 'Europe/Berlin', label: 'Berlin' }, { value: 'Asia/Dubai', label: 'Dubai' }, { value: 'Africa/Johannesburg', label: 'Johannesburg' },
                          ]} />
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex gap-3 p-4 border-b border-slate-200 dark:border-slate-800">
                    <span className="w-7 h-7 rounded-full bg-[var(--brand)] text-[var(--brand-foreground)] text-xs font-bold flex items-center justify-center shrink-0">2</span>
                    <div className="min-w-0 flex-1">
                      <label className="block text-sm font-semibold text-slate-950 dark:text-white mb-2">Where should visitors book?</label>
                      <input type="url" value={draft.thankYou.bookingUrl} onChange={(event) => commitDraft({ ...draft, thankYou: { ...draft.thankYou, bookingUrl: event.target.value } })} placeholder="Paste your Cal.com or Calendly link" className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm" />
                      <button type="button" onClick={() => setShowMeetingCopy((value) => !value)} className="mt-3 text-[11px] font-semibold text-[var(--brand)] hover:underline">
                        {showMeetingCopy ? 'Hide page wording' : 'Customize meeting page wording'}
                      </button>
                      {showMeetingCopy && (
                        <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                          <input aria-label="Meeting headline" type="text" value={schedule.meetingHeadline} onChange={(event) => commitDraft({ ...draft, schedule: { ...schedule, meetingHeadline: event.target.value } })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm" />
                          <textarea aria-label="Meeting description" rows={3} value={schedule.meetingDescription} onChange={(event) => commitDraft({ ...draft, schedule: { ...schedule, meetingDescription: event.target.value } })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm" />
                          <input aria-label="Booking button text" type="text" value={schedule.meetingButtonText} onChange={(event) => commitDraft({ ...draft, schedule: { ...schedule, meetingButtonText: event.target.value } })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm" />
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex gap-3 p-4 bg-slate-50 dark:bg-[var(--dark-page)]/70">
                    <span className="w-7 h-7 rounded-full bg-emerald-600 text-white text-xs font-bold flex items-center justify-center shrink-0">3</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-950 dark:text-white">Share one link</p>
                      <p className="text-[11px] text-slate-500 mt-0.5 mb-2">It switches automatically—nothing else to manage.</p>
                      <div className="flex items-center gap-2">
                        <input readOnly value={publicLink} className="min-w-0 flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-panel)] text-[11px] text-slate-700 dark:text-slate-300" />
                        <button type="button" onClick={async () => { await navigator.clipboard.writeText(publicLink); onToast('Smart event link copied', 'success'); }} className="p-2 rounded-lg bg-[var(--brand)] text-[var(--brand-foreground)]" aria-label="Copy smart event link">
                          <Copy className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {section === 'templates' && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    Visitor Page Templates
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Free templates are ready immediately. Premium industry templates show the required plan tier.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {VISITOR_TEMPLATES.map((tpl) => {
                    const isFree = tpl.tier === 'free';
                    const isAllowed =
                      isFree ||
                      workspace.plan === 'enterprise' ||
                      (workspace.plan === 'business' && tpl.tier !== 'enterprise') ||
                      (workspace.plan === 'pro' && tpl.tier === 'pro');
                    const selected = draft.templateId === tpl.id;

                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => {
                          if (!isAllowed) {
                            onToast(
                              `${tpl.name} requires the ${tpl.tier.toUpperCase()} plan`,
                              'info'
                            );
                            return;
                          }
                          commitDraft({
                            ...draft,
                            templateId: tpl.id,
                            branding: {
                              ...draft.branding,
                              primaryColor: tpl.primaryColor,
                              accentColor: tpl.accentColor,
                              pageBackground: tpl.pageBackground,
                              cardBackground: tpl.cardBackground,
                              textColor: tpl.textColor,
                            },
                          });
                        }}
                        className={`p-4 rounded-xl border text-left transition-colors ${
                          selected
                            ? 'border-[var(--brand)] bg-[var(--brand)]/5'
                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                        } ${!isAllowed ? 'opacity-75' : ''}`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="font-semibold text-sm text-slate-900 dark:text-white">
                            {tpl.name}
                          </span>
                          {!isAllowed ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-400">
                              <Lock className="w-3 h-3" />
                              {tpl.tier.toUpperCase()}
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-500 uppercase">
                              {tpl.tier}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                          {tpl.tagline}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {section === 'branding' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { key: 'primaryColor', label: 'Primary' },
                    { key: 'accentColor', label: 'Accent CTA' },
                    { key: 'pageBackground', label: 'Page Bg' },
                    { key: 'cardBackground', label: 'Card Bg' },
                  ].map((item) => (
                    <div key={item.key}>
                      <label className="block text-xs font-medium mb-1">{item.label}</label>
                      <input
                        type="color"
                        value={draft.branding[item.key as keyof typeof draft.branding] as string}
                        onChange={(e) =>
                          commitDraft({
                            ...draft,
                            branding: { ...draft.branding, [item.key]: e.target.value },
                          })
                        }
                        className="h-9 w-full rounded border border-slate-300 dark:border-slate-700 cursor-pointer"
                      />
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">Heading font</label>
                    <Select
                      ariaLabel="Heading font"
                      value={draft.branding.headingFont}
                      size="sm"
                      onChange={(val) =>
                        commitDraft({
                          ...draft,
                          branding: {
                            ...draft.branding,
                            headingFont: val as VisitorPage['branding']['headingFont'],
                          },
                        })
                      }
                      options={[
                        { value: 'Fraunces', label: 'Fraunces (Serif)' },
                        { value: 'Playfair Display', label: 'Playfair Display' },
                        { value: 'Plus Jakarta Sans', label: 'Plus Jakarta Sans' },
                      ]}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium mb-1">Button style</label>
                    <Select
                      ariaLabel="Button style"
                      value={draft.branding.buttonStyle}
                      size="sm"
                      onChange={(val) =>
                        commitDraft({
                          ...draft,
                          branding: {
                            ...draft.branding,
                            buttonStyle: val as VisitorPage['branding']['buttonStyle'],
                          },
                        })
                      }
                      options={[
                        { value: 'rounded', label: 'Pill Rounded' },
                        { value: 'soft', label: 'Soft Corners' },
                        { value: 'square', label: 'Crisp Square' },
                      ]}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium mb-1">Logo Monogram</label>
                    <input
                      type="text"
                      maxLength={3}
                      value={draft.branding.logoInitials}
                      onChange={(e) =>
                        commitDraft({
                          ...draft,
                          branding: { ...draft.branding, logoInitials: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-xs uppercase"
                    />
                  </div>
                </div>
              </div>
            )}

            {section === 'content' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Visitor Offer & Copy
                  </span>
                  <button
                    type="button"
                    onClick={handleAiSuggestCopy}
                    disabled={aiLoading}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-violet-300 dark:border-violet-800 text-violet-700 dark:text-violet-300 text-xs font-medium hover:bg-violet-50 dark:hover:bg-violet-950/30"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {aiLoading ? 'Drafting...' : 'AI Suggest Copy & Questions'}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">Company name</label>
                    <input
                      type="text"
                      value={draft.content.companyName}
                      onChange={(e) =>
                        commitDraft({
                          ...draft,
                          content: { ...draft.content, companyName: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Booth number</label>
                    <input
                      type="text"
                      value={draft.content.boothNumber}
                      onChange={(e) =>
                        commitDraft({
                          ...draft,
                          content: { ...draft.content, boothNumber: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1">Offer label</label>
                  <input
                    type="text"
                    value={draft.content.offerLabel}
                    onChange={(e) =>
                      commitDraft({
                        ...draft,
                        content: { ...draft.content, offerLabel: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1">Headline</label>
                  <input
                    type="text"
                    value={draft.content.headline}
                    onChange={(e) =>
                      commitDraft({
                        ...draft,
                        content: { ...draft.content, headline: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1">Description</label>
                  <textarea
                    rows={2}
                    value={draft.content.description}
                    onChange={(e) =>
                      commitDraft({
                        ...draft,
                        content: { ...draft.content, description: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">Submit CTA text</label>
                    <input
                      type="text"
                      value={draft.content.buttonText}
                      onChange={(e) =>
                        commitDraft({
                          ...draft,
                          content: { ...draft.content, buttonText: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Consent notice</label>
                    <input
                      type="text"
                      value={draft.content.privacyNotice}
                      onChange={(e) =>
                        commitDraft({
                          ...draft,
                          content: { ...draft.content, privacyNotice: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm"
                    />
                  </div>
                </div>
              </div>
            )}

            {section === 'form' && (
              <div className="space-y-4">
                <form onSubmit={handleAddField} className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={newFieldLabel}
                    onChange={(e) => setNewFieldLabel(e.target.value)}
                    placeholder="Add qualifying question or field..."
                    className="flex-1 min-w-[180px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-xs"
                  />
                  <Select
                    ariaLabel="New field type"
                    value={newFieldType}
                    size="sm"
                    className="min-w-[165px]"
                    onChange={(val) => setNewFieldType(val as FormFieldType)}
                    options={FIELD_TYPES.map((ft) => ({
                      value: ft.type,
                      label: ft.label,
                    }))}
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg bg-[var(--brand)] text-[var(--brand-foreground)] text-xs font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Field
                  </button>
                </form>

                <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
                  {draft.fields.map((fld, idx) => (
                    <div key={fld.id} className="p-3.5 flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-2">
                        <input
                          type="text"
                          aria-label={`Label for ${fld.label}`}
                          value={fld.label}
                          onChange={(e) => commitDraft({ ...draft, fields: draft.fields.map((f) => f.id === fld.id ? { ...f, label: e.target.value } : f) })}
                          className="w-full px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-xs font-medium outline-none focus:ring-2 focus:ring-[var(--brand)]/25"
                        />
                        <div className="flex items-center gap-2">
                          <Select
                            ariaLabel={`Type for ${fld.label}`}
                            value={fld.type}
                            size="xs"
                            className="min-w-[145px]"
                            onChange={(val) => commitDraft({ ...draft, fields: draft.fields.map((f) => f.id === fld.id ? { ...f, type: val as FormFieldType } : f) })}
                            options={FIELD_TYPES.map((fieldType) => ({ value: fieldType.type, label: fieldType.label }))}
                          />
                          <span className="text-[10px] text-slate-500">{fld.isQualifying ? 'Qualifying' : 'Contact field'}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0 pt-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            const updated = draft.fields.map((f) =>
                              f.id === fld.id ? { ...f, required: !f.required } : f
                            );
                            commitDraft({ ...draft, fields: updated });
                          }}
                          className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-[11px]"
                        >
                          {fld.required ? 'Req' : 'Opt'}
                        </button>
                        <button
                          type="button"
                          onClick={() => moveField(idx, -1)}
                          aria-label="Move field up"
                          className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveField(idx, 1)}
                          aria-label="Move field down"
                          className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        {fld.type !== 'consent' && (
                          <button
                            type="button"
                            onClick={() =>
                              commitDraft({
                                ...draft,
                                fields: draft.fields.filter((f) => f.id !== fld.id),
                              })
                            }
                            aria-label="Remove field"
                            className="p-1.5 rounded text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {section === 'resources' && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">Company resources</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Give visitors brochures, catalogues, price lists, videos, or booking links after they submit.</p>
                </div>

                <label className="group block rounded-xl border border-dashed border-[var(--border-strong)] dark:border-slate-700 hover:border-[var(--brand)] bg-[var(--bg-subtle)] dark:bg-[var(--dark-page)] p-5 text-center cursor-pointer transition-colors">
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.webp,.txt"
                    className="sr-only"
                    onChange={(e) => {
                      handleResourceFile(e.target.files?.[0]);
                      e.currentTarget.value = '';
                    }}
                  />
                  <span className="mx-auto w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-[var(--brand)] dark:text-blue-400 flex items-center justify-center group-hover:scale-105 transition-transform">
                    <Upload className="w-4.5 h-4.5" />
                  </span>
                  <span className="block text-sm font-semibold text-slate-900 dark:text-white mt-2">Upload a company file</span>
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400 mt-1">PDF or image · up to 500 KB for embedded preview files</span>
                </label>

                <div className="flex items-center gap-3 text-[10px] uppercase tracking-[0.12em] font-semibold text-slate-400">
                  <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                  or add a hosted link
                  <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                </div>

                <form onSubmit={handleAddResource} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Resource name</label>
                      <input
                        type="text"
                        value={newResLabel}
                        onChange={(e) => setNewResLabel(e.target.value)}
                        placeholder="Technical specification sheet"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-xs outline-none focus:ring-2 focus:ring-[var(--brand)]/30"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Resource type</label>
                      <Select
                        ariaLabel="New resource type"
                        value={newResType}
                        size="sm"
                        onChange={(val) => setNewResType(val as ResourceLink['type'])}
                        options={[
                          { value: 'catalogue', label: 'Product catalogue' },
                          { value: 'price_list', label: 'Price list' },
                          { value: 'brochure', label: 'Brochure' },
                          { value: 'profile', label: 'Company profile' },
                          { value: 'video', label: 'Video' },
                          { value: 'booking', label: 'Booking link' },
                          { value: 'vcard', label: 'Contact card' },
                        ]}
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Public URL</label>
                    <div className="relative">
                      <Link2 className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="url"
                        required
                        value={newResUrl}
                        onChange={(e) => setNewResUrl(e.target.value)}
                        placeholder="https://company.com/resources/catalogue.pdf"
                        className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-xs outline-none focus:ring-2 focus:ring-[var(--brand)]/30"
                      />
                    </div>
                  </div>
                  <button type="submit" className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--brand)] text-[var(--brand-foreground)] text-xs font-semibold hover:bg-[var(--brand-hover)]">
                    <Plus className="w-3.5 h-3.5" />
                    Add resource link
                  </button>
                </form>

                <div className="space-y-2.5">
                  {draft.resources.map((res) => (
                    <div
                      key={res.id}
                      className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-[var(--dark-page)]/35 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                          {res.label}
                        </p>
                        <p className="text-xs text-slate-500">
                          {res.type.replace('_', ' ')} ·{' '}
                          {res.availability === 'before_and_after'
                            ? 'Available immediately'
                            : 'Delivered after form'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => commitDraft({ ...draft, resources: draft.resources.map((r) => r.id === res.id ? { ...r, visible: !r.visible } : r) })}
                          className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-[11px]"
                        >
                          {res.visible ? 'Visible' : 'Hidden'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            commitDraft({
                              ...draft,
                              resources: draft.resources.map((r) =>
                                r.id === res.id
                                  ? {
                                      ...r,
                                      availability:
                                        r.availability === 'after_submit'
                                          ? 'before_and_after'
                                          : 'after_submit',
                                    }
                                  : r
                              ),
                            })
                          }
                          className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-[11px]"
                        >
                          {res.availability === 'after_submit' ? 'After Submit' : 'Instant'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            commitDraft({
                              ...draft,
                              resources: draft.resources.filter((r) => r.id !== res.id),
                            })
                          }
                          className="p-1.5 text-red-600"
                          aria-label="Delete resource"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {section === 'thankyou' && (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-medium mb-1">Thank-you heading</label>
                  <input
                    type="text"
                    value={draft.content.thankYouMessage}
                    onChange={(e) =>
                      commitDraft({
                        ...draft,
                        content: { ...draft.content, thankYouMessage: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">Stand contact phone</label>
                    <input
                      type="text"
                      value={draft.thankYou.contactPhone}
                      onChange={(e) =>
                        commitDraft({
                          ...draft,
                          thankYou: { ...draft.thankYou, contactPhone: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Meeting booking URL</label>
                    <input
                      type="text"
                      value={draft.thankYou.bookingUrl}
                      onChange={(e) =>
                        commitDraft({
                          ...draft,
                          thankYou: { ...draft.thankYou, bookingUrl: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Live page preview */}
        <div
          className={`lg:sticky lg:top-[164px] min-w-0 ${
            mobileMode === 'edit' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <div className="w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--dark-panel)] shadow-sm overflow-hidden">
            <div className="h-14 px-4 flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[var(--dark-page)]/55">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 dark:text-white">Live iPhone preview</p>
                <p className="text-[10px] text-slate-500 truncate">Every edit appears instantly</p>
              </div>
              <div className="flex items-center gap-2">
                <div className="inline-flex p-0.5 rounded-lg bg-slate-200/80 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => setPreviewMode('meetings')}
                    className={`px-2 py-1 rounded-md text-[10px] font-semibold ${previewMode === 'meetings' ? 'bg-[var(--brand-soft)] text-[var(--brand)] dark:bg-[var(--dark-panel)] dark:text-blue-400' : 'text-slate-500'}`}
                  >
                    Meetings
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMode('visitor')}
                    className={`px-2 py-1 rounded-md text-[10px] font-semibold ${previewMode === 'visitor' ? 'bg-[var(--brand-soft)] text-[var(--brand)] dark:bg-[var(--dark-panel)] dark:text-blue-400' : 'text-slate-500'}`}
                  >
                    Event live
                  </button>
                </div>
                <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-white dark:bg-[var(--dark-panel)] border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                  <Smartphone className="w-3 h-3" />
                  Pro Max
                </span>
              </div>
            </div>
            <div className="h-[calc(100vh-230px)] min-h-[610px] overflow-y-auto bg-[var(--bg-muted)] dark:bg-[var(--dark-page)] p-5 sm:p-7">
              <div className="relative mx-auto w-full max-w-[430px] rounded-[54px] bg-[var(--device-frame)] p-[10px] shadow-[0_28px_80px_rgba(15,23,42,0.35)] ring-1 ring-white/15">
                <span className="absolute -left-[13px] top-28 h-14 w-[4px] rounded-l bg-slate-700" aria-hidden="true" />
                <span className="absolute -left-[13px] top-48 h-20 w-[4px] rounded-l bg-slate-700" aria-hidden="true" />
                <span className="absolute -right-[13px] top-44 h-24 w-[4px] rounded-r bg-slate-700" aria-hidden="true" />
                <div className="visitor-preview relative overflow-hidden rounded-[44px] bg-white min-h-[760px]">
                  <div className="pointer-events-none absolute inset-x-0 top-0 z-20 h-10 flex items-center justify-center">
                    <div className="h-[26px] w-[104px] rounded-full bg-black shadow-inner flex items-center justify-end pr-2.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-slate-800 ring-1 ring-slate-700" />
                    </div>
                  </div>
                  <div className="h-[760px] overflow-y-auto pt-2 bg-white">
                    <PublicVisitorPage page={previewPublicPage} isPreview modeOverride={previewMode} />
                  </div>
                  <div className="pointer-events-none absolute bottom-2 inset-x-0 z-20 flex justify-center">
                    <div className="w-32 h-1.5 rounded-full bg-black/80" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <Modal
        open={versionsOpen}
        onClose={() => setVersionsOpen(false)}
        title="Page Version History"
        subtitle="Restore any previous designer snapshot."
      >
        <div className="space-y-2.5">
          {history.map((snap, idx) => (
            <div
              key={idx}
              className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs"
            >
              <div>
                <p className="font-semibold text-slate-900 dark:text-white">
                  Snapshot #{idx + 1} · {snap.templateId}
                </p>
                <p className="text-slate-500">
                  {snap.fields.length} form fields · {snap.resources.length} resources
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setHistoryIdx(idx);
                  setDraft(snap);
                  setVersionsOpen(false);
                  onToast(`Restored snapshot #${idx + 1}`, 'info');
                }}
                className="px-3 py-1.5 rounded-lg bg-[var(--brand)] text-[var(--brand-foreground)] font-medium"
              >
                Restore
              </button>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
}
