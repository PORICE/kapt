export type AppSection =
  | 'overview'
  | 'leads'
  | 'calendar'
  | 'campaigns'
  | 'designer'
  | 'reports'
  | 'automations'
  | 'settings';

export type UserRole =
  | 'owner'
  | 'admin'
  | 'sales_manager'
  | 'sales_rep'
  | 'event_staff'
  | 'viewer';

export type PlanTier = 'free' | 'pro' | 'business' | 'enterprise';

export type LeadStage =
  | 'new'
  | 'assigned'
  | 'contacted'
  | 'qualified'
  | 'proposal_sent'
  | 'won'
  | 'lost'
  | 'disqualified';

export type ScoreCategory = 'hot' | 'warm' | 'cold' | 'unqualified';

export type DeliveryStatus =
  | 'queued'
  | 'sent'
  | 'delivered'
  | 'read'
  | 'failed'
  | 'retrying'
  | 'fallback_sent';

export interface ScoringRules {
  seniorityPoints: number;
  companyPoints: number;
  quotationInterestPoints: number;
  resourcePerItemPoints: number;
  qualifyingAnswerPoints: number;
  durationMaxPoints?: number;
  highIntentResourceBonus?: number;
  smartScoringEnabled?: boolean;
  hotThreshold: number;
  warmThreshold: number;
}

