import { useCallback, useEffect, useState } from 'react';
import type { AppSection } from '../types/expolead';

const sections: AppSection[] = ['overview', 'leads', 'campaigns', 'reports', 'designer', 'automations', 'settings'];
export interface WorkspaceRoute { section: AppSection; leadId?: string }

export function readWorkspaceRoute(hash: string): WorkspaceRoute {
  const [, section, encodedId] = hash.split('/');
  if (!sections.includes(section as AppSection)) return { section: 'overview' };
  if (section === 'leads' && encodedId) {
    try { return { section, leadId: decodeURIComponent(encodedId) }; }
    catch { return { section }; }
  }
  return { section: section as AppSection };
}

export function useWorkspaceNavigation() {
  const [route, setRoute] = useState<WorkspaceRoute>(() => readWorkspaceRoute(window.location.hash));
  useEffect(() => {
    const restore = () => setRoute(readWorkspaceRoute(window.location.hash));
    window.addEventListener('popstate', restore);
    window.addEventListener('hashchange', restore);
    return () => {
      window.removeEventListener('popstate', restore);
      window.removeEventListener('hashchange', restore);
    };
  }, []);
  const navigate = useCallback((section: AppSection, leadId?: string, replace = false) => {
    const hash = `#/${section}${section === 'leads' && leadId ? `/${encodeURIComponent(leadId)}` : ''}`;
    if (window.location.hash !== hash) {
      // Preserve the search string, including public visitor links.
      window.history[replace ? 'replaceState' : 'pushState'](null, '', `${window.location.pathname}${window.location.search}${hash}`);
    }
    setRoute({ section, leadId: section === 'leads' ? leadId : undefined });
  }, []);
  return { ...route, navigate };
}
