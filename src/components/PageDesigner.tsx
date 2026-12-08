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

type DesignerSection = 'templates' | 'branding' | 'content' | 'form' | 'resources' | 'thankyou';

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
  const [draft, setDraft] = useState<VisitorPage>(page);
  const [history, setHistory] = useState<VisitorPage[]>([page]);
  const [historyIdx, setHistoryIdx] = useState(0);
  const [section, setSection] = useState<DesignerSection>('templates');
  const [mobileMode, setMobileMode] = useState<'edit' | 'preview'>('edit');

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
    if (!newResLabel.trim()) return;
    const res: ResourceLink = {
      id: `res_${Date.now()}`,
      type: newResType,
      label: newResLabel.trim(),
      url: '#resource-custom',
      visible: true,
      clicks: 0,
      availability: 'after_submit',
    };
    commitDraft({ ...draft, resources: [...draft.resources, res] });
    setNewResLabel('');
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
    thankYou: draft.thankYou,
  };

  return (
    <div className="space-y-5">
      {/* Designer Top Bar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E32] px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 sticky top-16 z-20">
        <div className="flex items-center gap-3">
          <div>
            <h1 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
              Visitor Page Designer
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {dirty ? 'Unsaved changes' : 'All changes saved'} · v{draft.version || 1} ({draft.status})
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Mobile Edit / Preview Switch */}
          <div className="lg:hidden inline-flex p-1 rounded-lg bg-slate-100 dark:bg-[#0B1324]">
            <button
              type="button"
              onClick={() => setMobileMode('edit')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-medium ${
                mobileMode === 'edit' ? 'bg-white dark:bg-[#151E32] shadow-xs' : ''
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Edit
            </button>
            <button
              type="button"
              onClick={() => setMobileMode('preview')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-medium ${
                mobileMode === 'preview' ? 'bg-white dark:bg-[#151E32] shadow-xs' : ''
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
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#1D4ED8] disabled:opacity-60"
          >
            <Check className="w-3.5 h-3.5" />
            {saving ? 'Publishing...' : 'Publish Live'}
          </button>
        </div>
      </div>

      {/* Desktop Split / Mobile Mode Switch */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Controls */}
        <div
          className={`lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151E32] overflow-hidden ${
            mobileMode === 'preview' ? 'hidden lg:block' : 'block'
          }`}
        >
          {/* Section Tabs */}
          <div className="flex overflow-x-auto border-b border-slate-200 dark:border-slate-800 px-3 pt-2 gap-1">
            {[
              { id: 'templates', label: 'Templates' },
              { id: 'branding', label: 'Branding' },
              { id: 'content', label: 'Content' },
              { id: 'form', label: 'Form Builder' },
              { id: 'resources', label: 'Resources' },
              { id: 'thankyou', label: 'Thank You' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSection(tab.id as DesignerSection)}
                className={`px-3.5 py-2.5 text-xs font-medium border-b-2 whitespace-nowrap transition-colors ${
                  section === tab.id
                    ? 'border-[#2563EB] text-[#2563EB]'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="p-6 space-y-5">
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
                            ? 'border-[#2563EB] bg-[#2563EB]/5'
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
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1324] text-xs uppercase"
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
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1324] text-sm"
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
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1324] text-sm"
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
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1324] text-sm"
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
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1324] text-sm"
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
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1324] text-sm"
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
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1324] text-sm"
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
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1324] text-sm"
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
                    className="flex-1 min-w-[180px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1324] text-xs"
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
                    className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg bg-[#2563EB] text-white text-xs font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Field
                  </button>
                </form>

                <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
                  {draft.fields.map((fld, idx) => (
                    <div key={fld.id} className="p-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                          {fld.label}
                        </p>
                        <p className="text-xs text-slate-500">
                          {fld.type.replace('_', ' ')} {fld.required ? '· Required' : '· Optional'}{' '}
                          {fld.isQualifying ? '· Qualifying' : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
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
                <form onSubmit={handleAddResource} className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={newResLabel}
                    onChange={(e) => setNewResLabel(e.target.value)}
                    placeholder="Resource label e.g. Technical Spec Sheet PDF"
                    className="flex-1 min-w-[200px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1324] text-xs"
                  />
                  <Select
                    ariaLabel="New resource type"
                    value={newResType}
                    size="sm"
                    className="min-w-[165px]"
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
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg bg-[#2563EB] text-white text-xs font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Resource
                  </button>
                </form>

                <div className="space-y-2.5">
                  {draft.resources.map((res) => (
                    <div
                      key={res.id}
                      className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                          {res.label}
                        </p>
                        <p className="text-xs text-slate-500">
                          {res.type.replace('_', ' ')} · {res.clicks} tracked clicks ·{' '}
                          {res.availability === 'before_and_after'
                            ? 'Available immediately'
                            : 'Delivered after form'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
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
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1324] text-sm"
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
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1324] text-sm"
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
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1324] text-sm"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Live Interactive Mobile Frame Preview */}
        <div
          className={`lg:col-span-5 flex justify-center ${
            mobileMode === 'edit' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <div className="w-full max-w-[390px] rounded-[36px] border-[10px] border-[#0B1324] dark:border-slate-700 bg-[#0B1324] shadow-xl overflow-hidden">
            <div className="h-6 bg-[#0B1324] flex items-center justify-center">
              <div className="w-20 h-1.5 rounded-full bg-slate-700" />
            </div>
            <div className="h-[660px] overflow-y-auto bg-white">
              <PublicVisitorPage page={previewPublicPage} isPreview />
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
                className="px-3 py-1.5 rounded-lg bg-[#2563EB] text-white font-medium"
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
