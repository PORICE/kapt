import { doc, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from './firebase';
import { ASSET_IMAGES, DEFAULT_FORM_FIELDS, DEFAULT_RESOURCES } from './templates';
import { calculateLeadScore, DEFAULT_SCORING_RULES } from './scoring';

const PROVISIONING_WRITE_TIMEOUT_MS = 5000;

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(message)), timeoutMs);
    promise.then(
      (value) => {
        window.clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        window.clearTimeout(timer);
        reject(error);
      }
    );
  });
}

export interface OnboardingInput {
  companyName: string;
  industry: string;
  primaryContact: string;
  website: string;
  expectedEvents: string;
  teamSize: string;
  primaryChannel: 'whatsapp' | 'email' | 'both';
  primaryColor: string;
  accentColor: string;
  firstEventName: string;
  firstEventVenue: string;
  firstEventBooth: string;
  firstEventStartDate: string;
  firstEventEndDate: string;
}

export async function provisionWorkspaceWithSampleData(
  user: { uid: string; email: string; displayName: string; photoURL?: string | null },
  input: OnboardingInput
): Promise<string> {
  const workspaceId = `ws_${user.uid.slice(0, 10)}_${Date.now().toString(36)}`;
  const event1Id = 'evt_build_expo_2026';
  const event2Id = 'evt_fintech_summit_2026';
  const pageId = 'page_main_stand';
  const camp1Id = 'camp_booth_entrance';
  const camp2Id = 'camp_product_display';
  const camp3Id = 'camp_staff_badge';
  const slug1 = `kapt-${workspaceId.slice(-6)}-entrance`;
  const slug2 = `kapt-${workspaceId.slice(-6)}-display`;
  const slug3 = `kapt-${workspaceId.slice(-6)}-badge`;

  const safeCompanyName = input.companyName.trim().slice(0, 120) || 'Horizon Industrial Ltd';
  const safeIndustry = (input.industry || 'Industrial & Manufacturing').slice(0, 80);
  const safeWebsite = (input.website || 'https://horizonindustrial.co').slice(0, 200);
  const safePrimaryContact = (input.primaryContact || user.displayName).slice(0, 120);
  const safeExpectedEvents = (input.expectedEvents || '4-8 events / year').slice(0, 40);
  const safeTeamSize = (input.teamSize || '5-15 people').slice(0, 40);
  const safePrimaryChannel = input.primaryChannel || 'both';
  const safePrimaryColor = input.primaryColor || '#0B1324';
  const safeAccentColor = input.accentColor || '#2563EB';

  const safeEventName = (input.firstEventName.trim() || 'Africa Build & PropTech Expo 2026').slice(0, 140);
  const safeEventVenue = (input.firstEventVenue.trim() || 'KICC Exhibition Centre, Nairobi').slice(0, 140);
  const safeEventBooth = (input.firstEventBooth.trim() || 'Hall A · Booth B-14').slice(0, 40);
  const todayStr = new Date().toLocaleDateString('en-CA');
  const safeEventStartDate = (input.firstEventStartDate || todayStr).slice(0, 30);
  const safeEventEndDate = (input.firstEventEndDate || safeEventStartDate).slice(0, 30);

  // 1. Create the workspace root and point the existing user profile to it.
  // Firestore writes can remain pending indefinitely while its client is offline, so keep
  // onboarding bounded and let the local workspace open while sync catches up.
  try {
    await withTimeout(
      Promise.all([
        setDoc(doc(db, 'workspaces', workspaceId), {
        id: workspaceId,
        ownerId: user.uid,
        name: safeCompanyName,
        industry: safeIndustry,
        website: safeWebsite,
        primaryContact: safePrimaryContact,
        expectedEvents: safeExpectedEvents,
        teamSize: safeTeamSize,
        primaryChannel: safePrimaryChannel,
        plan: 'pro',
        primaryColor: safePrimaryColor,
        accentColor: safeAccentColor,
        whatsappConnected: true,
        whatsappNumber: '+254 711 840 220',
        whatsappTemplate: 'Hello {{visitor_name}}, thank you for visiting {{company_name}} at {{event}} ({{booth}}). Here is your requested {{resource}}. Reference: {{ref_code}}.',
        emailSender: `events@${safeCompanyName.toLowerCase().replace(/[^a-z0-9]/g, '') || 'company'}.com`.slice(0, 120),
        retentionDays: 365,
        checklistCompleted: ['complete_profile', 'create_event', 'customize_page', 'connect_whatsapp', 'submit_test_lead'],
        scoringRules: DEFAULT_SCORING_RULES,
        pipelineStages: ['new', 'assigned', 'contacted', 'qualified', 'proposal_sent', 'won', 'lost', 'disqualified'],
        integrations: {
          whatsapp: { connected: true, lastSync: '2 mins ago' },
          hubspot: { connected: true, lastSync: '14 mins ago' },
          google_sheets: { connected: true, lastSync: 'Live sync' },
          slack: { connected: false },
          salesforce: { connected: false },
        },
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        }),
        updateDoc(doc(db, 'users', user.uid), {
          defaultWorkspaceId: workspaceId,
          updatedAt: serverTimestamp(),
        }),
      ]),
      PROVISIONING_WRITE_TIMEOUT_MS,
      'Workspace sync is taking longer than expected.'
    );
  } catch (err) {
    console.warn('Workspace sync will continue in the background:', err);
  }

  // 2. Run sample data seeding non-blocking in background so UI never freezes
  void (async () => {
    try {
      const safeName = (user.displayName || 'Workspace Owner').trim().slice(0, 120) || 'Workspace Owner';
      const safeEmail = (user.email || 'owner@kapt.app').trim().slice(0, 200) || 'owner@kapt.app';
      const safeAvatarUrl = user.photoURL && user.photoURL.length <= 300 ? user.photoURL : '';

      await setDoc(doc(db, 'workspaces', workspaceId, 'members', user.uid), {
        id: user.uid,
        workspaceId,
        uid: user.uid,
        email: safeEmail,
        name: safeName,
        role: 'owner',
        status: 'active',
        avatarUrl: safeAvatarUrl,
        assignedEvents: [event1Id, event2Id],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch(() => {});

      await setDoc(doc(db, 'workspaces', workspaceId, 'events', event1Id), {
        id: event1Id,
        workspaceId,
        name: safeEventName,
        venue: safeEventVenue,
        country: 'Kenya',
        timezone: 'Africa/Nairobi',
        startDate: safeEventStartDate,
        endDate: safeEventEndDate,
        boothNumber: safeEventBooth,
        description: 'Flagship regional exhibition showcasing modular hardware, commercial pricing, and turnkey partner solutions.',
        status: 'live',
        leadGoal: 120,
        boothCost: 4800,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch(() => {});

      await setDoc(doc(db, 'workspaces', workspaceId, 'pages', pageId), {
        id: pageId,
        workspaceId,
        eventId: event1Id,
        templateId: 'signal',
        status: 'published',
        branding: {
          primaryColor: safePrimaryColor,
          accentColor: safeAccentColor,
          pageBackground: '#F8FAFC',
          cardBackground: '#FFFFFF',
          textColor: '#111827',
          headingFont: 'Fraunces',
          bodyFont: 'Plus Jakarta Sans',
          buttonStyle: 'rounded',
          cardRadius: 'md',
          spacing: 'comfortable',
          logoInitials: safeCompanyName.slice(0, 2).toUpperCase(),
        },
        content: {
          companyName: safeCompanyName,
          eventName: safeEventName,
          boothNumber: safeEventBooth,
          offerLabel: 'Instant Expo Pass & Catalogue',
          headline: 'Next-Generation Industrial Hardware & Turnkey Solutions',
          description: 'Scan to receive verified spec sheets, commercial price lists, and book a priority partner walkthrough.',
          formHeading: 'Get Instant Exhibition Pack',
          buttonText: 'Request Materials',
          footerText: `© 2026 ${safeCompanyName}. Secure GDPR & KDPA Compliant Lead Capture.`,
          privacyNotice: 'Your contact details are used solely to deliver your requested materials and coordinate exhibition follow-up.',
          thankYouMessage: 'Your Exhibition Pack is Ready',
        },
        fields: DEFAULT_FORM_FIELDS,
        resources: DEFAULT_RESOURCES,
        socialLinks: { website: safeWebsite },
        schedule: {
          enabled: true,
          timezone: 'Africa/Nairobi',
          eventStartDate: safeEventStartDate,
          eventEndDate: safeEventEndDate,
          dailyStartTime: '09:00',
          dailyEndTime: '17:00',
          meetingHeadline: `Meet ${safeCompanyName} at ${safeEventName}`,
          meetingDescription: `Reserve a convenient time before the exhibition. We will confirm your meeting at ${safeEventBooth}.`,
          meetingButtonText: 'Choose a meeting time',
        },
        thankYou: {
          showReference: true,
          showMaskedDelivery: true,
          bookingUrl: 'https://cal.com',
          contactPhone: '+254 711 840 220',
          contactEmail: `events@${safeCompanyName.toLowerCase().replace(/[^a-z0-9]/g, '') || 'company'}.com`,
        },
        version: 1,
        publishedAt: new Date().toISOString(),
        publishedBy: safeName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    } catch (bgErr) {
      console.warn('Background seed completion notice:', bgErr);
    }
  })();

  return workspaceId;
}
