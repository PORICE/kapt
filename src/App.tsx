import { requestWorkspaceNavigation, useWorkspaceNavigation } from './lib/workspaceNavigation';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  LayoutDashboard,
  Users,
  QrCode,
  Palette,
  BarChart3,
  Zap,
  Settings,
  MoreHorizontal,
  Search,
  Sun,
  Moon,
  LogOut,
  Plus,
  X,
  Download,
  Printer,
  Calendar,
  RefreshCw,
  ExternalLink,
  ChevronsUpDown,
  HelpCircle,
  PanelLeftClose,
  PanelLeftOpen,
} from './components/ui/icons';
import {
  auth,
  clearGoogleCalendarToken,
  connectGoogleCalendar,
  db,
  getGoogleCalendarToken,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testConnection,
} from './lib/firebase';
import { provisionWorkspaceWithSampleData, type OnboardingInput } from './lib/seedData';
import { createDemoDataset } from './lib/demoData';
import { applyLeadTaskChange, type LeadTaskChange } from './lib/followUpTasks';
import { getPipelineStagePatch, type PipelineStageChange } from './lib/pipelineStageChange';
import { prepareLeadMeetingChange, sameMeetingSlot, type CalendarMeetingChange } from './lib/leadMeetings';
import { rescheduleGoogleCalendarEvent } from './lib/calendarSync';
import { THEME_COLORS } from './lib/theme';
import { exportLeadsToCsv } from './lib/exportUtils';
import { calculateLeadScore, DEFAULT_SCORING_RULES } from './lib/scoring';
import { DEFAULT_FORM_FIELDS, DEFAULT_RESOURCES, DEFAULT_TEMPLATE_ID, normalizePageBranding } from './lib/templates';
import type {
  AppSection,
  AuditLog,
  AutomationRule,
  Campaign,
  EventItem,
  Lead,
  PublicPage,
  UserRole,
  VisitorPage,
  Workspace,
  WorkspaceMember,
} from './types/expolead';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthLanding } from './components/AuthLanding';
import { OnboardingWizard } from './components/OnboardingWizard';
import { OverviewDashboard } from './components/OverviewDashboard';
import { FollowUpQueue } from './components/FollowUpQueue';
import { WorkspaceCalendar } from './components/WorkspaceCalendar';
import { LeadsWorkspace } from './components/LeadsWorkspace';
import { CampaignsManager } from './components/CampaignsManager';
import { PageDesigner } from './components/PageDesigner';
import { PublicVisitorPage } from './components/PublicVisitorPage';
import { ReportsAnalytics } from './components/ReportsAnalytics';
import { AutomationsCenter } from './components/AutomationsCenter';
import { SettingsWorkspace } from './components/SettingsWorkspace';
import { CaptureLeadModal } from './components/CaptureLeadModal';
import { Modal, scrollPageToTop, ToastStack, type ToastAction, type ToastItem, type ToastKind } from './components/ui/Primitives';
import { Tooltip } from './components/ui/Tooltip';
import { WorkspaceSkeleton } from './components/ui/WorkspaceSkeleton';
import { SquaresFour, UsersThree, ChartBar, QrCode as PhQrCode, PaintBrush, Lightning, GearSix } from '@phosphor-icons/react';

const SIDEBAR_ICONS = { overview: SquaresFour, leads: UsersThree, calendar: Calendar, reports: ChartBar, campaigns: PhQrCode, designer: PaintBrush, automations: Lightning, settings: GearSix };

const DEMO_PUBLIC_PAGE: PublicPage = {
  slug: 'demo',
  workspaceId: 'demo',
  eventId: 'evt_demo',
  campaignId: 'camp_demo',
  campaignName: 'Main Booth Entrance Banner',
  eventName: 'Africa Build & PropTech Expo 2026',
  boothNumber: 'Hall A · Booth B-14',
  companyName: 'Horizon Industrial Ltd',
  templateId: DEFAULT_TEMPLATE_ID,
  status: 'active',
  branding: {
    primaryColor: THEME_COLORS.darkPage,
    accentColor: THEME_COLORS.brand,
    pageBackground: THEME_COLORS.page,
    cardBackground: THEME_COLORS.surface,
    textColor: THEME_COLORS.text,
    headingFont: 'Fraunces',
    bodyFont: 'Plus Jakarta Sans',
    buttonStyle: 'rounded',
    cardRadius: 'lg',
    spacing: 'comfortable',
    logoInitials: 'HI',
  },
  content: {
    companyName: 'Horizon Industrial Ltd',
    eventName: 'Africa Build & PropTech Expo 2026',
    boothNumber: 'Booth B-14',
    offerLabel: 'Instant Catalogue & Price Guide',
    headline: 'Get our 2026 specification catalogue in seconds.',
    description: 'Select the materials you need and receive them immediately on WhatsApp or email from our stand team.',
    formHeading: 'Where should we send your pack?',
    buttonText: 'Send Requested Pack',
    footerText: 'Powered by Kapt · Verified Stand Capture',
    privacyNotice: 'We process your details solely to deliver requested exhibition materials in accordance with GDPR and Kenya DPA.',
    thankYouMessage: 'Your exhibition pack is on its way.',
  },
  fields: DEFAULT_FORM_FIELDS,
  resources: DEFAULT_RESOURCES,
  schedule: {
    enabled: true,
    timezone: 'Africa/Nairobi',
    eventStartDate: '2027-08-08',
    eventEndDate: '2027-08-11',
    dailyStartTime: '09:00',
    dailyEndTime: '17:00',
    meetingHeadline: 'Meet Horizon Industrial at East Africa Build Expo',
    meetingDescription: 'Reserve a convenient time with our engineering and commercial team before the exhibition begins.',
    meetingButtonText: 'Choose a meeting time',
  },
  thankYou: {
    showReference: true,
    showMaskedDelivery: true,
    bookingUrl: 'https://cal.com/kapt-demo',
    contactPhone: '+254 711 840 220',
    contactEmail: 'sales@horizonindustrial.co',
  },
};

const SIDEBAR_GROUPS: { label: string | null; ids: AppSection[] }[] = [
  { label: null, ids: ['overview', 'leads', 'calendar'] },
  { label: 'Insights', ids: ['reports'] },
  { label: 'Manage', ids: ['campaigns', 'designer', 'automations', 'settings'] },
];

const PAGE_SHORTCUTS: Partial<Record<AppSection, string>> = {
  overview: 'G H',
  leads: 'G L',
  calendar: 'G K',
  campaigns: 'G M',
  designer: 'G D',
  reports: 'G A',
  automations: 'G I',
  settings: 'G S',
};

const NAV_ITEMS: { id: AppSection; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'leads', label: 'Leads', icon: Users },
  { id: 'calendar', label: 'Calendar', icon: Calendar },
  { id: 'campaigns', label: 'Campaigns', icon: QrCode },
  { id: 'designer', label: 'Page Designer', icon: Palette },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'automations', label: 'Automations', icon: Zap },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const USE_LOCAL_DEMO_DATA =
  typeof window !== 'undefined' && ['localhost', '127.0.0.1'].includes(window.location.hostname);

function keepWorkspaceFocusVisible(target: HTMLElement, main: HTMLElement) {
  if (target === main || target.closest('[role="dialog"]') || !target.matches(':focus-visible')) return;

  requestAnimationFrame(() => {
    if (document.activeElement !== target) return;
    const header = document.querySelector('.workspace-mobile-header');
    const navigation = document.querySelector('.workspace-mobile-nav');
    const toolbar = main.querySelector('.leads-toolbar');
    const toolbarBounds = toolbar?.getBoundingClientRect();
    const bounds = target.getBoundingClientRect();
    let top = Math.max(0, header?.getBoundingClientRect().bottom ?? 0);
    const bottom = navigation?.getClientRects().length ? navigation.getBoundingClientRect().top : window.innerHeight;

    if (toolbar && toolbarBounds && !toolbar.contains(target) &&
      toolbarBounds.top <= parseFloat(getComputedStyle(toolbar).top) + 1 &&
      toolbarBounds.bottom > top && bounds.right > toolbarBounds.left && bounds.left < toolbarBounds.right) {
      top = toolbarBounds.bottom;
    }

    const availableHeight = bottom - top;
    if (availableHeight <= 0) return;
    const padding = Math.min(8, Math.max(0, (availableHeight - bounds.height) / 2));
    const visibleHeight = Math.min(bounds.height, availableHeight);
    if (bounds.top < top + padding) window.scrollBy({ top: bounds.top - top - padding, behavior: 'instant' });
    else if (bounds.top + visibleHeight > bottom - padding) {
      window.scrollBy({ top: bounds.top + visibleHeight - bottom + padding, behavior: 'instant' });
    }
  });
}

