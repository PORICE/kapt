import { WorkspaceHeading } from './ui/WorkspaceDesign';
import React, { useEffect, useRef, useState } from 'react';
import { Building2, Users, Shield, CreditCard, Sliders, Plus, Check, Calendar, ExternalLink, Mail, Smartphone } from './ui/icons';
import type { AuditLog, PlanTier, UserRole, Workspace, WorkspaceMember } from '../types/expolead';
import { formatTimestamp } from '../lib/exportUtils';
import { Modal, Select, StatusLabel, scrollPageToTop } from './ui/Primitives';
import { createSettingsDraft, sameSettings, buildSettingsPatch, validateSettingsDraft, type SettingsDraft } from '../lib/settingsDraft';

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
    limits: ['1 active event', 'Up to 100 leads/mo', 'Custom logo & accent colors', 'CSV export'],
  },
  {
    id: 'pro',
    name: 'Pro',
    audience: 'For active exhibitors',
    monthly: '$49',
    annual: '$39',
    limits: ['5 active events', '2,500 leads/mo', 'WhatsApp automation', 'Custom follow-up rules'],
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
const CATEGORIES = [
  { id:'profile', label:'Company profile', description:'Identity & contact details', Icon:Building2, tone:'lavender' },
  { id:'team', label:'Team & access', description:'People & permissions', Icon:Users, tone:'ice' },
  { id:'calendars', label:'Preferences', description:'Calendar & meeting defaults', Icon:Calendar, tone:'sand' },
  { id:'scoring', label:'Advanced', description:'Scoring, privacy & history', Icon:Sliders, tone:'pink' },
] as const;

function SettingsPanel({ title, description, tone = 'neutral', children }: { title:string; description:string; tone?:string; children:React.ReactNode }) {
  return <section className={`settings-group-panel settings-tone-${tone}`}><header><h2>{title}</h2><p>{description}</p></header><div className="settings-panel-body">{children}</div></section>;
}

export function SettingsWorkspace({ workspace, members, auditLogs, onUpdateWorkspace, onInviteMember, onUpdateMemberRole, onRecalculateAllScores, googleCalendarConnected, googleCalendarEmail, onConnectGoogleCalendar, onDisconnectGoogleCalendar, onToast }: SettingsWorkspaceProps) {
  const [tab, setTab] = useState<SettingsTab>('profile');
  const [calendarBusy, setCalendarBusy] = useState(false);
  const [annualBilling, setAnnualBilling] = useState(true);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [invite, setInvite] = useState({ name:'', email:'', role:'sales_rep' as UserRole });
  const [draft, setDraft] = useState(() => createSettingsDraft(workspace));
  const [savedDraft, setSavedDraft] = useState(draft);
  const baseline = useRef(draft);
  const workspaceId = useRef(workspace.id);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [leaveOpen, setLeaveOpen] = useState(false);
  const pendingNavigation = useRef<(() => void) | null>(null);
  const dirty = !sameSettings(draft, savedDraft);
  const profileForm = draft.profile;
  const calendarPrefs = draft.preferences;
  const setProfileForm = (profile: SettingsDraft['profile']) => setDraft(current => ({ ...current, profile }));
  const setPreferences = (patch: Partial<SettingsDraft['preferences']>) => setDraft(current => ({ ...current, preferences:{ ...current.preferences, ...patch } }));

  useEffect(() => { scrollPageToTop(); }, [tab]);
  useEffect(() => {
    // Pending local database snapshots must not acknowledge an unfinished save.
    if (saving) return;
    const next = createSettingsDraft(workspace);
    const previous = baseline.current;
    const differentWorkspace = workspaceId.current !== workspace.id;
    setDraft(current => differentWorkspace ? next : {
      profile: sameSettings(current.profile,previous.profile) ? next.profile : current.profile,
      scoring: sameSettings(current.scoring,previous.scoring) ? next.scoring : current.scoring,
      preferences: sameSettings(current.preferences,previous.preferences) ? next.preferences : current.preferences,
    });
    baseline.current = next;
    workspaceId.current = workspace.id;
    setSavedDraft(next);
  }, [workspace]);
  useEffect(() => {
    if (!dirty && !saving) return;
    const unload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    const guard = (event: Event) => {
      event.preventDefault();
      if (saving) return;
      pendingNavigation.current = (event as CustomEvent<{proceed:()=>void}>).detail?.proceed || null;
      setLeaveOpen(true);
    };
    window.addEventListener('beforeunload',unload);
    window.addEventListener('kapt:before-navigate',guard);
    return () => { window.removeEventListener('beforeunload',unload); window.removeEventListener('kapt:before-navigate',guard); };
  }, [dirty,saving]);

  const handleSave = async (event:React.FormEvent) => {
    event.preventDefault();
    if (!dirty || saving) return;
    const error = validateSettingsDraft(draft);
    if (error) { setSaveError(error); return; }
    const submitted = draft;
    const patch = buildSettingsPatch(submitted,savedDraft,workspace);
    setSaveError(''); setSaving(true);
    try {
      await onUpdateWorkspace(patch);
      baseline.current = submitted;
      setSavedDraft(submitted);
      onToast('Settings saved','success');
    } catch { setSaveError('Your changes could not be saved. Please try again.'); }
    finally { setSaving(false); }
  };
  const handleInviteSubmit = async (event:React.FormEvent) => {
    event.preventDefault();
    if (!invite.name.trim() || !invite.email.trim()) return;
    await onInviteMember(invite); setInviteOpen(false); setInvite({name:'',email:'',role:'sales_rep'});
  };
  const runCalendarAction = async (action:()=>Promise<void>) => {
    setCalendarBusy(true);
    try { await action(); } catch { onToast('Calendar connection could not be updated','error'); }
    finally { setCalendarBusy(false); }
  };
  const advanced = tab === 'scoring' || tab === 'security';

  return <div className="workspace-refined settings-refined settings-organized space-y-6">
    <WorkspaceHeading title="Settings" description="A workspace that works your way.">
      <button type="button" className="reference-button" onClick={()=>setTab('billing')} aria-pressed={tab === 'billing'}><CreditCard className="w-4 h-4" /> Billing & plan <span className="settings-plan-label">{workspace.plan}</span></button>
    </WorkspaceHeading>
    <nav className="settings-category-grid" aria-label="Settings categories">
      {CATEGORIES.map(({id,label,description,Icon,tone}) => <button type="button" key={id} className={`settings-category reference-${tone}`} aria-pressed={tab === id || (id === 'scoring' && advanced)} onClick={()=>setTab(id)}>
        <span className="reference-icon-disc"><Icon className="w-5 h-5" /></span><strong>{label}</strong><span>{description}</span>
      </button>)}
    </nav>
    {advanced && <div className="settings-advanced-tabs" role="group" aria-label="Advanced settings"><button type="button" aria-pressed={tab === 'scoring'} onClick={()=>setTab('scoring')}>Lead scoring</button><button type="button" aria-pressed={tab === 'security'} onClick={()=>setTab('security')}>Privacy & audit</button></div>}
    <form id="workspace-settings-form" onSubmit={handleSave} className="settings-editor">
    <fieldset disabled={saving} className="settings-editor-fields">
    {tab === 'profile' && <div className="settings-profile-grid">
      <SettingsPanel title="Company identity" description="How your company appears to your team." tone="lavender">
        <div className="settings-company-preview"><span>{profileForm.name.split(' ').filter(Boolean).slice(0,2).map(word=>word[0]).join('') || 'CO'}</span><div><strong>{profileForm.name || 'Your company'}</strong><p>{profileForm.industry || 'Company profile'}</p></div></div>
        <div className="settings-fields-grid">
          <label>Company name<input required maxLength={120} value={profileForm.name} onChange={e=>setProfileForm({...profileForm,name:e.target.value})} /></label>
          <label>Industry<input maxLength={80} value={profileForm.industry} onChange={e=>setProfileForm({...profileForm,industry:e.target.value})} /></label>
        </div>
      </SettingsPanel>
      <SettingsPanel title="Contact details" description="Keep your company’s contact information up to date." tone="ice">
        <div className="settings-fields-grid">
          <label>Primary contact<input maxLength={120} value={profileForm.primaryContact} onChange={e=>setProfileForm({...profileForm,primaryContact:e.target.value})} /></label>
          <label>Website<input maxLength={200} placeholder="https://yourcompany.com" value={profileForm.website} onChange={e=>setProfileForm({...profileForm,website:e.target.value})} /></label>
        </div>
      </SettingsPanel>
    </div>}
      {tab === 'team' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {members.length} people · Role changes apply immediately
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
                Lead scoring
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Adjust what makes a lead qualified. Save changes before recalculating existing leads.
              </p>
            </div>
            {onRecalculateAllScores && (
              <button
                type="button"
                disabled={dirty || saving} title={dirty ? 'Save your scoring changes first' : undefined} onClick={onRecalculateAllScores}
                className="px-3.5 py-2 rounded-lg bg-[var(--brand)] text-[var(--brand-foreground)] text-xs font-medium hover:bg-[var(--brand-hover)]"
              >
                Recalculate Existing Leads
              </button>
            )}
          </div>

          <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[var(--dark-page)] cursor-pointer">
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                Enable lead scoring
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Prioritise leads by their interests and engagement.
              </p>
            </div>
            <input
              type="checkbox"
              checked={draft.scoring.smartScoringEnabled !== false}
              onChange={(e) =>
                setDraft({ ...draft,
                  scoring: {
                    ...draft.scoring,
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
                  type="number" min={0} max={100} aria-label={item.label}
                  value={
                    (draft.scoring[
                      item.key as keyof typeof draft.scoring
                    ] as number | undefined) ?? item.fallback
                  }
                  onChange={(e) =>
                    setDraft({ ...draft,
                      scoring: {
                        ...draft.scoring,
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


    {tab === 'calendars' && <div className="settings-preferences-grid">
      <SettingsPanel title="Meeting defaults" description="Start every follow-up with the right details." tone="sand">
        <div className="settings-fields-grid">
          <label>Calendar destination<Select ariaLabel="Default calendar provider" value={calendarPrefs.preferredProvider} onChange={value=>setPreferences({preferredProvider:value as 'google'|'gmail'|'ask'})} options={[{value:'google',label:'Google Calendar'},{value:'gmail',label:'Gmail / phone app'},{value:'ask',label:'Choose per meeting'}]} /></label>
          <label>Meeting duration<Select ariaLabel="Default meeting duration" value={String(calendarPrefs.defaultDurationMinutes)} onChange={value=>setPreferences({defaultDurationMinutes:Number(value)})} options={[15,30,45,60].map(value=>({value:String(value),label:`${value} minutes`}))} /></label>
          <label>Preferred follow-up channel<Select ariaLabel="Preferred follow-up channel" value={calendarPrefs.primaryChannel} onChange={value=>setPreferences({primaryChannel:value as Workspace['primaryChannel']})} options={[{value:'whatsapp',label:'WhatsApp'},{value:'email',label:'Email'},{value:'both',label:'WhatsApp & email'}]} /></label>
        </div>
        <label className="settings-toggle-row"><span><strong>Use the event’s booth location</strong><small>Pre-fill your venue and stand when scheduling a meeting.</small></span><input type="checkbox" checked={calendarPrefs.includeBoothLocation} onChange={e=>setPreferences({includeBoothLocation:e.target.checked})} /></label>
      </SettingsPanel>
      <SettingsPanel title="Connected calendars" description="Manage where your meetings are delivered." tone="ice">
        <div className="settings-connection"><span className="reference-icon-disc"><Calendar className="w-5 h-5" /></span><div><strong>Google Calendar</strong><p>{googleCalendarEmail || workspace.integrations?.google_calendar?.accountEmail || 'Connect your account to sync meetings.'}</p></div><StatusLabel tone={googleCalendarConnected ? 'success':'neutral'} label={googleCalendarConnected ? 'Connected':'Not connected'} /></div>
        <div className="settings-connection-actions"><button type="button" className="reference-button" disabled={calendarBusy} onClick={()=>runCalendarAction(onConnectGoogleCalendar)}>{calendarBusy ? 'Updating…' : googleCalendarConnected ? 'Refresh access' : 'Connect calendar'}</button>{(googleCalendarConnected || workspace.integrations?.google_calendar?.connected) && <button type="button" className="reference-button" disabled={calendarBusy} onClick={()=>runCalendarAction(onDisconnectGoogleCalendar)}>Disconnect</button>}</div>
        <p className="settings-action-hint">Connection changes apply immediately.</p>
        <div className="settings-connection settings-connection-secondary"><span className="reference-icon-disc"><Mail className="w-5 h-5" /></span><div><strong>Gmail & phone apps</strong><p>Share meeting details using Gmail or your device’s apps.</p></div><StatusLabel tone="success" label="Ready" /></div>
      </SettingsPanel>
    </div>}
    {tab === 'security' && <div className="space-y-6">
      <SettingsPanel title="Data retention" description="Choose how long your workspace retains lead records." tone="pink"><div className="settings-retention-row"><label htmlFor="retention-days">Lead retention period</label><div><input id="retention-days" type="number" min={30} max={3650} value={profileForm.retentionDays} onChange={e=>setProfileForm({...profileForm,retentionDays:Number(e.target.value)})} /><span>days</span></div></div><p className="settings-action-hint">From 30 days to 10 years. Your existing retention policy is used until you save.</p></SettingsPanel>
      <SettingsPanel title="Audit history" description="A record of workspace access, exports, and account changes.">
        <div className="settings-audit-list">{auditLogs.length ? auditLogs.map(log=><div key={log.id}><span className="reference-icon-disc"><Shield className="w-4 h-4" /></span><div><strong>{log.action}</strong><p>{log.target}{log.details ? ` · ${log.details}` : ''}</p><small>{log.actorEmail} · {formatTimestamp(log.createdAt)}</small></div></div>) : <p className="text-sm text-[var(--text-secondary)]">Workspace activity will appear here.</p>}</div>
      </SettingsPanel>
    </div>}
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
                    onClick={async () => {
                      try {
                        await onUpdateWorkspace({ plan: p.id });
                        onToast(`Switched workspace plan to ${p.name}`, 'success');
                      } catch { onToast('Plan could not be updated', 'error'); }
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

    </fieldset>
    </form>
    {dirty && <div className="settings-save-bar" role="region" aria-label="Unsaved settings"><div><strong>{saving ? 'Saving your changes…' : 'You have unsaved changes'}</strong><p role={saveError ? 'alert' : undefined}>{saveError || 'Changes across your settings will be saved together.'}</p></div><div><button type="button" disabled={saving} className="reference-button" onClick={()=>{setDraft(savedDraft);setSaveError('');}}>Discard changes</button><button type="submit" form="workspace-settings-form" disabled={saving} className="reference-button reference-button-dark"><Check className="w-4 h-4" /> {saving ? 'Saving…' : 'Save changes'}</button></div></div>}
      <Modal open={leaveOpen} onClose={()=>{setLeaveOpen(false);pendingNavigation.current=null;}} title="Leave without saving?" subtitle="Your settings have unsaved changes.">
        <p className="text-sm text-[var(--text-secondary)]">Stay here to keep editing or save your changes. Leaving will discard these edits.</p>
        <div className="flex flex-wrap justify-end gap-2 mt-6">
          <button type="button" className="reference-button" onClick={()=>{setLeaveOpen(false);pendingNavigation.current=null;}}>Stay here</button>
          <button type="button" className="reference-button reference-button-dark" onClick={()=>{const proceed=pendingNavigation.current;pendingNavigation.current=null;setDraft(savedDraft);setLeaveOpen(false);proceed?.();}}>Discard and leave</button>
        </div>
      </Modal>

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
  </div>;
}
