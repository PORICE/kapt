import { ArrowRight, Plus, Users, QrCode, Calendar, Settings, CheckCircle2, TrendingUp } from './ui/icons';
import type { ReactNode } from 'react';
import type { AppSection, Campaign, EventItem, Lead, Workspace } from '../types/expolead';
import { Select } from './ui/Primitives';
import { CountUp } from './ui/CountUp';

interface Props {
  workspace: Workspace;
  events: EventItem[];
  activeEvent: EventItem | null;
  campaigns: Campaign[];
  leads: Lead[];
  followUps: ReactNode;
  onSelectEvent: (id: string) => void;
  onNavigate: (page: AppSection) => void;
  onOpenCaptureModal: () => void;
  onCreateEvent: () => void;
  onOpenLead: (lead: Lead) => void;
}

export function OverviewHome({ workspace, events, activeEvent, campaigns, leads, followUps, onSelectEvent, onNavigate, onOpenCaptureModal, onCreateEvent, onOpenLead }: Props) {
  const eventCampaigns = campaigns.filter(c => !activeEvent || c.eventId === activeEvent.id);
  const eventLeads = leads.filter(l => !activeEvent || l.eventId === activeEvent.id);
  const visits = eventCampaigns.reduce((sum, c) => sum + c.uniqueScans, 0);
  const goal = activeEvent?.leadGoal || 100;
  const goalPercent = Math.min(100, Math.round(eventLeads.length / goal * 100));
  const qualified = eventLeads.filter(l => ['qualified','proposal_sent','won'].includes(l.stage)).length;
  const qualifiedPercent = eventLeads.length ? Math.round(qualified / eventLeads.length * 100) : 0;
  const unassignedLeads = eventLeads
    .filter((lead) => !lead.assignedTo?.trim() && !lead.assignedName?.trim() && !lead.anonymized &&
      !['won', 'lost', 'disqualified'].includes(lead.stage))
    .sort((a, b) => b.score - a.score);
  const average = visits ? eventCampaigns.reduce((sum,c) => sum + c.leadsCount,0) / visits : 0;
  const maxVisits = Math.max(1, ...eventCampaigns.map(c=>c.uniqueScans));
  const recent = [...eventLeads].slice(-3).reverse();
  return (
    <div className="reference-overview">
      <header className="reference-heading">
        <div><p className="reference-eyebrow">{workspace.name}</p><h1>Your <strong>Overview</strong></h1></div>
        <div className="reference-heading-actions">
          <button type="button" className="reference-button" onClick={()=>onNavigate('settings')}><Settings className="w-4 h-4" /> Settings</button>
          <button type="button" className="reference-button" onClick={onOpenCaptureModal}><Plus className="w-4 h-4" /> Capture lead</button>
        </div>
      </header>

      <div className="reference-event-row">
        <Select ariaLabel="Switch active event" value={activeEvent?.id || ''} onChange={onSelectEvent} size="sm" className="max-w-[330px]" options={events.map(e=>({value:e.id,label:e.name}))} />
        <span className="text-xs text-[var(--text-tertiary)]">{activeEvent?.venue || 'Select your exhibition'}{activeEvent?.boothNumber ? ` · ${activeEvent.boothNumber}` : ''}</span>
        <button type="button" className="text-xs font-medium ml-auto inline-flex items-center gap-1.5" onClick={onCreateEvent}><Plus className="w-3.5 h-3.5" /> New event</button>
      </div>

      <div className="overview-queues">
        {followUps}
        <section className="overview-team-queue" aria-labelledby="overview-unassigned-title">
          <div className="overview-team-queue-header">
            <h2 id="overview-unassigned-title">Unassigned team leads</h2>
            <p>{unassignedLeads.length} open {unassignedLeads.length === 1 ? 'lead' : 'leads'} · {activeEvent?.name || 'All events'}</p>
          </div>
          {unassignedLeads.length ? (
            <ul className="overview-team-list">
              {unassignedLeads.map((lead) => (
                <li key={lead.id}>
                  <button type="button" className="overview-team-lead" onClick={() => onOpenLead(lead)}>
                    <span className="overview-team-lead-contact"><strong>{lead.fullName}</strong>{lead.company && <span>{lead.company}</span>}</span>
                    <span className="overview-team-lead-score">Score {lead.score}</span>
                    <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          ) : <p className="overview-team-empty">No unassigned open leads.</p>}
        </section>
      </div>

      <div className="reference-summary-grid">
        <section className="reference-metric reference-lavender">
          <div className="reference-card-heading"><span className="reference-icon-disc"><Users className="w-5 h-5" /></span><h2>Leads captured</h2></div>
          <div className="reference-big-number"><CountUp value={eventLeads.length} /><span>/ {goal.toLocaleString()}</span></div>
          <div className="reference-progress-label"><span>Goal progress</span><strong><CountUp value={goalPercent} delay={90} format={(n) => `${n}% complete`} /></strong></div>
          <div className="reference-progress-track" role="progressbar" aria-label="Lead capture goal" aria-valuemin={0} aria-valuemax={100} aria-valuenow={goalPercent} aria-valuetext={`${eventLeads.length} of ${goal} leads captured`}>
            <span style={{width:`${Math.min(100, eventLeads.length / goal * 100)}%`}} />
          </div>
          <p className="reference-progress-description">{eventLeads.length < goal ? <><CountUp value={goal - eventLeads.length} delay={120} /> more leads to reach your goal</> : eventLeads.length === goal ? 'Goal reached — well done.' : <>Goal reached · <CountUp value={eventLeads.length - goal} delay={120} /> leads above target</>}</p>
        </section>
        <section className="reference-metric reference-ice">
          <div className="reference-card-heading"><span className="reference-icon-disc"><CheckCircle2 className="w-5 h-5" /></span><h2>Sales-ready</h2></div>
          <div className="reference-big-number"><CountUp value={qualified} delay={70} /><span>/ <CountUp value={eventLeads.length} delay={70} /> leads</span></div>
          <div className="reference-progress-label"><span>Qualified share</span><strong><CountUp value={qualifiedPercent} delay={150} format={(n) => `${n}% of leads`} /></strong></div>
          <div className="reference-progress-track" role="progressbar" aria-label="Sales-ready share" aria-valuemin={0} aria-valuemax={100} aria-valuenow={qualifiedPercent} aria-valuetext={`${qualified} of ${eventLeads.length} leads are sales-ready`}>
            <span style={{width:`${eventLeads.length ? qualified / eventLeads.length * 100 : 0}%`}} />
          </div>
          <p className="reference-progress-description">{eventLeads.length ? <><CountUp value={qualified} delay={140} /> sales-ready · <CountUp value={eventLeads.length - qualified} delay={140} /> other leads</> : 'Capture leads to start building your pipeline'}</p>
        </section>
      </div>

      <div className="reference-main-grid">
        <section className="reference-statistics">
          <div className="reference-section-heading"><div><h2>Campaign performance</h2><p>Visitors by placement · <CountUp value={Math.round(average * 100)} delay={120} format={(n) => `${n}% average conversion`} /></p></div><button type="button" onClick={()=>onNavigate('reports')}>View reports <ArrowRight className="w-4 h-4" /></button></div>
          <div className="reference-chart">
            <div className="reference-chart-bars" role="img" aria-label={eventCampaigns.map(c=>`${c.name}: ${c.uniqueScans} visitors, ${Math.round(c.leadsCount / Math.max(1,c.uniqueScans)*100)}% conversion`).join('; ')}>
              {eventCampaigns.length ? eventCampaigns.map((c, idx)=>{
                const rate=c.leadsCount / Math.max(1,c.uniqueScans);
                const tone=!c.uniqueScans ? 'neutral' : rate>=average ? 'good' : rate>=average*.8 ? 'watch' : 'low';
                return <div key={c.id} className="reference-chart-column"><span className="reference-chart-value"><CountUp value={c.uniqueScans} delay={80 + idx * 50} /></span><div className={`reference-chart-bar reference-tone-${tone}`} style={{height:`${Math.max(3,c.uniqueScans/maxVisits*160)}px`}} title={`${Math.round(rate*100)}% conversion`} /><span className="reference-chart-caption" title={c.name}>{c.placement || c.name}</span><span className="reference-chart-rate"><CountUp value={Math.round(rate*100)} delay={120 + idx * 50} format={(n) => `${n}% conversion`} /></span></div>;
              }) : <p className="text-sm text-[var(--text-tertiary)] self-center">Create a campaign to see its performance here.</p>}
            </div>
          </div>
          <div className="reference-chart-legend"><span><i className="reference-tone-good" />At / above average</span><span><i className="reference-tone-watch" />Within 20% below</span><span><i className="reference-tone-low" />Below average</span></div>
        </section>
        <section className="reference-destinations">
          <div className="reference-section-heading"><h2>Your workspace</h2></div>
          <div className="reference-destination-grid">
            {[
              {label:'Leads',detail:<CountUp value={eventLeads.length} delay={140} format={(n) => `${n} conversations`} />,page:'leads' as AppSection,Icon:Users,tone:'pink'},
              {label:'Page Designer',detail:'Make it yours',page:'designer' as AppSection,Icon:QrCode,tone:'ice'},
              {label:'Reports',detail:'See what works',page:'reports' as AppSection,Icon:TrendingUp,tone:'lavender'},
              {label:'Campaigns',detail:<CountUp value={eventCampaigns.length} delay={180} format={(n) => `${n} placements`} />,page:'campaigns' as AppSection,Icon:Calendar,tone:'sand'},
            ].map(({label,detail,page,Icon,tone})=><button type="button" key={page} onClick={()=>onNavigate(page)}><span className={`reference-destination-icon reference-${tone}`}><Icon className="w-5 h-5" /></span><strong>{label}</strong><span>{detail}</span></button>)}
            <button type="button" className="overview-calendar-shortcut" onClick={() => onNavigate('calendar')}>
              <span className="reference-destination-icon reference-ice"><Calendar className="w-5 h-5" aria-hidden="true" /></span>
              <strong>Calendar</strong>
              <span>Exhibitions, meetings &amp; follow-ups</span>
            </button>
          </div>
        </section>
      </div>

      <section className="reference-recent">
        <div className="reference-section-heading"><h2>Latest conversations</h2><button type="button" onClick={()=>onNavigate('leads')}>All leads <ArrowRight className="w-4 h-4" /></button></div>
        {recent.length ? recent.map(lead=><button type="button" key={lead.id} className="reference-recent-row" onClick={()=>onOpenLead(lead)}><span className="reference-avatar">{lead.fullName.split(' ').map(n=>n[0]).slice(0,2).join('')}</span><span className="min-w-0"><strong>{lead.fullName}</strong><span>{lead.company}</span></span><span className="ml-auto text-xs capitalize">{lead.stage.replaceAll('_',' ')}</span><ArrowRight className="w-4 h-4 shrink-0" /></button>) : <p className="text-sm text-[var(--text-tertiary)]">Your next conversation starts at the stand.</p>}
      </section>
    </div>
  );
}
