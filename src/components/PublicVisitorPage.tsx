import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Calendar,
  Phone,
  ArrowLeft,
  ShieldCheck,
  FileText,
  ExternalLink,
  UserPlus,
  Globe,
  Clock3,
  MapPin,
} from 'lucide-react';
import type { PublicPage } from '../types/expolead';
import { downloadVCard } from '../lib/exportUtils';
import { formatScheduleDateRange, getPublicPageMode, type PublicPageMode } from '../lib/pageSchedule';
import { calculateLeadScore } from '../lib/scoring';
import { Select, scrollPageToTop } from './ui/Primitives';

interface PublicVisitorPageProps {
  page: PublicPage;
  isPreview?: boolean;
  modeOverride?: PublicPageMode;
  onExitPublic?: () => void;
  onSubmitVisitorLead?: (payload: {
    fullName: string;
    company: string;
    position: string;
    email: string;
    phone: string;
    countryCode: string;
    interests: string[];
    requestedResources: string[];
    answers: Record<string, string>;
    consentGiven: boolean;
    wantsInstantMessage: boolean;
    idempotencyKey: string;
    score: number;
    scoreCategory: 'hot' | 'warm' | 'cold' | 'unqualified';
    scoreBreakdown: string[];
    interactionDurationSeconds: number;
    referenceCode: string;
  }) => Promise<void>;
}

const COUNTRY_CODES = [
  { code: '+254', label: 'KE +254' },
  { code: '+1', label: 'US +1' },
  { code: '+44', label: 'UK +44' },
  { code: '+971', label: 'AE +971' },
  { code: '+27', label: 'ZA +27' },
  { code: '+49', label: 'DE +49' },
  { code: '+234', label: 'NG +234' },
];

const LANGUAGES: Record<string, { submit: string; consentPrefix: string; resourcesTitle: string }> = {
  en: {
    submit: 'Send Requested Pack',
    consentPrefix: 'Consent required',
    resourcesTitle: 'Select materials to receive immediately',
  },
  sw: {
    submit: 'Tuma Maelezo Sasa',
    consentPrefix: 'Idhini inahitajika',
    resourcesTitle: 'Chagua nyaraka za kupokea papo hapo',
  },
  fr: {
    submit: 'Recevoir le dossier',
    consentPrefix: 'Consentement requis',
    resourcesTitle: 'Sélectionnez les documents à recevoir',
  },
};

/**
 * Event-scoped returning-visitor memory (device-local, 2-hour expiry).
 * Remembers a visitor's already-submitted details for this event on this
 * device so returning scans skip re-entry. Per-QR scan + delivery for the
 * newly scanned QR are unaffected. Original timestamped consent on the
 * first submission covers returning scans within the event window.
 */
const REMEMBERED_TTL_MS = 2 * 60 * 60 * 1000;
const CONSENT_VERSION = 'v2.1-GDPA-KDPA';

interface RememberedEventVisitor {
  eventId: string;
  savedAt: number;
  refCode: string;
  fullName: string;
  company: string;
  position?: string;
  email?: string;
  phone?: string;
  countryCode?: string;
  consentVersion: string;
  firstSlug: string;
}

function rememberedKey(eventId: string): string {
  return `kapt_event_remembered_${eventId}`;
}

