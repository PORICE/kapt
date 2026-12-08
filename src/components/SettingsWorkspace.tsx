import React, { useEffect, useState } from 'react';
import {
  Building2,
  Users,
  Shield,
  CreditCard,
  Sliders,
  Plus,
  Check,
  Calendar,
  ExternalLink,
  Mail,
  Smartphone,
} from 'lucide-react';
import type {
  AuditLog,
  PlanTier,
  UserRole,
  Workspace,
  WorkspaceMember,
} from '../types/expolead';
import { formatTimestamp } from '../lib/exportUtils';
import { THEME_COLORS } from '../lib/theme';
import { Modal, Select, StatusLabel, scrollPageToTop } from './ui/Primitives';

interface SettingsWorkspaceProps {
  workspace: Workspace;
  members: WorkspaceMember[];
  auditLogs: AuditLog[];
  onUpdateWorkspace: (patch: Partial<Workspace>) => Promise<void>;
  onInviteMember: (input: { name: string; email: string; role: UserRole }) => Promise<void>;
  onUpdateMemberRole: (member: WorkspaceMember, role: UserRole) => Promise<void>;
  onRecalculateAllScores?: () => Promise<void>;
  googleCalendarConnected: boolean;
  googleCalendarEmail?: string;
  onConnectGoogleCalendar: () => Promise<void>;
  onDisconnectGoogleCalendar: () => Promise<void>;
  onToast: (title: string, kind?: 'success' | 'error' | 'warning' | 'info') => void;
}

const PLANS: {
  id: PlanTier;
  name: string;
  audience: string;
  monthly: string;
  annual: string;
  limits: string[];
}[] = [
  {
    id: 'free',
    name: 'Free',
    audience: 'For single-booth trials',
    monthly: '$0',
    annual: '$0',
    limits: ['1 active event', 'Up to 100 leads/mo', '3 free templates', 'CSV export'],
  },
  {
    id: 'pro',
    name: 'Pro',
    audience: 'For active exhibitors',
    monthly: '$49',
    annual: '$39',
    limits: ['5 active events', '2,500 leads/mo', 'WhatsApp automation', 'Pro templates & rules'],
  },
  {
    id: 'business',
    name: 'Business',
    audience: 'For scaling sales teams',
    monthly: '$129',
    annual: '$99',
    limits: ['Unlimited events', 'CRM integrations', 'Custom domain & RBAC', 'API & webhooks'],
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    audience: 'For multi-region orgs',
    monthly: 'Custom',
    annual: 'Custom',
    limits: ['SSO & audit SLA', 'White-label pages', 'Data residency options', 'Dedicated support'],
  },
];

type SettingsTab = 'profile' | 'team' | 'calendars' | 'scoring' | 'security' | 'billing';

const SETTINGS_SECTIONS: {
  id: SettingsTab;
  label: string;
  description: string;
  icon: typeof Building2;
}[] = [
  { id: 'profile', label: 'Business profile', description: 'Identity and data policy', icon: Building2 },
  { id: 'team', label: 'Team & roles', description: 'People and permissions', icon: Users },
  { id: 'calendars', label: 'Calendar sync', description: 'Meetings and handoffs', icon: Calendar },
  { id: 'scoring', label: 'Scoring & pipeline', description: 'Qualification rules', icon: Sliders },
  { id: 'security', label: 'Privacy & audit', description: 'Compliance activity', icon: Shield },
  { id: 'billing', label: 'Billing & plan', description: 'Usage and subscription', icon: CreditCard },
];

