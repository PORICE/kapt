export const MAX_WHATSAPP_TEMPLATE_LENGTH = 1000;

export const DEFAULT_WHATSAPP_TEMPLATE =
  'Hello {{visitor_name}}, thank you for visiting {{company_name}} at {{event}} ({{booth}}). Here is your requested {{resource}}: {{resource_link}}. Reference: {{ref_code}}.';

export interface WhatsappVariableDef {
  tag: string;
  label: string;
  description: string;
  sampleValue: string;
}

export const WHATSAPP_VARIABLES: WhatsappVariableDef[] = [
  {
    tag: '{{visitor_name}}',
    label: 'Visitor Name',
    description: 'Full name entered on the QR scan form',
    sampleValue: 'Amara Okafor',
  },
  {
    tag: '{{company_name}}',
    label: 'Company',
    description: 'Your exhibitor workspace name',
    sampleValue: 'Horizon Industrial',
  },
  {
    tag: '{{event}}',
    label: 'Event Name',
    description: 'Active exhibition or summit name',
    sampleValue: 'Africa Build Expo 2026',
  },
  {
    tag: '{{booth}}',
    label: 'Booth',
    description: 'Hall and stand number',
    sampleValue: 'Hall A · B-14',
  },
  {
    tag: '{{stand_location}}',
    label: 'QR Placement',
    description: 'Physical QR banner or counter placement',
    sampleValue: 'Main Booth Entrance',
  },
  {
    tag: '{{resource}}',
    label: 'Requested Resource',
    description: 'Brochure, price guide, or spec sheet selected',
    sampleValue: '2026 Product Catalogue & Price Guide',
  },
  {
    tag: '{{resource_link}}',
    label: 'Resource Link',
    description: 'Direct tracked link to the booth resource pack',
    sampleValue: 'https://kapt.app/r/KAPT-4821',
  },
  {
    tag: '{{ref_code}}',
    label: 'Reference Code',
    description: 'Unique visitor capture code',
    sampleValue: 'KAPT-4821',
  },
  {
    tag: '{{booking_link}}',
    label: 'Meeting Link',
    description: 'Stand walkthrough or calendar booking link',
    sampleValue: 'https://cal.com/horizon-stand',
  },
];

export interface WhatsappTemplatePreset {
  id: string;
  name: string;
  category: string;
  summary: string;
  body: string;
}

export const WHATSAPP_TEMPLATE_PRESETS: WhatsappTemplatePreset[] = [
  {
    id: 'resource_pack',
    name: 'Resource Pack Delivery',
    category: 'Booth Scan',
    summary: 'Immediate brochure & spec-sheet handoff with reference code.',
    body: 'Hello {{visitor_name}}, thank you for visiting {{company_name}} at {{event}} ({{booth}}). Here is your requested {{resource}}: {{resource_link}}.\n\nReference: {{ref_code}}',
  },
  {
    id: 'scan_demo_booking',
    name: 'Resource + Demo Booking',
    category: 'Conversion',
    summary: 'Delivers the scanned pack and invites a scheduled booth or post-show demo.',
    body: 'Hi {{visitor_name}}, great connecting at {{stand_location}} ({{booth}}) during {{event}}!\n\nAccess your {{resource}} here: {{resource_link}}\nBook a 1-on-1 walkthrough: {{booking_link}}\n\nRef: {{ref_code}} · {{company_name}}',
  },
  {
    id: 'vip_quotation',
    name: 'VIP Quote Priority',
    category: 'High Intent',
    summary: 'Fast-track commercial pricing & dedicated specialist follow-up.',
    body: 'Hello {{visitor_name}}, thanks for scanning our {{stand_location}} code at {{event}}. Your {{resource}} is ready: {{resource_link}}.\n\nOur specialist team has prioritized your inquiry (Ref: {{ref_code}}). Reply here if you need custom pricing today.',
  },
  {
    id: 'concise_checkin',
    name: 'Concise Stand Check-in',
    category: 'Short',
    summary: 'Compact high-deliverability message ideal for busy exhibition floors.',
    body: 'Hi {{visitor_name}}, here is your {{resource}} from {{company_name}} at {{event}} ({{booth}}): {{resource_link}} (Ref: {{ref_code}}).',
  },
];

export interface WhatsappRenderContext {
  visitorName?: string;
  companyName?: string;
  eventName?: string;
  boothNumber?: string;
  standLocation?: string;
  resourceName?: string;
  resourceLink?: string;
  refCode?: string;
  bookingLink?: string;
}

export function renderWhatsappTemplate(
  template: string,
  context: WhatsappRenderContext = {}
): string {
  const safeTemplate = (template || '').trim();
  if (!safeTemplate) return '';

  const replacements: Record<string, string> = {
    '{{visitor_name}}': context.visitorName || 'Amara Okafor',
    '{{company_name}}': context.companyName || 'Horizon Industrial',
    '{{event}}': context.eventName || 'Africa Build Expo 2026',
    '{{booth}}': context.boothNumber || 'Hall A · B-14',
    '{{stand_location}}': context.standLocation || 'Main Booth Entrance',
    '{{resource}}': context.resourceName || '2026 Product Catalogue & Price Guide',
    '{{resource_link}}': context.resourceLink || 'https://kapt.app/r/KAPT-4821',
    '{{ref_code}}': context.refCode || 'KAPT-4821',
    '{{booking_link}}': context.bookingLink || 'https://cal.com/horizon-stand',
  };

  return safeTemplate.replace(/\{\{[a-zA-Z0-9_]+\}\}/g, (token) =>
    Object.prototype.hasOwnProperty.call(replacements, token) ? replacements[token] : token
  );
}

export function findUnknownWhatsappVariables(template: string): string[] {
  const known = new Set(WHATSAPP_VARIABLES.map((v) => v.tag));
  const matches = template.match(/\{\{[^{}]+\}\}/g) || [];
  const unknown: string[] = [];
  for (const token of matches) {
    if (!known.has(token) && !unknown.includes(token)) {
      unknown.push(token);
    }
  }
  return unknown;
}

export function insertTemplateToken(
  currentText: string,
  token: string,
  selectionStart?: number | null,
  selectionEnd?: number | null
): { nextText: string; nextCursor: number } {
  const start =
    typeof selectionStart === 'number' && selectionStart >= 0 && selectionStart <= currentText.length
      ? selectionStart
      : currentText.length;
  const end =
    typeof selectionEnd === 'number' && selectionEnd >= start && selectionEnd <= currentText.length
      ? selectionEnd
      : start;

  const before = currentText.slice(0, start);
  const after = currentText.slice(end);
  const needsLeadingSpace = before.length > 0 && !/[\s(\n]$/.test(before);
  const needsTrailingSpace = after.length > 0 && !/^[\s.,!?;:)\n]/.test(after);
  const inserted = `${needsLeadingSpace ? ' ' : ''}${token}${needsTrailingSpace ? ' ' : ''}`;
  const combined = `${before}${inserted}${after}`.slice(0, MAX_WHATSAPP_TEMPLATE_LENGTH);
  const nextCursor = Math.min(combined.length, before.length + inserted.length);
  return { nextText: combined, nextCursor };
}
