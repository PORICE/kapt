import { WorkspaceHeading, WorkspaceMetric } from './ui/WorkspaceDesign';
import React, { useRef, useState } from 'react';
import { Plus, Pause, Play, QrCode, Smartphone, ExternalLink, Download, CalendarClock, ArrowLeft, ArrowRight, Calendar, MapPin } from './ui/icons';
import type { Campaign, EventItem, Lead, VisitorPage, Workspace } from '../types/expolead';
import { CAMPAIGN_PLACEMENTS } from '../lib/templates';
import { prepareSampleTestPage, saveSampleTestPage } from '../lib/campaignTestPage';
import { exportCampaignStatsToCsv } from '../lib/exportUtils';
import { QrCodePreview } from './QrCodePreview';
import { QrQuickDownloadMenu } from './QrQuickDownloadMenu';
import { EmptyState, Modal, Select, StatusLabel } from './ui/Primitives';

interface CampaignsManagerProps {
  campaignId?: string;
  onOpenCampaign: (id: string) => void;
  onBackToCampaigns: () => void;
  workspace: Workspace;
  events: EventItem[];
  activeEvent: EventItem | null;
  campaigns: Campaign[];
  leads?: Lead[];
  samplePages?: VisitorPage[];
  onCreateCampaign: (input: {
    name: string;
    eventId: string;
    placement: string;
    offer: string;
    description: string;
    expiryDate?: string;
  }) => Promise<void>;
  onUpdateCampaign: (campaignId: string, patch: Partial<Campaign>) => Promise<void>;
  onOpenPublicSlug: (slug: string) => void;
  onExportStats?: (campaign: Campaign) => void;
  onToast: (title: string, kind?: 'success' | 'error' | 'warning' | 'info') => void;
}

function getTodayDateString(): string {
  return new Date().toLocaleDateString('en-CA');
}

function getCampaignExpiryState(camp: Campaign, evt?: EventItem | null) {
  const today = getTodayDateString();
  const pastEventEnd = Boolean(evt?.endDate && evt.endDate < today);
  const pastExpiryDate = Boolean(camp.expiryDate && camp.expiryDate < today);
  const isExpired = camp.status === 'expired' || pastEventEnd || pastExpiryDate;

  let reason = '';
  if (pastEventEnd && evt?.endDate) {
    reason = `Event ended ${evt.endDate}`;
  } else if (pastExpiryDate && camp.expiryDate) {
    reason = `Expired on ${camp.expiryDate}`;
  } else if (camp.status === 'expired') {
    reason = 'Manually expired';
  }

  return { isExpired, pastEventEnd, pastExpiryDate, reason };
}

