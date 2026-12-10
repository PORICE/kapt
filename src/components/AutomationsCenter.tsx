import { WorkspaceHeading } from './ui/WorkspaceDesign';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Zap,
  MessageSquare,
  Mail,
  Plug,
  Plus,
  Play,
  CheckCircle2,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Copy,
  Check,
  AlertTriangle,
} from './ui/icons';
import type {
  AutomationRule,
  Campaign,
  EventItem,
  Lead,
  ResourceLink,
  Workspace,
} from '../types/expolead';
import { DEFAULT_RESOURCES } from '../lib/templates';
import {
  DEFAULT_WHATSAPP_TEMPLATE,
  MAX_WHATSAPP_TEMPLATE_LENGTH,
  WHATSAPP_TEMPLATE_PRESETS,
  WHATSAPP_VARIABLES,
  findUnknownWhatsappVariables,
  insertTemplateToken,
  renderWhatsappTemplate,
} from '../lib/whatsappTemplates';
import { Modal, Select, StatusLabel, scrollPageToTop } from './ui/Primitives';

interface AutomationsCenterProps {
  workspace: Workspace;
  automations: AutomationRule[];
  activeEvent?: EventItem | null;
  campaigns?: Campaign[];
  leads?: Lead[];
  availableResources?: ResourceLink[];
  onToggleRule: (rule: AutomationRule) => Promise<void>;
  onCreateRule: (input: {
    name: string;
    trigger: string;
    condition: string;
    action: string;
    delayMinutes: number;
    workingHoursOnly: boolean;
  }) => Promise<void>;
  onTestRule: (rule: AutomationRule) => Promise<void>;
  onUpdateWorkspace: (patch: Partial<Workspace>) => Promise<void>;
  onToast: (title: string, kind?: 'success' | 'error' | 'warning' | 'info') => void;
}

const INTEGRATIONS_LIST = [
  { id: 'whatsapp', name: 'Meta WhatsApp Business', category: 'Messaging', description: 'Instant verified template delivery and read-receipt tracking.' },
  { id: 'hubspot', name: 'HubSpot CRM', category: 'CRM', description: 'Two-way contact & deal sync for qualified exhibition leads.' },
  { id: 'salesforce', name: 'Salesforce', category: 'CRM', description: 'Create Lead and CampaignMember records automatically.' },
  { id: 'zoho', name: 'Zoho CRM', category: 'CRM', description: 'Route regional stand captures directly to sales owners.' },
  { id: 'google_sheets', name: 'Google Sheets', category: 'Spreadsheets', description: 'Real-time backup ledger of consented visitor captures.' },
  { id: 'slack', name: 'Slack', category: 'Notifications', description: 'Instant #kapt-hot-leads alerts when quotation requests arrive.' },
  { id: 'webhooks', name: 'REST API & Webhooks', category: 'Developer', description: 'Signed JSON webhook events for custom ERP pipelines.' },
];

const FOLLOWUP_SNIPPETS = [
  {
    id: 'resource_line',
    label: '+ Resource link line',
    snippet: '\nAccess your {{resource}} here: {{resource_link}}',
  },
  {
    id: 'booking_cta',
    label: '+ Meeting booking CTA',
    snippet: '\nReserve a stand walkthrough or demo: {{booking_link}}',
  },
  {
    id: 'reply_prompt',
    label: '+ Reply prompt',
    snippet: '\nReply directly here if you need custom pricing or spec advice.',
  },
];

