import React, { useMemo, useRef, useState } from 'react';
import type { Campaign, EventItem, ResourceLink, ScoringRules } from '../types/expolead';
import { calculateLeadScore, DEFAULT_SCORING_RULES, formatDuration } from '../lib/scoring';
import { DEFAULT_RESOURCES } from '../lib/templates';
import { Modal, Select } from './ui/Primitives';

interface CaptureLeadModalProps {
  open: boolean;
  onClose: () => void;
  activeEvent: EventItem | null;
  campaigns: Campaign[];
  resources?: ResourceLink[];
  scoringRules?: ScoringRules;
  isOfflineMode: boolean;
  onCapture: (payload: {
    eventId: string;
    campaignId: string;
    campaignName: string;
    fullName: string;
    company: string;
    position: string;
    email: string;
    phone: string;
    countryCode: string;
    interests: string[];
    requestedResources: string[];
    deliveryChannel: 'whatsapp' | 'email';
    score: number;
    scoreCategory: 'hot' | 'warm' | 'cold' | 'unqualified';
    scoreBreakdown: string[];
    interactionDurationSeconds: number;
    referenceCode: string;
    tags?: string[];
  }) => Promise<void>;
}

const INTEREST_CHOICES = [
  'Request a quotation',
  'Book a product demo',
  'Distribution partnership',
  'Technical specifications',
];

const DURATION_PRESETS = [
  { label: 'Quick scan (< 20s)', seconds: 15 },
  { label: 'Brief chat (1 min)', seconds: 60 },
  { label: 'Demo (3 mins)', seconds: 180 },
  { label: 'Deep review (5+ mins)', seconds: 320 },
];