export function CampaignsManager({
  campaignId,
  onOpenCampaign,
  onBackToCampaigns,
  workspace,
  events,
  activeEvent,
  campaigns,
  leads = [],
  samplePages,
  onCreateCampaign,
  onUpdateCampaign,
  onOpenPublicSlug,
  onExportStats,
  onToast,
}: CampaignsManagerProps) {
  const qrDownloadsRef = useRef<HTMLElement>(null);
  const [selectedEventId, setSelectedEventId] = useState(activeEvent?.id || 'all');
  const selectedEvent = events.find(event => event.id === selectedEventId);
  const eventFilter = selectedEvent?.id || 'all';
  const visibleCampaigns = campaigns.filter(c => eventFilter === 'all' || c.eventId === eventFilter);
  const [openDownloadMenuId, setOpenDownloadMenuId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [testCampaignId, setTestCampaignId] = useState<string | null>(null);
  const [newCamp, setNewCamp] = useState({
    name: '',
    eventId: activeEvent?.id || events[0]?.id || '',
    placement: CAMPAIGN_PLACEMENTS[0],
    offer: 'Instant 2026 Product Catalogue & Price Guide',
    description: '',
    expiryDate: '',
  });

  const activeCampaign =
    campaigns.find((c) => c.id === campaignId) || null;
  const activeCampEvent = activeCampaign
    ? events.find((e) => e.id === activeCampaign.eventId) || null
    : null;
  const activeCampExpiry = activeCampaign
    ? getCampaignExpiryState(activeCampaign, activeCampEvent)
    : null;

  const baseUrl =
    typeof window !== 'undefined' ? window.location.origin : 'https://kapt.app';
  const qrUrl = activeCampaign ? `${baseUrl}/?visit=${activeCampaign.slug}` : baseUrl;
  const testUrl = activeCampaign ? new URL('/', baseUrl) : null;
  if (testUrl && activeCampaign) {
    testUrl.searchParams.set('testQr', activeCampaign.slug);
    if (workspace.id === 'ws_demo_horizon') testUrl.searchParams.set('sample', '1');
  }

  const openCampaignTest = (campaign: Campaign) => {
    const samplePage = samplePages?.find((page) => page.id === campaign.pageId)
      || samplePages?.find((page) => page.eventId === campaign.eventId);
    if (samplePage) saveSampleTestPage(prepareSampleTestPage(campaign, samplePage));
    setTestCampaignId(campaign.id);
  };

  const handleExportCampaignStats = (camp: Campaign) => {
    const evt = events.find((e) => e.id === camp.eventId) || null;
    exportCampaignStatsToCsv({
      campaign: camp,
      event: evt,
      leads,
    });
    onExportStats?.(camp);
    onToast(`Exported CSV statistics for "${camp.name}"`, 'success');
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCamp.name.trim()) return;
    await onCreateCampaign(newCamp);
    setCreateOpen(false);
    setNewCamp({
      name: '',
      eventId: activeEvent?.id || events[0]?.id || '',
      placement: CAMPAIGN_PLACEMENTS[0],
      offer: 'Instant 2026 Product Catalogue & Price Guide',
      description: '',
      expiryDate: '',
    });
  };

  return (
    <div className="workspace-refined campaigns-refined space-y-6">
      <div className="campaign-index space-y-6" hidden={Boolean(campaignId)}>
        <WorkspaceHeading title="Campaigns" description="Choose an event, then explore its placements.">
          <button type="button" className="reference-button reference-button-dark" onClick={() => { setNewCamp(current => ({ ...current, eventId: selectedEvent?.id || activeEvent?.id || events[0]?.id || '' })); setCreateOpen(true); }} disabled={!events.length}><Plus className="w-4 h-4" /> New campaign</button>
        </WorkspaceHeading>
        <section className="campaign-events" aria-label="Events">
          <div className="reference-section-heading"><h2>Your events</h2><button type="button" aria-pressed={eventFilter === 'all'} onClick={() => setSelectedEventId('all')}>All events <span>{events.length}</span></button></div>
          <div className="campaign-event-grid">
            {events.map((event, index) => {
              const placements = campaigns.filter(c => c.eventId === event.id);
              return <button type="button" key={event.id} aria-pressed={eventFilter === event.id} onClick={() => setSelectedEventId(event.id)} className={`campaign-event-card reference-${['lavender','ice','pink'][index % 3]}`}>
                <div className="campaign-event-top"><span className="reference-icon-disc"><Calendar className="w-5 h-5" /></span><span className="campaign-event-status">{event.status}</span></div>
                <h3>{event.name}</h3>
                <p><MapPin className="w-3.5 h-3.5 shrink-0" /> {event.venue || 'Venue to be confirmed'}</p>
                <p>{event.startDate} — {event.endDate}</p>
                <div className="campaign-event-footer"><span>{placements.length} campaign{placements.length === 1 ? '' : 's'}</span><span>{placements.reduce((sum,c) => sum + c.uniqueScans,0).toLocaleString()} visitors</span><ArrowRight className="w-4 h-4" /></div>
              </button>;
            })}
          </div>
          {!events.length && <p className="text-sm text-[var(--text-secondary)]">Create an event from Overview to start organizing your campaigns.</p>}
        </section>
        <section className="campaign-placements" aria-label="Campaign placements">
          <div className="reference-section-heading"><div><h2>{selectedEvent ? selectedEvent.name : 'All campaigns'}</h2><p>{visibleCampaigns.length} placement{visibleCampaigns.length === 1 ? '' : 's'} · Open a campaign for its details and QR downloads.</p></div></div>
          <div className="campaign-placement-grid">
            {visibleCampaigns.map(camp => {
              const event = events.find(e => e.id === camp.eventId);
              const expired = getCampaignExpiryState(camp,event).isExpired;
              const campQrUrl = `${baseUrl}/?visit=${camp.slug}`;
              const menuOpen = openDownloadMenuId === camp.id;
              return <article
                className="campaign-placement-card"
                key={camp.id}
                data-menu-open={menuOpen ? 'true' : undefined}
              >
                <button
                  type="button"
                  className="campaign-card-hit-area"
                  aria-label={`Open ${camp.name} campaign`}
                  onClick={() => onOpenCampaign(camp.id)}
                />
                <div className="campaign-placement-top">
                  <span className="reference-icon-disc"><QrCode className="w-5 h-5" /></span>
                  <div className="campaign-placement-top-actions">
                    <StatusLabel tone={expired ? 'neutral' : camp.status === 'active' ? 'success' : 'warning'} label={expired ? 'Expired' : camp.status === 'active' ? 'Active' : 'Paused'} />
                    <QrQuickDownloadMenu
                      campaign={camp}
                      eventName={event?.name}
                      workspaceName={workspace.name}
                      qrUrl={campQrUrl}
                      open={menuOpen}
                      onOpenChange={(nextOpen) => setOpenDownloadMenuId(nextOpen ? camp.id : null)}
                      onToast={onToast}
                    />
                  </div>
                </div>
                <h3>{camp.name}</h3>
                <p>{camp.placement}{eventFilter === 'all' && event ? ` · ${event.name}` : ''}</p>
                <div className="campaign-placement-stats"><span><strong>{camp.uniqueScans.toLocaleString()}</strong>Visitors</span><span><strong>{camp.leadsCount.toLocaleString()}</strong>Leads</span><span><strong>{camp.uniqueScans ? Math.round(camp.leadsCount / camp.uniqueScans * 100) : 0}%</strong>Conversion</span></div>
                <span className="campaign-open-label">View campaign <ArrowRight className="w-4 h-4" /></span>
              </article>;
            })}
          </div>
          {!visibleCampaigns.length && <EmptyState icon={<QrCode className="w-5 h-5" />} title="No campaigns yet" description="Add a placement for this event. Its link and downloadable QR code will live inside the campaign." actionLabel={events.length ? 'Create campaign' : undefined} onAction={() => { setNewCamp(current => ({ ...current, eventId: selectedEvent?.id || events[0]?.id || '' })); setCreateOpen(true); }} />}
        </section>
      </div>

      {campaignId && !activeCampaign && <section className="lead-unavailable"><button type="button" className="lead-back-button" onClick={onBackToCampaigns}><ArrowLeft className="w-4 h-4" /> Back to campaigns</button><WorkspaceHeading title="Campaign unavailable" description="This campaign may have been removed from the workspace." /></section>}
      {campaignId && activeCampaign && <article className="campaign-detail-page" aria-label={`${activeCampaign.name} campaign details`}>
        <nav className="lead-page-breadcrumb" aria-label="Campaign navigation"><button type="button" className="lead-back-button" onClick={onBackToCampaigns}><ArrowLeft className="w-4 h-4" /> Back to campaigns</button><span aria-hidden="true">/</span><span>Campaign details</span></nav>
        <WorkspaceHeading title={activeCampaign.name} description={`${activeCampEvent?.name || 'Event'} · ${activeCampaign.placement}`}>
          <button type="button" className="reference-button" onClick={() => handleExportCampaignStats(activeCampaign)}><Download className="w-4 h-4" /> Export stats</button>
          <button type="button" className="reference-button" onClick={() => onOpenPublicSlug(activeCampaign.slug)}><ExternalLink className="w-4 h-4" /> Visitor page</button>
          <button type="button" className="reference-button reference-button-dark" onClick={() => qrDownloadsRef.current?.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',block:'start'})}><Download className="w-4 h-4" /> Download QR</button>
          <button type="button" className="reference-button" onClick={() => openCampaignTest(activeCampaign)}><Smartphone className="w-4 h-4" /> Test QR</button>
        </WorkspaceHeading>
        {testUrl && <Modal open={testCampaignId === activeCampaign.id} onClose={() => setTestCampaignId(null)} title="Test campaign QR" subtitle={activeCampaign.name}>
          <div className="campaign-qr-test">
            <QrCodePreview url={testUrl.href} label="Test QR" fgColor={activeCampaign.qrColor} bgColor={activeCampaign.qrBgColor} errorLevel={activeCampaign.errorLevel} initials={workspace.name.slice(0, 2)} size={160} showActions={false} />
            <ol>
              <li>Scan this test code with your phone camera, or open the test form here.</li>
              <li>Check that the campaign opens, then fill out the form with sample details and select <strong>Submit test</strong>.</li>
              <li>Look for <strong>Test submission complete</strong> on the device you used.</li>
            </ol>
            <p>Test scans and submissions stay out of live metrics and send no messages.</p>
            {['localhost', '127.0.0.1', '[::1]'].includes(testUrl.hostname) && <p>This local address only works on this computer. Use a hosted address for a phone scan.</p>}
            <a href={testUrl.href} target="_blank" rel="noopener noreferrer" className="reference-button reference-button-dark">Open test form <ExternalLink className="w-4 h-4" /></a>
          </div>
        </Modal>}
        <section className="workspace-metrics workspace-metrics-three" aria-label="Campaign performance">
          <WorkspaceMetric label="Visitors" value={activeCampaign.uniqueScans} detail={`${activeCampaign.scans.toLocaleString()} total scans`} />
          <WorkspaceMetric label="Leads captured" value={activeCampaign.leadsCount} detail={`${activeCampaign.formStarts.toLocaleString()} forms started`} tone="ice" />
          <WorkspaceMetric label="Conversion" value={`${activeCampaign.uniqueScans ? Math.round(activeCampaign.leadsCount / activeCampaign.uniqueScans * 100) : 0}%`} detail="Visitors who became leads" tone="pink" />
        </section>
        <div className="campaign-detail-grid">
          <section className="campaign-information">
            <div className="reference-section-heading"><h2>Campaign details</h2><StatusLabel tone={activeCampExpiry?.isExpired ? 'neutral' : activeCampaign.status === 'active' ? 'success' : 'warning'} label={activeCampExpiry?.isExpired ? 'Expired' : activeCampaign.status === 'active' ? 'Active' : 'Paused'} /></div>
            <dl className="campaign-facts">
              <div><dt>Event</dt><dd>{activeCampEvent?.name || 'Event unavailable'}</dd></div>
              <div><dt>Placement</dt><dd>{activeCampaign.placement}</dd></div>
              <div><dt>Venue</dt><dd>{activeCampEvent?.venue || 'Not provided'}{activeCampEvent?.boothNumber ? ` · ${activeCampEvent.boothNumber}` : ''}</dd></div>
              <div><dt>Offer</dt><dd>{activeCampaign.offer || 'No offer set'}</dd></div>
              {activeCampaign.description && <div><dt>Description</dt><dd>{activeCampaign.description}</dd></div>}
              <div><dt>Event dates</dt><dd>{activeCampEvent ? `${activeCampEvent.startDate} — ${activeCampEvent.endDate}` : 'Not provided'}</dd></div>
              <div><dt>Expiration</dt><dd>{activeCampExpiry?.reason || activeCampaign.expiryDate || activeCampEvent?.endDate || 'No expiry date'}</dd></div>
              <div><dt>Visitor link</dt><dd><a href={qrUrl} target="_blank" rel="noreferrer">{qrUrl}<ExternalLink className="w-3.5 h-3.5 shrink-0" /></a></dd></div>
            </dl>
            <button type="button" className="reference-button mt-6" disabled={activeCampExpiry?.isExpired} onClick={() => onUpdateCampaign(activeCampaign.id,{status:activeCampaign.status === 'active' ? 'paused' : 'active'})}>{activeCampaign.status === 'active' ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}{activeCampaign.status === 'active' ? 'Pause campaign' : 'Activate campaign'}</button>
            {activeCampExpiry?.isExpired && <p className="text-xs text-[var(--text-secondary)] mt-3">This campaign is expired. Review its event or expiration date in QR settings before reactivating it.</p>}
          </section>
          <section ref={qrDownloadsRef} className="campaign-qr-downloads" aria-label="QR code and downloads">
            <div className="reference-section-heading"><div><h2>Campaign QR code</h2><p>Download for your stand, signage, or team.</p></div></div>
              <QrCodePreview
                url={qrUrl}
                label={activeCampaign.name}
                sublabel={`${workspace.name} · ${activeCampaign.placement}`}
                fgColor={activeCampaign.qrColor}
                bgColor={activeCampaign.qrBgColor}
                errorLevel={activeCampaign.errorLevel}
                showLabel={activeCampaign.showLabel}
                initials={workspace.name.slice(0, 2)}
                onCopyLink={() => onToast('Campaign destination link copied', 'success')}
              />

              {/* Customization Controls */}
              <details className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800 space-y-4">
                <summary className="cursor-pointer text-xs font-medium text-[var(--text-secondary)]">QR appearance & advanced settings</summary>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      QR Foreground
                    </label>
                    <input
                      type="color"
                      value={activeCampaign.qrColor}
                      onChange={(e) => onUpdateCampaign(activeCampaign.id, { qrColor: e.target.value })}
                      className="h-9 w-full rounded border border-slate-300 dark:border-slate-700 cursor-pointer"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Error Correction
                    </label>
                    <Select
                      ariaLabel="QR Error Correction"
                      value={activeCampaign.errorLevel}
                      size="sm"
                      onChange={(val) =>
                        onUpdateCampaign(activeCampaign.id, {
                          errorLevel: val as Campaign['errorLevel'],
                        })
                      }
                      options={[
                        { value: 'L', label: 'L (7% · Cleanest)' },
                        { value: 'M', label: 'M (15% · Standard)' },
                        { value: 'Q', label: 'Q (25% · With Badge)' },
                        { value: 'H', label: 'H (30% · High Print Durability)' },
                      ]}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Dynamic Redirect Event (No Reprint Needed)
                  </label>
                  <Select
                    ariaLabel="Dynamic Redirect Event"
                    value={activeCampaign.eventId}
                    size="sm"
                    onChange={(val) => {
                      const targetEvt = events.find((e) => e.id === val);
                      const today = getTodayDateString();
                      const pastTargetEnd = Boolean(targetEvt?.endDate && targetEvt.endDate < today);
                      const pastOwnExpiry = Boolean(
                        activeCampaign.expiryDate && activeCampaign.expiryDate < today
                      );
                      let nextStatus = activeCampaign.status;
                      if (pastTargetEnd || pastOwnExpiry) {
                        nextStatus = 'expired';
                      } else if (activeCampaign.status === 'expired') {
                        nextStatus = 'active';
                      }
                      onUpdateCampaign(activeCampaign.id, {
                        eventId: val,
                        status: nextStatus,
                      });
                    }}
                    options={events.map((evt) => ({
                      value: evt.id,
                      label: evt.name,
                    }))}
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label
                      htmlFor="campaign-expiry-picker"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400"
                    >
                      <CalendarClock className="w-3.5 h-3.5 text-[var(--brand)]" />
                      Automatic Expiration Date
                    </label>
                    {activeCampaign.expiryDate && (
                      <button
                        type="button"
                        onClick={() => {
                          const canReactivate =
                            activeCampaign.status === 'expired' && !activeCampExpiry?.pastEventEnd;
                          onUpdateCampaign(activeCampaign.id, {
                            expiryDate: '',
                            ...(canReactivate ? { status: 'active' } : {}),
                          });
                        }}
                        className="text-[11px] text-[var(--brand)] hover:underline"
                      >
                        Clear date
                      </button>
                    )}
                  </div>
                  <input
                    id="campaign-expiry-picker"
                    type="date"
                    value={activeCampaign.expiryDate || ''}
                    onChange={(e) => {
                      const nextExpiry = e.target.value;
                      const today = getTodayDateString();
                      const nextPastExpiry = Boolean(nextExpiry && nextExpiry < today);
                      const pastEvent = Boolean(activeCampEvent?.endDate && activeCampEvent.endDate < today);
                      let nextStatus = activeCampaign.status;
                      if (nextPastExpiry || pastEvent) {
                        nextStatus = 'expired';
                      } else if (activeCampaign.status === 'expired') {
                        nextStatus = 'active';
                      }
                      onUpdateCampaign(activeCampaign.id, {
                        expiryDate: nextExpiry,
                        status: nextStatus,
                      });
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-xs font-mono-tabular"
                  />
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    {activeCampEvent?.endDate
                      ? `Linked event ends on ${activeCampEvent.endDate}.`
                      : 'Optional cutoff date to automatically expire this QR code.'}
                  </p>
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={activeCampaign.showLabel}
                    onChange={(e) => onUpdateCampaign(activeCampaign.id, { showLabel: e.target.checked })}
                  />
                  Show placement border & campaign label on print card
                </label>
              </details>
          </section>
        </div>
      </article>}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Trackable QR Campaign"
        subtitle="Each placement gets its own dynamic link and scan attribution."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Campaign name</label>
            <input
              type="text"
              required
              value={newCamp.name}
              onChange={(e) => setNewCamp({ ...newCamp, name: e.target.value })}
              placeholder="e.g. Hall C Reception Desk Plaque"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1">Event</label>
              <Select
                ariaLabel="Campaign Event"
                value={newCamp.eventId}
                onChange={(val) => setNewCamp({ ...newCamp, eventId: val })}
                options={events.map((evt) => ({
                  value: evt.id,
                  label: evt.name,
                }))}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Placement</label>
              <Select
                ariaLabel="Campaign Placement"
                value={newCamp.placement}
                onChange={(val) => setNewCamp({ ...newCamp, placement: val })}
                options={CAMPAIGN_PLACEMENTS.map((p) => ({
                  value: p,
                  label: p,
                }))}
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">
              Automatic expiration date (optional)
            </label>
            <input
              type="date"
              value={newCamp.expiryDate}
              onChange={(e) => setNewCamp({ ...newCamp, expiryDate: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm font-mono-tabular"
            />
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              QR codes also expire automatically once their linked event&apos;s end date passes.
            </p>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Offer label</label>
            <input
              type="text"
              value={newCamp.offer}
              onChange={(e) => setNewCamp({ ...newCamp, offer: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Internal note</label>
            <textarea
              rows={2}
              value={newCamp.description}
              onChange={(e) => setNewCamp({ ...newCamp, description: e.target.value })}
              placeholder="Where this QR will be printed or worn..."
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[var(--brand)] text-[var(--brand-foreground)] text-sm font-medium hover:bg-[var(--brand-hover)]"
            >
              Create QR Campaign
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
