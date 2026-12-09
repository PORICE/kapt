import React, { useEffect, useState } from 'react';
import {
  Zap,
  MessageSquare,
  Mail,
  Plug,
  Plus,
  Play,
  CheckCircle2,
  RefreshCw,
} from './ui/icons';
import type { AutomationRule, Workspace } from '../types/expolead';
import { Modal, Select, StatusLabel, scrollPageToTop } from './ui/Primitives';

interface AutomationsCenterProps {
  workspace: Workspace;
  automations: AutomationRule[];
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

export function AutomationsCenter({
  workspace,
  automations,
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
  const DEFAULT_WHATSAPP_TEMPLATE =
    'Hello {{visitor_name}}, thank you for visiting {{company_name}} at {{event}} ({{booth}}). Here is your requested {{resource}}. Reference: {{ref_code}}.';
  const [whatsappTemplate, setWhatsappTemplate] = useState(
    workspace.whatsappTemplate || DEFAULT_WHATSAPP_TEMPLATE
  );

  const handleSaveWhatsappTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    await onUpdateWorkspace({ whatsappTemplate });
    onToast('WhatsApp message template saved successfully', 'success');
  };

  const insertVariable = (v: string) => {
    setWhatsappTemplate((prev) => `${prev} ${v}`);
  };

  const renderedPreview = whatsappTemplate
    .replace(/\{\{visitor_name\}\}/g, 'Amara Okafor')
    .replace(/\{\{company_name\}\}/g, workspace.name || 'Horizon Industrial')
    .replace(/\{\{event\}\}/g, 'Global Tech Expo 2026')
    .replace(/\{\{booth\}\}/g, 'Booth B-14')
    .replace(/\{\{resource\}\}/g, '2026 Product Catalogue')
    .replace(/\{\{ref_code\}\}/g, 'KAPT-4821');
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
    setTestSending(true);
    await new Promise((r) => setTimeout(r, 500));
    setTestSending(false);
    onToast(`Test WhatsApp pack dispatched to ${testPhone}`, 'success');
  };