export function CaptureLeadModal({
  open,
  onClose,
  activeEvent,
  campaigns,
  resources = DEFAULT_RESOURCES,
  scoringRules = DEFAULT_SCORING_RULES,
  isOfflineMode,
  onCapture,
}: CaptureLeadModalProps) {
  const [fullName, setFullName] = useState('');
  const [company, setCompany] = useState('');
  const [position, setPosition] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [countryCode, setCountryCode] = useState('+254');
  const [campaignId, setCampaignId] = useState(campaigns[0]?.id || '');
  const [interests, setInterests] = useState<string[]>(['Request a quotation']);
  const [requestedResources, setRequestedResources] = useState<string[]>([
    resources[0]?.label || '2026 Product Catalogue (PDF)',
  ]);
  const [interactionDurationSeconds, setInteractionDurationSeconds] = useState<number>(60);
  const [deliveryChannel, setDeliveryChannel] = useState<'whatsapp' | 'email'>('whatsapp');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [capturePhase, setCapturePhase] = useState<'idle' | 'success'>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const firstFieldRef = useRef<HTMLInputElement>(null);

  const liveSmartScore = useMemo(
    () =>
      calculateLeadScore(
        {
          position,
          company,
          interests,
          requestedResources,
          interactionDurationSeconds,
          resourceCatalog: resources,
        },
        scoringRules
      ),
    [position, company, interests, requestedResources, interactionDurationSeconds, resources, scoringRules]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const camp = campaigns.find((c) => c.id === campaignId) || campaigns[0];
      const duration = Math.max(0, Math.min(86400, Math.round(interactionDurationSeconds || 0)));

      await onCapture({
        eventId: camp?.eventId || activeEvent?.id || 'evt_default',
        campaignId: camp?.id || 'camp_manual',
        campaignName: camp?.name || 'Manual Stand Capture',
        fullName: fullName.trim(),
        company: company.trim(),
        position: position.trim(),
        email: email.trim(),
        phone: phone.trim(),
        countryCode,
        interests,
        requestedResources,
        deliveryChannel,
        score: liveSmartScore.score,
        scoreCategory: liveSmartScore.category,
        scoreBreakdown: liveSmartScore.breakdown,
        interactionDurationSeconds: duration,
        referenceCode: `KAPT-${Math.floor(1000 + Math.random() * 9000)}`,
        tags: selectedTags,
      });
      setFullName('');
      setCompany('');
      setPosition('');
      setPhone('');
      setEmail('');
      setSelectedTags([]);
      setCapturePhase('success');
      firstFieldRef.current?.focus();
      window.setTimeout(() => setCapturePhase('idle'), 1200);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Capture failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isOfflineMode ? 'Capture lead offline' : 'Capture a lead'}
      subtitle={
        isOfflineMode
          ? 'Saved locally on this device and synchronized automatically when online.'
          : 'Save the conversation and share the resources they need.'
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium mb-1">Visitor full name *</label>
            <input
              type="text"
              required
              ref={firstFieldRef}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Grace Mwangi"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Company</label>
            <input
              type="text"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="Organization"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium mb-1">Job title</label>
            <input
              type="text"
              value={position}
              onChange={(e) => setPosition(e.target.value)}
              placeholder="e.g. Procurement Director"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">WhatsApp number</label>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={countryCode}
                onChange={(e) => setCountryCode(e.target.value)}
                className="w-16 px-2 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-xs font-mono-tabular"
              />
              <input
                type="tel"
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="712 345 678"
                className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium mb-1">Work email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.com"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Campaign source</label>
            <Select
              ariaLabel="Campaign source"
              value={campaignId}
              onChange={setCampaignId}
              options={
                campaigns.length > 0
                  ? campaigns.map((c) => ({ value: c.id, label: c.name }))
                  : [{ value: '', label: 'Manual Stand Capture' }]
              }
            />
          </div>
        </div>

        <div>
          <p className="text-xs font-medium mb-1.5">Visitor interest</p>
          <div className="flex flex-wrap gap-2">
            {INTEREST_CHOICES.map((opt) => {
              const active = interests.includes(opt);
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() =>
                    setInterests((prev) =>
                      prev.includes(opt) ? prev.filter((x) => x !== opt) : [...prev, opt]
                    )
                  }
                  className={`px-3 py-1.5 rounded-lg border text-xs font-medium ${
                    active
                      ? 'border-[var(--brand)] bg-[var(--brand)] text-[var(--brand-foreground)]'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="text-xs font-medium mb-1.5">Specific resources requested</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {resources.map((res) => {
              const checked = requestedResources.includes(res.label);
              return (
                <label
                  key={res.id}
                  className="flex items-center gap-2 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      setRequestedResources((prev) =>
                        prev.includes(res.label)
                          ? prev.filter((x) => x !== res.label)
                          : [...prev, res.label]
                      )
                    }
                  />
                  <span className="truncate">{res.label}</span>
                </label>
              );
            })}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-medium">Booth interaction duration</label>
            <span className="text-xs font-mono-tabular text-[var(--brand)]">
              {formatDuration(interactionDurationSeconds)}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {DURATION_PRESETS.map((preset) => {
              const active = interactionDurationSeconds === preset.seconds;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setInteractionDurationSeconds(preset.seconds)}
                  className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium ${
                    active
                      ? 'border-[var(--brand)] bg-[var(--brand)] text-[var(--brand-foreground)]'
                      : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="text-xs font-medium mb-1.5">Quick tags (optional)</p>
          <div className="flex flex-wrap gap-1.5">
            {['priority', 'decision-maker', 'technical', 'follow-up'].map((tag) => {
              const active = selectedTags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    setSelectedTags((prev) =>
                      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]
                    )
                  }
                  className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium ${
                    active
                      ? 'border-[var(--brand)] bg-[var(--brand)] text-[var(--brand-foreground)]'
                      : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {tag}
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Smart Score Readout */}
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[var(--dark-page)] px-3.5 py-2.5 flex items-center justify-between text-xs">
          <span className="text-slate-600 dark:text-slate-400">
            Smart Lead Score preview ({liveSmartScore.breakdown.length} signals)
          </span>
          <span className="font-mono-tabular font-semibold text-slate-900 dark:text-white uppercase">
            {liveSmartScore.score} · {liveSmartScore.category}
          </span>
        </div>

        {errorMsg && (
          <p
            role="alert"
            className="error-slide-down px-3 py-2 rounded-lg bg-[var(--danger-soft)] text-[var(--danger)] text-xs font-medium border border-[var(--danger)]/30"
          >
            {errorMsg}
          </p>
        )}

        <div className="flex items-center justify-between pt-2">
          <div className="flex items-center gap-3 text-xs">
            <span className="font-medium">Deliver via:</span>
            <label className="inline-flex items-center gap-1">
              <input
                type="radio"
                checked={deliveryChannel === 'whatsapp'}
                onChange={() => setDeliveryChannel('whatsapp')}
              />
              WhatsApp
            </label>
            <label className="inline-flex items-center gap-1">
              <input
                type="radio"
                checked={deliveryChannel === 'email'}
                onChange={() => setDeliveryChannel('email')}
              />
              Email
            </label>
          </div>

          <button
            type="submit"
            disabled={submitting || capturePhase === 'success'}
            className={
              capturePhase === 'success'
                ? 'px-4 py-2.5 rounded-lg bg-[var(--success-soft)] text-[var(--success)] text-sm font-medium inline-flex items-center gap-1.5'
                : 'px-4 py-2.5 rounded-lg bg-[var(--brand)] text-[var(--brand-foreground)] text-sm font-medium hover:bg-[var(--brand-hover)] disabled:opacity-60 inline-flex items-center gap-1.5'
            }
          >
            {capturePhase === 'success' ? (
              <>
                <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path className="check-draw" pathLength={1} d="M20 6 9 17l-5-5" />
                </svg>
                Lead Captured
              </>
            ) : submitting ? (
              <>
                <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth={4} />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 0 1 8-8v4a4 4 0 0 0-4 4H4z" />
                </svg>
                Saving...
              </>
            ) : isOfflineMode ? 'Queue Offline' : 'Save & Deliver'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
