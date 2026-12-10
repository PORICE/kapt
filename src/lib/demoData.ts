import type {
  AuditLog,
  AutomationRule,
  Campaign,
  EventItem,
  Lead,
  VisitorPage,
  Workspace,
  WorkspaceMember,
} from '../types/expolead';
import { DEFAULT_SCORING_RULES } from './scoring';
import { DEFAULT_FORM_FIELDS, DEFAULT_RESOURCES } from './templates';
import { localTaskDate } from './followUpTasks';

export interface DemoDataset {
  workspace: Workspace;
  events: EventItem[];
  campaigns: Campaign[];
  pages: VisitorPage[];
  leads: Lead[];
  members: WorkspaceMember[];
  automations: AutomationRule[];
  auditLogs: AuditLog[];
}

const WORKSPACE_ID = 'ws_demo_horizon';

export function createDemoDataset(owner: {
  uid: string;
  email?: string | null;
  displayName?: string | null;
}): DemoDataset {
  const ownerName = owner.displayName || 'Bennie Wambua';
  const ownerEmail = owner.email || 'owner@horizonindustrial.co';

  const workspace: Workspace = {
    id: WORKSPACE_ID,
    ownerId: owner.uid,
    name: 'Horizon Industrial Solutions',
    industry: 'Industrial & Manufacturing',
    website: 'https://horizonindustrial.example',
    primaryContact: ownerName,
    expectedEvents: '9-20 events / year',
    teamSize: '5-15 people',
    primaryChannel: 'both',
    plan: 'business',
    primaryColor: '#0B1324',
    accentColor: '#2563EB',
    whatsappConnected: true,
    whatsappNumber: '+254 711 840 220',
    emailSender: 'events@horizonindustrial.example',
    retentionDays: 365,
    checklistCompleted: [
      'complete_profile',
      'create_event',
      'customize_page',
      'connect_whatsapp',
      'invite_team',
      'download_qr',
      'submit_test_lead',
    ],
    scoringRules: DEFAULT_SCORING_RULES,
    pipelineStages: ['new', 'assigned', 'contacted', 'qualified', 'proposal_sent', 'won', 'lost', 'disqualified'],
    integrations: {
      whatsapp: { connected: true, lastSync: '2 minutes ago' },
      hubspot: { connected: true, lastSync: '18 minutes ago' },
      google_sheets: { connected: true, lastSync: 'Live sync' },
      google_calendar: { connected: false },
      slack: { connected: false },
    },
  };

  const events: EventItem[] = [
    {
      id: 'evt_east_africa_build',
      workspaceId: WORKSPACE_ID,
      name: 'East Africa Build Expo 2027',
      venue: 'KICC, Nairobi',
      country: 'Kenya',
      timezone: 'Africa/Nairobi',
      startDate: '2027-08-08',
      endDate: '2027-08-11',
      boothNumber: 'Hall A · B-14',
      description: 'Regional construction, infrastructure, and industrial technology exhibition.',
      status: 'live',
      leadGoal: 180,
      boothCost: 14800,
    },
    {
      id: 'evt_manufacturing_summit',
      workspaceId: WORKSPACE_ID,
      name: 'Africa Manufacturing Summit 2027',
      venue: 'Sarit Expo Centre, Nairobi',
      country: 'Kenya',
      timezone: 'Africa/Nairobi',
      startDate: '2027-10-14',
      endDate: '2027-10-16',
      boothNumber: 'Pavilion 2 · M-08',
      description: 'Manufacturing automation, procurement, and supply-chain innovation summit.',
      status: 'upcoming',
      leadGoal: 140,
      boothCost: 11200,
    },
    {
      id: 'evt_energy_forum',
      workspaceId: WORKSPACE_ID,
      name: 'Kenya Energy & Infrastructure Forum',
      venue: 'Radisson Blu, Upper Hill',
      country: 'Kenya',
      timezone: 'Africa/Nairobi',
      startDate: '2026-10-03',
      endDate: '2026-10-05',
      boothNumber: 'Stand C-21',
      description: 'Completed energy infrastructure buyer and partner forum.',
      status: 'completed',
      leadGoal: 100,
      boothCost: 8700,
    },
  ];

  const campaignSeed = [
    ['camp_build_entrance', events[0].id, 'Main Entrance QR', 'Entrance banner', 486, 362, 118, 'active'],
    ['camp_build_demo', events[0].id, 'Product Demo Counter', 'Demo counter', 318, 247, 96, 'active'],
    ['camp_build_badges', events[0].id, 'Sales Team Badges', 'Staff badges', 204, 176, 61, 'active'],
    ['camp_mfg_invite', events[1].id, 'Pre-event Partner Invite', 'Email invitation', 142, 121, 39, 'active'],
    ['camp_energy_stage', events[2].id, 'Speaker Stage QR', 'Conference stage', 278, 229, 73, 'expired'],
    ['camp_energy_booth', events[2].id, 'Booth Product Wall', 'Product display', 351, 284, 88, 'expired'],
  ] as const;

  const campaigns: Campaign[] = campaignSeed.map(([id, eventId, name, placement, scans, uniqueScans, leadsCount, status]) => ({
    id,
    workspaceId: WORKSPACE_ID,
    eventId,
    pageId: `page_${eventId}`,
    slug: `horizon-${id.replace('camp_', '')}`,
    name,
    placement,
    offer: 'Industrial catalogue, price guide, and consultation booking',
    description: `Track visitors from the ${placement.toLowerCase()}.`,
    status,
    expiryDate: eventId === events[1].id ? '2027-10-17' : undefined,
    qrColor: '#0B1324',
    qrBgColor: '#FFFFFF',
    errorLevel: 'M',
    showLabel: true,
    scans,
    uniqueScans,
    formStarts: Math.round(uniqueScans * 0.56),
    leadsCount,
  }));

  const pages: VisitorPage[] = events.map((event, index) => ({
    id: `page_${event.id}`,
    workspaceId: WORKSPACE_ID,
    eventId: event.id,
    templateId: 'signal',
    status: index === 1 ? 'draft' : 'published',
    branding: {
      primaryColor: '#0B1324',
      accentColor: index === 1 ? '#4F46E5' : '#2563EB',
      pageBackground: '#F8FAFC',
      cardBackground: '#FFFFFF',
      textColor: '#111827',
      headingFont: 'Fraunces',
      bodyFont: 'Plus Jakarta Sans',
      buttonStyle: 'rounded',
      cardRadius: 'lg',
      spacing: 'comfortable',
      logoInitials: 'HI',
    },
    content: {
      companyName: workspace.name,
      eventName: event.name,
      boothNumber: event.boothNumber,
      offerLabel: 'Instant Industrial Resource Pack',
      headline: 'Build faster with proven industrial systems',
      description: 'Get verified specifications, commercial pricing, and a tailored consultation with our engineering team.',
      formHeading: 'Choose your resources',
      buttonText: 'Send my resource pack',
      footerText: `© 2027 ${workspace.name}`,
      privacyNotice: 'Your details are used to deliver requested resources and coordinate relevant follow-up.',
      thankYouMessage: 'Your industrial resource pack is ready',
    },
    fields: DEFAULT_FORM_FIELDS,
    resources: DEFAULT_RESOURCES,
    socialLinks: { website: workspace.website, linkedin: 'https://linkedin.com/company/horizon-industrial' },
    schedule: {
      enabled: true,
      timezone: event.timezone,
      eventStartDate: event.startDate,
      eventEndDate: event.endDate,
      dailyStartTime: index === 1 ? '08:30' : '09:00',
      dailyEndTime: index === 1 ? '18:00' : '17:00',
      meetingHeadline: `Meet ${workspace.name} at ${event.name}`,
      meetingDescription: `Reserve a focused meeting with our team before the event. We will confirm your time and meet you at ${event.boothNumber}.`,
      meetingButtonText: 'Choose a meeting time',
    },
    thankYou: {
      showReference: true,
      showMaskedDelivery: true,
      bookingUrl: 'https://cal.com/horizon-industrial/demo',
      contactPhone: workspace.whatsappNumber,
      contactEmail: workspace.emailSender,
    },
    version: index + 2,
    publishedAt: index === 1 ? undefined : '2026-12-01T09:00:00.000Z',
    publishedBy: ownerName,
  }));

  const members: WorkspaceMember[] = [
    { id: owner.uid, workspaceId: WORKSPACE_ID, uid: owner.uid, email: ownerEmail, name: ownerName, role: 'owner', status: 'active', assignedEvents: events.map((event) => event.id) },
    { id: 'mem_amara', workspaceId: WORKSPACE_ID, email: 'amara@horizonindustrial.example', name: 'Amara Okafor', role: 'sales_manager', status: 'active', assignedEvents: [events[0].id, events[1].id] },
    { id: 'mem_david', workspaceId: WORKSPACE_ID, email: 'david@horizonindustrial.example', name: 'David Mwangi', role: 'sales_rep', status: 'active', assignedEvents: [events[0].id] },
    { id: 'mem_njeri', workspaceId: WORKSPACE_ID, email: 'njeri@horizonindustrial.example', name: 'Njeri Kamau', role: 'event_staff', status: 'active', assignedEvents: [events[0].id] },
    { id: 'mem_invited', workspaceId: WORKSPACE_ID, email: 'sam@horizonindustrial.example', name: 'Samuel Otieno', role: 'sales_rep', status: 'invited', assignedEvents: [events[1].id] },
  ];

  const people = [
    ['Amina Yusuf', 'Mara Construction', 'Procurement Director'], ['Brian Ochieng', 'BuildCore Africa', 'Operations Manager'],
    ['Chipo Moyo', 'Apex Engineering', 'Managing Director'], ['Daniel Kimani', 'Rift Logistics', 'Head of Projects'],
    ['Esther Wanjiku', 'Nova Properties', 'Development Manager'], ['Farai Dube', 'Metro Fabricators', 'Plant Manager'],
    ['Grace Achieng', 'Lakeview Developers', 'Commercial Director'], ['Hassan Ali', 'Coastal Infrastructure', 'Procurement Lead'],
    ['Irene Njeri', 'Vertex Systems', 'Project Engineer'], ['James Kiplagat', 'Summit Contractors', 'CEO'],
    ['Kendi Mwikali', 'UrbanSpan', 'Architect'], ['Lerato Nkosi', 'Southern Works', 'Partnerships Director'],
    ['Moses Maina', 'Prime Equipment', 'Sales Manager'], ['Nadia Abdi', 'Nexus Holdings', 'COO'],
    ['Owen Banda', 'Copperbelt Industries', 'Technical Director'], ['Priya Shah', 'KenBuild Group', 'Finance Director'],
    ['Quincy Mensah', 'Accra Modular', 'Founder'], ['Ruth Chebet', 'GreenGrid Energy', 'Programme Manager'],
    ['Samuel Karanja', 'Eastline Rail', 'Senior Engineer'], ['Tariro Ncube', 'Harare Industrial', 'Procurement Manager'],
    ['Uche Okoro', 'Lagos BuildTech', 'Product Lead'], ['Victoria Atieno', 'BluePeak Estates', 'Investment Manager'],
    ['William Mutua', 'CoreMach Kenya', 'Maintenance Lead'], ['Zuri Hassan', 'PanAfrica Supply', 'Managing Partner'],
  ];
  const stages: Lead['stage'][] = ['new', 'assigned', 'contacted', 'qualified', 'proposal_sent', 'won', 'lost', 'disqualified'];
  const scores = [92, 84, 78, 72, 68, 63, 58, 54, 49, 44, 39, 34, 88, 81, 76, 70, 65, 57, 51, 46, 41, 36, 29, 18];
  const today = new Date();
  const demoFollowUps = [
    { leadIndex: 0, title: 'Send the requested quote', dueDate: localTaskDate(today, -2) },
    { leadIndex: 3, title: 'Confirm the technical requirements', dueDate: localTaskDate(today) },
    { leadIndex: 6, title: 'Check in about the next project', dueDate: localTaskDate(today, 3) },
  ];

  const leads: Lead[] = people.map(([fullName, company, position], index) => {
    const event = events[index % events.length];
    const matchingCampaigns = campaigns.filter((campaign) => campaign.eventId === event.id);
    const campaign = matchingCampaigns[index % matchingCampaigns.length];
    const score = scores[index];
    const assignee = index % 5 === 0 ? null : members[1 + (index % 3)];
    const stage = stages[index % stages.length];
    const deliveryStatus: Lead['deliveryStatus'] = index % 9 === 0 ? 'failed' : index % 4 === 0 ? 'read' : index % 3 === 0 ? 'delivered' : 'sent';
    return {
      id: `lead_demo_${String(index + 1).padStart(2, '0')}`,
      workspaceId: WORKSPACE_ID,
      eventId: event.id,
      campaignId: campaign.id,
      campaignName: campaign.name,
      fullName,
      company,
      position,
      email: `${fullName.toLowerCase().replace(/\s+/g, '.')}@example.com`,
      phone: `7${String(12000000 + index * 1379).slice(0, 8)}`,
      countryCode: '+254',
      interests: index % 3 === 0 ? ['Request a quotation', 'Technical specifications'] : index % 3 === 1 ? ['Book a product demo'] : ['Distribution partnership'],
      requestedResources: index % 2 === 0 ? ['2027 Product Catalogue (PDF)', 'Commercial Price Guide'] : ['Technical Specification Sheets'],
      answers: { timeline: index % 2 === 0 ? 'Within 3 months' : 'Researching', budget: index % 4 === 0 ? '$50k+' : '$10k-$50k' },
      consentGiven: true,
      consentVersion: 'v2.1-GDPR-KDPA',
      score,
      scoreCategory: score >= 75 ? 'hot' : score >= 45 ? 'warm' : score >= 25 ? 'cold' : 'unqualified',
      scoreBreakdown: ['Verified company', position.includes('Director') || position.includes('Manager') ? 'Decision-maker title' : 'Relevant role', 'Resource intent'],
      interactionDurationSeconds: 28 + index * 13,
      stage,
      assignedTo: assignee?.id || '',
      assignedName: assignee?.name || '',
      deliveryStatus,
      deliveryChannel: index % 4 === 0 ? 'email' : 'whatsapp',
      deliveryError: deliveryStatus === 'failed' ? 'WhatsApp number unavailable; email fallback required.' : undefined,
      referenceCode: `KPT-${202700 + index}`,
      tags: score >= 75 ? ['priority', 'decision-maker'] : index % 2 === 0 ? ['technical'] : ['follow-up'],
      notes: index % 4 === 0 ? [{ id: `note_${index}`, author: ownerName, text: 'Requested commercial follow-up after the exhibition.', createdAt: 'Today, 10:30' }] : [],
      tasks: [
        ...(stage === 'new' || stage === 'assigned' ? [{ id: `task_${index}`, title: 'Complete first follow-up', dueDate: '2027-08-12', done: false, assignee: assignee?.name || 'Sales Team' }] : []),
        ...demoFollowUps.filter(({ leadIndex }) => leadIndex === index).map(({ title, dueDate }) => ({
          id: `task_demo_followup_${index}`,
          title,
          dueDate,
          done: false,
          assignee: ownerName,
          assigneeId: owner.uid,
        })),
      ],
      meetings: index % 7 === 0 ? [{ id: `meeting_${index}`, title: `${company} follow-up`, startIso: '2027-08-13T10:00:00+03:00', endIso: '2027-08-13T10:30:00+03:00', timezone: 'Africa/Nairobi', location: 'Google Meet', notes: 'Review requirements and next steps.', attendeeEmail: `${fullName.toLowerCase().replace(/\s+/g, '.')}@example.com`, organizerName: ownerName, organizerEmail: ownerEmail, provider: 'google', syncStatus: 'local_only', createdAt: '2027-08-10T09:00:00.000Z' }] : [],
      timeline: [{ id: `tl_${index}`, label: 'Lead Captured', detail: `Captured from ${campaign.name}`, timestamp: `${index + 2} hours ago` }],
      estimatedValue: score >= 75 ? 85000 + index * 2500 : score >= 45 ? 32000 + index * 1200 : 8000 + index * 400,
      capturedOffline: index % 11 === 0,
      createdAt: new Date(Date.UTC(2027, 7, 10, 8, index)).toISOString(),
      updatedAt: new Date(Date.UTC(2027, 7, 10, 9, index)).toISOString(),
    };
  });

  const automations: AutomationRule[] = [
    { id: 'auto_hot_lead', workspaceId: WORKSPACE_ID, name: 'Alert sales manager for hot leads', trigger: 'Lead captured', condition: 'Score is 75 or higher', action: 'Send Slack and email alert', delayMinutes: 0, workingHoursOnly: false, enabled: true, runsCount: 42, lastRunAt: '12 minutes ago' },
    { id: 'auto_resource_followup', workspaceId: WORKSPACE_ID, name: 'Resource delivery follow-up', trigger: 'Resource delivered', condition: 'Lead has not replied', action: 'Send WhatsApp follow-up', delayMinutes: 1440, workingHoursOnly: true, enabled: true, runsCount: 31, lastRunAt: '1 hour ago' },
    { id: 'auto_failed_delivery', workspaceId: WORKSPACE_ID, name: 'Email fallback for failed WhatsApp', trigger: 'WhatsApp delivery failed', condition: 'Work email is available', action: 'Send resource pack by email', delayMinutes: 5, workingHoursOnly: false, enabled: true, runsCount: 7, lastRunAt: 'Yesterday' },
    { id: 'auto_cold_nurture', workspaceId: WORKSPACE_ID, name: 'Cold lead nurture sequence', trigger: 'Lead score updated', condition: 'Score below 45', action: 'Add to monthly education sequence', delayMinutes: 4320, workingHoursOnly: true, enabled: false, runsCount: 18, lastRunAt: 'Paused' },
  ];

  const auditLogs: AuditLog[] = Array.from({ length: 10 }, (_, index) => ({
    id: `audit_demo_${index + 1}`,
    workspaceId: WORKSPACE_ID,
    actorUid: owner.uid,
    actorEmail: ownerEmail,
    action: ['Campaign Published', 'Lead Assigned', 'CSV Exported', 'Page Updated', 'Role Updated'][index % 5],
    target: index % 2 === 0 ? campaigns[index % campaigns.length].name : leads[index % leads.length].fullName,
    details: `Demo audit entry ${index + 1} for testing compliance history.`,
    createdAt: new Date(Date.UTC(2027, 7, 10 - index, 9, 0)).toISOString(),
  }));

  return { workspace, events, campaigns, pages, leads, members, automations, auditLogs };
}
