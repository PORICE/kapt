import { useCallback, useEffect, useState } from 'react';
import type { AppSection } from '../types/expolead';

const sections: AppSection[] = ['overview', 'leads', 'calendar', 'campaigns', 'reports', 'designer', 'automations', 'settings'];
export interface WorkspaceRoute { section: AppSection; leadId?: string; campaignId?: string }

export function requestWorkspaceNavigation(proceed: () => void) {
  const allowed = window.dispatchEvent(new CustomEvent('kapt:before-navigate', { cancelable:true, detail:{proceed} }));
  if (allowed) proceed();
  return allowed;
}

export function readWorkspaceRoute(hash: string): WorkspaceRoute {
  const [, section, encodedId] = hash.split('/');
  if (!sections.includes(section as AppSection)) return { section: 'overview' };
  if ((section === 'leads' || section === 'campaigns') && encodedId) {
    try { return { section, [section === 'leads' ? 'leadId' : 'campaignId']: decodeURIComponent(encodedId) }; }
    catch { return { section }; }
  }
  return { section: section as AppSection };
}

export function useWorkspaceNavigation() {
  const [route, setRoute] = useState<WorkspaceRoute>(() => readWorkspaceRoute(window.location.hash));
  useEffect(() => {
    let acceptedUrl = window.location.href;
    const remember = () => { acceptedUrl = window.location.href; };
    const restore = () => {
      if (window.location.href === acceptedUrl) return;
      const requestedUrl = window.location.href;
      const next = readWorkspaceRoute(window.location.hash);
      if (!requestWorkspaceNavigation(() => {
        if (window.location.href !== requestedUrl) window.history.pushState(null,'',requestedUrl);
        acceptedUrl = requestedUrl;
        setRoute(next);
      })) {
        window.history.pushState(null, '', acceptedUrl);
      }
    };
    window.addEventListener('kapt:navigated', remember);
    window.addEventListener('popstate', restore);
    window.addEventListener('hashchange', restore);
    return () => {
      window.removeEventListener('popstate', restore);
      window.removeEventListener('hashchange', restore);
      window.removeEventListener('kapt:navigated', remember);
    };
  }, []);
  const navigate = useCallback((section: AppSection, detailId?: string, replace = false) => {
    const hash = `#/${section}${(section === 'leads' || section === 'campaigns') && detailId ? `/${encodeURIComponent(detailId)}` : ''}`;
    if (window.location.hash === hash) return;
    requestWorkspaceNavigation(() => {
      // Preserve the search string, including public visitor links.
      window.history[replace ? 'replaceState' : 'pushState'](null, '', `${window.location.pathname}${window.location.search}${hash}`);
      window.dispatchEvent(new Event('kapt:navigated'));
      setRoute({ section, leadId: section === 'leads' ? detailId : undefined, campaignId: section === 'campaigns' ? detailId : undefined });
    });
  }, []);
  return { ...route, navigate };
}
