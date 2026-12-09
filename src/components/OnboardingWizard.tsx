import React, { useEffect, useState } from 'react';
import { ArrowRight, ArrowLeft, Check, Building2, Users, Sparkles } from './ui/icons';
import type { OnboardingInput } from '../lib/seedData';
import { THEME_COLORS } from '../lib/theme';
import { Select, scrollPageToTop } from './ui/Primitives';

interface OnboardingWizardProps {
  user: { uid: string; email: string; displayName: string };
  onComplete: (input: OnboardingInput) => Promise<void>;
}

const INDUSTRIES = [
  'Industrial & Manufacturing',
  'Property & Real Estate',
  'Automotive & Mobility',
  'Financial Services',
  'B2B SaaS & Technology',
  'Education & Universities',
  'Tourism & Hospitality',
  'Event Agency',
];

export function OnboardingWizard({ user, onComplete }: OnboardingWizardProps) {
  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    scrollPageToTop();
  }, [step]);

  const [form, setForm] = useState<OnboardingInput>({
    companyName: '',
    industry: 'Industrial & Manufacturing',
    primaryContact: user.displayName || '',
    website: '',
    expectedEvents: '4-8 events / year',
    teamSize: '5-15 people',
    primaryChannel: 'both',
    primaryColor: THEME_COLORS.darkPage,
    accentColor: THEME_COLORS.brand,
    firstEventName: '',
    firstEventVenue: '',
    firstEventBooth: '',
    firstEventStartDate: '',
    firstEventEndDate: '',
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await onComplete({
        ...form,
        companyName: form.companyName.trim() || 'Horizon Industrial Ltd',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create workspace.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="product-surface onboarding-surface min-h-screen bg-[var(--bg-page)] dark:bg-[var(--dark-page)] text-[var(--text-primary)] dark:text-[var(--dark-text)] py-12 px-4 sm:px-6 flex items-center justify-center">
      <div className="max-w-2xl w-full bg-white dark:bg-[var(--dark-surface)] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 shadow-sm">
        <div className="flex items-center justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800 mb-6">
          <div>
            <p className="text-xs font-medium text-[var(--brand)] dark:text-[var(--brand-lavender)]">
              Workspace Setup · Step {step} of 3
            </p>
            <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white mt-1">
              Configure your exhibition operating system
            </h1>
          </div>
          <div className="flex items-center gap-1.5">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className={`h-2 w-8 rounded-full transition-colors ${
                  idx <= step ? 'bg-[var(--brand)]' : 'bg-slate-200 dark:bg-slate-700'
                }`}
              />
            ))}
          </div>
        </div>

        {error && (
          <div className="mb-5 p-3.5 rounded-lg border border-red-200 bg-red-50 dark:bg-red-950/30 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {step === 1 && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                <Building2 className="w-4 h-4 text-[var(--brand)]" />
                <span>Company Identity</span>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Company name
                </label>
                <input
                  type="text"
                  required
                  value={form.companyName}
                  onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                  placeholder="e.g. Horizon Industrial Ltd"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand)]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Industry
                  </label>
                  <Select
                    ariaLabel="Industry"
                    value={form.industry}
                    onChange={(val) => setForm({ ...form, industry: val })}
                    options={INDUSTRIES.map((ind) => ({ value: ind, label: ind }))}
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Primary contact
                  </label>
                  <input
                    type="text"
                    value={form.primaryContact}
                    onChange={(e) => setForm({ ...form, primaryContact: e.target.value })}
                    placeholder="Full name"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand)]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Company website
                </label>
                <input
                  type="text"
                  value={form.website}
                  onChange={(e) => setForm({ ...form, website: e.target.value })}
                  placeholder="https://yourcompany.com"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand)]"
                />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                <Users className="w-4 h-4 text-[var(--brand)]" />
                <span>Team & Follow-Up Preferences</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Expected events per year
                  </label>
                  <Select
                    ariaLabel="Expected events per year"
                    value={form.expectedEvents}
                    onChange={(val) => setForm({ ...form, expectedEvents: val })}
                    options={[
                      { value: '1-3 events / year', label: '1–3 events / year' },
                      { value: '4-8 events / year', label: '4–8 events / year' },
                      { value: '9-20 events / year', label: '9–20 events / year' },
                      { value: '20+ roadshows / year', label: '20+ roadshows / year' },
                    ]}
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Sales & stand team size
                  </label>
                  <Select
                    ariaLabel="Sales and stand team size"
                    value={form.teamSize}
                    onChange={(val) => setForm({ ...form, teamSize: val })}
                    options={[
                      { value: '1-4 people', label: '1–4 people' },
                      { value: '5-15 people', label: '5–15 people' },
                      { value: '16-50 people', label: '16–50 people' },
                      { value: '50+ enterprise', label: '50+ enterprise' },
                    ]}
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                  Primary resource delivery channel
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {[
                    { id: 'whatsapp', label: 'WhatsApp First' },
                    { id: 'email', label: 'Email First' },
                    { id: 'both', label: 'WhatsApp + Email Fallback' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        setForm({ ...form, primaryChannel: opt.id as OnboardingInput['primaryChannel'] })
                      }
                      className={`px-3.5 py-3 rounded-lg border text-sm font-medium text-left transition-colors ${
                        form.primaryChannel === opt.id
                          ? 'border-[var(--brand)] bg-[var(--brand)]/10 text-[var(--brand)] dark:text-[var(--brand-light)]'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Primary brand colour
                  </label>
                  <div className="flex items-center gap-2.5">
                    <input
                      type="color"
                      value={form.primaryColor}
                      onChange={(e) => setForm({ ...form, primaryColor: e.target.value })}
                      className="h-10 w-14 rounded border border-slate-300 dark:border-slate-700 cursor-pointer"
                    />
                    <span className="font-mono-tabular text-xs text-slate-600 dark:text-slate-400">
                      {form.primaryColor}
                    </span>
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Accent colour
                  </label>
                  <div className="flex items-center gap-2.5">
                    <input
                      type="color"
                      value={form.accentColor}
                      onChange={(e) => setForm({ ...form, accentColor: e.target.value })}
                      className="h-10 w-14 rounded border border-slate-300 dark:border-slate-700 cursor-pointer"
                    />
                    <span className="font-mono-tabular text-xs text-slate-600 dark:text-slate-400">
                      {form.accentColor}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                <Sparkles className="w-4 h-4 text-[var(--brand)]" />
                <span>First Exhibition & Starter Kit</span>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  First event name
                </label>
                <input
                  type="text"
                  required
                  value={form.firstEventName}
                  onChange={(e) => setForm({ ...form, firstEventName: e.target.value })}
                  placeholder="e.g. Africa Build & PropTech Expo 2026"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm placeholder:text-slate-400 dark:placeholder:text-slate-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Venue & city
                  </label>
                  <input
                    type="text"
                    value={form.firstEventVenue}
                    onChange={(e) => setForm({ ...form, firstEventVenue: e.target.value })}
                    placeholder="e.g. KICC Exhibition Centre, Nairobi"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm placeholder:text-slate-400 dark:placeholder:text-slate-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Booth / Stand number
                  </label>
                  <input
                    type="text"
                    value={form.firstEventBooth}
                    onChange={(e) => setForm({ ...form, firstEventBooth: e.target.value })}
                    placeholder="e.g. Hall A · Booth B-14"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm placeholder:text-slate-400 dark:placeholder:text-slate-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Event starts (From date)
                  </label>
                  <input
                    type="date"
                    required
                    value={form.firstEventStartDate}
                    onChange={(e) => {
                      const nextStart = e.target.value;
                      setForm((prev) => ({
                        ...prev,
                        firstEventStartDate: nextStart,
                        firstEventEndDate:
                          prev.firstEventEndDate && prev.firstEventEndDate < nextStart
                            ? nextStart
                            : prev.firstEventEndDate,
                      }));
                    }}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Event ends (To date)
                  </label>
                  <input
                    type="date"
                    required
                    min={form.firstEventStartDate}
                    value={form.firstEventEndDate}
                    onChange={(e) => setForm({ ...form, firstEventEndDate: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-page)] text-sm font-mono-tabular"
                  />
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[var(--dark-page)] p-4">
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2">
                  Kapt will automatically provision:
                </p>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                  <li>· Branded mobile visitor page</li>
                  <li>· 3 trackable QR placement campaigns</li>
                  <li>· Sample qualified & hot exhibition leads</li>
                  <li>· Automated WhatsApp & email rules</li>
                </ul>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between pt-4 border-t border-slate-200 dark:border-slate-800">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => setStep(step - 1)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>
            ) : (
              <span className="text-xs text-slate-500">Signed in as {user.email}</span>
            )}

            {step < 3 ? (
              <button
                type="button"
                onClick={() => setStep(step + 1)}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-[var(--brand)] text-[var(--brand-foreground)] text-sm font-medium hover:bg-[var(--brand-hover)]"
              >
                Continue
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[var(--brand)] text-[var(--brand-foreground)] text-sm font-semibold hover:bg-[var(--brand-hover)] disabled:opacity-60"
              >
                <Check className="w-4 h-4" />
                {submitting ? 'Provisioning Workspace...' : 'Launch Kapt Workspace'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
