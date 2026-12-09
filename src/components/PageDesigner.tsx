import { WorkspaceHeading } from './ui/WorkspaceDesign';
import React, { useEffect, useRef, useState } from 'react';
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
} from './ui/icons';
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
  { id:'content', label:'Page content', description:'Write the headline, introduction, and call to action visitors will see.', icon:Type },
  { id:'branding', label:'Brand & style', description:'Make the page feel like your company. Changes appear in the phone.', icon:Palette },
  { id:'templates', label:'Choose a layout', description:'Pick a starting design. Your content and questions stay in place.', icon:LayoutTemplate },
  { id:'form', label:'Visitor questions', description:'Choose what to ask. Open a question to edit its label, type, or answers.', icon:ListChecks },
  { id:'resources', label:'Company resources', description:'Add files and links to share with visitors after they submit.', icon:Files },
  { id:'thankyou', label:'After submission', description:'Personalise the confirmation visitors see after completing the form.', icon:BadgeCheck },
  { id:'schedule', label:'Event & meeting link', description:'Set your opening hours and the booking page shown outside event hours.', icon:CalendarClock },
];
const DESIGNER_GROUPS = [
  {id:'content',label:'Content',icon:Type},
  {id:'branding',label:'Design',icon:Palette},
  {id:'form',label:'Form',icon:ListChecks},
  {id:'resources',label:'Resources',icon:Files},
  {id:'schedule',label:'Event link',icon:CalendarClock},
] as const;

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
  const [section, setSection] = useState<DesignerSection>('content');
  const [mobileMode, setMobileMode] = useState<'edit' | 'preview'>('edit');
  const [previewMode, setPreviewMode] = useState<'meetings' | 'visitor' | 'thankyou'>('visitor');
  const [showAdvancedSchedule, setShowAdvancedSchedule] = useState(false);
  const [showMeetingCopy, setShowMeetingCopy] = useState(false);

  useEffect(() => {
    scrollPageToTop();
  }, [section, mobileMode]);
  const [saving, setSaving] = useState(false);
  const [savedDraft, setSavedDraft] = useState(initialPage);
  const dirty = JSON.stringify(draft) !== JSON.stringify(savedDraft);
  const [expandedFieldId, setExpandedFieldId] = useState<string | null>(null);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const pendingNavigation = useRef<(() => void) | null>(null);
  const [versionsOpen, setVersionsOpen] = useState(false);

  useEffect(() => {
    if (!dirty && !saving) return;
    const unload = (event:BeforeUnloadEvent) => {event.preventDefault();event.returnValue='';};
    const guard = (event:Event) => {
      event.preventDefault(); if (saving) return;
      pendingNavigation.current=(event as CustomEvent<{proceed:()=>void}>).detail?.proceed || null;
      setLeaveOpen(true);
    };
    window.addEventListener('beforeunload',unload);window.addEventListener('kapt:before-navigate',guard);
    return () => {window.removeEventListener('beforeunload',unload);window.removeEventListener('kapt:before-navigate',guard);};
  },[dirty,saving]);
  const chooseSection = (next:DesignerSection) => {
    setSection(next);setMobileMode('edit');
    setPreviewMode(next === 'schedule' ? 'meetings' : next === 'thankyou' || next === 'resources' ? 'thankyou' : 'visitor');
  };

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
  };

  const handleUndo = () => {
    if (historyIdx <= 0) return;
    const nextIdx = historyIdx - 1;
    setHistoryIdx(nextIdx);
    setDraft(history[nextIdx]);
  };

  const handleRedo = () => {
    if (historyIdx >= history.length - 1) return;
    const nextIdx = historyIdx + 1;
    setHistoryIdx(nextIdx);
    setDraft(history[nextIdx]);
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
      setSavedDraft(next);
    } catch {
      onToast('Your page could not be saved. Please try again.', 'error');
    } finally {
      setSaving(false);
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
      ...(['dropdown','multiple_choice','checkboxes'].includes(newFieldType) ? {options:['Option 1','Option 2']} : {}),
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
    <div className="workspace-refined designer-refined designer-simplified space-y-6">
      <WorkspaceHeading title="Page Designer" description={activeEvent?.name || 'Create the page visitors see when they scan.'}>
        <button type="button" onClick={()=>handleSave(false)} disabled={saving || !dirty} className="reference-button">{saving ? 'Saving…' : 'Save draft'}</button>
        <button type="button" onClick={()=>handleSave(true)} disabled={saving} className="reference-button reference-button-dark"><Check className="w-4 h-4" /> {saving ? 'Saving…' : 'Publish page'}</button>
      </WorkspaceHeading>
      <nav className="designer-section-nav" aria-label="Page editing sections">
        {DESIGNER_GROUPS.map(({id,label,icon:Icon}) => <button type="button" key={id} aria-pressed={section === id || (id === 'branding' && section === 'templates') || (id === 'form' && section === 'thankyou')} onClick={()=>chooseSection(id)}><Icon className="w-4 h-4" />{label}</button>)}
      </nav>
      <div className="designer-mobile-view lg:hidden" role="group" aria-label="Designer view"><button type="button" aria-pressed={mobileMode === 'edit'} onClick={()=>setMobileMode('edit')}><SlidersHorizontal className="w-4 h-4" /> Edit page</button><button type="button" aria-pressed={mobileMode === 'preview'} onClick={()=>setMobileMode('preview')}><Eye className="w-4 h-4" /> Phone preview</button></div>

      {/* Desktop Split / Mobile Mode Switch */}
      <div className="workspace-designer-grid grid grid-cols-1 lg:grid-cols-[minmax(280px,0.9fr)_minmax(0,1.1fr)] gap-5 items-start">
        {/* Left Controls */}
        <div
          className={`designer-editor-panel rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--dark-panel)] overflow-hidden ${
            mobileMode === 'preview' ? 'hidden lg:block' : 'block'
          }`}
        >
          <div className="designer-editor-toolbar"><span className={dirty ? 'designer-unsaved' : ''}><i />{saving ? 'Saving…' : dirty ? 'Unsaved changes' : 'All changes saved'}</span><div><button type="button" onClick={handleUndo} disabled={saving || historyIdx <= 0} aria-label="Undo" title="Undo"><Undo2 className="w-4 h-4" /></button><button type="button" onClick={handleRedo} disabled={saving || historyIdx >= history.length - 1} aria-label="Redo" title="Redo"><Redo2 className="w-4 h-4" /></button><button type="button" onClick={()=>setVersionsOpen(true)} aria-label="Version history" title="Version history"><History className="w-4 h-4" /></button></div></div>
          <div className="designer-editor-intro"><span className="reference-icon-disc"><ActiveDesignerIcon className="w-5 h-5" /></span><div><h2>{activeDesignerSection.label}</h2><p>{activeDesignerSection.description}</p></div></div>
          {(section === 'branding' || section === 'templates') && <div className="designer-subsections" role="group" aria-label="Design options"><button type="button" aria-pressed={section === 'branding'} onClick={()=>chooseSection('branding')}>Brand & style</button><button type="button" aria-pressed={section === 'templates'} onClick={()=>chooseSection('templates')}>Layouts</button></div>}
          {(section === 'form' || section === 'thankyou') && <div className="designer-subsections" role="group" aria-label="Form options"><button type="button" aria-pressed={section === 'form'} onClick={()=>chooseSection('form')}>Questions · {draft.fields.length}</button><button type="button" aria-pressed={section === 'thankyou'} onClick={()=>chooseSection('thankyou')}>After submission</button></div>}
          <fieldset disabled={saving} className="designer-editor-body p-4 sm:p-5 space-y-5">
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
                      <p className="text-[11px] text-slate-500 mt-0.5">{schedule.eventStartDate} → {schedule.eventEndDate} · {schedule.timezone}</p>
                      <div className="grid grid-cols-2 gap-3 mt-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Opens</label>
                          <input type="time" aria-label="Stand opening time" value={schedule.dailyStartTime} onChange={(event) => commitDraft({ ...draft, schedule: { ...schedule, dailyStartTime: event.target.value } })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm" />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Closes</label>
                          <input type="time" aria-label="Stand closing time" value={schedule.dailyEndTime} onChange={(event) => commitDraft({ ...draft, schedule: { ...schedule, dailyEndTime: event.target.value } })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm" />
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
                        aria-pressed={selected}
                        className={`designer-template p-4 rounded-xl border text-left transition-colors ${
                          selected
                            ? 'border-[var(--brand)] bg-[var(--brand)]/5'
                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                        } ${!isAllowed ? 'opacity-75' : ''}`}
                      >
                        <span className="designer-template-sample" aria-hidden="true" style={{background:tpl.pageBackground}}><i style={{background:tpl.primaryColor}} /><span style={{background:tpl.cardBackground}}><i style={{background:tpl.primaryColor}} /><i style={{background:tpl.accentColor}} /></span></span>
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
                <div className="designer-colour-grid grid grid-cols-2 gap-3">
                  {[
                    { key: 'primaryColor', label: 'Primary' },
                    { key: 'accentColor', label: 'Buttons' },
                    { key: 'pageBackground', label: 'Page background' },
                    { key: 'cardBackground', label: 'Card background' },
                  ].map((item) => (
                    <div key={item.key}>
                      <label className="block text-xs font-medium mb-1">{item.label}</label>
                      <input
                        type="color"
                        aria-label={item.label}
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

            {section === 'content' && <div className="designer-copy-fields space-y-5">
              <label>Headline<input aria-label="Page headline" value={draft.content.headline} onChange={event=>commitDraft({...draft,content:{...draft.content,headline:event.target.value}})} /><small>A short introduction that makes visitors want to connect.</small></label>
              <label>Introduction<textarea aria-label="Page introduction" rows={4} value={draft.content.description} onChange={event=>commitDraft({...draft,content:{...draft.content,description:event.target.value}})} /></label>
              <label>Offer badge<input aria-label="Offer badge" value={draft.content.offerLabel} onChange={event=>commitDraft({...draft,content:{...draft.content,offerLabel:event.target.value}})} /><small>For example, “Get our product catalogue”.</small></label>
              <label>Form button text<input aria-label="Form button text" value={draft.content.buttonText} onChange={event=>commitDraft({...draft,content:{...draft.content,buttonText:event.target.value}})} /></label>
              <details className="designer-add-item"><summary>Company & stand details</summary><div className="space-y-4"><label>Company name<input value={draft.content.companyName} onChange={event=>commitDraft({...draft,content:{...draft.content,companyName:event.target.value}})} /></label><label>Booth number<input value={draft.content.boothNumber} onChange={event=>commitDraft({...draft,content:{...draft.content,boothNumber:event.target.value}})} /></label></div></details>
            </div>}

            {section === 'form' && <div className="space-y-4">
              <div className="designer-field-list">{draft.fields.map((field,index) => <div className="designer-field-card" key={field.id}>
                <button type="button" className="designer-field-summary" aria-expanded={expandedFieldId === field.id} onClick={()=>setExpandedFieldId(expandedFieldId === field.id ? null : field.id)}><span className="designer-item-number">{index+1}</span><span><strong>{field.label}</strong><small>{field.type === 'consent' ? 'Consent' : FIELD_TYPES.find(type=>type.type === field.type)?.label} · {field.required ? 'Required' : 'Optional'}</small></span><span>{expandedFieldId === field.id ? 'Done' : 'Edit'}</span></button>
                {expandedFieldId === field.id && <div className="designer-field-options space-y-4">
                  <label>Question label<input aria-label="Question label" disabled={field.type === 'consent'} value={field.label} onChange={event=>commitDraft({...draft,fields:draft.fields.map(item=>item.id === field.id ? {...item,label:event.target.value} : item)})} /></label>
                  <label>Answer type<Select ariaLabel="Answer type" disabled={['fld_name','fld_phone','fld_email','fld_company','fld_title','fld_consent'].includes(field.id) || field.type === 'consent'} value={field.type} onChange={value=>commitDraft({...draft,fields:draft.fields.map(item=>item.id === field.id ? {...item,type:value as FormFieldType} : item)})} options={field.type === 'consent' ? [{value:'consent',label:'Consent'}] : FIELD_TYPES.map(type=>({value:type.type,label:type.label}))} /></label>
                  {['fld_name','fld_phone'].includes(field.id) && <p className="text-xs text-[var(--text-secondary)]">Core contact field. You can rename or reorder it while keeping lead capture working.</p>}
                  {['dropdown','multiple_choice','checkboxes'].includes(field.type) && <label>Answer choices <small>One choice per line</small><textarea rows={4} aria-label="Answer choices" value={(field.options || []).join('\n')} onChange={event=>commitDraft({...draft,fields:draft.fields.map(item=>item.id === field.id ? {...item,options:event.target.value.split('\n')} : item)})} /></label>}
                  <label className="designer-required-toggle"><span>Required question</span><input type="checkbox" disabled={['fld_name','fld_phone','fld_consent'].includes(field.id) || field.type === 'consent'} checked={field.required} onChange={event=>commitDraft({...draft,fields:draft.fields.map(item=>item.id === field.id ? {...item,required:event.target.checked} : item)})} /></label>
                  <div className="designer-item-actions"><button type="button" disabled={index === 0} onClick={()=>moveField(index,-1)}><ArrowUp className="w-4 h-4" />Move up</button><button type="button" disabled={index === draft.fields.length-1} onClick={()=>moveField(index,1)}><ArrowDown className="w-4 h-4" />Move down</button>{!['fld_name','fld_phone','fld_consent'].includes(field.id) && field.type !== 'consent' && <button type="button" className="text-[var(--danger)]" onClick={()=>commitDraft({...draft,fields:draft.fields.filter(item=>item.id !== field.id)})}><Trash2 className="w-4 h-4" />Remove</button>}</div>
                </div>}
              </div>)}</div>
              <details className="designer-add-item"><summary><Plus className="w-4 h-4" />Add a question</summary><form onSubmit={handleAddField} className="space-y-3"><label>Question label<input required value={newFieldLabel} onChange={event=>setNewFieldLabel(event.target.value)} placeholder="What are you interested in?" /></label><label>Answer type<Select ariaLabel="New field type" value={newFieldType} onChange={value=>setNewFieldType(value as FormFieldType)} options={FIELD_TYPES.map(type=>({value:type.type,label:type.label}))} /></label><button type="submit" className="reference-button reference-button-dark"><Plus className="w-4 h-4" />Add question</button></form></details>
              <details className="designer-add-item"><summary>Consent notice</summary><label>Notice shown with the form<textarea rows={3} aria-label="Consent notice" value={draft.content.privacyNotice} onChange={event=>commitDraft({...draft,content:{...draft.content,privacyNotice:event.target.value}})} /></label></details>
            </div>}

            {section === 'resources' && (
              <div className="space-y-4">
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
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400 mt-1">PDF, image or text · up to 500 KB</span>
                </label>



                <details className="designer-add-item"><summary><Link2 className="w-4 h-4" />Add a resource link</summary>
                <form onSubmit={handleAddResource} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Resource name</label>
                      <input
                        type="text"
                        aria-label="Resource name"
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
                        aria-label="Resource URL"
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
                </details>

                <div className="space-y-2.5">
                  {draft.resources.map((res) => (
                    <details key={res.id} className="designer-resource-card">
                      <summary><Files className="w-4 h-4" /><div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                          {res.label}
                        </p>
                        <p className="text-xs text-slate-500">
                          {res.type.replace('_', ' ')} ·{' '}
                          {res.availability === 'before_and_after'
                            ? 'Available immediately'
                            : 'Delivered after form'}
                        </p>
                      </div><span>Manage</span></summary>
                      <div className="designer-item-actions flex flex-wrap items-center gap-2">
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
                    </details>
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
                    aria-label="Thank-you heading"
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
          </fieldset>
          <p className="designer-publish-hint">Changes appear here immediately. Publish when you’re ready to share them.</p>
        </div>

        {/* Right: Live page preview */}
        <div
          className={`designer-preview-column min-w-0 ${
            mobileMode === 'edit' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <div className="w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--dark-panel)] shadow-sm overflow-hidden">
            <div className="designer-preview-heading"><div><h2>Live preview</h2><p>Your changes appear as you type.</p></div>{previewCampaign && <button type="button" onClick={()=>onOpenPublicSlug(previewCampaign.slug)} aria-label="Open published page" title="Open published page"><ExternalLink className="w-4 h-4" /></button>}</div>
            <div className="designer-preview-modes" role="group" aria-label="Preview screen">{([{id:'visitor',label:'Visitor page'},{id:'meetings',label:'Meetings'},{id:'thankyou',label:'After submit'}] as const).map(mode=><button type="button" key={mode.id} aria-pressed={previewMode === mode.id} onClick={()=>setPreviewMode(mode.id)}>{mode.label}</button>)}</div>
            <div className="designer-preview-stage">
              <div className="designer-device relative mx-auto w-full max-w-[430px] rounded-[54px] bg-[var(--device-frame)] p-[10px] shadow-[0_28px_80px_rgba(15,23,42,0.35)] ring-1 ring-white/15">
                <span className="absolute -left-[13px] top-28 h-14 w-[4px] rounded-l bg-slate-700" aria-hidden="true" />
                <span className="absolute -left-[13px] top-48 h-20 w-[4px] rounded-l bg-slate-700" aria-hidden="true" />
                <span className="absolute -right-[13px] top-44 h-24 w-[4px] rounded-r bg-slate-700" aria-hidden="true" />
                <div className="visitor-preview relative overflow-hidden rounded-[44px] bg-white min-h-[760px]">
                  <div className="pointer-events-none absolute inset-x-0 top-0 z-20 h-10 flex items-center justify-center">
                    <div className="h-[26px] w-[104px] rounded-full bg-black shadow-inner flex items-center justify-end pr-2.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-slate-800 ring-1 ring-slate-700" />
                    </div>
                  </div>
                  <div className="designer-phone-screen overflow-y-auto pt-2 bg-white">
                    <PublicVisitorPage key={previewMode} page={previewPublicPage} isPreview modeOverride={previewMode === 'meetings' ? 'meetings' : 'visitor'} previewStage={previewMode === 'thankyou' ? 'thankyou' : undefined} />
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

      <Modal open={leaveOpen} onClose={()=>{setLeaveOpen(false);pendingNavigation.current=null;}} title="Leave without saving?" subtitle="Your page has unsaved changes."><p className="text-sm text-[var(--text-secondary)]">Save your draft before leaving to keep these edits.</p><div className="flex flex-wrap justify-end gap-2 mt-6"><button type="button" className="reference-button" onClick={()=>{setLeaveOpen(false);pendingNavigation.current=null;}}>Stay here</button><button type="button" className="reference-button reference-button-dark" onClick={()=>{const proceed=pendingNavigation.current;pendingNavigation.current=null;setDraft(savedDraft);setLeaveOpen(false);proceed?.();}}>Discard and leave</button></div></Modal>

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
