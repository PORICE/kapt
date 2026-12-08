import { useState } from 'react';
import { QrCode, ArrowRight, ShieldCheck, Smartphone, BarChart3, Sun, Moon } from 'lucide-react';
import { ASSET_IMAGES } from '../lib/templates';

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
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] dark:bg-[#0B1324] text-[#111827] dark:text-[#F1F5F9]">
      {/* Clean 3-zone top bar */}
      <header className="w-full border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-[#0B1324]/90 backdrop-blur-md">
        <div className="max-w-[1300px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <div className="w-8 h-8 rounded-lg bg-[#0B1324] dark:bg-[#2563EB] text-white flex items-center justify-center" aria-label="Kapt">
              <QrCode className="w-4 h-4" />
            </div>
            <span className="font-display text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
              Kapt
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#workflow" className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0">
              Workflow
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
            className="px-4 py-2.5 rounded-lg bg-[#2563EB] text-white text-sm font-medium hover:bg-[#1D4ED8] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            {signingIn ? 'Signing in...' : 'Sign in with Google'}
          </button>
        </div>
      </header>

      {/* Main split hero */}
      <main className="flex-1 max-w-[1300px] w-full mx-auto px-6 py-10 lg:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-sm font-medium text-[#2563EB] dark:text-[#818CF8] mb-3">
              Turn every visit into a lead.
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-semibold tracking-tight text-slate-900 dark:text-white leading-[1.12] mb-5 text-balance">
              Scan. Capture. Deliver. Follow up. Measure.
            </h1>
            <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed mb-8 max-w-xl">
              Turn every conversation at your exhibition stand into a qualified, traceable sales opportunity in under sixty seconds—with instant WhatsApp and email resource delivery.
            </p>

            {error && (
              <div className="mb-5 p-3.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-sm text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-4 mb-10">
              <button
                type="button"
                onClick={handleSignIn}
                disabled={signingIn}
                className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-lg bg-[#0B1324] dark:bg-[#2563EB] text-white text-sm font-semibold hover:bg-slate-800 dark:hover:bg-[#1D4ED8] transition-colors shadow-sm disabled:opacity-60"
              >
                <span>{signingIn ? 'Connecting Workspace...' : 'Continue with Google'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onOpenSampleVisitor}
                className="inline-flex items-center gap-2 px-5 py-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#151E32] text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <Smartphone className="w-4 h-4 text-[#2563EB]" />
                <span>Preview Visitor Capture Flow</span>
              </button>
            </div>

            <div id="workflow" className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-6 border-t border-slate-200 dark:border-slate-800">
              <div>
                <div className="flex items-center gap-2 text-slate-900 dark:text-white font-medium text-sm mb-1">
                  <QrCode className="w-4 h-4 text-[#2563EB]" />
                  <span>Placement Tracking</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Measure scans from booth banners, demo counters, and staff badges separately.
                </p>
              </div>
              <div>
                <div className="flex items-center gap-2 text-slate-900 dark:text-white font-medium text-sm mb-1">
                  <ShieldCheck className="w-4 h-4 text-[#2563EB]" />
                  <span>Verified Consent</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Timestamped GDPR and Kenya DPA consent version stored on every lead.
                </p>
              </div>
              <div>
                <div className="flex items-center gap-2 text-slate-900 dark:text-white font-medium text-sm mb-1">
                  <BarChart3 className="w-4 h-4 text-[#2563EB]" />
                  <span>Commercial ROI</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Connect stand costs directly to qualified pipeline and closed deals.
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative h-72 sm:h-96 lg:h-full min-h-[380px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-[#0B1324]">
              <img
                src={ASSET_IMAGES.heroBooth}
                alt="Modern trade exhibition stand capturing visitor leads"
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0B1324]/90 via-[#0B1324]/30 to-transparent" />
              <div className="absolute bottom-6 left-6 right-6 text-white">
                <p className="text-xs font-mono-tabular text-[#A5B4FC] mb-1">
                  Live Stand Capture · Under 60 Seconds
                </p>
                <p className="font-display text-xl font-medium leading-snug">
                  Replace paper forms and disconnected spreadsheets with instant WhatsApp delivery and team follow-up.
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