export interface Workspace {
  id: string;
  ownerId: string;
  name: string;
  industry: string;
  website: string;
  primaryContact: string;
  expectedEvents: string;
  teamSize: string;
  primaryChannel: 'whatsapp' | 'email' | 'both';
  plan: PlanTier;
  primaryColor: string;
  accentColor: string;
  whatsappConnected: boolean;
  whatsappNumber: string;
  whatsappTemplate?: string;
  emailSender: string;
  retentionDays: number;
  checklistCompleted: string[];
  scoringRules: ScoringRules;
  pipelineStages: string[];
  integrations: Record<
    string,
    {
      connected: boolean;
      lastSync?: string;
      accountEmail?: string;
      defaultDurationMinutes?: number;
      preferredProvider?: 'google' | 'gmail' | 'ask';
      includeBoothLocation?: boolean;
    }
  >;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WorkspaceMember {
  id: string;
  workspaceId: string;
  uid?: string;
  email: string;
  name: string;
  role: UserRole;
  status: 'active' | 'invited' | 'suspended';
  avatarUrl?: string;
  assignedEvents?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface EventItem {
  id: string;
  workspaceId: string;
  name: string;
  venue: string;
  country: string;
  timezone: string;
  startDate: string;
  endDate: string;
  boothNumber: string;
  description: string;
  status: 'live' | 'upcoming' | 'completed' | 'inactive';
  leadGoal: number;
  boothCost: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Campaign {
  id: string;
  workspaceId: string;
  eventId: string;
  pageId: string;
  slug: string;
  name: string;
  placement: string;
  offer: string;
  description: string;
  status: 'active' | 'paused' | 'expired';
  expiryDate?: string;
  qrColor: string;
  qrBgColor: string;
  errorLevel: 'L' | 'M' | 'Q' | 'H';
  showLabel: boolean;
  scans: number;
  uniqueScans: number;
  formStarts: number;
  leadsCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type FormFieldType =
  | 'short_text'
  | 'long_text'
  | 'email'
  | 'phone'
  | 'dropdown'
  | 'multiple_choice'
  | 'checkboxes'
  | 'yes_no'
  | 'number'
  | 'date'
  | 'company'
  | 'job_title'
  | 'country'
  | 'consent'
  | 'hidden_campaign';

export interface FormField {
  id: string;
  type: FormFieldType;
  label: string;
  placeholder?: string;
  description?: string;
  required: boolean;
  options?: string[];
  isQualifying?: boolean;
  conditionalOnFieldId?: string;
}

export interface ResourceLink {
  id: string;
  type:
    | 'catalogue'
    | 'profile'
    | 'price_list'
    | 'brochure'
    | 'video'
    | 'booking'
    | 'website'
    | 'product'
    | 'vcard'
    | 'social'
    | 'location'
    | 'custom';
  label: string;
  url: string;
  visible: boolean;
  clicks: number;
  availability: 'after_submit' | 'before_and_after';
}

export interface PageBranding {
  primaryColor: string;
  accentColor: string;
  pageBackground: string;
  cardBackground: string;
  textColor: string;
  headingFont: 'Fraunces' | 'Playfair Display' | 'Plus Jakarta Sans';
  bodyFont: 'Plus Jakarta Sans' | 'DM Sans' | 'Manrope';
  buttonStyle: 'rounded' | 'square' | 'soft';
  cardRadius: 'sm' | 'md' | 'lg';
  spacing: 'compact' | 'comfortable' | 'airy';
  logoInitials: string;
  logoUrl?: string;
  coverImage?: string;
}

export interface PageContent {
  companyName: string;
  eventName: string;
  boothNumber: string;
  offerLabel: string;
  headline: string;
  description: string;
  formHeading: string;
  buttonText: string;
  footerText: string;
  privacyNotice: string;
  thankYouMessage: string;
}

export interface PageSchedule {
  enabled: boolean;
  timezone: string;
  eventStartDate: string;
  eventEndDate: string;
  dailyStartTime: string;
  dailyEndTime: string;
  meetingHeadline: string;
  meetingDescription: string;
  meetingButtonText: string;
}

export interface VisitorPage {
  id: string;
  workspaceId: string;
  eventId: string;
  templateId: string;
  status: 'draft' | 'published';
  branding: PageBranding;
  content: PageContent;
  fields: FormField[];
  resources: ResourceLink[];
  socialLinks: {
    website?: string;
    linkedin?: string;
    instagram?: string;
    whatsapp?: string;
  };
  schedule?: PageSchedule;
  thankYou: {
    showReference: boolean;
    showMaskedDelivery: boolean;
    bookingUrl: string;
    contactPhone: string;
    contactEmail: string;
  };
  seo?: {
    title: string;
    description: string;
  };
  version: number;
  publishedAt?: string;
  publishedBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PublicPage {
  slug: string;
  workspaceId: string;
  eventId: string;
  campaignId: string;
  campaignName: string;
  eventName: string;
  boothNumber: string;
  companyName: string;
  templateId: string;
  status: 'active' | 'paused';
  branding: PageBranding;
  content: PageContent;
  fields: FormField[];
  resources: ResourceLink[];
  socialLinks?: Record<string, string>;
  schedule?: PageSchedule;
  thankYou: VisitorPage['thankYou'];
  updatedAt?: unknown;
}

export interface LeadNote {
  id: string;
  author: string;
  text: string;
  createdAt: string;
  pinned?: boolean;
  pinnedAt?: string;
}

export interface LeadTask {
  id: string;
  title: string;
  dueDate: string;
  done: boolean;
  assignee: string;
  assigneeId?: string;
}

export interface TimelineItem {
  id: string;
  label: string;
  detail: string;
  timestamp: string;
}

export type CalendarProvider = 'google' | 'gmail' | 'local';

export interface LeadMeeting {
  id: string;
  title: string;
  startIso: string;
  endIso: string;
  timezone: string;
  location: string;
  notes: string;
  attendeeEmail?: string;
  organizerName: string;
  organizerEmail?: string;
  provider: CalendarProvider;
  externalEventId?: string;
  externalEventUrl?: string;
  syncStatus: 'synced' | 'ics_exported' | 'local_only' | 'error';
  createdAt: string;
}

export interface Lead {
  id: string;
  workspaceId: string;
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
  answers?: Record<string, string>;
  consentGiven: boolean;
  consentVersion: string;
  score: number;
  scoreCategory: ScoreCategory;
  scoreBreakdown?: string[];
  interactionDurationSeconds?: number;
  stage: LeadStage;
  assignedTo: string;
  assignedName: string;
  deliveryStatus: DeliveryStatus;
  deliveryChannel: 'whatsapp' | 'email';
  deliveryError?: string;
  referenceCode: string;
  tags: string[];
  notes: LeadNote[];
  tasks: LeadTask[];
  meetings?: LeadMeeting[];
  timeline: TimelineItem[];
  isDuplicate?: boolean;
  anonymized?: boolean;
  idempotencyKey?: string;
  estimatedValue?: number;
  capturedOffline?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AutomationRule {
  id: string;
  workspaceId: string;
  name: string;
  trigger: string;
  condition: string;
  action: string;
  delayMinutes: number;
  workingHoursOnly: boolean;
  enabled: boolean;
  runsCount: number;
  lastRunAt?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AuditLog {
  id: string;
  workspaceId: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  target: string;
  details: string;
  createdAt?: unknown;
}

export interface TemplateDef {
  id: string;
  name: string;
  tier: PlanTier;
  tagline: string;
  primaryColor: string;
  accentColor: string;
  pageBackground: string;
  cardBackground: string;
  textColor: string;
}