export function AutomationsCenter({
  workspace,
  automations,
  activeEvent = null,
  campaigns = [],
  leads = [],
  availableResources = DEFAULT_RESOURCES,
  onToggleRule,
  onCreateRule,
  onTestRule,
  onUpdateWorkspace,
  onToast,
}: AutomationsCenterProps) {
  const [tab, setTab] = useState<'rules' | 'whatsapp' | 'integrations'>('rules');

  useEffect(() => {
    scrollPageToTop();
  }, [tab]);

  const [newRuleOpen, setNewRuleOpen] = useState(false);
  const [testPhone, setTestPhone] = useState(workspace.whatsappNumber || '+254 711 840 220');
  const [testSending, setTestSending] = useState(false);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [copiedPreview, setCopiedPreview] = useState(false);

  const savedTemplate = workspace.whatsappTemplate || DEFAULT_WHATSAPP_TEMPLATE;
  const [whatsappTemplate, setWhatsappTemplate] = useState(savedTemplate);
  const [whatsappNumberDraft, setWhatsappNumberDraft] = useState(
    workspace.whatsappNumber || '+254 711 840 220'
  );
  const [emailSenderDraft, setEmailSenderDraft] = useState(
    workspace.emailSender || 'events@company.com'
  );

  const [previewLeadId, setPreviewLeadId] = useState<string>('sample');
  const [previewCampaignId, setPreviewCampaignId] = useState<string>('default');
  const [previewResourceLabel, setPreviewResourceLabel] = useState<string>(
    availableResources[0]?.label || '2026 Product Catalogue & Price Guide'
  );

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    setWhatsappTemplate(workspace.whatsappTemplate || DEFAULT_WHATSAPP_TEMPLATE);
  }, [workspace.whatsappTemplate]);

  useEffect(() => {
    setWhatsappNumberDraft(workspace.whatsappNumber || '+254 711 840 220');
  }, [workspace.whatsappNumber]);

  useEffect(() => {
    setEmailSenderDraft(workspace.emailSender || 'events@company.com');
  }, [workspace.emailSender]);

  const unknownVariables = useMemo(
    () => findUnknownWhatsappVariables(whatsappTemplate),
    [whatsappTemplate]
  );

  const isTemplateDirty = whatsappTemplate.trim() !== savedTemplate.trim();

  const previewContext = useMemo(() => {
    const selectedLead =
      previewLeadId !== 'sample' ? leads.find((l) => l.id === previewLeadId) : undefined;
    const selectedCampaign =
      previewCampaignId !== 'default'
        ? campaigns.find((c) => c.id === previewCampaignId)
        : selectedLead
        ? campaigns.find((c) => c.id === selectedLead.campaignId)
        : campaigns[0];
    const selectedResource =
      availableResources.find((r) => r.label === previewResourceLabel) || availableResources[0];

    const refCode = selectedLead?.referenceCode || 'KAPT-4821';
    const resourceName =
      selectedLead?.requestedResources?.[0] ||
      selectedResource?.label ||
      previewResourceLabel ||
      '2026 Product Catalogue & Price Guide';

    return {
      visitorName: selectedLead?.fullName || 'Amara Okafor',
      companyName: workspace.name || 'Horizon Industrial',
      eventName: activeEvent?.name || 'Africa Build Expo 2026',
      boothNumber: activeEvent?.boothNumber || 'Hall A · B-14',
      standLocation:
        selectedCampaign?.placement || selectedCampaign?.name || 'Main Booth Entrance',
      resourceName,
      resourceLink:
        selectedResource?.url && !selectedResource.url.startsWith('#')
          ? selectedResource.url
          : `https://kapt.app/r/${refCode}`,
      refCode,
      bookingLink: 'https://cal.com/horizon-stand',
    };
  }, [
    previewLeadId,
    previewCampaignId,
    previewResourceLabel,
    leads,
    campaigns,
    availableResources,
    workspace.name,
    activeEvent,
  ]);

  const renderedPreview = useMemo(
    () => renderWhatsappTemplate(whatsappTemplate, previewContext),
    [whatsappTemplate, previewContext]
  );

  const smsSegments = Math.max(1, Math.ceil(renderedPreview.length / 160));

  const handleSaveWhatsappTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = whatsappTemplate.trim().slice(0, MAX_WHATSAPP_TEMPLATE_LENGTH);
    if (!cleaned) {
      onToast('Template message cannot be empty', 'warning');
      return;
    }
    setSavingTemplate(true);
    try {
      await onUpdateWorkspace({ whatsappTemplate: cleaned });
      setWhatsappTemplate(cleaned);
      onToast('WhatsApp follow-up template saved', 'success');
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleInsertVariable = (token: string) => {
    const el = textareaRef.current;
    const { nextText, nextCursor } = insertTemplateToken(
      whatsappTemplate,
      token,
      el?.selectionStart,
      el?.selectionEnd
    );
    setWhatsappTemplate(nextText);
    window.requestAnimationFrame(() => {
      if (!textareaRef.current) return;
      textareaRef.current.focus();
      textareaRef.current.setSelectionRange(nextCursor, nextCursor);
    });
  };

  const handleAppendSnippet = (snippet: string) => {
    const next = `${whatsappTemplate.trimEnd()}${snippet}`.slice(0, MAX_WHATSAPP_TEMPLATE_LENGTH);
    setWhatsappTemplate(next);
    window.requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
  };

  const handleCopyPreview = async () => {
    try {
      await navigator.clipboard.writeText(renderedPreview);
      setCopiedPreview(true);
      onToast('Rendered WhatsApp message copied', 'info');
      window.setTimeout(() => setCopiedPreview(false), 1800);
    } catch {
      onToast('Unable to copy preview text', 'warning');
    }
  };

  const [ruleForm, setRuleForm] = useState({
    name: '',
    trigger: 'Lead captured',
    condition: 'Interest includes "Book a product demo"',
    action: 'Assign to Sales Manager + Send calendar booking link',
    delayMinutes: 0,
    workingHoursOnly: false,
  });

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleForm.name.trim()) return;
    await onCreateRule(ruleForm);
    setNewRuleOpen(false);
    setRuleForm({
      name: '',
      trigger: 'Lead captured',
      condition: 'Interest includes "Book a product demo"',
      action: 'Assign to Sales Manager + Send calendar booking link',
      delayMinutes: 0,
      workingHoursOnly: false,
    });
  };

  const handleSendTestWhatsapp = async () => {
    if (!testPhone.trim()) {
      onToast('Enter a destination WhatsApp number first', 'warning');
      return;
    }
    setTestSending(true);
    await new Promise((r) => setTimeout(r, 450));
    setTestSending(false);
    onToast(`Test WhatsApp scan message sent to ${testPhone}`, 'success');
  };

  return (
    <div className="workspace-refined automations-refined space-y-6">
      <WorkspaceHeading title="Automations" description="Thoughtful follow-ups, delivered on time.">
        {tab === 'rules' && (
          <button
            type="button"
            onClick={() => setNewRuleOpen(true)}
            className="reference-button reference-button-dark"
          >
            <Plus className="w-4 h-4" /> New rule
          </button>
        )}
        {tab === 'whatsapp' && (
          <button
            type="button"
            disabled={savingTemplate || !isTemplateDirty || !whatsappTemplate.trim()}
            onClick={(event) => void handleSaveWhatsappTemplate(event as unknown as React.FormEvent)}
            className="reference-button reference-button-dark"
          >
            <Check className="w-4 h-4" />
            {savingTemplate ? 'Saving…' : isTemplateDirty ? 'Save template' : 'Template saved'}
          </button>
        )}
      </WorkspaceHeading>

      <nav className="automations-section-nav" aria-label="Automation sections">
        <button type="button" aria-pressed={tab === 'rules'} onClick={() => setTab('rules')}>
          <Zap className="w-4 h-4" /> Automation Rules
        </button>
        <button type="button" aria-pressed={tab === 'whatsapp'} onClick={() => setTab('whatsapp')}>
          <MessageSquare className="w-4 h-4" /> WhatsApp Builder
        </button>
        <button type="button" aria-pressed={tab === 'integrations'} onClick={() => setTab('integrations')}>
          <Plug className="w-4 h-4" /> Integrations
        </button>
      </nav>

      {tab === 'rules' && (
        <div className="space-y-5">
          <div className="automations-banner-card">
            <div className="space-y-1 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <MessageSquare className="w-4 h-4 text-emerald-600 shrink-0" />
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  Instant Booth Scan WhatsApp Template
                </p>
                <StatusLabel tone="success" label="Active on QR Scans" />
              </div>
              <p className="text-xs text-[var(--text-secondary)] truncate max-w-2xl">
                {renderWhatsappTemplate(savedTemplate, previewContext)}
              </p>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setTab('whatsapp')}
                className="reference-button"
              >
                <Sparkles className="w-4 h-4" />
                Customize template
              </button>
              <button
                type="button"
                onClick={() => setNewRuleOpen(true)}
                className="reference-button reference-button-dark"
              >
                <Plus className="w-4 h-4" />
                New rule
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {automations.map((rule) => (
              <article key={rule.id} className="automations-rule-card">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="reference-icon-disc w-9 h-9">
                        <Zap className="w-4 h-4" />
                      </span>
                      <h3 className="font-semibold text-sm text-[var(--text-primary)]">
                        {rule.name}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleRule(rule)}
                      className={`automations-compact-btn border ${
                        rule.enabled
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                          : 'bg-[var(--bg-surface)] border-[var(--border-default)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {rule.enabled ? 'Enabled' : 'Paused'}
                    </button>
                  </div>

                  <div className="automations-rule-spec">
                    <p>
                      <span className="font-medium text-[var(--text-primary)]">Trigger:</span>{' '}
                      {rule.trigger}
                    </p>
                    {rule.condition && (
                      <p>
                        <span className="font-medium text-[var(--text-primary)]">Condition:</span>{' '}
                        {rule.condition}
                      </p>
                    )}
                    <p>
                      <span className="font-medium text-[var(--text-primary)]">Action:</span>{' '}
                      {rule.action}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-[var(--border-default)] text-xs">
                  <span className="font-mono-tabular text-[var(--text-secondary)]">
                    {rule.runsCount} runs · {rule.delayMinutes > 0 ? `${rule.delayMinutes}m delay` : 'Immediate'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onTestRule(rule)}
                    className="automations-compact-btn inline-flex items-center gap-1.5 border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--ref-lavender)]"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Test rule
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {tab === 'whatsapp' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Structured WhatsApp Template Message Builder */}
          <div className="lg:col-span-7 space-y-5 min-w-0">
            <section className="automations-builder-panel" aria-label="WhatsApp template builder">
              <header className="automations-panel-header">
                <div className="automations-panel-header-main">
                  <span className="automations-panel-icon" aria-hidden="true">
                    <MessageSquare className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <h2>WhatsApp Template Message Builder</h2>
                    <p>
                      Customize the instant follow-up sent immediately when a visitor scans a booth QR code.
                    </p>
                  </div>
                </div>
                <StatusLabel
                  tone={isTemplateDirty ? 'warning' : 'success'}
                  label={isTemplateDirty ? 'Unsaved changes' : 'Saved & active'}
                />
              </header>

              <form onSubmit={handleSaveWhatsappTemplate}>
                <div className="automations-panel-body">
                  {/* Starter Presets */}
                  <div>
                    <div className="automations-section-row">
                      <span className="automations-section-label">Starter templates</span>
                      <button
                        type="button"
                        onClick={() => setWhatsappTemplate(DEFAULT_WHATSAPP_TEMPLATE)}
                        className="automations-reset-btn"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reset default
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {WHATSAPP_TEMPLATE_PRESETS.map((preset) => {
                        const isSelected = whatsappTemplate.trim() === preset.body.trim();
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => setWhatsappTemplate(preset.body)}
                            aria-pressed={isSelected}
                            className="automations-preset-card"
                          >
                            <div className="automations-preset-card-top">
                              <strong>{preset.name}</strong>
                              <span className="automations-preset-category">{preset.category}</span>
                            </div>
                            <p className="line-clamp-2">{preset.summary}</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Follow-up Message Textarea */}
                  <div>
                    <div className="automations-section-row">
                      <label htmlFor="whatsapp-template-body" className="automations-section-label">
                        Follow-up message text
                      </label>
                      <span
                        className={`text-xs font-mono-tabular ${
                          whatsappTemplate.length > MAX_WHATSAPP_TEMPLATE_LENGTH - 80
                            ? 'text-amber-600 dark:text-amber-400 font-semibold'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        {whatsappTemplate.length} / {MAX_WHATSAPP_TEMPLATE_LENGTH} chars
                      </span>
                    </div>
                    <textarea
                      id="whatsapp-template-body"
                      ref={textareaRef}
                      rows={5}
                      maxLength={MAX_WHATSAPP_TEMPLATE_LENGTH}
                      value={whatsappTemplate}
                      onChange={(e) => setWhatsappTemplate(e.target.value)}
                      placeholder="Write the instant WhatsApp reply sent after a visitor scans a booth resource..."
                      className="automations-textarea"
                    />
                  </div>

                  {unknownVariables.length > 0 && (
                    <div className="flex items-start gap-2.5 rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3.5 text-xs text-amber-800 dark:text-amber-300">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold">Unrecognized variable(s):</span>{' '}
                        {unknownVariables.join(', ')}. Use the scan variable buttons below so values populate automatically.
                      </div>
                    </div>
                  )}

                  {/* Cursor-Aware Variable Insertion */}
                  <div className="automations-token-group">
                    <span className="automations-section-label">
                      Insert scan variables <span className="font-normal text-[var(--text-secondary)]">· inserts at cursor</span>
                    </span>
                    <div className="automations-token-grid">
                      {WHATSAPP_VARIABLES.map((v) => (
                        <button
                          key={v.tag}
                          type="button"
                          title={v.description}
                          onClick={() => handleInsertVariable(v.tag)}
                          className="automations-token-btn"
                        >
                          <Plus className="w-3 h-3 opacity-70" />
                          {v.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Quick Follow-Up Blocks */}
                  <div className="automations-token-group">
                    <span className="automations-section-label">Append action blocks</span>
                    <div className="automations-token-grid">
                      {FOLLOWUP_SNIPPETS.map((block) => (
                        <button
                          key={block.id}
                          type="button"
                          onClick={() => handleAppendSnippet(block.snippet)}
                          className="automations-snippet-btn"
                        >
                          {block.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <footer className="automations-panel-footer">
                  <span className="text-xs text-[var(--text-secondary)]">
                    Applied automatically to QR scans with WhatsApp delivery enabled.
                  </span>
                  <button
                    type="submit"
                    disabled={savingTemplate || !isTemplateDirty || !whatsappTemplate.trim()}
                    className="reference-button reference-button-dark disabled:opacity-45"
                  >
                    <Check className="w-4 h-4" />
                    {savingTemplate ? 'Saving…' : isTemplateDirty ? 'Save template' : 'Saved'}
                  </button>
                </footer>
              </form>
            </section>

            {/* Sender & Email Fallback Settings */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="automations-channel-card">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <MessageSquare className="w-4 h-4 text-[var(--text-primary)]" />
                    <h3 className="font-semibold text-sm text-[var(--text-primary)]">
                      WhatsApp Sender
                    </h3>
                  </div>
                  <StatusLabel
                    tone={workspace.whatsappConnected ? 'success' : 'warning'}
                    label={workspace.whatsappConnected ? 'Verified' : 'Setup'}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                    Business sender number
                  </label>
                  <input
                    type="text"
                    value={whatsappNumberDraft}
                    onChange={(e) => setWhatsappNumberDraft(e.target.value)}
                    onBlur={() => {
                      const clean = whatsappNumberDraft.trim().slice(0, 30);
                      if (clean && clean !== workspace.whatsappNumber) {
                        void onUpdateWorkspace({ whatsappNumber: clean });
                      }
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] font-mono-tabular text-xs text-[var(--text-primary)]"
                  />
                </div>
              </div>

              <div className="automations-channel-card">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <Mail className="w-4 h-4 text-[var(--text-primary)]" />
                    <h3 className="font-semibold text-sm text-[var(--text-primary)]">
                      Email Fallback
                    </h3>
                  </div>
                  <StatusLabel tone="success" label="Active" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                    Fallback sender address
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="email"
                      value={emailSenderDraft}
                      onChange={(e) => setEmailSenderDraft(e.target.value)}
                      onBlur={() => {
                        const clean = emailSenderDraft.trim().slice(0, 120);
                        if (clean && clean !== workspace.emailSender) {
                          void onUpdateWorkspace({ emailSender: clean });
                        }
                      }}
                      className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs text-[var(--text-primary)]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        onToast(`Test email dispatched from ${emailSenderDraft}`, 'success')
                      }
                      className="automations-compact-btn border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--ref-lavender)] shrink-0"
                    >
                      Test
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Interactive Live WhatsApp Phone Preview & Test Send */}
          <aside className="lg:col-span-5 lg:sticky lg:top-6 min-w-0" aria-label="Live message preview">
            <div className="automations-preview-panel">
              <div className="automations-preview-header">
                <div className="min-w-0">
                  <h3>Live message preview</h3>
                  <p>Test variables with your event leads and booth packs</p>
                </div>
                <button
                  type="button"
                  onClick={handleCopyPreview}
                  className="automations-compact-btn inline-flex items-center gap-1.5 border border-[var(--border-default)] bg-[var(--ref-panel)] text-[var(--text-primary)] hover:bg-[var(--ref-lavender)] shrink-0"
                >
                  {copiedPreview ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedPreview ? 'Copied' : 'Copy'}
                </button>
              </div>

              {/* Preview Scenario Selectors */}
              <div className="automations-preview-controls">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                      Preview visitor
                    </label>
                    <Select
                      ariaLabel="Preview visitor"
                      value={previewLeadId}
                      onChange={setPreviewLeadId}
                      size="xs"
                      options={[
                        { value: 'sample', label: 'Sample Booth Scan' },
                        ...leads.slice(0, 10).map((l) => ({
                          value: l.id,
                          label: l.fullName,
                        })),
                      ]}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                      Scanned resource
                    </label>
                    <Select
                      ariaLabel="Preview resource"
                      value={previewResourceLabel}
                      onChange={setPreviewResourceLabel}
                      size="xs"
                      options={
                        availableResources.length > 0
                          ? availableResources.map((r) => ({ value: r.label, label: r.label }))
                          : [{ value: '2026 Product Catalogue & Price Guide', label: '2026 Product Catalogue' }]
                      }
                    />
                  </div>
                </div>

                {campaigns.length > 0 && (
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                      QR placement context
                    </label>
                    <Select
                      ariaLabel="Preview QR placement"
                      value={previewCampaignId}
                      onChange={setPreviewCampaignId}
                      size="xs"
                      options={[
                        { value: 'default', label: 'Auto (Matched campaign or first stand)' },
                        ...campaigns.map((c) => ({
                          value: c.id,
                          label: `${c.name} (${c.placement})`,
                        })),
                      ]}
                    />
                  </div>
                )}
              </div>

              {/* WhatsApp Chat Bubble Simulation */}
              <div className="automations-preview-body">
                <div className="rounded-2xl overflow-hidden border border-[var(--border-default)]">
                  <div className="bg-[#075E54] text-white px-4 py-3 flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center text-xs font-bold shrink-0">
                      {(workspace.name || 'KP').slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{workspace.name}</p>
                      <p className="text-[11px] text-emerald-100 truncate font-mono-tabular">
                        {whatsappNumberDraft} · Official Business
                      </p>
                    </div>
                  </div>

                  <div className="bg-[#EFEAE2] dark:bg-[#0B141A] p-4 space-y-2.5 min-h-[190px]">
                    <div className="bg-white dark:bg-[#202C33] rounded-2xl rounded-tl-sm p-3.5 shadow-xs space-y-2.5 max-w-[96%]">
                      <div className="rounded-xl bg-slate-100 dark:bg-[#111B21] px-3 py-2 border border-emerald-500/25">
                        <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                          Booth Resource Pack · {previewContext.standLocation}
                        </p>
                        <p className="text-xs text-slate-700 dark:text-slate-200 truncate mt-0.5">
                          {previewContext.resourceName}
                        </p>
                      </div>

                      <p className="text-xs text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-wrap break-words">
                        {renderedPreview || 'Enter message text to preview how visitors receive it on WhatsApp.'}
                      </p>

                      <div className="flex items-center justify-end gap-1 text-[10px] text-slate-400">
                        <span>Just now</span>
                        <span className="text-sky-500 font-semibold">✓✓</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] font-mono-tabular">
                  <span>Rendered length: {renderedPreview.length} chars</span>
                  <span>{smsSegments} WhatsApp segment{smsSegments === 1 ? '' : 's'}</span>
                </div>
              </div>

              {/* Send Test Delivery */}
              <div className="automations-preview-footer">
                <label className="block text-xs font-medium text-[var(--text-primary)]">
                  Send test follow-up to phone
                </label>
                <div className="flex gap-2">
                  <input
                    type="tel"
                    value={testPhone}
                    onChange={(e) => setTestPhone(e.target.value)}
                    placeholder="+254 711 840 220"
                    className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs font-mono-tabular"
                  />
                  <button
                    type="button"
                    onClick={handleSendTestWhatsapp}
                    disabled={testSending || !renderedPreview}
                    className="reference-button reference-button-dark disabled:opacity-45 whitespace-nowrap shrink-0"
                  >
                    {testSending ? 'Sending…' : 'Send test'}
                  </button>
                </div>
              </div>
            </div>
          </aside>
        </div>
      )}

      {tab === 'integrations' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {INTEGRATIONS_LIST.map((item) => {
            const state = workspace.integrations?.[item.id] || { connected: false };
            return (
              <article key={item.id} className="automations-integration-card">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[var(--text-tertiary)]">{item.category}</span>
                    <StatusLabel
                      tone={state.connected ? 'success' : 'neutral'}
                      label={state.connected ? `Connected (${state.lastSync || 'Live'})` : 'Not connected'}
                    />
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="reference-icon-disc w-9 h-9">
                      <Plug className="w-4 h-4" />
                    </span>
                    <h3 className="font-semibold text-sm text-[var(--text-primary)]">
                      {item.name}
                    </h3>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    {item.description}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-[var(--border-default)]">
                  <button
                    type="button"
                    onClick={() => {
                      const nextIntegrations = {
                        ...(workspace.integrations || {}),
                        [item.id]: {
                          connected: !state.connected,
                          lastSync: !state.connected ? 'Just now' : undefined,
                        },
                      };
                      onUpdateWorkspace({ integrations: nextIntegrations });
                      onToast(
                        !state.connected ? `Connected ${item.name}` : `Disconnected ${item.name}`,
                        'success'
                      );
                    }}
                    className={`automations-compact-btn border ${
                      state.connected
                        ? 'border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                        : 'border-transparent bg-[var(--brand)] text-[var(--brand-foreground)]'
                    }`}
                  >
                    {state.connected ? 'Disconnect' : 'Connect'}
                  </button>
                  {state.connected && (
                    <button
                      type="button"
                      onClick={() => onToast(`${item.name} test sync completed (0 errors)`, 'success')}
                      className="automations-compact-btn inline-flex items-center gap-1.5 border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--ref-lavender)]"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Test sync
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Modal
        open={newRuleOpen}
        onClose={() => setNewRuleOpen(false)}
        title="Create Automation Rule"
        subtitle="Automate lead assignment, hot-lead tagging, or SLA escalation."
      >
        <form onSubmit={handleCreateRule} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Rule name</label>
            <input
              type="text"
              required
              value={ruleForm.name}
              onChange={(e) => setRuleForm({ ...ruleForm, name: e.target.value })}
              placeholder="e.g. Escalate VIP demo requests immediately"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Trigger</label>
            <Select
              ariaLabel="Automation Trigger"
              value={ruleForm.trigger}
              onChange={(val) => setRuleForm({ ...ruleForm, trigger: val })}
              options={[
                { value: 'Lead captured', label: 'When a lead is captured' },
                { value: 'WhatsApp delivery failed', label: 'When WhatsApp delivery fails' },
                { value: 'Lead uncontacted > 2 hours', label: 'When lead is uncontacted for 2 hours' },
                { value: 'Lead qualified', label: 'When a lead is qualified' },
                { value: 'Event ends', label: 'When an event ends' },
              ]}
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Condition</label>
            <input
              type="text"
              value={ruleForm.condition}
              onChange={(e) => setRuleForm({ ...ruleForm, condition: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Action</label>
            <input
              type="text"
              required
              value={ruleForm.action}
              onChange={(e) => setRuleForm({ ...ruleForm, action: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3 items-center">
            <div>
              <label className="block text-sm font-medium mb-1">Delay (minutes)</label>
              <input
                type="number"
                min={0}
                value={ruleForm.delayMinutes}
                onChange={(e) => setRuleForm({ ...ruleForm, delayMinutes: Number(e.target.value) || 0 })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm"
              />
            </div>
            <label className="flex items-center gap-2 text-xs pt-5">
              <input
                type="checkbox"
                checked={ruleForm.workingHoursOnly}
                onChange={(e) => setRuleForm({ ...ruleForm, workingHoursOnly: e.target.checked })}
              />
              Working hours only
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setNewRuleOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[var(--brand)] text-[var(--brand-foreground)] text-sm font-medium hover:bg-[var(--brand-hover)]"
            >
              Create Rule
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