  return (
    <div className="workspace-refined automations-refined space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-slate-900 dark:text-white tracking-tight">
            Automations & Delivery Channels
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Configure WhatsApp Business templates, email fallback, SLA escalation rules, and CRM sync.
          </p>
        </div>

        <div className="inline-flex p-1 rounded-lg bg-slate-200/70 dark:bg-[var(--dark-surface)] self-start">
          {[
            { id: 'rules', label: 'Automation Rules' },
            { id: 'whatsapp', label: 'WhatsApp & Email' },
            { id: 'integrations', label: 'Integrations' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`px-3.5 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                tab === t.id
                  ? 'bg-[var(--brand-soft)] text-[var(--brand)] dark:bg-[var(--brand)] dark:text-white'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'rules' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setNewRuleOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[var(--brand)] text-[var(--brand-foreground)] text-sm font-medium hover:bg-[var(--brand-hover)]"
            >
              <Plus className="w-4 h-4" />
              New Automation Rule
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {automations.map((rule) => (
              <div
                key={rule.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--dark-surface)] p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Zap className="w-4 h-4 text-violet-600 shrink-0" />
                      <h3 className="font-semibold text-sm text-slate-900 dark:text-white">
                        {rule.name}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleRule(rule)}
                      className={`px-2.5 py-1 rounded text-xs font-medium shrink-0 ${
                        rule.enabled
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                      }`}
                    >
                      {rule.enabled ? 'Enabled' : 'Paused'}
                    </button>
                  </div>

                  <div className="text-xs space-y-1 text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-[var(--dark-page)] rounded-lg p-3">
                    <p>
                      <span className="font-medium text-slate-900 dark:text-white">Trigger:</span>{' '}
                      {rule.trigger}
                    </p>
                    {rule.condition && (
                      <p>
                        <span className="font-medium text-slate-900 dark:text-white">Condition:</span>{' '}
                        {rule.condition}
                      </p>
                    )}
                    <p>
                      <span className="font-medium text-slate-900 dark:text-white">Action:</span>{' '}
                      {rule.action}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <span className="font-mono-tabular text-slate-500">
                    {rule.runsCount} runs · {rule.delayMinutes > 0 ? `${rule.delayMinutes}m delay` : 'Immediate'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onTestRule(rule)}
                    className="inline-flex items-center gap-1 text-[var(--brand)] font-medium hover:underline"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Test Rule
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'whatsapp' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 space-y-6">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--dark-surface)] p-6 space-y-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <MessageSquare className="w-5 h-5 text-[var(--brand)]" />
                  <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                    WhatsApp Business Sender
                  </h2>
                </div>
                <StatusLabel
                  tone={workspace.whatsappConnected ? 'success' : 'warning'}
                  label={workspace.whatsappConnected ? 'Meta Verified' : 'Setup Needed'}
                />
              </div>

              <div className="space-y-3 text-sm">
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">
                    Verified Business Sender Number
                  </label>
                  <input
                    type="text"
                    value={workspace.whatsappNumber || '+254 711 840 220'}
                    onChange={(e) => onUpdateWorkspace({ whatsappNumber: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[var(--dark-page)] font-mono-tabular text-sm"
                  />
                </div>

                <div className="pt-2">
                  <label className="block text-xs font-medium text-slate-500 mb-1">
                    Send Test Delivery
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="tel"
                      value={testPhone}
                      onChange={(e) => setTestPhone(e.target.value)}
                      className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm font-mono-tabular"
                    />
                    <button
                      type="button"
                      onClick={handleSendTestWhatsapp}
                      disabled={testSending}
                      className="px-4 py-2 rounded-lg bg-[var(--brand)] text-[var(--brand-foreground)] text-xs font-medium hover:bg-[var(--brand-hover)] disabled:opacity-60"
                    >
                      {testSending ? 'Sending...' : 'Send Test'}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--dark-surface)] p-6 space-y-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Mail className="w-5 h-5 text-[var(--brand)]" />
                  <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                    Email Delivery & Fallback
                  </h2>
                </div>
                <StatusLabel tone="success" label="Active Fallback" />
              </div>

              <div className="space-y-3 text-sm">
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">
                    Sender Address
                  </label>
                  <input
                    type="email"
                    value={workspace.emailSender || 'events@company.com'}
                    onChange={(e) => onUpdateWorkspace({ emailSender: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[var(--dark-page)] text-sm"
                  />
                </div>

                <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>Automatic retry + email fallback when WhatsApp number is unreachable</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>Signed PDF resource links with click tracking & unsubscribe footer</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onToast(`Test email dispatched from ${workspace.emailSender}`, 'success')
                  }
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Send Test Branded Email
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--dark-surface)] p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <MessageSquare className="w-5 h-5 text-emerald-600" />
                <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                  WhatsApp Message Template Editor
                </h2>
              </div>
              <StatusLabel tone="success" label="Meta Approved" />
            </div>

            <form onSubmit={handleSaveWhatsappTemplate} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Custom Instant Message Template
                </label>
                <textarea
                  rows={5}
                  value={whatsappTemplate}
                  onChange={(e) => setWhatsappTemplate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[var(--dark-page)] text-sm font-sans leading-relaxed"
                />
              </div>

              <div>
                <p className="text-xs font-medium text-slate-500 mb-1.5">Quick Insert Variables:</p>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { label: 'Visitor Name', tag: '{{visitor_name}}' },
                    { label: 'Company', tag: '{{company_name}}' },
                    { label: 'Event', tag: '{{event}}' },
                    { label: 'Booth', tag: '{{booth}}' },
                    { label: 'Resource', tag: '{{resource}}' },
                    { label: 'Reference Code', tag: '{{ref_code}}' },
                  ].map((v) => (
                    <button
                      key={v.tag}
                      type="button"
                      onClick={() => insertVariable(v.tag)}
                      className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-mono-tabular text-slate-700 dark:text-slate-300 transition-colors"
                    >
                      {v.label} ({v.tag})
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[var(--dark-page)] p-4 space-y-2">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Live Preview (Sample Lead):
                </p>
                <p className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed italic bg-white dark:bg-[var(--dark-surface)] p-3 rounded border border-slate-200/60 dark:border-slate-800">
                  &ldquo;{renderedPreview}&rdquo;
                </p>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-lg bg-[var(--brand)] text-[var(--brand-foreground)] text-xs font-medium hover:bg-[var(--brand-hover)]"
                >
                  Save WhatsApp Template
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {tab === 'integrations' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {INTEGRATIONS_LIST.map((item) => {
            const state = workspace.integrations?.[item.id] || { connected: false };
            return (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--dark-surface)] p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="text-xs font-medium text-slate-500">{item.category}</span>
                    <StatusLabel
                      tone={state.connected ? 'success' : 'neutral'}
                      label={state.connected ? `Connected (${state.lastSync || 'Live'})` : 'Not connected'}
                    />
                  </div>
                  <div className="flex items-center gap-2 mb-1">
                    <Plug className="w-4 h-4 text-[var(--brand)]" />
                    <h3 className="font-semibold text-sm text-slate-900 dark:text-white">
                      {item.name}
                    </h3>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {item.description}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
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
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                      state.connected
                        ? 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        : 'bg-[var(--brand)] text-[var(--brand-foreground)]'
                    }`}
                  >
                    {state.connected ? 'Disconnect' : 'Connect'}
                  </button>
                  {state.connected && (
                    <button
                      type="button"
                      onClick={() => onToast(`${item.name} test sync completed (0 errors)`, 'success')}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[var(--brand)] hover:underline"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Test Sync
                    </button>
                  )}
                </div>
              </div>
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
