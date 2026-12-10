import { OverviewHome } from './OverviewHome';
import React, { useState } from 'react';
import type {
  AppSection,
  Campaign,
  EventItem,
  Lead,
  Workspace,
  WorkspaceMember,
} from '../types/expolead';
import { Modal } from './ui/Primitives';

interface OverviewDashboardProps {
  workspace: Workspace;
  events: EventItem[];
  activeEvent: EventItem | null;
  onSelectEvent: (eventId: string) => void;
  campaigns: Campaign[];
  leads: Lead[];
  followUps: React.ReactNode;
  members: WorkspaceMember[];
  onNavigate: (section: AppSection) => void;
  onOpenCaptureModal: () => void;
  onCreateEvent: (data: {
    name: string;
    venue: string;
    country: string;
    startDate: string;
    endDate: string;
    boothNumber: string;
    leadGoal: number;
    boothCost: number;
    duplicateFromEventId?: string;
  }) => Promise<void>;
  onRetryDelivery: (lead: Lead) => Promise<void>;
  onQuickAssign: (lead: Lead, member: WorkspaceMember) => Promise<void>;
  onToggleChecklistItem: (key: string) => Promise<void>;
  onOpenLead: (lead: Lead) => void;
}

export function OverviewDashboard({
  workspace,
  events,
  activeEvent,
  onSelectEvent,
  campaigns,
  leads,
  followUps,
  onNavigate,
  onOpenCaptureModal,
  onCreateEvent,
  onOpenLead,
}: OverviewDashboardProps) {
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [duplicateFromId, setDuplicateFromId] = useState<string>('');
  const [newEvt, setNewEvt] = useState({
    name: '',
    venue: '',
    country: 'Kenya',
    startDate: '2026-12-15',
    endDate: '2026-12-18',
    boothNumber: 'Hall B · Stand A-04',
    leadGoal: 100,
    boothCost: 3500,
  });

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEvt.name.trim()) return;
    await onCreateEvent({
      ...newEvt,
      duplicateFromEventId: duplicateFromId || undefined,
    });
    setEventModalOpen(false);
    setDuplicateFromId('');
    setNewEvt({
      name: '',
      venue: '',
      country: 'Kenya',
      startDate: '2026-12-15',
      endDate: '2026-12-18',
      boothNumber: 'Hall B · Stand A-04',
      leadGoal: 100,
      boothCost: 3500,
    });
  };

  return (
    <div>
      <OverviewHome workspace={workspace} events={events} activeEvent={activeEvent} campaigns={campaigns} leads={leads} followUps={followUps} onSelectEvent={onSelectEvent} onNavigate={onNavigate} onOpenCaptureModal={onOpenCaptureModal} onCreateEvent={() => setEventModalOpen(true)} onOpenLead={onOpenLead} />

      {/* Create / Duplicate Event Modal */}
      <Modal
        open={eventModalOpen}
        onClose={() => setEventModalOpen(false)}
        title={duplicateFromId ? 'Duplicate Exhibition Event' : 'Create Exhibition Event'}
        subtitle="Clones visitor page design, form fields, resources, and QR campaign structure."
      >
        <form onSubmit={handleSaveEvent} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Event name</label>
            <input
              type="text"
              required
              value={newEvt.name}
              onChange={(e) => setNewEvt({ ...newEvt, name: e.target.value })}
              placeholder="e.g. East Africa Industrial Expo 2027"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1">Venue</label>
              <input
                type="text"
                value={newEvt.venue}
                onChange={(e) => setNewEvt({ ...newEvt, venue: e.target.value })}
                placeholder="Convention Centre"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Booth number</label>
              <input
                type="text"
                value={newEvt.boothNumber}
                onChange={(e) => setNewEvt({ ...newEvt, boothNumber: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1">From date (Start)</label>
              <input
                type="date"
                required
                value={newEvt.startDate}
                onChange={(e) => {
                  const nextStart = e.target.value;
                  setNewEvt((prev) => ({
                    ...prev,
                    startDate: nextStart,
                    endDate: prev.endDate && prev.endDate < nextStart ? nextStart : prev.endDate,
                  }));
                }}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">To date (End)</label>
              <input
                type="date"
                required
                min={newEvt.startDate}
                value={newEvt.endDate}
                onChange={(e) => setNewEvt({ ...newEvt, endDate: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm font-mono-tabular"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1">Lead goal</label>
              <input
                type="number"
                min={1}
                value={newEvt.leadGoal}
                onChange={(e) => setNewEvt({ ...newEvt, leadGoal: Number(e.target.value) || 50 })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Booth budget (USD)</label>
              <input
                type="number"
                min={0}
                value={newEvt.boothCost}
                onChange={(e) => setNewEvt({ ...newEvt, boothCost: Number(e.target.value) || 0 })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <button
              type="button"
              onClick={() => setEventModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[var(--brand)] text-[var(--brand-foreground)] text-sm font-medium hover:bg-[var(--brand-hover)]"
            >
              {duplicateFromId ? 'Duplicate Event' : 'Create Event'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