function readRemembered(eventId: string | undefined | null): RememberedEventVisitor | null {
  if (!eventId || typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(rememberedKey(eventId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RememberedEventVisitor;
    if (
      !parsed.savedAt ||
      parsed.eventId !== eventId ||
      Date.now() - parsed.savedAt > REMEMBERED_TTL_MS
    ) {
      localStorage.removeItem(rememberedKey(eventId));
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeRemembered(record: RememberedEventVisitor): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(rememberedKey(record.eventId), JSON.stringify(record));
  } catch {
    // ignore quota / privacy-mode storage errors
  }
}

function clearRemembered(eventId: string): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(rememberedKey(eventId));
  } catch {
    // ignore
  }
}

export function PublicVisitorPage({
  page,
  isPreview = false,
  modeOverride,
  onExitPublic,
  onSubmitVisitorLead,
}: PublicVisitorPageProps) {
  const draftKey = `kapt_visitor_draft_${page.slug}`;
  const [lang, setLang] = useState<'en' | 'sw' | 'fr'>('en');
  const [fullName, setFullName] = useState('');
  const [countryCode, setCountryCode] = useState('+254');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [company, setCompany] = useState('');
  const [position, setPosition] = useState('');
  const [selectedInterests, setSelectedInterests] = useState<string[]>(['Request a quotation']);
  const [selectedResources, setSelectedResources] = useState<string[]>(
    page.resources.filter((r) => r.visible).slice(0, 2).map((r) => r.label)
  );
  const [customAnswers, setCustomAnswers] = useState<Record<string, string>>({});
  const [wantsInstantMessage, setWantsInstantMessage] = useState(true);
  const [consentGiven, setConsentGiven] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);
  const [submittedInstantMsg, setSubmittedInstantMsg] = useState<boolean>(true);
  const [remembered, setRemembered] = useState<RememberedEventVisitor | null>(null);
  const pageOpenedAtRef = useRef<number>(Date.now());
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    pageOpenedAtRef.current = Date.now();
  }, [page.slug]);

  useEffect(() => {
    if (isPreview) {
      if (rootRef.current?.parentElement) {
        rootRef.current.parentElement.scrollTop = 0;
      }
      return;
    }
    scrollPageToTop();
  }, [page.slug, submittedRef, isPreview]);

  // Check for a returning visitor already saved for this event (2h, per device)
  useEffect(() => {
    if (isPreview) return;
    setRemembered(readRemembered(page.eventId));
  }, [page.eventId, isPreview]);

  // Restore saved draft if connection dropped
  useEffect(() => {
    if (isPreview) return;
    try {
      const saved = localStorage.getItem(draftKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.fullName) setFullName(parsed.fullName);
        if (parsed.phone) setPhone(parsed.phone);
        if (parsed.email) setEmail(parsed.email);
        if (parsed.company) setCompany(parsed.company);
        if (parsed.position) setPosition(parsed.position);
        if (typeof parsed.wantsInstantMessage === 'boolean') {
          setWantsInstantMessage(parsed.wantsInstantMessage);
        }
      }
    } catch {
      // ignore storage issues
    }
  }, [draftKey, isPreview]);

  useEffect(() => {
    if (isPreview) return;
    try {
      localStorage.setItem(
        draftKey,
        JSON.stringify({ fullName, phone, email, company, position, wantsInstantMessage })
      );
    } catch {
      // ignore
    }
  }, [fullName, phone, email, company, position, wantsInstantMessage, draftKey, isPreview]);

  const branding = page.branding;
  const content = page.content;
  const pageMode = modeOverride || getPublicPageMode(page.schedule);
  const visibleResources = page.resources.filter((r) => r.visible);
  const interestField = page.fields.find((f) => f.type === 'multiple_choice' || f.type === 'checkboxes');
  const interestOptions = interestField?.options || [
    'Request a quotation',
    'Book a product demo',
    'Distribution partnership',
    'Technical specifications',
  ];

  const radiusClass =
    branding.cardRadius === 'sm'
      ? 'rounded-lg'
      : branding.cardRadius === 'lg'
      ? 'rounded-3xl'
      : 'rounded-2xl';

  const buttonRadius =
    branding.buttonStyle === 'square'
      ? 'rounded-md'
      : branding.buttonStyle === 'soft'
      ? 'rounded-xl'
      : 'rounded-full';

  const maskedPhone = phone
    ? `${countryCode} *** ${phone.replace(/\s+/g, '').slice(-4)}`
    : email || 'Your contact';

  const toggleInterest = (opt: string) => {
    setSelectedInterests((prev) =>
      prev.includes(opt) ? prev.filter((x) => x !== opt) : [...prev, opt]
    );
  };

  const toggleResource = (label: string) => {
    setSelectedResources((prev) =>
      prev.includes(label) ? prev.filter((x) => x !== label) : [...prev, label]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    if (!fullName.trim()) {
      setError('Please enter your name.');
      return;
    }
    if (!phone.trim() && !email.trim()) {
      setError('Please enter a WhatsApp number or email address to receive your materials.');
      return;
    }
    if (!consentGiven) {
      setError('Please confirm consent so we can deliver your requested pack.');
      return;
    }

    const refCode = `KAPT-${Math.floor(1000 + Math.random() * 9000)}`;
    const idempotencyKey = `idem_${page.slug}_${(phone || email || fullName).replace(/[^a-zA-Z0-9]/g, '')}_${Math.floor(Date.now() / 60000)}`;
    const interactionDurationSeconds = Math.max(
      1,
      Math.min(3600, Math.round((Date.now() - pageOpenedAtRef.current) / 1000))
    );
    const scored = calculateLeadScore({
      position,
      company,
      interests: selectedInterests,
      requestedResources: selectedResources,
      answers: customAnswers,
      interactionDurationSeconds,
      resourceCatalog: page.resources,
    });

    const rememberVisitor = (refCodeToRemember: string) => {
      if (isPreview || !page.eventId) return;
      const record: RememberedEventVisitor = {
        eventId: page.eventId,
        savedAt: Date.now(),
        refCode: refCodeToRemember,
        fullName: fullName.trim(),
        company: company.trim(),
        position: position.trim(),
        email: email.trim(),
        phone: phone.trim(),
        countryCode,
        consentVersion: CONSENT_VERSION,
        firstSlug: page.slug,
      };
      writeRemembered(record);
      setRemembered(record);
    };

    if (isPreview || !onSubmitVisitorLead) {
      setSubmittedInstantMsg(wantsInstantMessage);
      setSubmittedRef(refCode);
      rememberVisitor(refCode);
      return;
    }

    setSubmitting(true);
    try {
      await onSubmitVisitorLead({
        fullName: fullName.trim(),
        company: company.trim(),
        position: position.trim(),
        email: email.trim(),
        phone: phone.trim(),
        countryCode,
        interests: selectedInterests,
        requestedResources: selectedResources,
        answers: customAnswers,
        consentGiven: true,
        wantsInstantMessage,
        idempotencyKey,
        score: scored.score,
        scoreCategory: scored.category,
        scoreBreakdown: scored.breakdown,
        interactionDurationSeconds,
        referenceCode: refCode,
      });
      localStorage.removeItem(draftKey);
      setSubmittedInstantMsg(wantsInstantMessage);
      setSubmittedRef(refCode);
      rememberVisitor(refCode);
    } catch (err) {
      setError(
        err instanceof Error
          ? `${err.message}. Your details are safely saved on this device—tap submit to retry.`
          : 'Temporary connection issue. Your details are saved—please retry.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      ref={rootRef}
      className={`${isPreview ? 'min-h-full' : 'min-h-screen'} w-full overflow-x-hidden`}
      style={{
        backgroundColor: branding.pageBackground,
        color: branding.textColor,
      }}
    >
      {/* Top Exit bar only when viewing live public test from workspace */}
      {!isPreview && onExitPublic && (
        <div className="bg-[var(--dark-page)] text-white px-4 py-2.5 flex items-center justify-between text-xs">
          <button
            type="button"
            onClick={onExitPublic}
            className="inline-flex items-center gap-1.5 font-medium hover:underline min-h-[36px]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Return to Workspace
          </button>
          <span className="font-mono-tabular text-[var(--brand-muted)]">
            Public QR Destination · /{page.slug}
          </span>
        </div>
      )}

      <div className="max-w-md mx-auto px-4 py-6 pb-16 space-y-5">
        {/* Exhibitor Header */}
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-11 h-11 rounded-xl flex items-center justify-center font-bold text-sm shrink-0 shadow-xs"
              style={{ backgroundColor: branding.primaryColor, color: 'var(--bg-surface)' }}
            >
              {branding.logoInitials || content.companyName.slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="font-semibold text-sm truncate">{content.companyName}</p>
              <p className="text-xs opacity-70 truncate">
                {content.eventName} · {content.boothNumber}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <Globe className="w-3.5 h-3.5 opacity-60" />
            <Select
              ariaLabel="Language"
              value={lang}
              onChange={(val) => setLang(val as 'en' | 'sw' | 'fr')}
              variant="light"
              size="xs"
              className="w-[74px]"
              options={[
                { value: 'en', label: 'EN' },
                { value: 'sw', label: 'SW' },
                { value: 'fr', label: 'FR' },
              ]}
            />
          </div>
        </header>

        {pageMode === 'meetings' && page.schedule ? (
          <div
            className={`${radiusClass} p-6 shadow-sm border border-black/10 space-y-5`}
            style={{ backgroundColor: branding.cardBackground }}
          >
            <div className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold bg-blue-50 text-blue-700">
              <Calendar className="w-3.5 h-3.5" />
              Meetings are open
            </div>

            <div>
              <h1
                className="text-2xl font-semibold leading-tight mb-2"
                style={{ fontFamily: branding.headingFont }}
              >
                {page.schedule.meetingHeadline}
              </h1>
              <p className="text-sm opacity-80 leading-relaxed">
                {page.schedule.meetingDescription}
              </p>
            </div>

            <div className="rounded-xl border border-black/10 bg-black/[0.025] divide-y divide-black/10">
              <div className="flex items-start gap-3 p-3.5">
                <Calendar className="w-4 h-4 mt-0.5 shrink-0" style={{ color: branding.accentColor }} />
                <div>
                  <p className="text-xs font-semibold">{formatScheduleDateRange(page.schedule)}</p>
                  <p className="text-[11px] opacity-65 mt-0.5">{content.eventName}</p>
                </div>
              </div>
              <div className="flex items-start gap-3 p-3.5">
                <Clock3 className="w-4 h-4 mt-0.5 shrink-0" style={{ color: branding.accentColor }} />
                <div>
                  <p className="text-xs font-semibold">
                    {page.schedule.dailyStartTime} – {page.schedule.dailyEndTime}
                  </p>
                  <p className="text-[11px] opacity-65 mt-0.5">
                    Stand hours · {page.schedule.timezone.replace(/_/g, ' ')}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3 p-3.5">
                <MapPin className="w-4 h-4 mt-0.5 shrink-0" style={{ color: branding.accentColor }} />
                <div>
                  <p className="text-xs font-semibold">{content.boothNumber}</p>
                  <p className="text-[11px] opacity-65 mt-0.5">Choose a time and meet the team at the stand</p>
                </div>
              </div>
            </div>

            <a
              href={page.thankYou.bookingUrl || `mailto:${page.thankYou.contactEmail}`}
              target="_blank"
              rel="noreferrer"
              onClick={(event) => {
                if (isPreview) event.preventDefault();
              }}
              className={`w-full min-h-[50px] px-5 py-3.5 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-sm ${buttonRadius}`}
              style={{ backgroundColor: branding.accentColor }}
            >
              <Calendar className="w-4 h-4" />
              {page.schedule.meetingButtonText}
            </a>

            <p className="text-center text-[11px] opacity-65 leading-relaxed">
              During event hours this same link automatically becomes the visitor check-in and resource page.
            </p>
          </div>
        ) : (
          <>
        {/* Paused notice */}
        {page.status === 'paused' && (
          <div className="p-4 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 text-xs">
            This QR campaign is currently paused by the exhibitor.
          </div>
        )}

        {/* Cover image for Horizon template */}
        {page.templateId === 'horizon' && branding.coverImage && (
          <div className={`h-36 overflow-hidden ${radiusClass}`}>
            <img
              src={branding.coverImage}
              alt={content.companyName}
              className="w-full h-full object-cover"
              referrerPolicy="no-referrer"
            />
          </div>
        )}

        {/* Main Card: Form OR Thank You Screen */}
        {submittedRef ? (
          <div
            className={`${radiusClass} p-6 shadow-sm border border-black/10 space-y-5`}
            style={{ backgroundColor: branding.cardBackground }}
          >
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs font-mono-tabular opacity-70">
                  Reference {submittedRef}
                </p>
                <h2
                  className="text-xl font-semibold leading-snug"
                  style={{ fontFamily: branding.headingFont }}
                >
                  {content.thankYouMessage}
                </h2>
              </div>
            </div>

            <div className="rounded-xl p-4 border border-black/10 bg-black/[0.03] text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="opacity-70">Delivery Target</span>
                <span className="font-mono-tabular font-medium">{maskedPhone}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="opacity-70">Instant Message</span>
                <span
                  className={`font-medium text-right ${
                    submittedInstantMsg ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {submittedInstantMsg
                    ? 'Queued for immediate WhatsApp & Email delivery'
                    : 'Skipped (saved for stand follow-up only)'}
                </span>
              </div>
            </div>

            {/* Instant Resource Access */}
            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wide opacity-70">
                Instant Resource Access
              </p>
              {visibleResources.map((res) => (
                <a
                  key={res.id}
                  href={res.url}
                  onClick={(e) => {
                    if (res.url.startsWith('#')) e.preventDefault();
                  }}
                  className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-black/10 hover:bg-black/[0.03] min-h-[48px]"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileText className="w-4 h-4 shrink-0" style={{ color: branding.accentColor }} />
                    <span className="text-sm font-medium truncate">{res.label}</span>
                  </div>
                  <ExternalLink className="w-4 h-4 opacity-50 shrink-0" />
                </a>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <button
                type="button"
                onClick={() =>
                  downloadVCard({
                    companyName: content.companyName,
                    contactName: `${content.companyName} Stand Team`,
                    phone: page.thankYou.contactPhone,
                    email: page.thankYou.contactEmail,
                    eventNote: `Met at ${content.eventName} (${content.boothNumber})`,
                  })
                }
                className={`min-h-[44px] px-3 py-2.5 border border-black/15 text-xs font-medium inline-flex items-center justify-center gap-1.5 ${buttonRadius}`}
              >
                <UserPlus className="w-4 h-4" />
                Add Contact
              </button>
              <a
                href={`tel:${page.thankYou.contactPhone}`}
                className={`min-h-[44px] px-3 py-2.5 border border-black/15 text-xs font-medium inline-flex items-center justify-center gap-1.5 ${buttonRadius}`}
              >
                <Phone className="w-4 h-4" />
                Call Stand
              </a>
              <a
                href={page.thankYou.bookingUrl || '#'}
                target="_blank"
                rel="noreferrer"
                className={`col-span-2 min-h-[46px] px-4 py-3 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 ${buttonRadius}`}
                style={{ backgroundColor: branding.accentColor }}
              >
                <Calendar className="w-4 h-4" />
                Book a 15-Min Meeting
              </a>
            </div>

            {isPreview && (
              <button
                type="button"
                onClick={() => setSubmittedRef(null)}
                className="w-full text-xs underline opacity-70 pt-2"
              >
                Reset preview form
              </button>
            )}
          </div>
        ) : remembered ? (
          <div
            className={`${radiusClass} p-6 shadow-sm border border-black/10 space-y-5`}
            style={{ backgroundColor: branding.cardBackground }}
          >
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs font-mono-tabular opacity-70">Reference {remembered.refCode}</p>
                <h2
                  className="text-xl font-semibold leading-snug"
                  style={{ fontFamily: branding.headingFont }}
                >
                  You're already saved!
                </h2>
              </div>
            </div>

            <div className="rounded-xl p-4 border border-black/10 bg-black/[0.03] text-xs space-y-1.5">
              <p className="text-sm">
                Lead saved for <strong>{page.companyName}</strong>
                {content.eventName ? ` · ${content.eventName}` : ''}
              </p>
              {remembered.fullName && (
                <p className="opacity-70">Saved for {remembered.fullName}</p>
              )}
              {remembered.company && (
                <p className="opacity-70">Your company: {remembered.company}</p>
              )}
              <p className="opacity-60 pt-1">
                We remembered your details on this device for 2 hours. No need to re-enter. You're receiving materials for this QR.
              </p>
            </div>

            {/* Instant Resource Access for this QR */}
            {visibleResources.length > 0 && (
              <div className="space-y-2.5">
                <p className="text-xs font-semibold uppercase tracking-wide opacity-70">
                  Instant Resource Access
                </p>
                {visibleResources.map((res) => (
                  <a
                    key={res.id}
                    href={res.url}
                    onClick={(e) => {
                      if (res.url.startsWith('#')) e.preventDefault();
                    }}
                    className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-black/10 hover:bg-black/[0.03] min-h-[48px]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileText className="w-4 h-4 shrink-0" style={{ color: branding.accentColor }} />
                      <span className="text-sm font-medium truncate">{res.label}</span>
                    </div>
                    <ExternalLink className="w-4 h-4 opacity-50 shrink-0" />
                  </a>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                clearRemembered(page.eventId);
                setRemembered(null);
              }}
              className="w-full text-xs underline opacity-70 pt-1 min-h-[44px]"
            >
              Not you? Re-enter my details
            </button>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className={`${radiusClass} p-6 shadow-sm border border-black/10 space-y-5`}
            style={{ backgroundColor: branding.cardBackground }}
          >
            <div>
              <p
                className="text-xs font-semibold mb-1.5"
                style={{ color: branding.accentColor }}
              >
                {content.offerLabel}
              </p>
              <h1
                className="text-2xl font-semibold leading-tight mb-2"
                style={{ fontFamily: branding.headingFont }}
              >
                {content.headline}
              </h1>
              <p className="text-sm opacity-80 leading-relaxed">{content.description}</p>
            </div>

            {/* Resources available before submission if configured */}
            {visibleResources.some((r) => r.availability === 'before_and_after') && (
              <div className="space-y-2 pt-1">
                {visibleResources
                  .filter((r) => r.availability === 'before_and_after')
                  .map((res) => (
                    <a
                      key={res.id}
                      href={res.url}
                      onClick={(e) => e.preventDefault()}
                      className="flex items-center justify-between p-3 rounded-xl border border-black/10 text-xs font-medium min-h-[44px]"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Download className="w-3.5 h-3.5" style={{ color: branding.accentColor }} />
                        {res.label}
                      </span>
                      <span className="opacity-60">Instant PDF</span>
                    </a>
                  ))}
              </div>
            )}

            <div className="pt-2 border-t border-black/10 space-y-4">
              <p className="text-sm font-semibold">{content.formHeading}</p>

              <div>
                <label className="block text-xs font-medium mb-1">Full name *</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Amara Okafor"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 text-slate-900 bg-white text-base"
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">WhatsApp number *</label>
                <div className="flex gap-2">
                  <Select
                    ariaLabel="Country code"
                    value={countryCode}
                    onChange={setCountryCode}
                    variant="light"
                    size="md"
                    className="w-[114px] shrink-0"
                    options={COUNTRY_CODES.map((c) => ({
                      value: c.code,
                      label: c.label,
                    }))}
                  />
                  <input
                    type="tel"
                    inputMode="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="712 345 678"
                    className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 text-slate-900 bg-white text-base"
                  />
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
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 text-slate-900 bg-white text-base"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Company</label>
                  <input
                    type="text"
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    placeholder="Organization"
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 text-slate-900 bg-white text-base"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Job title</label>
                <input
                  type="text"
                  value={position}
                  onChange={(e) => setPosition(e.target.value)}
                  placeholder="e.g. Operations Director"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 text-slate-900 bg-white text-base"
                />
              </div>

              {/* Additional custom qualifying questions */}
              {page.fields
                .filter(
                  (f) =>
                    !['fld_name', 'fld_phone', 'fld_email', 'fld_company', 'fld_title', 'fld_interest', 'fld_consent'].includes(f.id) &&
                    f.type !== 'consent'
                )
                .map((fld) => (
                  <div key={fld.id}>
                    <label className="block text-xs font-medium mb-1">
                      {fld.label} {fld.required ? '*' : ''}
                    </label>
                    <input
                      type="text"
                      required={fld.required}
                      value={customAnswers[fld.id] || ''}
                      onChange={(e) =>
                        setCustomAnswers({ ...customAnswers, [fld.id]: e.target.value })
                      }
                      placeholder={fld.placeholder || 'Your answer'}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 text-slate-900 bg-white text-base"
                    />
                  </div>
                ))}

              {/* Interest selector */}
              <div>
                <p className="text-xs font-medium mb-2">How can our team help you?</p>
                <div className="flex flex-wrap gap-2">
                  {interestOptions.map((opt) => {
                    const active = selectedInterests.includes(opt);
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => toggleInterest(opt)}
                        className="min-h-[40px] px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors"
                        style={
                          active
                            ? {
                                backgroundColor: branding.accentColor,
                                borderColor: branding.accentColor,
                                color: 'var(--bg-surface)',
                              }
                            : { borderColor: 'rgba(148,163,184,0.45)' }
                        }
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Resource Checkboxes */}
              <div>
                <p className="text-xs font-medium mb-2">
                  {LANGUAGES[lang].resourcesTitle}
                </p>
                <div className="space-y-2">
                  {visibleResources.map((res) => (
                    <label
                      key={res.id}
                      className="flex items-center gap-3 p-3 rounded-xl border border-black/10 min-h-[44px] cursor-pointer text-xs font-medium"
                    >
                      <input
                        type="checkbox"
                        checked={selectedResources.includes(res.label)}
                        onChange={() => toggleResource(res.label)}
                        className="w-4 h-4"
                      />
                      <span>{res.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Immediate Automated Message Preference */}
              <label className="flex items-start gap-3 p-3.5 rounded-xl border border-black/10 bg-black/[0.02] cursor-pointer text-xs leading-relaxed">
                <input
                  type="checkbox"
                  checked={wantsInstantMessage}
                  onChange={(e) => setWantsInstantMessage(e.target.checked)}
                  className="w-4 h-4 mt-0.5 shrink-0"
                />
                <span>
                  <strong className="block text-xs font-semibold">
                    Send me the instant welcome &amp; materials message right away
                  </strong>
                  <span className="opacity-75">
                    Uncheck to leave out the immediate automated WhatsApp/email message and only save your inquiry for stand follow-up.
                  </span>
                </span>
              </label>

              {/* Explicit GDPR / KDPA Consent */}
              <label className="flex items-start gap-3 p-3.5 rounded-xl border border-black/10 bg-black/[0.02] cursor-pointer text-xs leading-relaxed">
                <input
                  type="checkbox"
                  checked={consentGiven}
                  onChange={(e) => setConsentGiven(e.target.checked)}
                  className="w-4 h-4 mt-0.5 shrink-0"
                />
                <span>
                  <strong className="inline-flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" style={{ color: branding.accentColor }} />
                    {LANGUAGES[lang].consentPrefix}:
                  </strong>{' '}
                  {content.privacyNotice}
                </span>
              </label>

              {error && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className={`w-full min-h-[48px] py-3.5 px-5 text-white text-sm font-semibold shadow-sm transition-opacity disabled:opacity-60 ${buttonRadius}`}
                style={{ backgroundColor: branding.accentColor }}
              >
                {submitting ? 'Sending Pack...' : content.buttonText || LANGUAGES[lang].submit}
              </button>
            </div>
          </form>
        )}
          </>
        )}

        <footer className="text-center text-[11px] opacity-60 pt-2">
          {content.footerText}
        </footer>
      </div>
    </div>
  );
}