export default function App() {
  const mainRef = useRef<HTMLElement>(null);
  const [dark, setDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      const stored = localStorage.getItem('kapt_theme') || localStorage.getItem('expolead_theme');
      return stored !== 'light';
    } catch { return true; }
  });

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', dark);
    root.setAttribute('data-theme', dark ? 'dark' : 'light');
    root.style.colorScheme = dark ? 'dark' : 'light';
    localStorage.setItem('kapt_theme', dark ? 'dark' : 'light');
  }, [dark]);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
    scrollPageToTop();
  }, []);

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);

  const { section, leadId, campaignId, navigate } = useWorkspaceNavigation();
  const setSection = (next: AppSection) => navigate(next);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [activeEventId, setActiveEventId] = useState<string>('');
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [pages, setPages] = useState<VisitorPage[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [automations, setAutomations] = useState<AutomationRule[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const leadScopeRef = useRef({ workspaceId: workspace?.id, userId: user?.uid, leads });
  useLayoutEffect(() => {
    leadScopeRef.current = { workspaceId: workspace?.id, userId: user?.uid, leads };
  }, [workspace?.id, user?.uid, leads]);

  const selectedLead = leadId ? leads.find((lead) => lead.id === leadId) || null : null;
  const setSelectedLead = (lead: Lead | null) => navigate(lead ? 'leads' : section, lead?.id);
  const [captureOpen, setCaptureOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [commandQuery, setCommandQuery] = useState('');
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [mobileMoreDrag, setMobileMoreDrag] = useState<number | null>(null);
  const mobileMoreDragStart = useRef<number | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [googleCalendarConnected, setGoogleCalendarConnected] = useState(false);
  const [googleCalendarEmail, setGoogleCalendarEmail] = useState<string | undefined>(undefined);

  // Offline Queue State
  const [isOfflineMode, setIsOfflineMode] = useState(false);
  const [offlineQueue, setOfflineQueue] = useState<Lead[]>(() => {
    try {
      const raw = localStorage.getItem('kapt_offline_queue') || localStorage.getItem('expolead_offline_queue');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  // Public Visitor Route (?visit=slug)
  const [publicSlug, setPublicSlug] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    return params.get('visit');
  });
  const [publicPageData, setPublicPageData] = useState<PublicPage | null>(null);
  const [loadingPublicPage, setLoadingPublicPage] = useState(false);

  const addToast = useCallback(
    (title: string, kind: ToastKind = 'info', description?: string, action?: ToastAction) => {
      const now = Date.now();
      const id = `toast_${now}_${Math.random().toString(36).slice(2, 6)}`;
      const expiresAt = now + (action ? 12_000 : 4200);
      setToasts((prev) => [...prev, { id, title, description, kind, expiresAt, action }]);
    },
    []
  );
  const dismissToast = useCallback((id: string) => setToasts((prev) => prev.filter((item) => item.id !== id)), []);

  const autoExpiredIdsRef = useRef<Set<string>>(new Set());

  // Automatically mark active campaigns as expired once past expiryDate or event endDate
  useEffect(() => {
    if (!workspace || campaigns.length === 0) return;
    const today = new Date().toLocaleDateString('en-CA');
    for (const camp of campaigns) {
      if (camp.status !== 'active') {
        autoExpiredIdsRef.current.delete(camp.id);
        continue;
      }
      const evt = events.find((e) => e.id === camp.eventId);
      const pastExpiry = Boolean(camp.expiryDate && camp.expiryDate < today);
      const pastEventEnd = Boolean(evt?.endDate && evt.endDate < today);
      if ((pastExpiry || pastEventEnd) && !autoExpiredIdsRef.current.has(camp.id)) {
        autoExpiredIdsRef.current.add(camp.id);
        void updateDoc(doc(db, 'workspaces', workspace.id, 'campaigns', camp.id), {
          status: 'expired',
          updatedAt: serverTimestamp(),
        }).catch(() => {
          autoExpiredIdsRef.current.delete(camp.id);
        });
        void updateDoc(doc(db, 'publicPages', camp.slug), {
          status: 'paused',
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
    }
  }, [workspace, campaigns, events]);

  // Startup connection validation & auth listener
  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setUser(fbUser);
      setAuthReady(true);
      if (!fbUser) {
        clearGoogleCalendarToken();
        setGoogleCalendarConnected(false);
        setGoogleCalendarEmail(undefined);
      } else {
        setGoogleCalendarConnected(Boolean(getGoogleCalendarToken()));
      }
    });
    return unsub;
  }, []);

  // Ensure every page/section always loads at the top
  useLayoutEffect(() => {
    scrollPageToTop();
  }, [section, leadId, campaignId, publicSlug, loadingPublicPage, authReady, loadingWorkspace, user?.uid, needsOnboarding, workspace?.id]);

  // Collapsible sidebar (persisted; Ctrl/Cmd+B to toggle)
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const stored = localStorage.getItem('kapt_sidebar_collapsed');
    if (stored === 'true') return true;
    if (stored === 'false') return false;
    return window.innerWidth >= 768 && window.innerWidth < 1280;
  });
  useEffect(() => {
    try { localStorage.setItem('kapt_sidebar_collapsed', sidebarCollapsed ? 'true' : 'false'); } catch { /* ignore */ }
  }, [sidebarCollapsed]);
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setSidebarCollapsed((c) => !c);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  // "Go to" keyboard shortcuts: G + letter
  useEffect(() => {
    let awaitingG = false;
    let timer: number | undefined;
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (e.defaultPrevented || target?.closest('[role="dialog"]')) return;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) return;
      if (target?.isContentEditable) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'g') { awaitingG = true; window.clearTimeout(timer); timer = window.setTimeout(() => { awaitingG = false; }, 600); return; }
      if (!awaitingG) return;
      awaitingG = false; window.clearTimeout(timer);
      const go: Record<string, AppSection> = {
        h: 'overview', l: 'leads', k: 'calendar', m: 'campaigns', d: 'designer', a: 'reports', i: 'automations', s: 'settings',
        p: 'leads', r: 'reports', e: 'campaigns', t: 'automations',
      };
      if (k === 'c') { setCaptureOpen(true); return; }
      const sec = go[k]; if (sec) setSection(sec);
    };
    window.addEventListener('keydown', handler);
    return () => { window.removeEventListener('keydown', handler); window.clearTimeout(timer); };
  }, []);

  // Keyboard shortcut Cmd+K / Ctrl+K
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  // Load Public Visitor Page when publicSlug changes
  useEffect(() => {
    if (!publicSlug) {
      setPublicPageData(null);
      return;
    }
    if (publicSlug === 'demo') {
      setPublicPageData(DEMO_PUBLIC_PAGE);
      return;
    }
    let active = true;
    setLoadingPublicPage(true);
    getDoc(doc(db, 'publicPages', publicSlug))
      .then((snap) => {
        if (!active) return;
        if (snap.exists()) {
          const data = snap.data() as PublicPage;
          setPublicPageData(data);
          // Record public scan telemetry
          const scanId = `scan_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
          const isMobile = /Mobi|Android|iPhone/i.test(navigator.userAgent);
          setDoc(doc(db, 'workspaces', data.workspaceId, 'scanEvents', scanId), {
            id: scanId,
            workspaceId: data.workspaceId,
            campaignId: data.campaignId,
            eventId: data.eventId,
            deviceType: isMobile ? 'mobile' : 'desktop',
            createdAt: serverTimestamp(),
          }).catch(() => {});
        } else {
          setPublicPageData(DEMO_PUBLIC_PAGE);
        }
      })
      .catch(() => {
        if (active) setPublicPageData(DEMO_PUBLIC_PAGE);
      })
      .finally(() => {
        if (active) setLoadingPublicPage(false);
      });
    return () => {
      active = false;
    };
  }, [publicSlug]);

  // Load User's Workspace when authenticated
  useEffect(() => {
    if (!authReady || !user) {
      setWorkspace(null);
      setNeedsOnboarding(false);
      return;
    }

    let cancelled = false;
    const loadWorkspace = async () => {
      setLoadingWorkspace(true);

      if (USE_LOCAL_DEMO_DATA) {
        const demo = createDemoDataset({
          uid: user.uid,
          email: user.email,
          displayName: user.displayName,
        });
        setWorkspace(demo.workspace);
        setEvents(demo.events);
        setActiveEventId(demo.events[0]?.id || '');
        setCampaigns(demo.campaigns);
        setPages(demo.pages);
        setLeads(demo.leads);
        setMembers(demo.members);
        setAutomations(demo.automations);
        setAuditLogs(demo.auditLogs);
        setNeedsOnboarding(false);
        setIsOfflineMode(false);
        setLoadingWorkspace(false);
        return;
      }

      let currentOp: OperationType = OperationType.GET;
      let currentPath = `users/${user.uid}`;

      try {
        const loadPromise = (async () => {
          // Ensure user doc exists
          const userRef = doc(db, 'users', user.uid);
          currentOp = OperationType.GET;
          currentPath = `users/${user.uid}`;
          const userSnap = await getDoc(userRef);
          let wsId: string | undefined;

          if (userSnap.exists()) {
            wsId = (userSnap.data() as { defaultWorkspaceId?: string }).defaultWorkspaceId;
          } else {
            currentOp = OperationType.CREATE;
            currentPath = `users/${user.uid}`;
            await setDoc(userRef, {
              uid: user.uid,
              email: (user.email || 'user@kapt.app').slice(0, 200),
              displayName: (user.displayName || 'Exhibitor').slice(0, 120),
              photoURL: (user.photoURL || '').slice(0, 500),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }

          if (wsId) {
            try {
              currentOp = OperationType.GET;
              currentPath = `workspaces/${wsId}`;
              const wsSnap = await getDoc(doc(db, 'workspaces', wsId));
              if (!cancelled && wsSnap.exists()) {
                setWorkspace(wsSnap.data() as Workspace);
                setNeedsOnboarding(false);
                setLoadingWorkspace(false);
                return;
              }
            } catch (wsLookupErr) {
              const wsLookupMsg = wsLookupErr instanceof Error ? wsLookupErr.message : String(wsLookupErr);
              if (!wsLookupMsg.toLowerCase().includes('permission') && !wsLookupMsg.toLowerCase().includes('insufficient')) {
                throw wsLookupErr;
              }
              // Stale or inaccessible defaultWorkspaceId: fall through to owned-workspace query recovery.
            }
          }

          // Recover the user's workspace even when background event/page seeding was interrupted.
          currentOp = OperationType.LIST;
          currentPath = 'workspaces';
          const q = query(collection(db, 'workspaces'), where('ownerId', '==', user.uid), limit(10));
          const qs = await getDocs(q);
          if (!cancelled) {
            const recoveredWorkspace = qs.docs[0]?.data() as Workspace | undefined;
            if (recoveredWorkspace) {
              if (wsId !== recoveredWorkspace.id) {
                updateDoc(userRef, {
                  defaultWorkspaceId: recoveredWorkspace.id,
                  updatedAt: serverTimestamp(),
                }).catch(() => {});
              }
              setWorkspace(recoveredWorkspace);
              setNeedsOnboarding(false);
              setLoadingWorkspace(false);
              return;
            }
            setWorkspace(null);
            setNeedsOnboarding(true);
          }
        })();

        const timeoutPromise = new Promise((_, reject) =>
          setTimeout(() => reject(new Error('Workspace load timeout')), 2500)
        );

        await Promise.race([loadPromise, timeoutPromise]);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.toLowerCase().includes('offline') || msg.toLowerCase().includes('unavailable') || msg.toLowerCase().includes('timeout')) {
          setIsOfflineMode(true);
          setNeedsOnboarding(true);
          addToast('Network connection slow or offline. Operating in offline mode.', 'warning');
        } else {
          handleFirestoreError(err, currentOp, currentPath);
        }
      } finally {
        if (!cancelled) setLoadingWorkspace(false);
      }
    };

    loadWorkspace();
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  // Real-time listeners scoped to workspaceId
  const wsId = workspace?.id;
  useEffect(() => {
    if (!authReady || !user || !wsId || wsId === 'ws_demo_horizon') return;

    const unsubWs = onSnapshot(
      doc(db, 'workspaces', wsId),
      (snap) => {
        if (snap.exists()) setWorkspace(snap.data() as Workspace);
      },
      (err) => handleFirestoreError(err, OperationType.GET, `workspaces/${wsId}`)
    );

    const unsubEvents = onSnapshot(
      query(collection(db, 'workspaces', wsId, 'events'), limit(50)),
      (snap) => {
        const rows = snap.docs.map((d) => d.data() as EventItem);
        setEvents(rows);
        setActiveEventId((prev) => prev || rows[0]?.id || '');
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `workspaces/${wsId}/events`)
    );

    const unsubCampaigns = onSnapshot(
      query(collection(db, 'workspaces', wsId, 'campaigns'), limit(50)),
      (snap) => setCampaigns(snap.docs.map((d) => d.data() as Campaign)),
      (err) => handleFirestoreError(err, OperationType.LIST, `workspaces/${wsId}/campaigns`)
    );

    const unsubPages = onSnapshot(
      query(collection(db, 'workspaces', wsId, 'pages'), limit(30)),
      (snap) => setPages(snap.docs.map((d) => d.data() as VisitorPage)),
      (err) => handleFirestoreError(err, OperationType.LIST, `workspaces/${wsId}/pages`)
    );

    const unsubLeads = onSnapshot(
      query(collection(db, 'workspaces', wsId, 'leads'), limit(100)),
      (snap) => {
        const rows = snap.docs.map((d) => d.data() as Lead);
        setLeads(rows);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `workspaces/${wsId}/leads`)
    );

    const unsubMembers = onSnapshot(
      query(collection(db, 'workspaces', wsId, 'members'), limit(50)),
      (snap) => setMembers(snap.docs.map((d) => d.data() as WorkspaceMember)),
      (err) => handleFirestoreError(err, OperationType.LIST, `workspaces/${wsId}/members`)
    );

    const unsubAutomations = onSnapshot(
      query(collection(db, 'workspaces', wsId, 'automations'), limit(50)),
      (snap) => setAutomations(snap.docs.map((d) => d.data() as AutomationRule)),
      (err) => handleFirestoreError(err, OperationType.LIST, `workspaces/${wsId}/automations`)
    );

    const unsubAudit = onSnapshot(
      query(collection(db, 'workspaces', wsId, 'auditLogs'), limit(50)),
      (snap) => setAuditLogs(snap.docs.map((d) => d.data() as AuditLog)),
      (err) => handleFirestoreError(err, OperationType.LIST, `workspaces/${wsId}/auditLogs`)
    );

    return () => {
      unsubWs();
      unsubEvents();
      unsubCampaigns();
      unsubPages();
      unsubLeads();
      unsubMembers();
      unsubAutomations();
      unsubAudit();
    };
  }, [authReady, user, wsId]);

  const activeEvent = useMemo(
    () => events.find((e) => e.id === activeEventId) || events[0] || null,
    [events, activeEventId]
  );

  const activePage = useMemo(
    () => pages.find((p) => p.eventId === activeEvent?.id) || pages[0] || null,
    [pages, activeEvent]
  );

  const designerPage = useMemo<VisitorPage | null>(() => {
    if (activePage) return activePage;
    if (!workspace) return null;

    return {
      id: 'page_starter',
      workspaceId: workspace.id,
      eventId: activeEvent?.id || 'evt_starter',
      templateId: 'signal',
      status: 'draft',
      branding: {
        primaryColor: workspace.primaryColor || THEME_COLORS.darkPage,
        accentColor: workspace.accentColor || THEME_COLORS.brand,
        pageBackground: THEME_COLORS.page,
        cardBackground: THEME_COLORS.surface,
        textColor: THEME_COLORS.text,
        headingFont: 'Fraunces',
        bodyFont: 'Plus Jakarta Sans',
        buttonStyle: 'rounded',
        cardRadius: 'md',
        spacing: 'comfortable',
        logoInitials: (workspace.name || 'KP').slice(0, 2).toUpperCase(),
      },
      content: {
        companyName: workspace.name || 'Your Company',
        eventName: activeEvent?.name || 'Your Exhibition',
        boothNumber: activeEvent?.boothNumber || 'Your stand',
        offerLabel: 'Visitor resource pack',
        headline: 'Discover what we can build together',
        description: 'Share your details to receive our company profile, product resources, and a personalised follow-up.',
        formHeading: 'Get your resource pack',
        buttonText: 'Send my resources',
        footerText: `© ${new Date().getFullYear()} ${workspace.name}`,
        privacyNotice: 'We use your details only to deliver the resources you request and coordinate follow-up.',
        thankYouMessage: 'Your resources are ready',
      },
      fields: DEFAULT_FORM_FIELDS,
      resources: DEFAULT_RESOURCES,
      socialLinks: { website: workspace.website || '' },
      schedule: {
        enabled: true,
        timezone: activeEvent?.timezone || 'Africa/Nairobi',
        eventStartDate: activeEvent?.startDate || new Date().toISOString().slice(0, 10),
        eventEndDate: activeEvent?.endDate || new Date().toISOString().slice(0, 10),
        dailyStartTime: '09:00',
        dailyEndTime: '17:00',
        meetingHeadline: `Meet ${workspace.name} at ${activeEvent?.name || 'the exhibition'}`,
        meetingDescription: 'Reserve a convenient time before the event. We will confirm the meeting and welcome you at our stand.',
        meetingButtonText: 'Choose a meeting time',
      },
      thankYou: {
        showReference: true,
        showMaskedDelivery: true,
        bookingUrl: '',
        contactPhone: workspace.whatsappNumber || '',
        contactEmail: workspace.emailSender || '',
      },
      version: 1,
    };
  }, [activePage, workspace, activeEvent]);

  const writeAuditLog = async (action: string, target: string, details: string) => {
    if (!workspace || !user) return;
    const id = `log_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    if (workspace.id === 'ws_demo_horizon') {
      setAuditLogs((prev) => [
        {
          id,
          workspaceId: workspace.id,
          actorUid: user.uid,
          actorEmail: user.email || '',
          action,
          target,
          details,
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);
      return;
    }
    try {
      await setDoc(doc(db, 'workspaces', workspace.id, 'auditLogs', id), {
        id,
        workspaceId: workspace.id,
        actorUid: user.uid,
        actorEmail: (user.email || '').slice(0, 200),
        action: (action || 'Action').slice(0, 100),
        target: (target || '').slice(0, 140),
        details: (details || '').slice(0, 400),
        createdAt: serverTimestamp(),
      });
    } catch {
      // non-blocking audit
    }
  };

  const handleGoogleSignIn = async () => {
    await signInWithPopup(auth, googleProvider);
  };

  const handleOnboardingComplete = async (input: OnboardingInput) => {
    if (!user) return;
    const newWsId = await provisionWorkspaceWithSampleData(
      {
        uid: user.uid,
        email: user.email || '',
        displayName: user.displayName || 'Workspace Owner',
        photoURL: user.photoURL,
      },
      input
    );

    // Everything needed to open the workspace is already in the onboarding form.
    // Avoid blocking the UI on a second Firestore round-trip after provisioning.
    setWorkspace({
      id: newWsId,
      ownerId: user.uid,
      name: input.companyName.trim() || 'Horizon Industrial Ltd',
      industry: input.industry || 'Industrial & Manufacturing',
      website: input.website || '',
      primaryContact: input.primaryContact || user.displayName || 'Owner',
      expectedEvents: input.expectedEvents || '4-8 events / year',
      teamSize: input.teamSize || '5-15 people',
      primaryChannel: input.primaryChannel || 'both',
      plan: 'pro',
      primaryColor: input.primaryColor || THEME_COLORS.darkPage,
      accentColor: input.accentColor || THEME_COLORS.brand,
      whatsappConnected: true,
      whatsappNumber: '+254 711 840 220',
      emailSender: 'events@company.com',
      retentionDays: 365,
      checklistCompleted: [],
      scoringRules: DEFAULT_SCORING_RULES,
      pipelineStages: ['new', 'assigned', 'contacted', 'qualified', 'proposal_sent', 'won', 'lost', 'disqualified'],
      integrations: {},
    });
    setNeedsOnboarding(false);
    addToast('Workspace provisioned and ready', 'success');
  };

  const handleUpdateWorkspace = async (patch: Partial<Workspace>, reportSaveFailure = false) => {
    if (!workspace) return;
    if (workspace.id === 'ws_demo_horizon') {
      setWorkspace((prev) => (prev ? { ...prev, ...patch } : prev));
      return;
    }
    try {
      await updateDoc(doc(db, 'workspaces', workspace.id), {
        ...patch,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      if (reportSaveFailure) throw err;
      handleFirestoreError(err, OperationType.UPDATE, `workspaces/${workspace.id}`);
    }
  };

  const handleCreateEvent = async (input: {
    name: string;
    venue: string;
    country: string;
    startDate: string;
    endDate: string;
    boothNumber: string;
    leadGoal: number;
    boothCost: number;
    duplicateFromEventId?: string;
  }) => {
    if (!workspace) return;
    const eventId = `evt_${Date.now().toString(36)}`;
    if (workspace.id === 'ws_demo_horizon') {
      const newEvent: EventItem = {
        id: eventId,
        workspaceId: workspace.id,
        name: input.name,
        venue: input.venue || 'Main Exhibition Hall',
        country: input.country || 'Kenya',
        timezone: 'Africa/Nairobi',
        startDate: input.startDate,
        endDate: input.endDate,
        boothNumber: input.boothNumber,
        description: 'Created in the local demo workspace',
        status: 'upcoming',
        leadGoal: Math.round(input.leadGoal),
        boothCost: input.boothCost,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      setEvents((prev) => [newEvent, ...prev]);
      setActiveEventId(eventId);
      await writeAuditLog('Event Created', input.name, `Booth ${input.boothNumber}`);
      addToast(`Event "${input.name}" created`, 'success');
      return;
    }
    try {
      await setDoc(doc(db, 'workspaces', workspace.id, 'events', eventId), {
        id: eventId,
        workspaceId: workspace.id,
        name: input.name,
        venue: input.venue || 'Main Exhibition Hall',
        country: input.country || 'Kenya',
        timezone: 'Africa/Nairobi',
        startDate: input.startDate,
        endDate: input.endDate,
        boothNumber: input.boothNumber,
        description: 'Created in Kapt workspace',
        status: 'live',
        leadGoal: Math.round(input.leadGoal),
        boothCost: input.boothCost,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // Duplicate visitor page & campaign if requested
      if (input.duplicateFromEventId) {
        const sourcePage = pages.find((p) => p.eventId === input.duplicateFromEventId) || pages[0];
        if (sourcePage) {
          const newPageId = `page_${Date.now().toString(36)}`;
          await setDoc(doc(db, 'workspaces', workspace.id, 'pages', newPageId), {
            ...sourcePage,
            id: newPageId,
            eventId,
            content: {
              ...sourcePage.content,
              eventName: input.name,
              boothNumber: input.boothNumber,
            },
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
      setActiveEventId(eventId);
      await writeAuditLog('Event Created', input.name, `Booth ${input.boothNumber}`);
      addToast(`Event "${input.name}" created`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `workspaces/${workspace.id}/events/${eventId}`);
    }
  };

  const handleCaptureLead = async (payload: {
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
    scoreCategory: Lead['scoreCategory'];
    scoreBreakdown: string[];
    interactionDurationSeconds: number;
    referenceCode: string;
    tags?: string[];
  }) => {
    if (!workspace) return;
    const leadId = `lead_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    const initialTags = Array.from(
      new Set([
        ...(payload.scoreCategory === 'hot' ? ['Hot Lead'] : []),
        ...(payload.tags || []).map((t) => t.trim()).filter(Boolean),
      ])
    ).slice(0, 10);
    const newLead: Lead = {
      id: leadId,
      workspaceId: workspace.id,
      eventId: payload.eventId,
      campaignId: payload.campaignId,
      campaignName: payload.campaignName,
      fullName: payload.fullName,
      company: payload.company,
      position: payload.position,
      email: payload.email,
      phone: payload.phone,
      countryCode: payload.countryCode,
      interests: payload.interests,
      requestedResources: payload.requestedResources,
      consentGiven: true,
      consentVersion: 'v2.1-GDPA-KDPA',
      score: Math.max(0, Math.min(100, Math.round(payload.score))),
      scoreCategory: payload.scoreCategory,
      scoreBreakdown: payload.scoreBreakdown.slice(0, 20),
      interactionDurationSeconds: Math.max(0, Math.min(86400, Math.round(payload.interactionDurationSeconds))),
      stage: 'new',
      assignedTo: '',
      assignedName: '',
      deliveryStatus: 'delivered',
      deliveryChannel: payload.deliveryChannel,
      referenceCode: payload.referenceCode,
      tags: initialTags,
      notes: [],
      tasks: [],
      timeline: [
        {
          id: `tl_${Date.now()}`,
          label: isOfflineMode ? 'Offline Stand Capture' : 'Stand Lead Capture',
          detail: `Captured via ${payload.campaignName}`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ],
      estimatedValue: payload.scoreCategory === 'hot' ? 24000 : 8500,
      capturedOffline: isOfflineMode,
    };

    if (isOfflineMode) {
      const nextQueue = [...offlineQueue, newLead];
      setOfflineQueue(nextQueue);
      localStorage.setItem('kapt_offline_queue', JSON.stringify(nextQueue));
      addToast('Lead saved to offline queue', 'warning', 'Will sync automatically when reconnected.');
      return;
    }

    if (workspace.id === 'ws_demo_horizon') {
      const now = new Date().toISOString();
      setLeads((prev) => [{ ...newLead, createdAt: now, updatedAt: now }, ...prev]);
      setCampaigns((prev) =>
        prev.map((campaign) =>
          campaign.id === payload.campaignId
            ? { ...campaign, leadsCount: (campaign.leadsCount || 0) + 1 }
            : campaign
        )
      );
      addToast(`Captured ${payload.fullName} & sent ${payload.deliveryChannel} pack`, 'success');
      return;
    }

    try {
      await setDoc(doc(db, 'workspaces', workspace.id, 'leads', leadId), {
        ...newLead,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const camp = campaigns.find((c) => c.id === payload.campaignId);
      if (camp) {
        await updateDoc(doc(db, 'workspaces', workspace.id, 'campaigns', camp.id), {
          leadsCount: (camp.leadsCount || 0) + 1,
          updatedAt: serverTimestamp(),
        });
      }
      addToast(`Captured ${payload.fullName} & sent ${payload.deliveryChannel} pack`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `workspaces/${workspace.id}/leads/${leadId}`);
    }
  };

  const handleImportLeads = async ({
    leads: importedLeads,
    newEvents,
  }: {
    leads: Lead[];
    newEvents: EventItem[];
  }) => {
    if (!workspace || importedLeads.length === 0) return;

    if (workspace.id === 'ws_demo_horizon') {
      const now = new Date().toISOString();
      if (newEvents.length > 0) {
        setEvents((prev) => [
          ...newEvents.map((evt) => ({ ...evt, createdAt: now, updatedAt: now })),
          ...prev,
        ]);
      }
      setLeads((prev) => [
        ...importedLeads.map((lead) => ({ ...lead, createdAt: now, updatedAt: now })),
        ...prev,
      ]);
      await writeAuditLog(
        'Leads Imported via CSV',
        `${importedLeads.length} lead(s)`,
        newEvents.length > 0
          ? `Created ${newEvents.length} exhibition(s) in demo workspace`
          : 'Imported into demo workspace'
      );
      addToast(
        `Imported ${importedLeads.length} lead${importedLeads.length === 1 ? '' : 's'}`,
        'success',
        newEvents.length > 0
          ? `Created ${newEvents.length} new exhibition${newEvents.length === 1 ? '' : 's'}.`
          : undefined
      );
      return;
    }

    try {
      const operations: Array<{
        ref: ReturnType<typeof doc>;
        data: Record<string, unknown>;
      }> = [];

      newEvents.forEach((evt) => {
        operations.push({
          ref: doc(db, 'workspaces', workspace.id, 'events', evt.id),
          data: {
            id: evt.id,
            workspaceId: workspace.id,
            name: evt.name.slice(0, 140),
            venue: (evt.venue || '').slice(0, 140),
            country: (evt.country || '').slice(0, 80),
            timezone: (evt.timezone || 'UTC').slice(0, 60),
            startDate: (evt.startDate || '').slice(0, 30),
            endDate: (evt.endDate || '').slice(0, 30),
            boothNumber: (evt.boothNumber || '').slice(0, 40),
            description: (evt.description || '').slice(0, 500),
            status: evt.status || 'live',
            leadGoal: Math.max(0, Math.round(evt.leadGoal || 100)),
            boothCost: Math.max(0, Number(evt.boothCost || 0)),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
        });
      });

      importedLeads.forEach((lead) => {
        operations.push({
          ref: doc(db, 'workspaces', workspace.id, 'leads', lead.id),
          data: {
            id: lead.id,
            workspaceId: workspace.id,
            eventId: lead.eventId,
            campaignId: lead.campaignId,
            campaignName: (lead.campaignName || 'CSV Import').slice(0, 120),
            fullName: lead.fullName.slice(0, 120),
            company: (lead.company || '').slice(0, 120),
            position: (lead.position || '').slice(0, 100),
            email: (lead.email || '').slice(0, 200),
            phone: (lead.phone || '').slice(0, 40),
            countryCode: (lead.countryCode || '').slice(0, 10),
            interests: (lead.interests || []).slice(0, 10),
            requestedResources: (lead.requestedResources || []).slice(0, 15),
            consentGiven: true,
            consentVersion: (lead.consentVersion || 'csv-import').slice(0, 40),
            score: Math.max(0, Math.min(100, Math.round(lead.score))),
            scoreCategory: lead.scoreCategory,
            scoreBreakdown: (lead.scoreBreakdown || []).slice(0, 20),
            stage: lead.stage,
            assignedTo: (lead.assignedTo || '').slice(0, 128),
            assignedName: (lead.assignedName || '').slice(0, 120),
            deliveryStatus: lead.deliveryStatus || 'delivered',
            deliveryChannel: lead.deliveryChannel || 'email',
            referenceCode: lead.referenceCode.slice(0, 30),
            tags: (lead.tags || []).slice(0, 10),
            notes: (lead.notes || []).slice(0, 50),
            tasks: (lead.tasks || []).slice(0, 50),
            timeline: (lead.timeline || []).slice(0, 100),
            isDuplicate: Boolean(lead.isDuplicate),
            estimatedValue: Math.max(0, Number(lead.estimatedValue || 0)),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
        });
      });

      for (let i = 0; i < operations.length; i += 400) {
        const chunk = operations.slice(i, i + 400);
        const batch = writeBatch(db);
        chunk.forEach((op) => batch.set(op.ref, op.data));
        await batch.commit();
      }

      await writeAuditLog(
        'Leads Imported via CSV',
        `${importedLeads.length} lead(s)`,
        newEvents.length > 0
          ? `Created ${newEvents.length} new exhibition(s): ${newEvents.map((e) => e.name).join(', ')}`
          : 'Matched existing exhibition(s)'
      );
      addToast(
        `Imported ${importedLeads.length} lead${importedLeads.length === 1 ? '' : 's'}`,
        'success',
        newEvents.length > 0
          ? `Created ${newEvents.length} new exhibition${newEvents.length === 1 ? '' : 's'}.`
          : undefined
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `workspaces/${workspace.id}/leads`);
    }
  };

  const handleSyncOfflineQueue = async () => {
    if (!workspace || offlineQueue.length === 0) return;
    for (const item of offlineQueue) {
      await setDoc(doc(db, 'workspaces', workspace.id, 'leads', item.id), {
        ...item,
        capturedOffline: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    setOfflineQueue([]);
    localStorage.removeItem('kapt_offline_queue');
    localStorage.removeItem('expolead_offline_queue');
    addToast(`Synchronized ${offlineQueue.length} offline lead(s) to Firestore`, 'success');
  };

  const handleUpdateLead = async (leadId: string, patch: Partial<Lead>, auditAction?: string) => {
    if (!workspace) return;
    if (workspace.id === 'ws_demo_horizon') {
      setLeads((prev) => prev.map((lead) => (lead.id === leadId ? { ...lead, ...patch, updatedAt: new Date().toISOString() } : lead)));
      if (auditAction) await writeAuditLog(auditAction, leadId, 'Lead record updated');
      return;
    }
    try {
      await updateDoc(doc(db, 'workspaces', workspace.id, 'leads', leadId), {
        ...patch,
        updatedAt: serverTimestamp(),
      });
      if (auditAction) {
        await writeAuditLog(auditAction, leadId, 'Lead record updated');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `workspaces/${workspace.id}/leads/${leadId}`);
    }
  };

  const handleChangeLeadStage = async (change: PipelineStageChange, audit = true) => {
    const workspaceId = workspace?.id;
    const userId = user?.uid;
    if (!workspaceId || !userId) return false;
    const isCurrentScope = () => leadScopeRef.current.workspaceId === workspaceId && leadScopeRef.current.userId === userId;
    if (!isCurrentScope()) return false;

    if (workspaceId === 'ws_demo_horizon') {
      const scope = leadScopeRef.current;
      const lead = scope.leads.find(({ id }) => id === change.leadId);
      if (!getPipelineStagePatch(lead, change)) return false;
      const updatedAt = new Date().toISOString();
      const apply = (items: Lead[]) => items.map((item) => {
        if (item.id !== change.leadId) return item;
        const patch = getPipelineStagePatch(item, change);
        return patch ? { ...item, ...patch, updatedAt } : item;
      });
      leadScopeRef.current = { ...scope, leads: apply(scope.leads) };
      setLeads(apply);
    } else {
      const leadRef = doc(db, 'workspaces', workspaceId, 'leads', change.leadId);
      const saved = await runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(leadRef);
        if (!isCurrentScope() || !snapshot.exists()) return false;
        const patch = getPipelineStagePatch(snapshot.data() as Lead, change);
        if (!patch) return false;
        transaction.update(leadRef, { ...patch, updatedAt: serverTimestamp() });
        return true;
      });
      if (!saved) return false;
    }

    if (audit) void writeAuditLog(change.undoOf ? 'Stage Move Undone' : 'Stage Updated', change.leadId, `${change.fromLabel} → ${change.toLabel}`);
    return true;
  };

  const handleChangeLeadTask = async (leadId: string, change: LeadTaskChange) => {
    if (!workspace) throw new Error('Workspace is unavailable');
    if (workspace.id === 'ws_demo_horizon') {
      const lead = leads.find(({ id }) => id === leadId);
      if (!lead || !applyLeadTaskChange(lead.tasks || [], change)) throw new Error('Task update is unavailable');
      setLeads((current) => current.map((item) => {
        if (item.id !== leadId) return item;
        const tasks = applyLeadTaskChange(item.tasks || [], change);
        return tasks ? { ...item, tasks, updatedAt: new Date().toISOString() } : item;
      }));
      return;
    }

    const leadRef = doc(db, 'workspaces', workspace.id, 'leads', leadId);
    await runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(leadRef);
      if (!snapshot.exists()) throw new Error('Lead is unavailable');
      const current = snapshot.data() as Lead;
      const tasks = applyLeadTaskChange(current.tasks || [], change);
      if (!tasks) throw new Error('Task update is unavailable');
      if (tasks !== current.tasks) transaction.update(leadRef, { tasks, updatedAt: serverTimestamp() });
    });
  };

  const handleCalendarMeetingChange = async (leadId: string, change: CalendarMeetingChange) => {
    if (!user || !workspace) throw new Error('This workspace is unavailable.');
    const workspaceId = workspace.id;
    const organizer = { organizerName: user.displayName || workspace.primaryContact || 'Exhibition Team', organizerEmail: user.email || '' };
    const activityId = `tl_${crypto.randomUUID()}`;
    const leadRef = doc(db, 'workspaces', workspaceId, 'leads', leadId);
    const isDemo = workspaceId === 'ws_demo_horizon';
    const prepare = (lead?: Lead) => {
      if (!lead) throw new Error('This lead is no longer available.');
      return prepareLeadMeetingChange(lead, change, organizer, activityId);
    };

    const saved = isDemo ? prepare(leadScopeRef.current.leads.find(({ id }) => id === leadId)) : await runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(leadRef);
      const result = prepare(snapshot.exists() ? snapshot.data() as Lead : undefined);
      if (result.patch) transaction.update(leadRef, { ...result.patch, updatedAt: serverTimestamp() });
      return result;
    });

    if (isDemo && saved.patch) {
      const apply = (items: Lead[]) => items.map((lead) => lead.id === leadId ? { ...lead, ...saved.patch, updatedAt: new Date().toISOString() } : lead);
      leadScopeRef.current = { ...leadScopeRef.current, leads: apply(leadScopeRef.current.leads) };
      setLeads(apply);
    }
    if (saved.patch) void writeAuditLog(change.kind === 'create' ? 'Meeting Scheduled' : 'Meeting Rescheduled', leadId, saved.meeting.title);

    const { meeting } = saved;
    if (!isDemo && change.kind === 'reschedule' && meeting.provider === 'google' && meeting.externalEventId && meeting.syncStatus !== 'synced') {
      const token = getGoogleCalendarToken();
      try {
        if (!token) throw new Error('Google Calendar session unavailable');
        await rescheduleGoogleCalendarEvent(token, meeting.externalEventId, meeting);
        await runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(leadRef);
          if (!snapshot.exists()) return;
          const meetings = (snapshot.data() as Lead).meetings || [];
          const current = meetings.find(({ id }) => id === meeting.id);
          if (!current || !sameMeetingSlot(current, meeting) || current.externalEventId !== meeting.externalEventId) return;
          transaction.update(leadRef, {
            meetings: meetings.map((item) => item.id === current.id ? { ...item, syncStatus: 'synced' } : item),
            updatedAt: serverTimestamp(),
          });
        });
      } catch {
        addToast('Meeting saved in Kapt', 'warning', 'Google Calendar could not sync. Reconnect in Settings, then reopen the meeting and save to retry.');
        return;
      }
    }

    const meetingStart = new Date(meeting.startIso).toLocaleString(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
    addToast(change.kind === 'create' ? 'Meeting scheduled' : 'Meeting rescheduled', 'success', `${meeting.title}, ${meetingStart}`);
  };

  const handleDeleteLead = async (lead: Lead) => {
    if (!workspace) return;
    if (workspace.id === 'ws_demo_horizon') {
      setLeads((prev) => prev.filter((item) => item.id !== lead.id));
      await writeAuditLog('Lead Deleted', lead.fullName, `Ref ${lead.referenceCode} removed from demo data`);
      addToast(`Deleted ${lead.fullName}`, 'info');
      return;
    }
    try {
      await deleteDoc(doc(db, 'workspaces', workspace.id, 'leads', lead.id));
      await writeAuditLog('Lead Deleted', lead.fullName, `Ref ${lead.referenceCode} permanently deleted`);
      addToast(`Deleted ${lead.fullName}`, 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `workspaces/${workspace.id}/leads/${lead.id}`);
    }
  };

  const handleBulkDeleteLeads = async (leadsToDelete: Lead[]) => {
    if (!workspace || leadsToDelete.length === 0) return;
    if (workspace.id === 'ws_demo_horizon') {
      const ids = new Set(leadsToDelete.map((lead) => lead.id));
      setLeads((prev) => prev.filter((lead) => !ids.has(lead.id)));
      await writeAuditLog('Leads Bulk Deleted', `${leadsToDelete.length} lead(s)`, 'Removed from local demo data');
      addToast(`Deleted ${leadsToDelete.length} lead(s)`, 'info');
      return;
    }
    try {
      for (let i = 0; i < leadsToDelete.length; i += 450) {
        const chunk = leadsToDelete.slice(i, i + 450);
        const batch = writeBatch(db);
        for (const lead of chunk) {
          batch.delete(doc(db, 'workspaces', workspace.id, 'leads', lead.id));
        }
        await batch.commit();
      }
      await writeAuditLog(
        'Leads Bulk Deleted',
        `${leadsToDelete.length} lead(s)`,
        `Permanently deleted: ${leadsToDelete.slice(0, 5).map((l) => l.fullName).join(', ')}${leadsToDelete.length > 5 ? '...' : ''}`
      );
      addToast(`Deleted ${leadsToDelete.length} lead(s)`, 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `workspaces/${workspace.id}/leads`);
    }
  };

  const handleConnectGoogleCalendar = async (): Promise<string | null> => {
    try {
      const { email, accessToken } = await connectGoogleCalendar();
      setGoogleCalendarConnected(true);
      setGoogleCalendarEmail(email || user?.email || '');
      if (workspace) {
        await handleUpdateWorkspace({
          integrations: {
            ...workspace.integrations,
            google_calendar: {
              connected: true,
              accountEmail: email || user?.email || '',
              lastSync: 'Connected just now',
            },
          },
        });
        await writeAuditLog('Google Calendar Connected', email || 'Staff account', 'Enabled Google Calendar meeting sync');
      }
      addToast(`Connected Google Calendar${email ? ` (${email})` : ''}`, 'success');
      return accessToken;
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Unable to connect Google Calendar', 'error');
      return null;
    }
  };

  const handleDisconnectGoogleCalendar = async () => {
    clearGoogleCalendarToken();
    setGoogleCalendarConnected(false);
    setGoogleCalendarEmail(undefined);
    if (workspace) {
      await handleUpdateWorkspace({
        integrations: {
          ...workspace.integrations,
          google_calendar: {
            connected: false,
          },
        },
      });
      await writeAuditLog('Google Calendar Disconnected', workspace.name, 'Removed Google Calendar connection');
    }
    addToast('Google Calendar disconnected', 'info');
  };

  const handleAnonymizeLead = async (lead: Lead) => {
    if (!workspace) return;
    await handleUpdateLead(
      lead.id,
      {
        fullName: `Anonymized Visitor (${lead.referenceCode})`,
        email: '',
        phone: '',
        company: 'Redacted',
        anonymized: true,
      },
      'Lead PII Anonymized'
    );
    addToast('Personal data anonymized while preserving event analytics', 'success');
  };

  const handleCreateCampaign = async (input: {
    name: string;
    eventId: string;
    placement: string;
    offer: string;
    description: string;
    expiryDate?: string;
  }) => {
    if (!workspace) return;
    const campId = `camp_${Date.now().toString(36)}`;
    const slug = `expo-${workspace.id.slice(-5)}-${Date.now().toString(36).slice(-4)}`;
    const page = pages.find((p) => p.eventId === input.eventId) || activePage;
    const evt = events.find((e) => e.id === input.eventId) || activeEvent;
    const cleanExpiry = (input.expiryDate || '').trim().slice(0, 30);
    const today = new Date().toLocaleDateString('en-CA');
    const isExpired =
      Boolean(cleanExpiry && cleanExpiry < today) ||
      Boolean(evt?.endDate && evt.endDate < today);
    const initialStatus = isExpired ? 'expired' : 'active';

    if (workspace.id === 'ws_demo_horizon') {
      const now = new Date().toISOString();
      const newCampaign: Campaign = {
        id: campId,
        workspaceId: workspace.id,
        eventId: input.eventId,
        pageId: page?.id || 'page_main_stand',
        slug,
        name: input.name,
        placement: input.placement,
        offer: input.offer,
        description: input.description,
        status: initialStatus,
        expiryDate: cleanExpiry,
        qrColor: workspace.primaryColor || THEME_COLORS.darkPage,
        qrBgColor: THEME_COLORS.surface,
        errorLevel: 'M',
        showLabel: true,
        scans: 0,
        uniqueScans: 0,
        formStarts: 0,
        leadsCount: 0,
        createdAt: now,
        updatedAt: now,
      };
      setCampaigns((prev) => [newCampaign, ...prev]);
      await writeAuditLog('QR Campaign Created', input.name, `Placement: ${input.placement}`);
      addToast(`QR campaign "${input.name}" ready`, 'success');
      return;
    }

    try {
      await setDoc(doc(db, 'workspaces', workspace.id, 'campaigns', campId), {
        id: campId,
        workspaceId: workspace.id,
        eventId: input.eventId,
        pageId: page?.id || 'page_main_stand',
        slug,
        name: input.name,
        placement: input.placement,
        offer: input.offer,
        description: input.description,
        status: initialStatus,
        expiryDate: cleanExpiry,
        qrColor: workspace.primaryColor || THEME_COLORS.darkPage,
        qrBgColor: THEME_COLORS.surface,
        errorLevel: 'M',
        showLabel: true,
        scans: 0,
        uniqueScans: 0,
        formStarts: 0,
        leadsCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (page) {
        await setDoc(doc(db, 'publicPages', slug), {
          slug,
          workspaceId: workspace.id,
          eventId: input.eventId,
          campaignId: campId,
          campaignName: input.name,
          eventName: evt?.name || page.content.eventName,
          boothNumber: evt?.boothNumber || page.content.boothNumber,
          companyName: workspace.name,
          templateId: page.templateId,
          status: initialStatus === 'active' ? 'active' : 'paused',
          branding: page.branding,
          content: page.content,
          fields: page.fields,
          resources: page.resources,
          socialLinks: page.socialLinks,
          schedule: page.schedule,
          thankYou: page.thankYou,
          updatedAt: serverTimestamp(),
        });
      }
      await writeAuditLog('QR Campaign Created', input.name, `Placement: ${input.placement}`);
      addToast(`QR campaign "${input.name}" ready`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `workspaces/${workspace.id}/campaigns/${campId}`);
    }
  };

  const handleUpdateCampaign = async (campaignId: string, patch: Partial<Campaign>) => {
    if (!workspace) return;
    if (workspace.id === 'ws_demo_horizon') {
      setCampaigns((prev) =>
        prev.map((campaign) =>
          campaign.id === campaignId ? { ...campaign, ...patch, updatedAt: new Date().toISOString() } : campaign
        )
      );
      return;
    }
    try {
      await updateDoc(doc(db, 'workspaces', workspace.id, 'campaigns', campaignId), {
        ...patch,
        updatedAt: serverTimestamp(),
      });
      const camp = campaigns.find((c) => c.id === campaignId);
      if (camp && patch.status) {
        await updateDoc(doc(db, 'publicPages', camp.slug), {
          status: patch.status === 'active' ? 'active' : 'paused',
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `workspaces/${workspace.id}/campaigns/${campaignId}`);
    }
  };

  const handleSaveVisitorPage = async (updated: VisitorPage, publish: boolean) => {
    if (!workspace) return;
    const normalizedBranding = normalizePageBranding(updated.branding);
    const normalizedPage: VisitorPage = {
      ...updated,
      templateId: DEFAULT_TEMPLATE_ID,
      branding: normalizedBranding,
    };
    if (workspace.id === 'ws_demo_horizon') {
      const nextPage = {
        ...normalizedPage,
        status: publish ? ('published' as const) : normalizedPage.status,
        publishedAt: publish ? new Date().toISOString() : normalizedPage.publishedAt,
        publishedBy: user?.displayName || 'Admin',
        updatedAt: new Date().toISOString(),
      };
      setPages((prev) => prev.map((page) => (page.id === normalizedPage.id ? nextPage : page)));
      await writeAuditLog(
        publish ? 'Visitor Page Published' : 'Visitor Page Draft Saved',
        normalizedPage.content.companyName,
        `Version v${normalizedPage.version}`
      );
      addToast(publish ? 'Visitor page published to all linked QR codes' : 'Draft saved', publish ? 'success' : 'info');
      return;
    }
    try {
      await updateDoc(doc(db, 'workspaces', workspace.id, 'pages', normalizedPage.id), {
        templateId: normalizedPage.templateId,
        status: normalizedPage.status,
        branding: normalizedPage.branding,
        content: normalizedPage.content,
        fields: normalizedPage.fields,
        resources: normalizedPage.resources,
        socialLinks: normalizedPage.socialLinks,
        schedule: normalizedPage.schedule,
        thankYou: normalizedPage.thankYou,
        version: normalizedPage.version,
        publishedAt: normalizedPage.publishedAt || '',
        publishedBy: user?.displayName || 'Admin',
        updatedAt: serverTimestamp(),
      });

      if (publish) {
        const linkedCampaigns = campaigns.filter((c) => c.pageId === normalizedPage.id || c.eventId === normalizedPage.eventId);
        for (const camp of linkedCampaigns) {
          await setDoc(doc(db, 'publicPages', camp.slug), {
            slug: camp.slug,
            workspaceId: workspace.id,
            eventId: camp.eventId,
            campaignId: camp.id,
            campaignName: (camp.name || 'QR Campaign').slice(0, 120),
            eventName: (normalizedPage.content.eventName || '').slice(0, 140),
            boothNumber: (normalizedPage.content.boothNumber || '').slice(0, 40),
            companyName: (normalizedPage.content.companyName || workspace.name || 'Exhibitor').slice(0, 120),
            templateId: normalizedPage.templateId,
            status: camp.status === 'active' ? 'active' : 'paused',
            branding: normalizedPage.branding,
            content: normalizedPage.content,
            fields: normalizedPage.fields,
            resources: normalizedPage.resources,
            socialLinks: normalizedPage.socialLinks,
            schedule: normalizedPage.schedule,
            thankYou: normalizedPage.thankYou,
            updatedAt: serverTimestamp(),
          });
        }
        await writeAuditLog('Visitor Page Published', updated.content.companyName, `Version v${updated.version} live`);
        addToast('Visitor page published to all linked QR codes', 'success');
      } else {
        addToast('Draft saved', 'info');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `workspaces/${workspace.id}/pages/${updated.id}`);
      throw err;
    }
  };

  const handlePublicVisitorLeadSubmit = async (payload: {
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
    scoreCategory: Lead['scoreCategory'];
    scoreBreakdown: string[];
    interactionDurationSeconds: number;
    referenceCode: string;
  }) => {
    if (!publicPageData) return;
    if (publicPageData.workspaceId === 'demo') {
      // Demo mode preview
      return;
    }

    const leadId = `lead_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    const tags = [
      ...(payload.scoreCategory === 'hot' ? ['QR Hot Lead'] : []),
      payload.wantsInstantMessage ? 'Instant Message' : 'No Instant Message',
    ];
    await setDoc(doc(db, 'workspaces', publicPageData.workspaceId, 'leads', leadId), {
      id: leadId,
      workspaceId: publicPageData.workspaceId,
      eventId: publicPageData.eventId,
      campaignId: publicPageData.campaignId,
      campaignName: (publicPageData.campaignName || '').slice(0, 120),
      fullName: payload.fullName.trim().slice(0, 120),
      company: payload.company.trim().slice(0, 120),
      position: payload.position.trim().slice(0, 100),
      email: payload.email.trim().slice(0, 200),
      phone: payload.phone.trim().slice(0, 40),
      countryCode: payload.countryCode.trim().slice(0, 10),
      interests: payload.interests.slice(0, 10),
      requestedResources: payload.requestedResources.slice(0, 15),
      answers: {
        ...payload.answers,
        instantMessageOptIn: payload.wantsInstantMessage ? 'yes' : 'no',
      },
      consentGiven: true,
      consentVersion: 'v2.1-GDPA-KDPA',
      score: Math.max(0, Math.min(100, Math.round(payload.score))),
      scoreCategory: payload.scoreCategory,
      scoreBreakdown: payload.scoreBreakdown.slice(0, 20),
      interactionDurationSeconds: Math.max(0, Math.min(86400, Math.round(payload.interactionDurationSeconds))),
      stage: 'new',
      assignedTo: '',
      assignedName: '',
      deliveryStatus: payload.wantsInstantMessage ? 'sent' : 'queued',
      deliveryChannel: payload.phone ? 'whatsapp' : 'email',
      referenceCode: payload.referenceCode.slice(0, 30),
      tags,
      notes: [],
      tasks: [],
      timeline: [
        {
          id: `tl_${Date.now()}`,
          label: 'Public QR Submission',
          detail: `Submitted via /${publicPageData.slug} · ${
            payload.wantsInstantMessage ? 'Instant message sent' : 'Instant message skipped by visitor'
          }`,
          timestamp: 'Just now',
        },
      ],
      idempotencyKey: payload.idempotencyKey.slice(0, 128),
      estimatedValue: payload.scoreCategory === 'hot' ? 25000 : 9000,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  };

  // Render Public Visitor View if active
  if (publicSlug) {
    if (loadingPublicPage) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[var(--bg-page)]">
          <p className="text-sm text-slate-600">Loading exhibition pack...</p>
        </div>
      );
    }
    if (publicPageData) {
      return (
        <PublicVisitorPage
          page={publicPageData}
          exitPublicLabel={user ? 'Return to workspace' : 'Back to Kapt'}
          onExitPublic={() => {
            setPublicSlug(null);
            const url = new URL(window.location.href);
            url.searchParams.delete('visit');
            window.history.replaceState({}, '', url.toString());
          }}
          onSubmitVisitorLead={handlePublicVisitorLeadSubmit}
        />
      );
    }
  }

  if (!authReady || loadingWorkspace) {
    return <WorkspaceSkeleton />;
  }

  if (!user) {
    return (
      <AuthLanding
        onGoogleSignIn={handleGoogleSignIn}
        dark={dark}
        onToggleDark={() => setDark(!dark)}
      />
    );
  }

  if (needsOnboarding || !workspace) {
    return (
      <OnboardingWizard
        user={{
          uid: user.uid,
          email: user.email || '',
          displayName: user.displayName || 'Exhibitor',
        }}
        onComplete={handleOnboardingComplete}
      />
    );
  }

  const currentMember = members.find((member) => member.uid === user.uid || member.id === user.uid)
    ?? members.find((member) => user.email && member.email?.toLowerCase() === user.email.toLowerCase());
  const taskViewer = {
    id: currentMember?.id || user.uid,
    uid: user.uid,
    name: currentMember?.name || user.displayName || user.email || 'Team Member',
  };

  const commandResults = commandQuery.trim()
    ? [
        ...leads
          .filter(
            (l) =>
              l.fullName.toLowerCase().includes(commandQuery.toLowerCase()) ||
              l.company.toLowerCase().includes(commandQuery.toLowerCase())
          )
          .slice(0, 4)
          .map((l) => ({
            label: `${l.fullName} · ${l.company}`,
            meta: `Lead (${l.score})`,
            action: () => {
              setSelectedLead(l);
              setCommandOpen(false);
            },
          })),
        ...campaigns
          .filter((c) => c.name.toLowerCase().includes(commandQuery.toLowerCase()))
          .slice(0, 3)
          .map((c) => ({
            label: c.name,
            meta: `QR Campaign (${c.scans} scans)`,
            action: () => {
              setSection('campaigns');
              setCommandOpen(false);
            },
          })),
      ]
    : NAV_ITEMS.map((item) => ({
        label: item.label,
        meta: 'Workspace section',
        action: () => {
          setSection(item.id);
          setCommandOpen(false);
        },
      }));

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex flex-col md:flex-row bg-[var(--bg-page)] dark:bg-[var(--dark-page)] text-[var(--text-primary)] dark:text-[var(--dark-text)]">
        <a href="#workspace-main" className="workspace-skip-link no-print" onClick={(event) => {
          event.preventDefault();
          mainRef.current?.focus({ preventScroll: true });
          scrollPageToTop();
        }}>Skip to main content</a>
        {/* Subtle background depth removed for strict monochrome */}        {/* Desktop sidebar navigation */}
        <aside
          className="kapt-floating-sidebar hidden md:flex shrink-0 flex-col bg-[var(--bg-surface)] dark:bg-[var(--dark-panel)] border border-[var(--border-default)] sticky no-print transition-[width] duration-[220ms] ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none"
          style={{ width: sidebarCollapsed ? 76 : 232 }}
          data-collapsed={sidebarCollapsed ? 'true' : 'false'}
        >
          {/* Workspace switcher + collapse toggle */}
          <div className={`px-3 flex items-center gap-2.5 shrink-0 border-b border-[var(--border-subtle)] ${sidebarCollapsed ? 'py-4 flex-col' : 'h-[76px]'}`}>
            <button type="button" onClick={() => setSection('overview')} className="flex items-center gap-2.5 min-w-0 flex-1" aria-label="Go to home">
              <div
                className="w-8 h-8 rounded-[8px] bg-[var(--primary)] text-[var(--primary-foreground)] flex items-center justify-center shrink-0"
                aria-label="Kapt"
              >
                <QrCode className="w-[18px] h-[18px]" />
              </div>
              {!sidebarCollapsed && (
                <span className="min-w-0 text-left">
                  <span className="block font-display text-sm font-semibold leading-5 text-slate-950 dark:text-white truncate">Kapt</span>
                  <span className="block text-[10px] leading-4 text-slate-500 dark:text-slate-400 truncate max-w-[120px]">
                    {workspace.name}
                  </span>
                </span>
              )}
              {!sidebarCollapsed && <ChevronsUpDown className="w-4 h-4 text-[var(--text-tertiary)] shrink-0 ml-auto" />}
            </button>
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={!sidebarCollapsed}
              title={sidebarCollapsed ? 'Expand sidebar (⌘B)' : 'Collapse sidebar (⌘B)'}
              className="min-h-[28px] min-w-[28px] inline-flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-muted)] transition-colors shrink-0"
            >
              {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
            </button>
          </div>


          {/* Primary action */}
          <div className="px-3 pt-3 shrink-0">
            <button
              type="button"
              onClick={() => setCaptureOpen(true)}
              aria-label="New lead"
              className={`group relative w-full inline-flex items-center justify-start gap-[10px] px-[10px] rounded-lg bg-[var(--primary)] text-[var(--primary-foreground)] text-[13px] font-semibold hover:bg-[var(--primary-hover)] transition-colors ${sidebarCollapsed ? 'h-10 justify-center' : 'h-9'}`}
            >
              <Plus className="w-5 h-5 shrink-0" />
              {!sidebarCollapsed && <span>New lead</span>}
              {sidebarCollapsed && (
                <span className="pointer-events-none absolute left-full ml-2 z-50 px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-default)] shadow-[var(--shadow-md)] text-xs text-[var(--text-primary)] whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity delay-300">
                  New lead <kbd className="ml-1 px-1 py-0.5 rounded border border-[var(--border-default)] text-[10px]">G C</kbd>
                </span>
              )}
            </button>
          </div>

          {/* Main navigation (grouped, collapsible) */}
          <nav className="kapt-sidebar-nav flex-1 px-3 py-4 space-y-0.5" aria-label="Main navigation">
            {SIDEBAR_GROUPS.map((group, groupIndex) => {
              const items = group.ids
                .map((id) => NAV_ITEMS.find((n) => n.id === id))
                .filter((n): n is (typeof NAV_ITEMS)[number] => Boolean(n));
              if (items.length === 0) return null;
              return (
                <div key={group.label || `group-${groupIndex}`} className="space-y-0.5">
                  {group.label && (
                    sidebarCollapsed ? (
                      <div className="mx-1 my-2 border-t border-[var(--border-subtle)]" aria-hidden="true" />
                    ) : (
                      <p className="px-2.5 pt-4 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--text-tertiary)]">
                        {group.label}
                      </p>
                    )
                  )}
                  {items.map((item) => {
                    const Icon = SIDEBAR_ICONS[item.id];
                    const active = section === item.id;
                    const shortcut = PAGE_SHORTCUTS[item.id];
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSection(item.id)}
                        aria-current={active ? 'page' : undefined}
                        aria-label={sidebarCollapsed ? item.label : undefined}
                        title={sidebarCollapsed ? item.label : undefined}
                        className={`group relative w-full inline-flex items-center justify-start gap-[10px] px-[10px] rounded-lg text-[13px] transition-colors ${
                          sidebarCollapsed ? 'h-11 rounded-[12px]' : 'h-11'
                        } ${
                          active
                            ? 'text-[var(--text-primary)] font-semibold'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-muted)]'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="main-nav-active-pill"
                            className="absolute inset-0 rounded-lg bg-[var(--bg-muted)]"
                            transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                          />
                        )}
                        <Icon weight={active ? 'duotone' : 'regular'} className="relative z-10 w-[21px] h-[21px] shrink-0" />
                        <span className={`relative z-10 truncate transition-opacity duration-100 ${sidebarCollapsed ? 'w-0 opacity-0' : 'w-auto opacity-100'}`}>
                          {item.label}
                        </span>
                        {sidebarCollapsed && (
                          <span role="tooltip" className="pointer-events-none absolute left-full ml-5 z-50 px-3 py-2 rounded-lg bg-[var(--primary)] shadow-[var(--shadow-md)] text-xs text-[var(--primary-foreground)] whitespace-nowrap opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity delay-150">
                            {item.label}
                            {shortcut && <kbd className="ml-2 px-1 py-0.5 rounded border border-[var(--border-default)] text-[10px]">{shortcut}</kbd>}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </nav>

          {/* Pinned bottom */}
          <div className="p-3 border-t border-[var(--border-default)] space-y-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              aria-label="Help"
              className={`w-full inline-flex items-center gap-[10px] px-[10px] rounded-lg text-[13px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-muted)] transition-colors ${sidebarCollapsed ? 'h-10 justify-start' : 'h-9'}`}
            >
              <HelpCircle className="w-5 h-5 shrink-0" />
              {!sidebarCollapsed && <span>Help</span>}
            </button>
            <button
              type="button"
              onClick={() => setDark(!dark)}
              aria-label={dark ? 'Use light theme' : 'Use dark theme'}
              className={`w-full inline-flex items-center gap-[10px] px-[10px] rounded-lg text-[13px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-muted)] transition-colors ${sidebarCollapsed ? 'h-10 justify-start' : 'h-9'}`}
            >
              {dark ? <Sun className="w-5 h-5 shrink-0" /> : <Moon className="w-5 h-5 shrink-0" />}
              {!sidebarCollapsed && <span>{dark ? 'Light mode' : 'Dark mode'}</span>}
            </button>

            {/* User row + sign out */}
            <div className={`flex items-center gap-2.5 px-[10px] py-2 rounded-lg ${sidebarCollapsed ? 'h-10 justify-center px-[10px]' : ''}`}>
              <div className="w-8 h-8 rounded-full bg-[var(--bg-muted)] text-[var(--text-primary)] flex items-center justify-center text-xs font-semibold shrink-0" aria-label="User avatar">
                {(user?.displayName || user?.email || 'K').trim().slice(0, 1).toUpperCase()}
              </div>
              {!sidebarCollapsed && (
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium text-[var(--text-primary)] truncate">{user?.displayName || 'Kapt User'}</p>
                  {user?.email && <p className="text-[11px] text-[var(--text-tertiary)] truncate">{user.email}</p>}
                </div>
              )}
              {!sidebarCollapsed && <ChevronsUpDown className="w-4 h-4 text-[var(--text-tertiary)] shrink-0" />}
            </div>
            <button
              type="button"
              onClick={() => requestWorkspaceNavigation(() => { void signOut(auth); })}
              aria-label="Sign out"
              className={`w-full inline-flex items-center gap-[10px] px-[10px] rounded-lg text-[13px] font-medium text-[var(--text-secondary)] hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 dark:hover:text-red-400 transition-colors ${sidebarCollapsed ? 'h-10 justify-start' : 'h-9'}`}
            >
              <LogOut className="w-5 h-5 shrink-0" />
              {!sidebarCollapsed && <span>Sign out</span>}
            </button>
          </div>
        </aside>

        <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobile Compact Top Bar */}
        <header className="workspace-mobile-header md:hidden sticky top-0 z-30 h-14 px-4 bg-white/95 dark:bg-[var(--dark-surface)]/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 no-print">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-md bg-[var(--dark-page)] dark:bg-[var(--brand)] text-[var(--brand-foreground)] flex items-center justify-center shrink-0" aria-label="Kapt">
              <QrCode className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <span className="block font-display text-sm font-semibold leading-tight truncate text-slate-900 dark:text-white">
                {workspace.name}
              </span>
              <span className="block text-[11px] leading-tight truncate text-slate-500 dark:text-slate-400">
                {activeEvent?.name || 'All Events'}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setDark(!dark)}
              aria-label="Toggle theme"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setCaptureOpen(true)}
              className="px-3 py-1.5 rounded-lg bg-[var(--brand)] text-[var(--brand-foreground)] text-xs font-semibold whitespace-nowrap"
            >
              + Lead
            </button>
          </div>
        </header>

        {/* Main Workspace Content */}
        <main id="workspace-main" ref={mainRef} tabIndex={-1}
          onFocus={(event) => {
            if (event.target instanceof HTMLElement) keepWorkspaceFocusVisible(event.target, event.currentTarget);
          }}
          className={`workspace-main flex-1 w-full min-w-0 mx-auto px-4 sm:px-6 py-6 pb-24 md:pb-12 ${section === 'overview' ? '' : 'max-w-[1300px]'}`}>
          <div key={section} className="page-entrance">
          <div className="workspace-panel-tools flex justify-end no-print">
            <button type="button" onClick={() => setCommandOpen(true)} aria-label="Search workspace" title="Search workspace (⌘K)" className="w-10 h-10 inline-flex items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] transition-colors">
              <Search className="w-5 h-5" />
            </button>
          </div>
          {section === 'overview' && (
            <OverviewDashboard
              workspace={workspace}
              events={events}
              activeEvent={activeEvent}
              onSelectEvent={setActiveEventId}
              campaigns={campaigns}
              leads={leads}
              followUps={(
                <FollowUpQueue
                  leads={leads}
                  members={members}
                  viewer={taskViewer}
                  eventNames={Object.fromEntries(events.map(({ id, name }) => [id, name]))}
                  onOpenLead={setSelectedLead}
                  onChangeTask={handleChangeLeadTask}
                />
              )}
              members={members}
              onNavigate={setSection}
              onOpenCaptureModal={() => setCaptureOpen(true)}
              onCreateEvent={handleCreateEvent}
              onRetryDelivery={async (lead) => {
                await handleUpdateLead(
                  lead.id,
                  {
                    deliveryStatus: 'fallback_sent',
                    deliveryChannel: 'email',
                    deliveryError: '',
                    timeline: [
                      ...(lead.timeline || []),
                      {
                        id: `tl_${Date.now()}`,
                        label: 'Email Fallback Delivered',
                        detail: `Sent pack to ${lead.email || 'visitor email'}`,
                        timestamp: 'Just now',
                      },
                    ],
                  },
                  'Fallback Email Delivery Sent'
                );
                addToast(`Email fallback sent to ${lead.fullName}`, 'success');
              }}
              onQuickAssign={async (lead, member) => {
                await handleUpdateLead(lead.id, {
                  assignedTo: member.id,
                  assignedName: member.name,
                  stage: 'assigned',
                });
                addToast(`Assigned ${lead.fullName} to ${member.name}`, 'success');
              }}
              onToggleChecklistItem={async (key) => {
                const current = workspace.checklistCompleted || [];
                const next = current.includes(key)
                  ? current.filter((x) => x !== key)
                  : [...current, key];
                await handleUpdateWorkspace({ checklistCompleted: next });
              }}
              onOpenLead={(lead) => {
                setSelectedLead(lead);
              }}
            />
          )}

          {section === 'leads' && (
            <LeadsWorkspace
              workspaceId={workspace.id}
              currentUserName={user?.displayName || workspace.primaryContact || user?.email || 'Team Member'}
              taskViewer={taskViewer}
              leads={leads}
              events={events}
              campaigns={campaigns}
              members={members}
              activeEvent={activeEvent}
              scoringRules={workspace.scoringRules}
              availableResources={activePage?.resources}
              offlineQueue={offlineQueue}
              isOfflineMode={isOfflineMode}
              onToggleOfflineMode={() => setIsOfflineMode((v) => !v)}
              onSyncOfflineQueue={handleSyncOfflineQueue}
              selectedLead={selectedLead}
              requestedLeadId={leadId}
              onSelectLead={setSelectedLead}
              onOpenCaptureModal={() => setCaptureOpen(true)}
              onImportLeads={handleImportLeads}
              onUpdateLead={handleUpdateLead}
              onChangeLeadStage={handleChangeLeadStage}
              onChangeTask={handleChangeLeadTask}
              onDeleteLead={handleDeleteLead}
              onBulkDeleteLeads={handleBulkDeleteLeads}
              onAnonymizeLead={handleAnonymizeLead}
              googleCalendarConnected={googleCalendarConnected}
              onConnectGoogleCalendar={handleConnectGoogleCalendar}
              onOpenCalendarSettings={() => {
                setSelectedLead(null);
                setSection('settings');
              }}
              defaultMeetingDuration={
                workspace.integrations?.calendar_preferences?.defaultDurationMinutes || 30
              }
              defaultCalendarProvider={
                (workspace.integrations?.calendar_preferences?.preferredProvider as string) === 'outlook'
                  ? 'gmail'
                  : workspace.integrations?.calendar_preferences?.preferredProvider || 'google'
              }
              includeBoothLocation={
                workspace.integrations?.calendar_preferences?.includeBoothLocation !== false
              }
              onToast={addToast}
            />
          )}

          {section === 'calendar' && (
            <WorkspaceCalendar
              events={events}
              leads={leads}
              members={members}
              viewer={taskViewer}
              onSaveMeeting={handleCalendarMeetingChange}
              defaultMeetingDuration={workspace.integrations?.calendar_preferences?.defaultDurationMinutes || 30}
              onOpenLead={setSelectedLead}
              onOpenEvent={(id) => {
                setActiveEventId(id);
                setSection('campaigns');
              }}
            />
          )}

          {section === 'campaigns' && (
            <CampaignsManager
              campaignId={campaignId}
              onOpenCampaign={(id) => navigate('campaigns', id)}
              onBackToCampaigns={() => navigate('campaigns')}
              workspace={workspace}
              events={events}
              activeEvent={activeEvent}
              campaigns={campaigns}
              leads={leads}
              samplePages={workspace.id === 'ws_demo_horizon' ? pages : undefined}
              onCreateCampaign={handleCreateCampaign}
              onUpdateCampaign={handleUpdateCampaign}
              onOpenPublicSlug={(slug) => requestWorkspaceNavigation(() => setPublicSlug(slug))}
              onExportStats={(camp) => {
                void writeAuditLog(
                  'Campaign Stats Exported',
                  camp.name,
                  `Exported CSV (${camp.scans} scans, ${camp.leadsCount} leads)`
                );
              }}
              onToast={addToast}
            />
          )}

          {section === 'designer' && designerPage && (
            <PageDesigner
              workspace={workspace}
              activeEvent={activeEvent}
              page={designerPage}
              campaigns={campaigns}
              onSavePage={handleSaveVisitorPage}
              onOpenPublicSlug={(slug) => requestWorkspaceNavigation(() => setPublicSlug(slug))}
              onToast={addToast}
            />
          )}

          {section === 'reports' && (
            <ReportsAnalytics
              events={events}
              activeEvent={activeEvent}
              campaigns={campaigns}
              leads={leads}
              members={members}
              onToast={addToast}
            />
          )}

          {section === 'automations' && (
            <AutomationsCenter
              workspace={workspace}
              automations={automations}
              activeEvent={activeEvent}
              campaigns={campaigns}
              leads={leads}
              availableResources={activePage?.resources}
              onToggleRule={async (rule) => {
                if (workspace.id === 'ws_demo_horizon') {
                  setAutomations((prev) =>
                    prev.map((item) => (item.id === rule.id ? { ...item, enabled: !item.enabled } : item))
                  );
                  addToast(`${rule.name} ${!rule.enabled ? 'enabled' : 'paused'}`, 'info');
                  return;
                }
                await updateDoc(doc(db, 'workspaces', workspace.id, 'automations', rule.id), {
                  enabled: !rule.enabled,
                  updatedAt: serverTimestamp(),
                });
                addToast(`${rule.name} ${!rule.enabled ? 'enabled' : 'paused'}`, 'info');
              }}
              onCreateRule={async (input) => {
                const ruleId = `auto_${Date.now().toString(36)}`;
                if (workspace.id === 'ws_demo_horizon') {
                  setAutomations((prev) => [
                    {
                      id: ruleId,
                      workspaceId: workspace.id,
                      name: input.name.trim().slice(0, 120) || 'Automation Rule',
                      trigger: input.trigger.trim().slice(0, 80) || 'Lead captured',
                      condition: (input.condition || '').trim().slice(0, 160),
                      action: input.action.trim().slice(0, 160) || 'Notify team',
                      delayMinutes: Math.max(0, Math.min(10080, Math.round(input.delayMinutes || 0))),
                      workingHoursOnly: Boolean(input.workingHoursOnly),
                      enabled: true,
                      runsCount: 0,
                      lastRunAt: 'Never',
                      createdAt: new Date().toISOString(),
                      updatedAt: new Date().toISOString(),
                    },
                    ...prev,
                  ]);
                  addToast('Automation rule created', 'success');
                  return;
                }
                await setDoc(doc(db, 'workspaces', workspace.id, 'automations', ruleId), {
                  id: ruleId,
                  workspaceId: workspace.id,
                  name: input.name.trim().slice(0, 120) || 'Automation Rule',
                  trigger: input.trigger.trim().slice(0, 80) || 'Lead captured',
                  condition: (input.condition || '').trim().slice(0, 160),
                  action: input.action.trim().slice(0, 160) || 'Notify team',
                  delayMinutes: Math.max(0, Math.min(10080, Math.round(input.delayMinutes || 0))),
                  workingHoursOnly: Boolean(input.workingHoursOnly),
                  enabled: true,
                  runsCount: 0,
                  lastRunAt: 'Never',
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
                addToast('Automation rule created', 'success');
              }}
              onTestRule={async (rule) => {
                if (workspace.id === 'ws_demo_horizon') {
                  setAutomations((prev) =>
                    prev.map((item) =>
                      item.id === rule.id
                        ? { ...item, runsCount: (item.runsCount || 0) + 1, lastRunAt: 'Just now (Test)' }
                        : item
                    )
                  );
                  addToast(`Test executed: ${rule.name}`, 'success');
                  return;
                }
                await updateDoc(doc(db, 'workspaces', workspace.id, 'automations', rule.id), {
                  runsCount: (rule.runsCount || 0) + 1,
                  lastRunAt: 'Just now (Test)',
                  updatedAt: serverTimestamp(),
                });
                addToast(`Test executed: ${rule.name}`, 'success');
              }}
              onUpdateWorkspace={handleUpdateWorkspace}
              onToast={addToast}
            />
          )}

          {section === 'settings' && (
            <SettingsWorkspace
              workspace={workspace}
              members={members}
              auditLogs={auditLogs}
              onUpdateWorkspace={(patch) => handleUpdateWorkspace(patch, true)}
              onInviteMember={async (input) => {
                const memId = `mem_${Date.now().toString(36)}`;
                if (workspace.id === 'ws_demo_horizon') {
                  setMembers((prev) => [
                    ...prev,
                    {
                      id: memId,
                      workspaceId: workspace.id,
                      email: input.email.trim().slice(0, 200),
                      name: input.name.trim().slice(0, 120),
                      role: input.role,
                      status: 'invited',
                      assignedEvents: events.map((event) => event.id),
                      createdAt: new Date().toISOString(),
                      updatedAt: new Date().toISOString(),
                    },
                  ]);
                  await writeAuditLog('Team Invitation Sent', input.email, `Role: ${input.role}`);
                  addToast(`Invitation sent to ${input.email}`, 'success');
                  return;
                }
                await setDoc(doc(db, 'workspaces', workspace.id, 'members', memId), {
                  id: memId,
                  workspaceId: workspace.id,
                  email: input.email.trim().slice(0, 200),
                  name: input.name.trim().slice(0, 120),
                  role: input.role,
                  status: 'invited',
                  assignedEvents: events.map((e) => e.id),
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
                await writeAuditLog('Team Invitation Sent', input.email, `Role: ${input.role}`);
                addToast(`Invitation sent to ${input.email}`, 'success');
              }}
              onUpdateMemberRole={async (member, role: UserRole) => {
                if (workspace.id === 'ws_demo_horizon') {
                  setMembers((prev) => prev.map((item) => (item.id === member.id ? { ...item, role } : item)));
                  await writeAuditLog('Member Role Updated', member.email, `Changed to ${role}`);
                  addToast(`Updated ${member.name}'s role`, 'success');
                  return;
                }
                await updateDoc(doc(db, 'workspaces', workspace.id, 'members', member.id), {
                  role,
                  updatedAt: serverTimestamp(),
                });
                await writeAuditLog('Member Role Updated', member.email, `Changed to ${role}`);
                addToast(`Updated ${member.name}'s role`, 'success');
              }}
              onRecalculateAllScores={async () => {
                if (workspace.id === 'ws_demo_horizon') {
                  setLeads((prev) =>
                    prev.map((lead) => {
                      const result = calculateLeadScore(
                        {
                          position: lead.position,
                          company: lead.company,
                          interests: lead.interests,
                          requestedResources: lead.requestedResources,
                          answers: lead.answers,
                          interactionDurationSeconds: lead.interactionDurationSeconds,
                          resourceCatalog: activePage?.resources,
                        },
                        workspace.scoringRules
                      );
                      return { ...lead, score: result.score, scoreCategory: result.category, scoreBreakdown: result.breakdown };
                    })
                  );
                  await writeAuditLog('Smart Lead Scores Recalculated', `${leads.length} lead(s)`, 'Applied updated demo scoring weights');
                  addToast(`Recalculated smart scores for ${leads.length} lead(s)`, 'success');
                  return;
                }
                for (const l of leads) {
                  const res = calculateLeadScore(
                    {
                      position: l.position,
                      company: l.company,
                      interests: l.interests,
                      requestedResources: l.requestedResources,
                      answers: l.answers,
                      interactionDurationSeconds: l.interactionDurationSeconds,
                      resourceCatalog: activePage?.resources,
                    },
                    workspace.scoringRules
                  );
                  await updateDoc(doc(db, 'workspaces', workspace.id, 'leads', l.id), {
                    score: res.score,
                    scoreCategory: res.category,
                    scoreBreakdown: res.breakdown,
                    updatedAt: serverTimestamp(),
                  });
                }
                await writeAuditLog(
                  'Smart Lead Scores Recalculated',
                  `${leads.length} lead(s)`,
                  'Applied updated Smart Lead Scoring weights across workspace leads'
                );
                addToast(`Recalculated smart scores for ${leads.length} lead(s)`, 'success');
              }}
              googleCalendarConnected={googleCalendarConnected}
              googleCalendarEmail={googleCalendarEmail}
              onConnectGoogleCalendar={async () => {
                await handleConnectGoogleCalendar();
              }}
              onDisconnectGoogleCalendar={handleDisconnectGoogleCalendar}
              onToast={addToast}
            />
          )}
          </div>
        </main>
        </div>

        {/* Mobile Bottom Navigation Bar */}
        <nav className="workspace-mobile-nav md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 dark:bg-[var(--dark-surface)]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 items-center no-print">
          {[
            { id: 'overview', label: 'Overview', icon: LayoutDashboard },
            { id: 'leads', label: 'Leads', icon: Users },
            { id: 'campaigns', label: 'Campaigns', icon: QrCode },
            { id: 'reports', label: 'Reports', icon: BarChart3 },
          ].map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSection(item.id as AppSection);
                  setMobileMoreOpen(false);
                }}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center justify-center h-full min-h-[44px] ${
                  active ? 'text-[var(--brand)]' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium mt-1">{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileMoreOpen(true)}
            aria-label="More workspace pages"
            aria-expanded={mobileMoreOpen}
            className={`flex flex-col items-center justify-center h-full min-h-[44px] ${
              ['calendar', 'designer', 'automations', 'settings'].includes(section)
                ? 'text-[var(--brand)]'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <MoreHorizontal className="w-5 h-5" />
            <span className="text-[10px] font-medium mt-1">More</span>
          </button>
        </nav>

        {/* Mobile "More" Bottom Sheet */}
        {mobileMoreOpen && (
          <div className="md:hidden fixed inset-0 z-50 bg-slate-950/50 flex items-end">
            <div
              className="w-full bg-white dark:bg-[var(--dark-surface)] rounded-t-3xl p-6 space-y-3 border-t border-slate-200 dark:border-slate-800 touch-none"
              style={{
                transform: mobileMoreDrag ? `translateY(${mobileMoreDrag}px)` : undefined,
                transition: mobileMoreDrag ? 'none' : 'transform 260ms cubic-bezier(0.32, 0.72, 0, 1)',
              }}
              onPointerDown={(e) => {
                if (e.pointerType === 'mouse') return;
                mobileMoreDragStart.current = e.clientY;
                setMobileMoreDrag(0);
              }}
              onPointerMove={(e) => {
                if (mobileMoreDragStart.current === null) return;
                const delta = e.clientY - mobileMoreDragStart.current;
                setMobileMoreDrag(Math.max(0, delta));
              }}
              onPointerUp={(e) => {
                if (mobileMoreDragStart.current === null) return;
                const delta = e.clientY - mobileMoreDragStart.current;
                mobileMoreDragStart.current = null;
                setMobileMoreDrag(null);
                if (delta > 90) setMobileMoreOpen(false);
              }}
              onPointerCancel={() => {
                mobileMoreDragStart.current = null;
                setMobileMoreDrag(null);
              }}
            >
              <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-600 mx-auto mb-2 shrink-0" />
              <div className="flex items-center justify-between pb-2">
                <span className="font-display text-lg font-semibold">Workspace Tools</span>
                <button
                  type="button"
                  onClick={() => setMobileMoreOpen(false)}
                  aria-label="Close menu"
                  className="p-2"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              {[
                { id: 'calendar', label: 'Calendar', icon: Calendar },
                { id: 'designer', label: 'Visitor Page Designer', icon: Palette },
                { id: 'automations', label: 'Automations & WhatsApp', icon: Zap },
                { id: 'settings', label: 'Workspace Settings', icon: Settings },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSection(item.id as AppSection);
                      setMobileMoreOpen(false);
                    }}
                    className="w-full min-h-[48px] px-4 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center gap-3 text-sm font-medium"
                  >
                    <Icon className="w-4 h-4 text-[var(--brand)]" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => requestWorkspaceNavigation(() => { void signOut(auth); })}
                className="w-full min-h-[48px] px-4 rounded-xl border border-red-200 dark:border-red-900/40 text-red-600 flex items-center gap-3 text-sm font-medium"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        )}

        {/* Command Search Modal */}
        <Modal
          open={commandOpen}
          onClose={() => setCommandOpen(false)}
          title="Quick Command Search"
          subtitle="Jump to any lead, QR campaign, or workspace section."
        >
          <div className="space-y-3">
            <input
              type="text"
              data-dialog-initial-focus
              value={commandQuery}
              onChange={(e) => setCommandQuery(e.target.value)}
              placeholder="Search leads, companies, or sections..."
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[var(--dark-page)] text-sm"
            />
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {commandResults.map((res, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={res.action}
                  className="w-full py-2.5 px-2 text-left flex items-center justify-between text-sm hover:bg-slate-50 dark:hover:bg-slate-800 rounded"
                >
                  <span className="font-medium">{res.label}</span>
                  <span className="text-xs text-slate-500">{res.meta}</span>
                </button>
              ))}
            </div>
          </div>
        </Modal>

        {/* Manual / Offline Stand Capture Modal */}
        <CaptureLeadModal
          open={captureOpen}
          onClose={() => setCaptureOpen(false)}
          activeEvent={activeEvent}
          campaigns={campaigns}
          resources={activePage?.resources}
          scoringRules={workspace.scoringRules}
          isOfflineMode={isOfflineMode}
          onCapture={handleCaptureLead}
        />

        <ToastStack
          toasts={toasts}
          onDismiss={dismissToast}
        />
      </div>
    </ErrorBoundary>
  );
}
