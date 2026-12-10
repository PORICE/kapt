import type { FormField, PageBranding, ResourceLink, TemplateDef } from '../types/expolead';

export const ASSET_IMAGES = {
  heroBooth: '/src/assets/images/hero_exhibition_booth_1796749520369.jpg',
  horizonCover: '/src/assets/images/template_horizon_cover_1796749521151.jpg',
  avatarLead1: '/src/assets/images/avatar_sales_lead_1_1796749521500.jpg',
  avatarLead2: '/src/assets/images/avatar_sales_lead_2_1796749521438.jpg',
};

export const DEFAULT_VISITOR_TEMPLATE: TemplateDef = {
  id: 'signal',
  name: 'Standard',
  tier: 'free',
  tagline: 'Unified high-contrast visitor page customized with your logo and accent colors.',
  primaryColor: '#0B1324',
  accentColor: '#2563EB',
  pageBackground: '#F8FAFC',
  cardBackground: '#FFFFFF',
  textColor: '#111827',
};

export const DEFAULT_TEMPLATE_ID = DEFAULT_VISITOR_TEMPLATE.id;

export const VISITOR_TEMPLATES: TemplateDef[] = [DEFAULT_VISITOR_TEMPLATE];

export const ACCENT_COLOR_PRESETS: {
  id: string;
  name: string;
  primaryColor: string;
  accentColor: string;
}[] = [
  { id: 'cobalt', name: 'Cobalt', primaryColor: '#0B1324', accentColor: '#2563EB' },
  { id: 'indigo', name: 'Indigo', primaryColor: '#1E2430', accentColor: '#4F46E5' },
  { id: 'emerald', name: 'Emerald', primaryColor: '#0F2A24', accentColor: '#059669' },
  { id: 'crimson', name: 'Crimson', primaryColor: '#271419', accentColor: '#DC2626' },
  { id: 'amber', name: 'Amber', primaryColor: '#261A0C', accentColor: '#D97706' },
  { id: 'graphite', name: 'Graphite', primaryColor: '#191A1E', accentColor: '#191A1E' },
];

function isValidHex(color: string | undefined): color is string {
  return typeof color === 'string' && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(color.trim());
}

export function getContrastInkColor(hexColor: string | undefined): '#FFFFFF' | '#0F172A' {
  if (!isValidHex(hexColor)) return '#FFFFFF';
  const raw = hexColor.trim().slice(1);
  const full = raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw;
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const toLinear = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const luminance = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  return luminance > 0.48 ? '#0F172A' : '#FFFFFF';
}

/**
 * Enforces the single unified visitor page design while preserving only
 * the user's logo and accent color customizations.
 */
export function normalizePageBranding(branding: Partial<PageBranding> | undefined): PageBranding {
  const primaryColor = isValidHex(branding?.primaryColor)
    ? branding!.primaryColor
    : DEFAULT_VISITOR_TEMPLATE.primaryColor;
  const accentColor = isValidHex(branding?.accentColor)
    ? branding!.accentColor
    : DEFAULT_VISITOR_TEMPLATE.accentColor;
  const logoInitials = (branding?.logoInitials || '').trim().slice(0, 3).toUpperCase();
  const logoUrl = typeof branding?.logoUrl === 'string' && branding.logoUrl.trim() ? branding.logoUrl.trim() : undefined;

  return {
    primaryColor,
    accentColor,
    pageBackground: DEFAULT_VISITOR_TEMPLATE.pageBackground,
    cardBackground: DEFAULT_VISITOR_TEMPLATE.cardBackground,
    textColor: DEFAULT_VISITOR_TEMPLATE.textColor,
    headingFont: 'Fraunces',
    bodyFont: 'Plus Jakarta Sans',
    buttonStyle: 'rounded',
    cardRadius: 'lg',
    spacing: 'comfortable',
    logoInitials,
    ...(logoUrl ? { logoUrl } : {}),
  };
}

export const DEFAULT_FORM_FIELDS: FormField[] = [
  {
    id: 'fld_name',
    type: 'short_text',
    label: 'Full Name',
    placeholder: 'e.g. Amara Okafor',
    required: true,
  },
  {
    id: 'fld_phone',
    type: 'phone',
    label: 'WhatsApp Number',
    placeholder: '712 345 678',
    description: 'We send your requested documents directly via WhatsApp.',
    required: true,
  },
  {
    id: 'fld_email',
    type: 'email',
    label: 'Work Email',
    placeholder: 'name@company.com',
    required: false,
  },
  {
    id: 'fld_company',
    type: 'company',
    label: 'Company / Organization',
    placeholder: 'e.g. Rift Valley Logistics',
    required: true,
  },
  {
    id: 'fld_title',
    type: 'job_title',
    label: 'Job Title',
    placeholder: 'e.g. Operations Director',
    required: false,
  },
  {
    id: 'fld_interest',
    type: 'multiple_choice',
    label: 'What brings you to our stand?',
    required: true,
    isQualifying: true,
    options: [
      'Request a quotation',
      'Book a product demo',
      'Distribution partnership',
      'Technical specifications',
    ],
  },
  {
    id: 'fld_consent',
    type: 'consent',
    label: 'I consent to receive the requested materials and event follow-up via WhatsApp or email.',
    required: true,
  },
];

export const DEFAULT_RESOURCES: ResourceLink[] = [
  {
    id: 'res_catalogue',
    type: 'catalogue',
    label: '2026 Product Catalogue (PDF)',
    url: '#resource-catalogue',
    visible: true,
    clicks: 142,
    availability: 'after_submit',
  },
  {
    id: 'res_pricelist',
    type: 'price_list',
    label: 'Commercial Price List & MOQ Guide',
    url: '#resource-pricelist',
    visible: true,
    clicks: 98,
    availability: 'after_submit',
  },
  {
    id: 'res_profile',
    type: 'profile',
    label: 'Company Profile & Case Studies',
    url: '#resource-profile',
    visible: true,
    clicks: 64,
    availability: 'before_and_after',
  },
  {
    id: 'res_booking',
    type: 'booking',
    label: 'Schedule a 15-Min Stand Meeting',
    url: '#resource-booking',
    visible: true,
    clicks: 37,
    availability: 'after_submit',
  },
];

export const CAMPAIGN_PLACEMENTS = [
  'Booth entrance',
  'Reception desk',
  'Product display',
  'Staff badge',
  'Brochure',
  'Business card',
  'Presentation screen',
  'Event banner',
  'Social media',
  'Email signature',
  'Printed advertisement',
];
