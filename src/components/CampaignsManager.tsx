import { WorkspaceHeading, WorkspaceMetric } from './ui/WorkspaceDesign';
import React, { useState } from 'react';
import { Plus, Pause, Play, QrCode, Smartphone, ExternalLink, Download, CalendarClock } from './ui/icons';
import type { Campaign, EventItem, Lead, Workspace } from '../types/expolead';
import { CAMPAIGN_PLACEMENTS } from '../lib/templates';
import { exportCampaignStatsToCsv } from '../lib/exportUtils';
import { QrCodePreview } from './QrCodePreview';
import { EmptyState, Modal, Select, StatusLabel } from './ui/Primitives';
import { Tooltip } from './ui/Tooltip';

interface CampaignsManagerProps {
  workspace: Workspace;
  events: EventItem[];
  activeEvent: EventItem | null;
  campaigns: Campaign[];
  leads?: Lead[];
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
  onSimulateScan: (campaign: Campaign) => Promise<void>;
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
  workspace,
  events,
  activeEvent,
  campaigns,
  leads = [],
  onCreateCampaign,
  onUpdateCampaign,
  onOpenPublicSlug,
  onSimulateScan,
  onExportStats,
  onToast,
}: CampaignsManagerProps) {
  const [selectedCampaignId, setSelectedCampaignId] = useState<string>(campaigns[0]?.id || '');
  const [createOpen, setCreateOpen] = useState(false);
  const [newCamp, setNewCamp] = useState({
    name: '',
    eventId: activeEvent?.id || events[0]?.id || '',
    placement: CAMPAIGN_PLACEMENTS[0],
    offer: 'Instant 2026 Product Catalogue & Price Guide',
    description: '',
    expiryDate: '',
  });

  const activeCampaign =
    campaigns.find((c) => c.id === selectedCampaignId) || campaigns[0] || null;
  const activeCampEvent = activeCampaign
    ? events.find((e) => e.id === activeCampaign.eventId) || null
    : null;
  const activeCampExpiry = activeCampaign
    ? getCampaignExpiryState(activeCampaign, activeCampEvent)
    : null;

  const baseUrl =
    typeof window !== 'undefined' ? window.location.origin : 'https://kapt.app';
  const qrUrl = activeCampaign ? `${baseUrl}/?visit=${activeCampaign.slug}` : baseUrl;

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
      <WorkspaceHeading title="Campaigns" description="Every placement. Every conversation. One clear picture.">

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[var(--brand)] text-[var(--brand-foreground)] text-sm font-medium hover:bg-[var(--brand-hover)] whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          New QR Campaign
        </button>
      </WorkspaceHeading>

      <section className="workspace-metrics workspace-metrics-three" aria-label="Campaign summary">
        <WorkspaceMetric label="Placements" value={campaigns.length} detail="Trackable QR campaigns" />
        <WorkspaceMetric label="Visitors" value={campaigns.reduce((sum,c) => sum + c.uniqueScans, 0)} detail="Across your placements" tone="ice" />
        <WorkspaceMetric label="Leads captured" value={campaigns.reduce((sum,c) => sum + c.leadsCount, 0)} detail="Attributed to campaigns" tone="pink" />
      </section>
      {campaigns.length === 0 ? (
        <EmptyState
          icon={<QrCode className="w-5 h-5" />}
          title="No QR campaigns created yet"
          description="Create your first trackable QR placement for your booth entrance, demo stand, or team badges."
          actionLabel="Create QR Campaign"
          onAction={() => setCreateOpen(true)}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Campaigns List & Analytics */}
          <div className="lg:col-span-7 space-y-4">
            {campaigns.map((camp) => {
              const evt = events.find((e) => e.id === camp.eventId);
              const { isExpired, reason: expiryReason } = getCampaignExpiryState(camp, evt);
              const conv = camp.uniqueScans > 0 ? Math.round((camp.leadsCount / camp.uniqueScans) * 100) : 0;
              const isSelected = activeCampaign?.id === camp.id;

              return (
                <div
                  key={camp.id}
                  onClick={() => setSelectedCampaignId(camp.id)}
                  role="button"
                  tabIndex={0}
                  aria-pressed={isSelected}
                  onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setSelectedCampaignId(camp.id); } }}
                  className={`workspace-campaign-card rounded-xl border p-5 cursor-pointer transition-colors ${
                    isSelected
                      ? 'border-[var(--border-default)] bg-[var(--brand-soft)] dark:bg-[var(--dark-surface)] shadow-[var(--shadow-xs)]'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--dark-surface)] hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-1">
                        <span>{camp.placement}</span>
                        <span aria-hidden="true">·</span>
                        <span>{evt?.name || 'Event'}</span>
                        <span aria-hidden="true">·</span>
                        {isExpired ? (
                          <Tooltip content={expiryReason || 'Campaign expired'}>
                            <span
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 text-[11px] font-semibold"
                            >
                              Expired
                            </span>
                          </Tooltip>
                        ) : (
                          <StatusLabel
                            tone={camp.status === 'active' ? 'success' : 'warning'}
                            label={camp.status === 'active' ? 'Active' : 'Paused'}
                          />
                        )}
                      </div>
                      <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                        {camp.name}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                        {camp.offer}
                      </p>
                      {(isExpired || camp.expiryDate || evt?.endDate) && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 font-mono-tabular">
                          {isExpired
                            ? expiryReason
                            : camp.expiryDate
                            ? `Auto-expires ${camp.expiryDate}`
                            : evt?.endDate
                            ? `Event ends ${evt.endDate}`
                            : ''}
                        </p>
                      )}
                    </div>

                    <details className="text-xs" onClick={(e) => e.stopPropagation()}>
                      <summary className="cursor-pointer text-[var(--text-secondary)] py-1">Campaign actions</summary>
                      <div className="flex flex-wrap items-center gap-2 mt-2">
                      <Tooltip content={`Export CSV statistics for ${camp.name}`}>
                      <button
                        type="button"
                        onClick={() => handleExportCampaignStats(camp)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Export CSV
                      </button>
                      </Tooltip>
                      <Tooltip content={isExpired ? expiryReason || 'Campaign expired' : 'Pause campaign'}>
                      <button
                        type="button"
                        disabled={isExpired}
                        onClick={() =>
                          onUpdateCampaign(camp.id, {
                            status: camp.status === 'active' ? 'paused' : 'active',
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45 disabled:cursor-not-allowed"
                      >
                        {camp.status === 'active' && !isExpired ? (
                          <>
                            <Pause className="w-3.5 h-3.5" />
                            Pause
                          </>
                        ) : (
                          <>
                            <Play className="w-3.5 h-3.5" />
                            Activate
                          </>
                        )}
                      </button>
                      </Tooltip>
                      <button
                        type="button"
                        onClick={() => onOpenPublicSlug(camp.slug)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-[var(--brand)] text-[var(--brand-foreground)] text-xs font-medium"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Open
                      </button>
                      </div>
                    </details>
                  </div>

                  <div className="grid grid-cols-4 gap-3 mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 text-xs">
                    <div>
                      <span className="text-slate-500 dark:text-slate-400">Scans</span>
                      <p className="font-mono-tabular font-semibold text-slate-900 dark:text-white mt-0.5">
                        {camp.scans}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400">Unique</span>
                      <p className="font-mono-tabular font-semibold text-slate-900 dark:text-white mt-0.5">
                        {camp.uniqueScans}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400">Leads</span>
                      <p className="font-mono-tabular font-semibold text-slate-900 dark:text-white mt-0.5">
                        {camp.leadsCount}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400">Conversion</span>
                      <p className="font-mono-tabular font-semibold text-[var(--brand)] mt-0.5">{conv}%</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right: Interactive QR Studio */}
          {activeCampaign && (
            <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--dark-surface)] p-6 h-fit lg:sticky lg:top-24">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                      QR Print Studio
                    </h2>
                    {activeCampExpiry?.isExpired && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 text-[11px] font-semibold">
                        Expired
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {activeCampaign.name} · Dynamic link
                    {activeCampExpiry?.isExpired && activeCampExpiry.reason
                      ? ` · ${activeCampExpiry.reason}`
                      : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleExportCampaignStats(activeCampaign)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Download className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
                    Export Stats
                  </button>
                  <button
                    type="button"
                    onClick={() => onSimulateScan(activeCampaign)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Smartphone className="w-3.5 h-3.5 text-[var(--brand)]" />
                    Simulate Scan
                  </button>
                </div>
              </div>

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
                onOpenPublic={() => onOpenPublicSlug(activeCampaign.slug)}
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
            </div>
          )}
        </div>
      )}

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
