import { useState } from 'react';
import { ArrowRight, BarChart3, Calendar, Mail, Moon, QrCode, ShieldCheck, Smartphone, Sun, Users } from './ui/icons';
import './auth-landing.css';

interface AuthLandingProps {
  onGoogleSignIn: () => Promise<void>;
  dark: boolean;
  onToggleDark: () => void;
}

const workflow = [
  { icon: QrCode, title: 'Place a QR code', description: 'Give each banner, demo counter, or staff badge its own QR code so you can see where leads came from.' },
  { icon: Smartphone, title: 'Let visitors scan', description: 'Visitors choose materials, share their details, and opt in to receive resources by WhatsApp or email.' },
  { icon: Calendar, title: 'Follow up with context', description: 'Assign leads, update their stage, and schedule the next conversation from the same workspace.' },
];

const features = [
  { icon: Users, title: 'Lead pipeline', description: 'Track lead stages and priorities in a table or board and see who owns the next step.' },
  { icon: Mail, title: 'Resource delivery', description: 'Share product sheets and other materials people request at your stand.' },
  { icon: BarChart3, title: 'Event reporting', description: 'Compare scans and lead conversion across events and QR placements.' },
  { icon: ShieldCheck, title: 'Consent records', description: 'See when visitors gave consent and which version of the consent text they saw.' },
];

function signInMessage(error: unknown) {
  const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
  if (code === 'auth/popup-closed-by-user') return 'The Google sign-in window was closed. Try again when you’re ready.';
  if (code === 'auth/popup-blocked') return 'Allow pop-ups for this site, then try signing in again.';
  if (code === 'auth/network-request-failed') return 'Check your connection, then try signing in again.';
  return 'Google sign-in couldn’t finish. Please try again.';
}

export function AuthLanding({ onGoogleSignIn, dark, onToggleDark }: AuthLandingProps) {
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState('');

  const handleSignIn = async () => {
    if (signingIn) return;
    setSigningIn(true);
    setError('');
    try {
      await onGoogleSignIn();
    } catch (error) {
      setError(signInMessage(error));
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="auth-landing">
      <a className="auth-skip-link" href="#landing-main">Skip to main content</a>
      <header className="auth-header" id="landing-top">
        <div className="auth-container auth-header-inner">
          <a href="#landing-top" className="auth-wordmark" aria-label="Kapt home">
            <span><QrCode size={20} aria-hidden="true" /></span>
            Kapt<span className="auth-wordmark-period" aria-hidden="true">.</span>
          </a>
          <nav className="auth-nav" aria-label="Landing page">
            <a href="#how-it-works">How it works</a>
            <a href="#features">Features</a>
          </nav>
          <div className="auth-header-actions">
            <button type="button" className="auth-theme" onClick={onToggleDark}
              aria-label={dark ? 'Use light theme' : 'Use dark theme'}
              title={dark ? 'Use light theme' : 'Use dark theme'}>
              {dark ? <Sun size={19} aria-hidden="true" /> : <Moon size={19} aria-hidden="true" />}
            </button>
            <button type="button" className="auth-button auth-button-secondary auth-header-signin" onClick={handleSignIn} disabled={signingIn}>
              {signingIn ? 'Signing in…' : 'Sign in'}
            </button>
          </div>
        </div>
      </header>

      <main id="landing-main" tabIndex={-1} className="auth-container">
        <div className="auth-hero">
          <div className="auth-intro">
            <p className="auth-kicker"><span aria-hidden="true" /> Lead capture for exhibitions</p>
            <h1>Turn booth visits into <em>follow-ups.</em></h1>
            <p className="auth-intro-copy">Capture leads with a QR code, send visitors the materials they ask for, and give your team a clear next step after every conversation.</p>

            <div className="auth-actions">
              <button type="button" className="auth-button auth-button-primary" onClick={handleSignIn} disabled={signingIn}>
                {signingIn ? 'Signing in…' : 'Continue with Google'}
                <ArrowRight size={18} className="auth-action-arrow" aria-hidden="true" />
              </button>
              <a className="auth-button auth-button-secondary" href="?visit=demo">
                <Smartphone size={18} aria-hidden="true" /> Try the visitor demo
              </a>
            </div>
            <p className="auth-demo-note">The visitor demo opens without signing in.</p>
            <p role="status" className="sr-only">{signingIn ? 'Waiting for Google sign-in.' : ''}</p>
            <p role="alert" className="auth-error">{error}</p>
          </div>

          <figure className="auth-preview">
            <img src="/assets/exhibition-landing.jpg" width="1200" height="800" alt="" fetchPriority="high" />
            <figcaption className="auth-preview-card">
              <div className="auth-preview-header">
                <div>
                  <span className="auth-preview-label">Example workspace</span>
                  <p>East Africa Build Expo</p>
                </div>
                <span className="auth-preview-icon"><BarChart3 size={20} aria-hidden="true" /></span>
              </div>
              <dl className="auth-preview-stats">
                <div><dt>QR scans</dt><dd>418</dd></div>
                <div><dt>Leads captured</dt><dd>124</dd></div>
              </dl>
              <div className="auth-preview-lead">
                <span className="auth-preview-avatar" aria-hidden="true">GM</span>
                <div><p>Grace Mwangi</p><span>Entrance banner</span></div>
                <span className="auth-preview-stage">Qualified</span>
              </div>
            </figcaption>
          </figure>
        </div>

        <section id="how-it-works" className="auth-section auth-workflow" aria-labelledby="workflow-heading">
          <h2 id="workflow-heading">How it works</h2>
          <ol className="auth-workflow-grid">
            {workflow.map(({ icon: Icon, title, description }, index) => (
              <li key={title}>
                <div className="auth-step-heading">
                  <span className="auth-feature-icon"><Icon size={22} aria-hidden="true" /></span>
                  <span className="auth-step-number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                </div>
                <h3>{title}</h3>
                <p>{description}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="features" className="auth-section auth-features" aria-labelledby="features-heading">
          <h2 id="features-heading">What’s in your workspace</h2>
          <ul className="auth-feature-grid">
            {features.map(({ icon: Icon, title, description }) => (
              <li key={title}>
                <span className="auth-feature-icon"><Icon size={21} aria-hidden="true" /></span>
                <div><h3>{title}</h3><p>{description}</p></div>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer className="auth-footer">
        <div className="auth-container auth-footer-inner">
          <p>See the form visitors open after scanning your QR code.</p>
          <a className="auth-button auth-button-secondary" href="?visit=demo">
            Open visitor demo <ArrowRight className="auth-action-arrow" size={18} aria-hidden="true" />
          </a>
        </div>
      </footer>
    </div>
  );
}
