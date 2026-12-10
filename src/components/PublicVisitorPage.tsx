import { VisitorFormFields, missingRequiredField, type VisitorFieldError } from './VisitorFormFields';
import React, { useEffect, useId, useRef, useState } from 'react';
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
} from './ui/icons';
import type { PublicPage } from '../types/expolead';
import { downloadVCard } from '../lib/exportUtils';
import { formatScheduleDateRange, getPublicPageMode, type PublicPageMode } from '../lib/pageSchedule';
import { calculateLeadScore } from '../lib/scoring';
import { getContrastInkColor, normalizePageBranding } from '../lib/templates';
import { Select, scrollPageToTop } from './ui/Primitives';
import './visitor-form.css';

interface PublicVisitorPageProps {
  page: PublicPage;
  isPreview?: boolean;
  isTest?: boolean;
  isDemo?: boolean;
  previewStage?: 'thankyou';
  modeOverride?: PublicPageMode;
  onExitPublic?: () => void;
  exitPublicLabel?: string;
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
    resourcesTitle: 'Choose your materials',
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
  isTest = false,
  isDemo = false,
  previewStage,
  modeOverride,
  onExitPublic,
  exitPublicLabel = 'Return to workspace',
  onSubmitVisitorLead,
}: PublicVisitorPageProps) {
  const draftKey = `kapt_visitor_draft_${page.slug}`;
  const canRememberVisitor = !isPreview && !isTest && !isDemo;
  const [lang, setLang] = useState<'en' | 'sw' | 'fr'>('en');
  const [fullName, setFullName] = useState('');
  const [countryCode, setCountryCode] = useState('+254');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [company, setCompany] = useState('');
  const [position, setPosition] = useState('');
  const [selectedInterests, setSelectedInterests] = useState<string[]>(isDemo ? [] : ['Request a quotation']);
  const [selectedResources, setSelectedResources] = useState<string[]>(
    page.resources.filter((r) => r.visible).slice(0, 2).map((r) => r.label)
  );
  const [customAnswers, setCustomAnswers] = useState<Record<string, string>>({});
  const [wantsInstantMessage, setWantsInstantMessage] = useState(true);
  const [consentGiven, setConsentGiven] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<VisitorFieldError | null>(null);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);
  const [submittedInstantMsg, setSubmittedInstantMsg] = useState<boolean>(true);
  const [remembered, setRemembered] = useState<RememberedEventVisitor | null>(null);
  const [logoLoadFailed, setLogoLoadFailed] = useState(false);
  const pageOpenedAtRef = useRef<number>(Date.now());
  const rootRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const successHeadingRef = useRef<HTMLHeadingElement>(null);
  const consentId = useId();

  useEffect(() => {
    setLogoLoadFailed(false);
  }, [page.branding?.logoUrl]);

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
    if (submittedRef) successHeadingRef.current?.focus({ preventScroll: true });
  }, [page.slug, submittedRef, isPreview]);

  // Check for a returning visitor already saved for this event (2h, per device)
  useEffect(() => {
    if (!canRememberVisitor) return;
    setRemembered(readRemembered(page.eventId));
  }, [page.eventId, canRememberVisitor]);

  // Restore saved draft if connection dropped
  useEffect(() => {
    if (!canRememberVisitor) return;
    try {
      const saved = localStorage.getItem(draftKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.fullName) setFullName(parsed.fullName);
        if (parsed.phone) setPhone(parsed.phone);
        if (COUNTRY_CODES.some(({ code }) => code === parsed.countryCode)) setCountryCode(parsed.countryCode);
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
  }, [draftKey, canRememberVisitor]);

  useEffect(() => {
    if (!canRememberVisitor) return;
    try {
      localStorage.setItem(
        draftKey,
        JSON.stringify({ fullName, countryCode, phone, email, company, position, wantsInstantMessage })
      );
    } catch {
      // ignore
    }
  }, [fullName, countryCode, phone, email, company, position, wantsInstantMessage, draftKey, canRememberVisitor]);

  const branding = normalizePageBranding(page.branding);
  const content = page.content;
  const pageMode = modeOverride || getPublicPageMode(page.schedule);
  const visibleResources = page.resources.filter((r) => r.visible);
  const beforeSubmitResources = visibleResources.filter((resource) =>
    resource.availability === 'before_and_after' && resource.url && !resource.url.startsWith('#'));
  const interestField = page.fields.find(field=>field.id === 'fld_interest') || page.fields.find((f) => f.type === 'multiple_choice' || f.type === 'checkboxes');
  const interestOptions = interestField?.options || [
    'Request a quotation',
    'Book a product demo',
    'Distribution partnership',
    'Technical specifications',
  ];

  const radiusClass = 'rounded-3xl';
  const buttonRadius = 'rounded-full';
  const primaryInk = getContrastInkColor(branding.primaryColor);
  const accentInk = getContrastInkColor(branding.accentColor);
  const showUploadedLogo = Boolean(branding.logoUrl && !logoLoadFailed);

  const maskedPhone = phone
    ? `${countryCode} *** ${phone.replace(/\s+/g, '').slice(-4)}`
    : email || 'Your contact';

  const hasEmailField = page.fields.some(({ id }) => id === 'fld_email');
  const needsEitherContact = hasEmailField && !page.fields.some(({ id, required }) =>
    required && (id === 'fld_phone' || id === 'fld_email'));

  const toggleResource = (label: string) => {
    setSelectedResources((prev) =>
      prev.includes(label) ? prev.filter((x) => x !== label) : [...prev, label]
    );
  };

  const showFieldError = (fieldId: string, message: string) => {
    setFieldError({ fieldId, message });
    requestAnimationFrame(() => {
      const field = formRef.current?.querySelector<HTMLElement>(`[data-field-id="${CSS.escape(fieldId)}"]`);
      const control = field?.querySelector<HTMLElement>('input, textarea, button') ?? field?.querySelector<HTMLElement>('select');
      (control ?? field)?.focus({ preventScroll: true });
      field?.scrollIntoView({ block: 'center' });
    });
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setFieldError(null);

    if (!fullName.trim()) {
      showFieldError('fld_name', 'Enter your full name.');
      return;
    }
    const missing = missingRequiredField(page.fields, { fullName, phone, email, company, position }, customAnswers, interestField?.id, selectedInterests);
    if (!phone.trim() && !email.trim() && (needsEitherContact || !hasEmailField)) {
      showFieldError('fld_phone', hasEmailField ? 'Enter a WhatsApp number or an email address.' : 'Enter your WhatsApp number.');
      return;
    }
    if (missing) {
      showFieldError(missing.id, 'Complete this field to continue.');
      return;
    }
    for (const control of Array.from(e.currentTarget.elements)) {
      if (!(control instanceof HTMLInputElement || control instanceof HTMLSelectElement || control instanceof HTMLTextAreaElement) || control.validity.valid) continue;
      const fieldId = control.closest<HTMLElement>('[data-field-id]')?.dataset.fieldId;
      if (fieldId && fieldId !== 'consent') {
        showFieldError(fieldId, control.validity.typeMismatch && control.type === 'email'
          ? 'Enter a valid email address, like name@example.com.' : control.validationMessage);
        return;
      }
    }
    if (!consentGiven) {
      showFieldError('consent', 'Confirm consent before submitting.');
      return;
    }
    if (isTest || isDemo) {
      setSubmittedRef(isDemo ? 'DEMO' : 'TEST');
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
      if (!canRememberVisitor || !page.eventId) return;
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
      try { localStorage.removeItem(draftKey); } catch { /* storage may be unavailable */ }
      setSubmittedInstantMsg(wantsInstantMessage);
      setSubmittedRef(refCode);
      rememberVisitor(refCode);
    } catch {
      setError('Your request couldn’t be sent. Check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      ref={rootRef}
      className={`visitor-page ${isPreview ? 'min-h-full' : 'min-h-screen'} w-full overflow-x-hidden`}
      style={{
        backgroundColor: branding.pageBackground,
        color: branding.textColor,
      }}
    >
      {/* Top Exit bar only when viewing live public test from workspace */}
      {!isPreview && onExitPublic && (
        <div className="visitor-exit-bar bg-[var(--dark-page)] text-white px-4 py-1 flex items-center justify-between text-xs">
          <button
            type="button"
            onClick={onExitPublic}
            className="inline-flex items-center gap-1.5 font-medium hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {exitPublicLabel}
          </button>
          {isDemo && <span>Visitor demo</span>}
        </div>
      )}

      <div className="visitor-shell max-w-lg mx-auto space-y-4">
        {/* Exhibitor Header */}
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {showUploadedLogo ? (
              <div className="h-11 max-w-[132px] px-2 rounded-xl bg-white border border-black/10 flex items-center justify-center shrink-0 shadow-xs overflow-hidden">
                <img
                  src={branding.logoUrl}
                  alt={`${content.companyName} logo`}
                  className="max-h-8 w-auto object-contain"
                  referrerPolicy="no-referrer"
                  onError={() => setLogoLoadFailed(true)}
                />
              </div>
            ) : (
              <div
                className="w-11 h-11 rounded-xl flex items-center justify-center font-bold text-sm shrink-0 shadow-xs"
                style={{ backgroundColor: branding.primaryColor, color: primaryInk }}
              >
                {branding.logoInitials || content.companyName.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="font-semibold text-sm truncate">{content.companyName}</p>
              <p className="text-xs opacity-80">
                {content.eventName} · {content.boothNumber}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <Globe className="w-4 h-4 opacity-80" aria-hidden="true" />
            <Select
              ariaLabel="Language"
              value={lang}
              onChange={(val) => setLang(val as 'en' | 'sw' | 'fr')}
              variant="light"
              size="md"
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
              className={`w-full min-h-[50px] px-5 py-3.5 text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-sm ${buttonRadius}`}
              style={{ backgroundColor: branding.accentColor, color: accentInk }}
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

        {/* Main Card: Form OR Thank You Screen */}
        {(isTest || isDemo) && submittedRef ? (
          <section className={`${radiusClass} p-6 border border-black/10 space-y-3`} style={{ backgroundColor: branding.cardBackground }}>
            <CheckCircle2 className="w-8 h-8 text-emerald-700" aria-hidden="true" />
            <h1 ref={successHeadingRef} tabIndex={-1} className="text-xl font-semibold">{isDemo ? 'Demo submission complete' : 'Test submission complete'}</h1>
            <p className="text-sm">{isDemo ? 'You’ve completed the visitor flow. This demo simulates material delivery.' : 'The form accepted your sample details. Live metrics and leads are unchanged, and no messages were sent.'}</p>
            {isDemo && <button type="button" className="visitor-retry" onClick={() => {
              setSubmittedRef(null);
              setConsentGiven(false);
              requestAnimationFrame(() => formRef.current?.querySelector<HTMLInputElement>('input')?.focus());
            }}>Return to the demo form</button>}
          </section>
        ) : submittedRef || (isPreview && previewStage === 'thankyou') ? (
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
                  Reference {submittedRef || 'PREVIEW'}
                </p>
                <h1
                  ref={successHeadingRef}
                  tabIndex={-1}
                  className="text-xl font-semibold leading-snug"
                  style={{ fontFamily: branding.headingFont }}
                >
                  {content.thankYouMessage}
                </h1>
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
                className={`col-span-2 min-h-[46px] px-4 py-3 text-sm font-semibold inline-flex items-center justify-center gap-2 ${buttonRadius}`}
                style={{ backgroundColor: branding.accentColor, color: accentInk }}
              >
                <Calendar className="w-4 h-4" />
                Book a 15-Min Meeting
              </a>
            </div>

            {isPreview && !previewStage && (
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
            ref={formRef}
            onSubmit={handleSubmit}
            noValidate
            onChange={(event) => {
              const id = (event.target as HTMLElement).closest<HTMLElement>('[data-field-id]')?.dataset.fieldId;
              const correctedContact = needsEitherContact && id === 'fld_email' && fieldError?.fieldId === 'fld_phone';
              if (fieldError && (id === fieldError.fieldId || correctedContact)) setFieldError(null);
            }}
            className="visitor-capture-form"
            style={{ backgroundColor: branding.cardBackground }}
          >
            <div className="visitor-intro">
              <p
                className="visitor-offer"
                style={{ backgroundColor: branding.accentColor, color: accentInk }}
              >
                {content.offerLabel}
              </p>
              <h1
                className="visitor-form-title"
                style={{ fontFamily: branding.headingFont }}
              >
                {content.headline}
              </h1>
              <p>{content.description}</p>
            </div>

            {/* Resources available before submission if configured */}
            {beforeSubmitResources.length > 0 && (
              <div className="space-y-2 pt-1">
                {beforeSubmitResources.map((res) => (
                  <a
                    key={res.id}
                    href={res.url}
                    onClick={(event) => { if (isPreview || isTest || isDemo) event.preventDefault(); }}
                    className="flex items-center justify-between p-3 rounded-xl border border-black/10 text-xs font-medium min-h-[44px]"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Download className="w-3.5 h-3.5" style={{ color: branding.accentColor }} />
                      {res.label}
                    </span>
                    <span className="opacity-75">Open</span>
                  </a>
                ))}
              </div>
            )}

            <section className="visitor-form-section">
              <h2>{content.formHeading}</h2>
              <VisitorFormFields fields={page.fields} contact={{ fullName, phone, email, company, position }}
                onContact={(key, value) => ({ fullName: setFullName, phone: setPhone, email: setEmail, company: setCompany, position: setPosition }[key](value))}
                countryCode={countryCode} onCountryCode={setCountryCode} countries={COUNTRY_CODES}
                answers={customAnswers} onAnswer={(id, value) => {
                  setCustomAnswers((current) => ({ ...current, [id]: value }));
                  if (fieldError?.fieldId === id) setFieldError(null);
                }}
                interestFieldId={interestField?.id} interests={selectedInterests} onInterests={(values) => {
                  setSelectedInterests(values);
                  if (fieldError && fieldError.fieldId === interestField?.id) setFieldError(null);
                }}
                interestOptions={interestOptions} accentColor={branding.accentColor} fieldError={fieldError}
                contactHint={needsEitherContact ? 'Enter a WhatsApp number or email address. One is enough.' : undefined} />
            </section>

            {visibleResources.length > 0 && (
              <fieldset className="visitor-resources">
                <legend>{LANGUAGES[lang].resourcesTitle}</legend>
                <div className="visitor-check-list">
                  {visibleResources.map((res) => (
                    <label key={res.id} className="visitor-check-row">
                      <input
                        type="checkbox"
                        checked={selectedResources.includes(res.label)}
                        onChange={() => toggleResource(res.label)}
                      />
                      <span>{res.label}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            )}

            <section className="visitor-form-section visitor-submit-section">
              <label className="visitor-check-row">
                <input
                  type="checkbox"
                  checked={wantsInstantMessage}
                  onChange={(e) => setWantsInstantMessage(e.target.checked)}
                />
                <span>
                  <strong>
                    {isDemo || isTest ? 'Simulate sending the pack' : 'Send me the welcome message and pack now'}
                  </strong>
                  <span className="visitor-field-hint">
                    {isDemo || isTest ? 'This only demonstrates the delivery preference.' : 'Uncheck to save your inquiry for stand follow-up.'}
                  </span>
                </span>
              </label>

              <label className="visitor-check-row" data-field-id="consent">
                <input
                  type="checkbox"
                  checked={consentGiven}
                  onChange={(e) => setConsentGiven(e.target.checked)}
                  required
                  aria-invalid={fieldError?.fieldId === 'consent' || undefined}
                  aria-labelledby={`${consentId}-label`}
                  aria-describedby={`${consentId}-notice${fieldError?.fieldId === 'consent' ? ` ${consentId}-error` : ''}`}
                />
                <span>
                  <strong id={`${consentId}-label`} className="inline-flex items-center gap-1.5">
                    <ShieldCheck size={15} aria-hidden="true" />
                    {LANGUAGES[lang].consentPrefix}
                  </strong>
                  <span id={`${consentId}-notice`} className="visitor-field-hint">{content.privacyNotice}</span>
                  {fieldError?.fieldId === 'consent' && <span id={`${consentId}-error`} className="visitor-field-error">{fieldError.message}</span>}
                </span>
              </label>

              <p role="alert" className="sr-only">{fieldError?.message}</p>
              <p role="alert" className="visitor-submit-error">{error}</p>

              <button
                type="submit"
                disabled={submitting}
                className="visitor-submit"
                style={{ backgroundColor: branding.accentColor, color: accentInk }}
              >
                {submitting ? 'Sending pack…' : isTest ? 'Submit test' : content.buttonText || LANGUAGES[lang].submit}
              </button>
            </section>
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