export function SettingsWorkspace({
  workspace,
  members,
  auditLogs,
  onUpdateWorkspace,
  onInviteMember,
  onUpdateMemberRole,
  onRecalculateAllScores,
  googleCalendarConnected,
  googleCalendarEmail,
  onConnectGoogleCalendar,
  onDisconnectGoogleCalendar,
  onToast,
}: SettingsWorkspaceProps) {
  const [tab, setTab] = useState<SettingsTab>('profile');
  const [calendarBusy, setCalendarBusy] = useState(false);

  useEffect(() => {
    scrollPageToTop();
  }, [tab]);
  const [annualBilling, setAnnualBilling] = useState(true);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [invite, setInvite] = useState({ name: '', email: '', role: 'sales_rep' as UserRole });
  const [profileForm, setProfileForm] = useState({
    name: workspace.name,
    industry: workspace.industry,
    website: workspace.website,
    primaryContact: workspace.primaryContact,
    retentionDays: workspace.retentionDays || 365,
  });

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await onUpdateWorkspace(profileForm);
    onToast('Workspace profile saved', 'success');
  };

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invite.name.trim() || !invite.email.trim()) return;
    await onInviteMember(invite);
    setInviteOpen(false);
    setInvite({ name: '', email: '', role: 'sales_rep' });
  };

  const activeSection = SETTINGS_SECTIONS.find((section) => section.id === tab) || SETTINGS_SECTIONS[0];
  const ActiveSectionIcon = activeSection.icon;

  return (
    <div className="space-y-5">
      <section className="relative overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--dark-panel)] px-5 py-5 sm:px-6 sm:py-6 shadow-sm">
        <div className="absolute inset-y-0 right-0 w-72 bg-gradient-to-l from-blue-50/80 to-transparent dark:from-blue-950/20 pointer-events-none" />
        <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--brand)] dark:text-blue-400">
              Workspace control centre
            </p>
            <h1 className="font-display text-3xl font-semibold text-slate-950 dark:text-white tracking-tight mt-1">
              Settings
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 max-w-2xl leading-6">
              Configure how {workspace.name} captures, qualifies, and follows up with exhibition leads.
            </p>
          </div>
          <div className="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-[var(--dark-surface)]/80 px-4 py-3 shrink-0">
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-[var(--brand)] dark:text-blue-400 flex items-center justify-center">
              <ActiveSectionIcon className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">{activeSection.label}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">{activeSection.description}</p>
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-[250px_minmax(0,1fr)] gap-5 items-start">
        <aside className="lg:sticky lg:top-[88px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--dark-panel)] p-2.5 shadow-sm">
          <div
            role="tablist"
            aria-label="Workspace settings sections"
            className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 gap-1"
          >
            {SETTINGS_SECTIONS.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(item.id)}
                  className={`group flex items-center gap-3 px-3 py-3 rounded-xl text-left transition-all min-w-0 ${
                    active
                      ? 'bg-[var(--brand-soft)] text-[var(--brand)]'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <span className={`w-8 h-8 rounded-lg inline-flex items-center justify-center shrink-0 ${active ? 'bg-white/70 dark:bg-white/15' : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 group-hover:text-[var(--brand)]'}`}>
                    <Icon className="w-4 h-4" />
                  </span>
                  <span className="min-w-0 hidden sm:block">
                    <span className="block text-xs font-semibold truncate">{item.label}</span>
                    <span className={`block text-[10px] mt-0.5 truncate ${active ? 'text-[var(--text-secondary)] dark:text-blue-100' : 'text-slate-500 dark:text-slate-500'}`}>
                      {item.description}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="hidden lg:block mt-2 pt-3 px-3 pb-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="text-slate-500 dark:text-slate-400">Current plan</span>
              <span className="font-bold uppercase tracking-wide text-[var(--brand)] dark:text-blue-400">{workspace.plan}</span>
            </div>
            <div className="flex items-center gap-2 text-[11px] mt-2 text-slate-500 dark:text-slate-400">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              Workspace operational
            </div>
          </div>
        </aside>

        <div className="min-w-0">

      {tab === 'profile' && (
        <form
          onSubmit={handleSaveProfile}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--dark-panel)] shadow-sm overflow-hidden"
        >
          <div className="px-5 py-5 sm:px-6 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-semibold text-slate-950 dark:text-white">Business identity</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-5">
                The information your team sees across events, visitor pages, and follow-up messages.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/30 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              Profile active
            </span>
          </div>

          <div className="p-5 sm:p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Company name</label>
              <input
                type="text"
                value={profileForm.name}
                onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm outline-none focus:ring-2 focus:ring-[var(--brand)]/30 focus:border-[var(--brand)]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Industry</label>
              <input
                type="text"
                value={profileForm.industry}
                onChange={(e) => setProfileForm({ ...profileForm, industry: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm outline-none focus:ring-2 focus:ring-[var(--brand)]/30 focus:border-[var(--brand)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Primary contact</label>
              <input
                type="text"
                value={profileForm.primaryContact}
                onChange={(e) => setProfileForm({ ...profileForm, primaryContact: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm outline-none focus:ring-2 focus:ring-[var(--brand)]/30 focus:border-[var(--brand)]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Website</label>
              <input
                type="text"
                value={profileForm.website}
                onChange={(e) => setProfileForm({ ...profileForm, website: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm outline-none focus:ring-2 focus:ring-[var(--brand)]/30 focus:border-[var(--brand)]"
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[var(--dark-page)]/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <label htmlFor="retention-days" className="block text-sm font-semibold text-slate-900 dark:text-white">Lead data retention</label>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Automatically retain visitor records for the selected compliance period.</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <input
                id="retention-days"
                type="number"
                min={30}
                max={3650}
                value={profileForm.retentionDays}
                onChange={(e) =>
                  setProfileForm({ ...profileForm, retentionDays: Number(e.target.value) || 365 })
                }
                className="w-24 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm font-mono-tabular text-right outline-none focus:ring-2 focus:ring-[var(--brand)]/30"
              />
              <span className="text-xs font-medium text-slate-500">days</span>
            </div>
          </div>

          <div className="pt-1 flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[var(--brand)] text-[var(--brand-foreground)] text-sm font-semibold hover:bg-[var(--brand-hover)] shadow-sm shadow-blue-900/20"
            >
              <Check className="w-4 h-4" />
              Save Business Profile
            </button>
          </div>
          </div>
        </form>
      )}

      {tab === 'team' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {members.length} team member(s) with role-based permissions
            </p>
            <button
              type="button"
              onClick={() => setInviteOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--brand)] text-[var(--brand-foreground)] text-xs font-medium hover:bg-[var(--brand-hover)]"
            >
              <Plus className="w-4 h-4" />
              Invite Member
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--dark-surface)] overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                  <th className="py-3 px-4">Member</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {members.map((m) => (
                  <tr key={m.id}>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900 dark:text-white">{m.name}</p>
                      <p className="text-xs text-slate-500">{m.email}</p>
                    </td>
                    <td className="py-3 px-4">
                      <StatusLabel
                        tone={m.status === 'active' ? 'success' : 'warning'}
                        label={m.status}
                      />
                    </td>
                    <td className="py-3 px-4">
                      <Select
                        ariaLabel={`Role for ${m.name}`}
                        value={m.role}
                        disabled={m.role === 'owner'}
                        size="xs"
                        className="min-w-[175px]"
                        onChange={(val) => onUpdateMemberRole(m, val as UserRole)}
                        options={[
                          { value: 'owner', label: 'Workspace Owner' },
                          { value: 'admin', label: 'Administrator' },
                          { value: 'sales_manager', label: 'Sales Manager' },
                          { value: 'sales_rep', label: 'Sales Representative' },
                          { value: 'event_staff', label: 'Event Staff Member' },
                          { value: 'viewer', label: 'Viewer' },
                        ]}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'scoring' && (
        <div className="max-w-2xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--dark-surface)] p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                Smart Lead Scoring Weights
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Weights specific requested resources (pricing, booking, technical specs) and visitor interaction duration.
              </p>
            </div>
            {onRecalculateAllScores && (
              <button
                type="button"
                onClick={onRecalculateAllScores}
                className="px-3.5 py-2 rounded-lg bg-[var(--brand)] text-[var(--brand-foreground)] text-xs font-medium hover:bg-[var(--brand-hover)]"
              >
                Recalculate Existing Leads
              </button>
            )}
          </div>

          <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[var(--dark-page)] cursor-pointer">
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                Enable Smart Lead Scoring
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Dynamically score resource intent depth, buyer-pack synergy, and interaction duration.
              </p>
            </div>
            <input
              type="checkbox"
              checked={workspace.scoringRules.smartScoringEnabled !== false}
              onChange={(e) =>
                onUpdateWorkspace({
                  scoringRules: {
                    ...workspace.scoringRules,
                    smartScoringEnabled: e.target.checked,
                  },
                })
              }
              className="w-4 h-4"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            {[
              { key: 'seniorityPoints', label: 'Decision-maker title points', fallback: 22 },
              { key: 'companyPoints', label: 'Verified company points', fallback: 12 },
              { key: 'quotationInterestPoints', label: 'Quotation / Demo interest points', fallback: 24 },
              { key: 'resourcePerItemPoints', label: 'Base resource weight', fallback: 10 },
              { key: 'highIntentResourceBonus', label: 'Commercial / Booking resource boost', fallback: 6 },
              { key: 'durationMaxPoints', label: 'Max interaction duration bonus (4m+)', fallback: 18 },
              { key: 'hotThreshold', label: 'Hot tier threshold (0-100)', fallback: 75 },
              { key: 'warmThreshold', label: 'Warm tier threshold (0-100)', fallback: 45 },
            ].map((item) => (
              <div key={item.key}>
                <label className="block text-xs font-medium mb-1">{item.label}</label>
                <input
                  type="number"
                  value={
                    (workspace.scoringRules[
                      item.key as keyof typeof workspace.scoringRules
                    ] as number | undefined) ?? item.fallback
                  }
                  onChange={(e) =>
                    onUpdateWorkspace({
                      scoringRules: {
                        ...workspace.scoringRules,
                        [item.key]: Number(e.target.value) || 0,
                      },
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] font-mono-tabular"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'calendars' && (() => {
        const googleSaved = workspace.integrations?.google_calendar;
        const storedPrefs = workspace.integrations?.calendar_preferences;
        const calendarPrefs = {
          connected: true,
          defaultDurationMinutes: storedPrefs?.defaultDurationMinutes || 30,
          preferredProvider:
            (storedPrefs?.preferredProvider as string) === 'outlook'
              ? ('gmail' as const)
              : storedPrefs?.preferredProvider || ('google' as const),
          includeBoothLocation: storedPrefs?.includeBoothLocation !== false,
        };

        return (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Google Calendar Card */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--dark-surface)] p-6 flex flex-col justify-between gap-5">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                        Google Calendar
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Sync exhibition follow-up meetings directly to Google Calendar with visitor invites and reminders.
                      </p>
                    </div>
                    <StatusLabel
                      tone={
                        googleCalendarConnected
                          ? 'success'
                          : googleSaved?.connected
                          ? 'warning'
                          : 'neutral'
                      }
                      label={
                        googleCalendarConnected
                          ? 'Connected'
                          : googleSaved?.connected
                          ? 'Reconnect session'
                          : 'Not connected'
                      }
                    />
                  </div>

                  {(googleCalendarEmail || googleSaved?.accountEmail) && (
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      Staff account:{' '}
                      <span className="font-medium text-slate-900 dark:text-white">
                        {googleCalendarEmail || googleSaved?.accountEmail}
                      </span>
                      {googleSaved?.lastSync ? ` · Last sync ${googleSaved.lastSync}` : ''}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    disabled={calendarBusy}
                    onClick={async () => {
                      setCalendarBusy(true);
                      try {
                        await onConnectGoogleCalendar();
                      } finally {
                        setCalendarBusy(false);
                      }
                    }}
                    className="inline-flex items-center gap-2.5 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-60"
                  >
                    <svg viewBox="0 0 48 48" className="w-4 h-4 shrink-0" aria-hidden="true">
                      <path fill={THEME_COLORS.googleRed} d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                      <path fill={THEME_COLORS.googleBlue} d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                      <path fill={THEME_COLORS.googleYellow} d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                      <path fill={THEME_COLORS.googleGreen} d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                    </svg>
                    <span>
                      {calendarBusy
                        ? 'Connecting...'
                        : googleCalendarConnected
                        ? 'Refresh Google Calendar Access'
                        : 'Connect Google Calendar'}
                    </span>
                  </button>

                  {(googleCalendarConnected || googleSaved?.connected) && (
                    <button
                      type="button"
                      disabled={calendarBusy}
                      onClick={async () => {
                        setCalendarBusy(true);
                        try {
                          await onDisconnectGoogleCalendar();
                        } finally {
                          setCalendarBusy(false);
                        }
                      }}
                      className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-red-600 hover:border-red-300"
                    >
                      Disconnect
                    </button>
                  )}

                  <a
                    href="https://calendar.google.com"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--brand)] hover:underline ml-auto"
                  >
                    Open Google Calendar
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>

              {/* Gmail & Mobile Device App Handoff Card */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--dark-surface)] p-6 flex flex-col justify-between gap-5">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                        Gmail & Mobile App Chooser
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Directs desktop users straight to Gmail Compose, or opens the phone’s app chooser popup on mobile devices.
                      </p>
                    </div>
                    <StatusLabel tone="success" label="Ready" />
                  </div>

                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[var(--dark-page)] p-3 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                    <div className="flex items-start gap-2">
                      <Mail className="w-3.5 h-3.5 text-[var(--brand)] mt-0.5 shrink-0" />
                      <p>
                        <strong>Desktop:</strong> Opens Gmail directly with the lead’s email, meeting summary, time, and Google Calendar link pre-filled.
                      </p>
                    </div>
                    <div className="flex items-start gap-2">
                      <Smartphone className="w-3.5 h-3.5 text-[var(--brand)] mt-0.5 shrink-0" />
                      <p>
                        <strong>Phone / Tablet:</strong> Triggers the device popup asking which app you want to open (Gmail, Mail, Calendar, or Messaging).
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <a
                    href="https://mail.google.com"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    <Mail className="w-4 h-4 text-[var(--danger)]" />
                    Open Gmail
                    <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                  </a>
                </div>
              </div>
            </div>

            {/* Staff Meeting Sync Preferences */}
            <div className="max-w-2xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--dark-surface)] p-6 space-y-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Default Exhibition Meeting Preferences
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Pre-fills duration, booth location, and preferred calendar handoff when scheduling meetings from lead profiles.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium mb-1">Default Meeting Destination</label>
                  <Select
                    ariaLabel="Default calendar provider"
                    value={calendarPrefs.preferredProvider || 'google'}
                    onChange={(val) => {
                      void onUpdateWorkspace({
                        integrations: {
                          ...workspace.integrations,
                          calendar_preferences: {
                            ...calendarPrefs,
                            connected: true,
                            preferredProvider: val as 'google' | 'gmail' | 'ask',
                          },
                        },
                      });
                      onToast('Updated default meeting destination', 'success');
                    }}
                    options={[
                      { value: 'google', label: 'Google Calendar' },
                      { value: 'gmail', label: 'Gmail / Phone App Chooser' },
                      { value: 'ask', label: 'Choose per meeting' },
                    ]}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1">Default Meeting Duration</label>
                  <Select
                    ariaLabel="Default meeting duration"
                    value={String(calendarPrefs.defaultDurationMinutes || 30)}
                    onChange={(val) => {
                      void onUpdateWorkspace({
                        integrations: {
                          ...workspace.integrations,
                          calendar_preferences: {
                            ...calendarPrefs,
                            connected: true,
                            defaultDurationMinutes: Number(val) || 30,
                          },
                        },
                      });
                      onToast('Updated default meeting duration', 'success');
                    }}
                    options={[
                      { value: '15', label: '15 minutes' },
                      { value: '30', label: '30 minutes' },
                      { value: '45', label: '45 minutes' },
                      { value: '60', label: '60 minutes' },
                    ]}
                  />
                </div>
              </div>

              <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[var(--dark-page)] cursor-pointer">
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">
                    Auto-fill exhibition booth & venue location
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Automatically populate the meeting location with the active event venue and booth number.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={calendarPrefs.includeBoothLocation !== false}
                  onChange={(e) => {
                    void onUpdateWorkspace({
                      integrations: {
                        ...workspace.integrations,
                        calendar_preferences: {
                          ...calendarPrefs,
                          connected: true,
                          includeBoothLocation: e.target.checked,
                        },
                      },
                    });
                  }}
                  className="w-4 h-4"
                />
              </label>
            </div>
          </div>
        );
      })()}

      {tab === 'security' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--dark-surface)] p-6 space-y-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
              Immutable Compliance & Audit Log
            </h2>
            <p className="text-xs text-slate-500">
              Records sign-ins, CSV exports, lead anonymizations, campaign publishing, and role updates.
            </p>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {auditLogs.map((log) => (
              <div key={log.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {log.action} · {log.target}
                  </p>
                  <p className="text-slate-600 dark:text-slate-400">{log.details}</p>
                </div>
                <div className="text-slate-500 font-mono-tabular shrink-0">
                  {log.actorEmail} · {formatTimestamp(log.createdAt)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'billing' && (
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Active plan: <strong className="uppercase text-slate-900 dark:text-white">{workspace.plan}</strong>
            </p>
            <div className="inline-flex p-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[var(--dark-surface)]">
              <button
                type="button"
                onClick={() => setAnnualBilling(false)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  !annualBilling
                    ? 'bg-white dark:bg-[var(--brand)] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setAnnualBilling(true)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  annualBilling
                    ? 'bg-white dark:bg-[var(--brand)] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Annual (Save 20%)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {PLANS.map((p) => {
              const current = workspace.plan === p.id;
              return (
                <div
                  key={p.id}
                  className={`rounded-xl border p-5 flex flex-col justify-between gap-4 bg-white dark:bg-[var(--dark-surface)] ${
                    current ? 'border-[var(--brand)]' : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div>
                    <p className="text-xs text-slate-500">{p.audience}</p>
                    <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-white mt-0.5">
                      {p.name}
                    </h3>
                    <p className="font-mono-tabular text-2xl font-bold text-slate-900 dark:text-white mt-2">
                      {annualBilling ? p.annual : p.monthly}
                      {p.monthly !== 'Custom' && (
                        <span className="text-xs font-normal text-slate-500">/mo</span>
                      )}
                    </p>
                    <ul className="mt-4 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                      {p.limits.map((lim) => (
                        <li key={lim} className="flex items-center gap-2">
                          <Check className="w-3.5 h-3.5 text-[var(--brand)] shrink-0" />
                          <span>{lim}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    disabled={current}
                    onClick={() => {
                      onUpdateWorkspace({ plan: p.id });
                      onToast(`Switched workspace plan to ${p.name}`, 'success');
                    }}
                    className={`w-full py-2 rounded-lg text-xs font-medium ${
                      current
                        ? 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                        : 'bg-[var(--brand)] text-[var(--brand-foreground)] hover:bg-[var(--brand-hover)]'
                    }`}
                  >
                    {current ? 'Current Plan' : `Select ${p.name}`}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

        </div>
      </div>

      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite Team Member"
        subtitle="Assign role-based access for your stand or sales team."
      >
        <form onSubmit={handleInviteSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Full name</label>
            <input
              type="text"
              required
              value={invite.name}
              onChange={(e) => setInvite({ ...invite, name: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Work email</label>
            <input
              type="email"
              required
              value={invite.email}
              onChange={(e) => setInvite({ ...invite, email: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Role</label>
            <Select
              ariaLabel="Invite Role"
              value={invite.role}
              onChange={(val) => setInvite({ ...invite, role: val as UserRole })}
              options={[
                { value: 'admin', label: 'Administrator' },
                { value: 'sales_manager', label: 'Sales Manager' },
                { value: 'sales_rep', label: 'Sales Representative' },
                { value: 'event_staff', label: 'Event Staff Member' },
                { value: 'viewer', label: 'Viewer' },
              ]}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setInviteOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[var(--brand)] text-[var(--brand-foreground)] text-sm font-medium"
            >
              Send Invitation
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
