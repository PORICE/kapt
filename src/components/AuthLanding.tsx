import { useState } from 'react';
import { QrCode, ArrowRight, ShieldCheck, Smartphone, BarChart3, Sun, Moon } from './ui/icons';

interface AuthLandingProps {
  onGoogleSignIn: () => Promise<void>;
  onOpenSampleVisitor: () => void;
  dark: boolean;
  onToggleDark: () => void;
}

export function AuthLanding({
  onGoogleSignIn,
  onOpenSampleVisitor,
  dark,
  onToggleDark,
}: AuthLandingProps) {
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignIn = async () => {
    setSigningIn(true);
    setError(null);
    try {
      await onGoogleSignIn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete sign-in. Please try again.');
      setSigningIn(false);
    }
  };

  return (
    <div className="product-surface auth-surface min-h-screen flex flex-col bg-[var(--bg-page)] dark:bg-[var(--dark-page)] text-[var(--text-primary)] dark:text-[var(--dark-text)]">
      {/* Top bar */}
      <header className="sticky top-0 z-30 w-full border-b border-slate-200 dark:border-slate-800 bg-[var(--bg-page)]/90 dark:bg-[var(--dark-page)]/90 backdrop-blur-md">
        <div className="max-w-[1300px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <div className="w-8 h-8 rounded-lg bg-[var(--dark-page)] dark:bg-[var(--brand)] text-[var(--brand-foreground)] flex items-center justify-center" aria-label="Kapt">
              <QrCode className="w-4 h-4" />
            </div>
            <span className="font-display text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
              Kapt
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#how-it-works" className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0">
              How it works
            </a>
            <a href="#features" className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0">
              Features
            </a>
            <a href="#visitor-preview" onClick={(e) => { e.preventDefault(); onOpenSampleVisitor(); }} className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0">
              Visitor Demo
            </a>
            <button
              type="button"
              onClick={onToggleDark}
              className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              <span>{dark ? 'Light' : 'Dark'}</span>
            </button>
          </nav>

          <button
            type="button"
            onClick={handleSignIn}
            disabled={signingIn}
            className="px-4 py-2.5 rounded-lg bg-[var(--brand)] text-[var(--brand-foreground)] text-sm font-medium hover:bg-[var(--brand-hover)] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            {signingIn ? 'Signing in...' : 'Sign in with Google'}
          </button>
        </div>
      </header>

      {/* Hero */}
      <main className="flex-1 max-w-[1300px] w-full mx-auto px-6 py-14 lg:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-6">
            <p className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[var(--brand)] dark:text-[var(--brand-lavender)] mb-4">
              Lead capture for exhibition stands
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-[-0.02em] text-slate-900 dark:text-white leading-[1.1] mb-5 text-balance">
              Turn every visit into a lead.
            </h1>
            <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-[1.6] mb-8 max-w-xl">
              Skip paper forms. Attendees scan a QR code, share consented details, get your
              materials on WhatsApp or email in seconds, and your team follows up.
            </p>

            {error && (
              <div className="error-slide-down mb-5 p-3.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-sm text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-4 mb-4">
              <button
                type="button"
                onClick={handleSignIn}
                disabled={signingIn}
                className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-lg bg-[var(--brand)] text-[var(--brand-foreground)] text-sm font-semibold hover:bg-[var(--brand-hover)] transition-colors shadow-[var(--shadow-xs)] disabled:opacity-60"
              >
                <span>{signingIn ? 'Connecting Workspace...' : 'Continue with Google'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onOpenSampleVisitor}
                className="inline-flex items-center gap-2 px-5 py-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-surface)] text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <Smartphone className="w-4 h-4 text-[var(--brand)]" />
                <span>Preview Visitor Capture Flow</span>
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Timestamped GDPR and Kenya DPA consent recorded on every lead.
            </p>
          </div>

          {/* Product visual (illustrative example) */}
          <div className="lg:col-span-6">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--dark-panel)] shadow-[var(--shadow-md)] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                <span className="font-display text-sm font-semibold text-slate-900 dark:text-white">Africa Build &amp; PropTech Expo</span>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[var(--success-soft)] text-[var(--success)] text-[11px] font-semibold">
                  <span className="w-1.5 h-1.5 rounded-full bg-current" />
                  Live
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-5">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-3">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">QR scans</p>
                  <p className="font-mono-tabular text-[22px] font-bold text-slate-900 dark:text-white tabular-nums mt-1">418</p>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-3">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">Leads</p>
                  <p className="font-mono-tabular text-[22px] font-bold text-slate-900 dark:text-white tabular-nums mt-1">124</p>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-3">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">Conversion</p>
                  <p className="font-mono-tabular text-[22px] font-bold text-slate-900 dark:text-white tabular-nums mt-1">32%</p>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-3">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">Follow-up</p>
                  <p className="font-mono-tabular text-[22px] font-bold text-slate-900 dark:text-white tabular-nums mt-1">6</p>
                </div>
              </div>
              <div className="border-t border-slate-100 dark:border-slate-800 px-5 py-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-full bg-[var(--brand-soft)] text-[var(--brand)] flex items-center justify-center text-xs font-bold shrink-0">
                    GM
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">Grace Mwangi</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">Horizon Industrial · Main Booth Entrance Banner</p>
                  </div>
                </div>
                <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[var(--brand-soft)] text-[var(--brand)] text-[11px] font-semibold shrink-0">
                  Qualified
                </span>
              </div>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2 text-right">Example dashboard</p>
          </div>
        </div>

        {/* How it works */}
        <section id="how-it-works" className="mt-16 pt-10 border-t border-slate-200 dark:border-slate-800">
          <p className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[var(--brand)] mb-2">
            How it works
          </p>
          <h2 className="font-display text-h2 font-semibold text-slate-900 dark:text-white mb-8">
            From booth scan to sales follow-up
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
            <div>
              <span className="w-9 h-9 rounded-lg bg-[var(--brand-soft)] text-[var(--brand)] font-mono-tabular text-sm font-bold flex items-center justify-center mb-3">1</span>
              <div className="flex items-center gap-2 text-slate-900 dark:text-white font-medium text-sm mb-1">
                <QrCode className="w-4 h-4 text-[var(--brand)]" />
                <span>Print + place a QR per spot</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Booth banners, demo counters, staff badges — every placement gets its own trackable QR; scans are attributed separately.
              </p>
            </div>
            <div>
              <span className="w-9 h-9 rounded-lg bg-[var(--brand-soft)] text-[var(--brand)] font-mono-tabular text-sm font-bold flex items-center justify-center mb-3">2</span>
              <div className="flex items-center gap-2 text-slate-900 dark:text-white font-medium text-sm mb-1">
                <Smartphone className="w-4 h-4 text-[var(--brand)]" />
                <span>Attendee scans + consents</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                They pick materials, share contact details, and give explicit GDPR and Kenya DPA consent. Instant WhatsApp or email delivery.
              </p>
            </div>
            <div>
              <span className="w-9 h-9 rounded-lg bg-[var(--brand-soft)] text-[var(--brand)] font-mono-tabular text-sm font-bold flex items-center justify-center mb-3">3</span>
              <div className="flex items-center gap-2 text-slate-900 dark:text-white font-medium text-sm mb-1">
                <BarChart3 className="w-4 h-4 text-[var(--brand)]" />
                <span>Follow up + measure ROI</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Hot-lead scoring, team assignment, reminders. Stand costs vs. qualified pipeline and closed deals.
              </p>
            </div>
          </div>
        </section>

        {/* Features */}
        <section id="features" className="mt-16 pt-10 border-t border-slate-200 dark:border-slate-800" aria-label="Features">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
            <div>
              <div className="flex items-center gap-2 text-slate-900 dark:text-white font-medium text-sm mb-1">
                <QrCode className="w-4 h-4 text-[var(--brand)]" />
                <span>Placement Tracking</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Measure scans from booth banners, demo counters, and staff badges separately.
              </p>
            </div>
            <div>
              <div className="flex items-center gap-2 text-slate-900 dark:text-white font-medium text-sm mb-1">
                <ShieldCheck className="w-4 h-4 text-[var(--brand)]" />
                <span>Verified Consent</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Timestamped GDPR and Kenya DPA consent version stored on every lead.
              </p>
            </div>
            <div>
              <div className="flex items-center gap-2 text-slate-900 dark:text-white font-medium text-sm mb-1">
                <BarChart3 className="w-4 h-4 text-[var(--brand)]" />
                <span>Commercial ROI</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Connect stand costs directly to qualified pipeline and closed deals.
              </p>
            </div>
          </div>
        </section>

        <div id="visitor-preview" className="hidden" aria-hidden="true" />
      </main>
    </div>
  );
}
