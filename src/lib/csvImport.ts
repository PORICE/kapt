import type {
  Campaign,
  EventItem,
  Lead,
  LeadStage,
  ScoringRules,
} from '../types/expolead';
import { dedupeTags, normalizeTagLabel } from './leadSegmentation';
import { calculateLeadScore, DEFAULT_SCORING_RULES } from './scoring';

export type CsvTargetField =
  | 'ignore'
  | 'exhibitionName'
  | 'fullName'
  | 'firstName'
  | 'lastName'
  | 'email'
  | 'phone'
  | 'countryCode'
  | 'company'
  | 'position'
  | 'stage'
  | 'interests'
  | 'tags'
  | 'estimatedValue'
  | 'campaignName'
  | 'notes';

export interface CsvFieldOption {
  value: CsvTargetField;
  label: string;
  group: 'exhibition' | 'contact' | 'profile' | 'pipeline';
}

export const CSV_TARGET_FIELD_OPTIONS: CsvFieldOption[] = [
  { value: 'ignore', label: 'Skip column', group: 'profile' },
  { value: 'exhibitionName', label: 'Exhibition Name', group: 'exhibition' },
  { value: 'fullName', label: 'Full Name', group: 'contact' },
  { value: 'firstName', label: 'First Name', group: 'contact' },
  { value: 'lastName', label: 'Last Name', group: 'contact' },
  { value: 'email', label: 'Email Address', group: 'contact' },
  { value: 'phone', label: 'Phone / WhatsApp', group: 'contact' },
  { value: 'countryCode', label: 'Country Dial Code', group: 'contact' },
  { value: 'company', label: 'Company', group: 'profile' },
  { value: 'position', label: 'Job Title / Position', group: 'profile' },
  { value: 'stage', label: 'Pipeline Stage', group: 'pipeline' },
  { value: 'interests', label: 'Product Interests', group: 'pipeline' },
  { value: 'tags', label: 'Tags', group: 'pipeline' },
  { value: 'estimatedValue', label: 'Estimated Deal Value', group: 'pipeline' },
  { value: 'campaignName', label: 'Stand Location / Campaign', group: 'exhibition' },
  { value: 'notes', label: 'Notes', group: 'profile' },
];

export interface ParsedCsvData {
  headers: string[];
  rows: string[][];
  delimiter: ',' | ';' | '\t';
}

const VALID_STAGES: LeadStage[] = [
  'new',
  'assigned',
  'contacted',
  'qualified',
  'proposal_sent',
  'won',
  'lost',
  'disqualified',
];

function detectDelimiter(sample: string): ',' | ';' | '\t' {
  const firstLine = sample.split(/\r\n|\n|\r/, 1)[0] || '';
  let inQuotes = false;
  let commas = 0;
  let semicolons = 0;
  let tabs = 0;
  for (let i = 0; i < firstLine.length; i += 1) {
    const ch = firstLine[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes) {
      if (ch === ',') commas += 1;
      else if (ch === ';') semicolons += 1;
      else if (ch === '\t') tabs += 1;
    }
  }
  if (commas >= semicolons && commas >= tabs && commas > 0) return ',';
  if (semicolons >= tabs && semicolons > 0) return ';';
  if (tabs > 0) return '\t';
  return ',';
}

/**
 * RFC-4180 compliant CSV parser supporting UTF-8 BOM, quoted fields,
 * escaped quotes (""), embedded newlines, and comma/semicolon/tab delimiters.
 */
export function parseCsvText(rawText: string): ParsedCsvData {
  const text = rawText.replace(/^\uFEFF/, '');
  const delimiter = detectDelimiter(text);
  const parsedRows: string[][] = [];

  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"') {
        if (next === '"') {
          currentField += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(currentField.trim());
      currentField = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && next === '\n') {
        i += 1;
      }
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        parsedRows.push(currentRow);
      }
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((cell) => cell.length > 0)) {
      parsedRows.push(currentRow);
    }
  }

  if (parsedRows.length === 0) {
    return { headers: [], rows: [], delimiter };
  }

  const rawHeaders = parsedRows[0];
  const maxWidth = Math.max(
    rawHeaders.length,
    ...parsedRows.slice(1).map((r) => r.length)
  );

  const seenHeaders = new Map<string, number>();
  const headers: string[] = [];
  for (let col = 0; col < maxWidth; col += 1) {
    const base = (rawHeaders[col] || `Column ${col + 1}`).trim() || `Column ${col + 1}`;
    const count = seenHeaders.get(base.toLowerCase()) || 0;
    seenHeaders.set(base.toLowerCase(), count + 1);
    headers.push(count > 0 ? `${base} (${count + 1})` : base);
  }

  const rows = parsedRows.slice(1).map((row) => {
    const padded = [...row];
    while (padded.length < headers.length) padded.push('');
    return padded.slice(0, headers.length);
  });

  return { headers, rows, delimiter };
}

function normalizeHeaderToken(header: string): string {
  return header
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const HEADER_MATCHERS: { field: CsvTargetField; exact: string[]; includes: string[] }[] = [
  {
    field: 'exhibitionName',
    exact: [
      'exhibition',
      'exhibition name',
      'event',
      'event name',
      'expo',
      'expo name',
      'trade show',
      'tradeshow',
      'show',
      'fair',
      'conference',
    ],
    includes: ['exhibition', 'trade show', 'event name'],
  },
  {
    field: 'fullName',
    exact: ['full name', 'fullname', 'name', 'contact name', 'visitor', 'visitor name', 'lead name'],
    includes: ['full name', 'contact name', 'visitor name'],
  },
  {
    field: 'firstName',
    exact: ['first name', 'firstname', 'given name', 'fname'],
    includes: ['first name'],
  },
  {
    field: 'lastName',
    exact: ['last name', 'lastname', 'surname', 'family name', 'lname'],
    includes: ['last name', 'surname'],
  },
  {
    field: 'email',
    exact: ['email', 'e mail', 'email address', 'work email', 'contact email'],
    includes: ['email'],
  },
  {
    field: 'countryCode',
    exact: ['country code', 'dial code', 'phone code', 'area code'],
    includes: ['country code', 'dial code'],
  },
  {
    field: 'phone',
    exact: ['phone', 'phone number', 'mobile', 'whatsapp', 'whatsapp number', 'telephone', 'tel', 'cell'],
    includes: ['phone', 'whatsapp', 'mobile'],
  },
  {
    field: 'company',
    exact: ['company', 'company name', 'organization', 'organisation', 'account', 'business', 'employer'],
    includes: ['company', 'organization', 'organisation'],
  },
  {
    field: 'position',
    exact: ['position', 'job title', 'title', 'role', 'designation', 'job role'],
    includes: ['job title', 'position', 'designation'],
  },
  {
    field: 'stage',
    exact: ['stage', 'pipeline stage', 'lead stage', 'status'],
    includes: ['stage'],
  },
  {
    field: 'interests',
    exact: ['interest', 'interests', 'product interest', 'product interests', 'topics'],
    includes: ['interest'],
  },
  {
    field: 'tags',
    exact: ['tag', 'tags', 'labels', 'segment', 'segments'],
    includes: ['tag'],
  },
  {
    field: 'estimatedValue',
    exact: ['value', 'deal value', 'estimated value', 'pipeline value', 'amount', 'budget'],
    includes: ['estimated value', 'deal value'],
  },
  {
    field: 'campaignName',
    exact: ['campaign', 'campaign name', 'stand', 'stand location', 'booth', 'source', 'placement'],
    includes: ['campaign', 'stand location', 'booth'],
  },
  {
    field: 'notes',
    exact: ['note', 'notes', 'comment', 'comments', 'remarks', 'description'],
    includes: ['notes', 'comment'],
  },
];

/**
 * Automatically maps CSV column indices to Kapt target fields without assigning
 * the same single-value target field twice.
 */
export function autoDetectColumnMapping(headers: string[]): Record<number, CsvTargetField> {
  const mapping: Record<number, CsvTargetField> = {};
  const usedTargets = new Set<CsvTargetField>();

  headers.forEach((header, idx) => {
    const token = normalizeHeaderToken(header);
    let matched: CsvTargetField = 'ignore';

    for (const rule of HEADER_MATCHERS) {
      if (rule.exact.includes(token)) {
        matched = rule.field;
        break;
      }
    }

    if (matched === 'ignore') {
      for (const rule of HEADER_MATCHERS) {
        if (rule.includes.some((fragment) => token.includes(fragment))) {
          matched = rule.field;
          break;
        }
      }
    }

    if (matched !== 'ignore' && !usedTargets.has(matched)) {
      mapping[idx] = matched;
      usedTargets.add(matched);
    } else {
      mapping[idx] = 'ignore';
    }
  });

  return mapping;
}

export function normalizePhoneAndCode(
  rawPhone: string,
  rawCountryCode: string
): { phone: string; countryCode: string } {
  const cleanCode = rawCountryCode.trim().slice(0, 10);
  const trimmedPhone = rawPhone.trim();

  if (!trimmedPhone) {
    return { phone: '', countryCode: cleanCode };
  }

  if (!cleanCode && /^\+\d{1,4}[\s-]/.test(trimmedPhone)) {
    const match = trimmedPhone.match(/^(\+\d{1,4})[\s-]+(.+)$/);
    if (match) {
      return {
        countryCode: match[1].slice(0, 10),
        phone: match[2].trim().slice(0, 40),
      };
    }
  }

  return {
    phone: trimmedPhone.slice(0, 40),
    countryCode: cleanCode,
  };
}

export function parseLeadStage(raw: string): LeadStage {
  const token = raw.toLowerCase().replace(/[\s-]+/g, '_').trim();
  if (!token) return 'new';
  if (VALID_STAGES.includes(token as LeadStage)) return token as LeadStage;
  if (token === 'closed_won' || token === 'closed') return 'won';
  if (token === 'closed_lost') return 'lost';
  if (token === 'proposal') return 'proposal_sent';
  if (token === 'unqualified') return 'disqualified';
  return 'new';
}

export function parseListField(raw: string, maxItems = 10): string[] {
  if (!raw.trim()) return [];
  const items = raw
    .split(/[;|,]+/)
    .map((item) => item.trim())
    .filter(Boolean);
  return Array.from(new Set(items)).slice(0, maxItems);
}

export function parseCurrencyNumber(raw: string): number | undefined {
  if (!raw.trim()) return undefined;
  const cleaned = raw.replace(/[^0-9.-]/g, '');
  if (!cleaned) return undefined;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0) return undefined;
  return Math.round(num);
}

function normalizePhoneDigits(countryCode: string, phone: string): string {
  const digits = `${countryCode}${phone}`.replace(/\D/g, '');
  return digits.length >= 7 ? digits.slice(-9) : '';
}

export interface ImportedRowPreview {
  rowIndex: number;
  status: 'ready' | 'duplicate' | 'error';
  errorReason?: string;
  duplicateReason?: string;
  exhibitionName: string;
  willCreateExhibition: boolean;
  lead?: Lead;
}

export interface CsvImportPreviewResult {
  rows: ImportedRowPreview[];
  leadsToImport: Lead[];
  newEventsToCreate: EventItem[];
  readyCount: number;
  duplicateCount: number;
  errorCount: number;
}

export interface BuildImportPreviewInput {
  rows: string[][];
  mapping: Record<number, CsvTargetField>;
  workspaceId: string;
  events: EventItem[];
  campaigns: Campaign[];
  existingLeads: Lead[];
  scoringRules?: ScoringRules;
  fallbackEventId: string;
  createMissingEvents: boolean;
  skipDuplicates: boolean;
}

export function buildImportedLeadsPreview({
  rows,
  mapping,
  workspaceId,
  events,
  campaigns,
  existingLeads,
  scoringRules = DEFAULT_SCORING_RULES,
  fallbackEventId,
  createMissingEvents,
  skipDuplicates,
}: BuildImportPreviewInput): CsvImportPreviewResult {
  const fieldIndices: Partial<Record<CsvTargetField, number[]>> = {};
  Object.entries(mapping).forEach(([colIdxStr, target]) => {
    if (target === 'ignore') return;
    const colIdx = Number(colIdxStr);
    fieldIndices[target] = [...(fieldIndices[target] || []), colIdx];
  });

  const getVal = (row: string[], target: CsvTargetField): string => {
    const cols = fieldIndices[target];
    if (!cols || cols.length === 0) return '';
    return cols
      .map((idx) => (row[idx] || '').trim())
      .filter(Boolean)
      .join(' ')
      .trim();
  };

  const eventByLowerName = new Map<string, EventItem>();
  events.forEach((evt) => {
    eventByLowerName.set(evt.name.trim().toLowerCase(), evt);
  });
  const fallbackEvent =
    events.find((e) => e.id === fallbackEventId) || events[0] || null;

  const createdEventsByLowerName = new Map<string, EventItem>();
  const existingEmailSet = new Set(
    existingLeads
      .map((l) => l.email.trim().toLowerCase())
      .filter((email) => email.length > 0)
  );
  const existingPhoneSet = new Set(
    existingLeads
      .map((l) => normalizePhoneDigits(l.countryCode, l.phone))
      .filter((digits) => digits.length > 0)
  );

  const batchEmails = new Set<string>();
  const batchPhones = new Set<string>();

  const previewRows: ImportedRowPreview[] = [];
  const leadsToImport: Lead[] = [];
  const batchPrefix = Date.now().toString(36);
  const todayIso = new Date().toISOString().slice(0, 10);

  rows.forEach((row, idx) => {
    const rawFullName = getVal(row, 'fullName');
    const firstName = getVal(row, 'firstName');
    const lastName = getVal(row, 'lastName');
    const combinedName = rawFullName || [firstName, lastName].filter(Boolean).join(' ').trim();
    const fullName = combinedName.slice(0, 120);

    const email = getVal(row, 'email').slice(0, 200);
    const { phone, countryCode } = normalizePhoneAndCode(
      getVal(row, 'phone'),
      getVal(row, 'countryCode')
    );
    const company = getVal(row, 'company').slice(0, 120);
    const position = getVal(row, 'position').slice(0, 100);
    const rawExhibition = getVal(row, 'exhibitionName').slice(0, 140);
    const stage = parseLeadStage(getVal(row, 'stage'));
    const interests = parseListField(getVal(row, 'interests'), 10);
    const rawTags = parseListField(getVal(row, 'tags'), 10)
      .map(normalizeTagLabel)
      .filter(Boolean);
    const campaignRaw = getVal(row, 'campaignName').slice(0, 120);
    const notesRaw = getVal(row, 'notes').slice(0, 500);
    const estimatedValParsed = parseCurrencyNumber(getVal(row, 'estimatedValue'));

    if (!fullName) {
      previewRows.push({
        rowIndex: idx + 1,
        status: 'error',
        errorReason: 'Missing visitor name',
        exhibitionName: rawExhibition || fallbackEvent?.name || 'Unassigned',
        willCreateExhibition: false,
      });
      return;
    }

    if (!email && !phone) {
      previewRows.push({
        rowIndex: idx + 1,
        status: 'error',
        errorReason: 'Missing email and phone number',
        exhibitionName: rawExhibition || fallbackEvent?.name || 'Unassigned',
        willCreateExhibition: false,
      });
      return;
    }

    // Resolve exhibition (existing match -> auto-create if enabled -> fallback)
    let resolvedEvent: EventItem | null = null;
    let willCreateExhibition = false;

    if (rawExhibition) {
      const key = rawExhibition.toLowerCase();
      resolvedEvent =
        eventByLowerName.get(key) ||
        events.find((e) => e.name.toLowerCase().includes(key)) ||
        createdEventsByLowerName.get(key) ||
        null;

      if (!resolvedEvent && createMissingEvents) {
        const evtId = `evt_imp_${batchPrefix}_${createdEventsByLowerName.size + 1}`;
        const newEvent: EventItem = {
          id: evtId,
          workspaceId,
          name: rawExhibition,
          venue: 'Imported Exhibition',
          country: '',
          timezone: 'UTC',
          startDate: todayIso,
          endDate: todayIso,
          boothNumber: campaignRaw ? campaignRaw.slice(0, 40) : '',
          description: 'Created automatically during CSV lead import',
          status: 'live',
          leadGoal: 100,
          boothCost: 0,
        };
        createdEventsByLowerName.set(key, newEvent);
        resolvedEvent = newEvent;
        willCreateExhibition = true;
      } else if (resolvedEvent && createdEventsByLowerName.has(key)) {
        willCreateExhibition = true;
      }
    }

    if (!resolvedEvent) {
      resolvedEvent = fallbackEvent;
    }

    if (!resolvedEvent) {
      previewRows.push({
        rowIndex: idx + 1,
        status: 'error',
        errorReason: rawExhibition
          ? `Exhibition "${rawExhibition}" not found`
          : 'No exhibition mapped or selected',
        exhibitionName: rawExhibition || 'Unassigned',
        willCreateExhibition: false,
      });
      return;
    }

    // Duplicate detection (by normalized email or trailing phone digits)
    const emailKey = email.trim().toLowerCase();
    const phoneKey = normalizePhoneDigits(countryCode, phone);
    let duplicateReason: string | undefined;
    if (emailKey && (existingEmailSet.has(emailKey) || batchEmails.has(emailKey))) {
      duplicateReason = 'Matching email already exists';
    } else if (phoneKey && (existingPhoneSet.has(phoneKey) || batchPhones.has(phoneKey))) {
      duplicateReason = 'Matching phone already exists';
    }

    if (emailKey) batchEmails.add(emailKey);
    if (phoneKey) batchPhones.add(phoneKey);

    if (duplicateReason && skipDuplicates) {
      previewRows.push({
        rowIndex: idx + 1,
        status: 'duplicate',
        duplicateReason,
        exhibitionName: resolvedEvent.name,
        willCreateExhibition,
      });
      return;
    }

    const matchedCampaign =
      (campaignRaw &&
        campaigns.find(
          (c) =>
            c.eventId === resolvedEvent!.id &&
            (c.name.toLowerCase() === campaignRaw.toLowerCase() ||
              c.placement.toLowerCase() === campaignRaw.toLowerCase())
        )) ||
      campaigns.find((c) => c.eventId === resolvedEvent!.id) ||
      null;

    const scoreResult = calculateLeadScore(
      {
        position,
        company,
        interests,
        answers: notesRaw ? { notes: notesRaw } : undefined,
      },
      scoringRules
    );

    const tags = dedupeTags([
      ...(scoreResult.category === 'hot' ? ['Hot Lead'] : []),
      'CSV Import',
      ...rawTags,
    ]).slice(0, 10);

    const leadId = `lead_imp_${batchPrefix}_${idx + 1}`;
    const referenceCode = `IMP-${String(1000 + ((idx * 37 + Math.floor(Math.random() * 900)) % 9000))}`;
    const deliveryChannel: 'whatsapp' | 'email' = phone ? 'whatsapp' : 'email';

    const lead: Lead = {
      id: leadId,
      workspaceId,
      eventId: resolvedEvent.id,
      campaignId: matchedCampaign?.id || 'camp_csv_import',
      campaignName: (campaignRaw || matchedCampaign?.name || 'CSV Import').slice(0, 120),
      fullName,
      company,
      position,
      email,
      phone,
      countryCode,
      interests,
      requestedResources: [],
      consentGiven: true,
      consentVersion: 'csv-import',
      score: scoreResult.score,
      scoreCategory: scoreResult.category,
      scoreBreakdown: scoreResult.breakdown.slice(0, 20),
      stage,
      assignedTo: '',
      assignedName: '',
      deliveryStatus: 'delivered',
      deliveryChannel,
      referenceCode,
      tags,
      notes: notesRaw
        ? [
            {
              id: `n_imp_${idx + 1}`,
              author: 'CSV Import',
              text: notesRaw,
              createdAt: todayIso,
            },
          ]
        : [],
      tasks: [],
      timeline: [
        {
          id: `tl_imp_${idx + 1}`,
          label: 'Imported from CSV',
          detail: `Exhibition: ${resolvedEvent.name}`,
          timestamp: todayIso,
        },
      ],
      isDuplicate: Boolean(duplicateReason),
      estimatedValue:
        estimatedValParsed !== undefined
          ? estimatedValParsed
          : scoreResult.category === 'hot'
          ? 24000
          : 8500,
    };

    leadsToImport.push(lead);
    previewRows.push({
      rowIndex: idx + 1,
      status: duplicateReason ? 'duplicate' : 'ready',
      duplicateReason,
      exhibitionName: resolvedEvent.name,
      willCreateExhibition,
      lead,
    });
  });

  return {
    rows: previewRows,
    leadsToImport,
    newEventsToCreate: Array.from(createdEventsByLowerName.values()),
    readyCount: previewRows.filter((r) => r.status === 'ready').length,
    duplicateCount: previewRows.filter((r) => r.status === 'duplicate').length,
    errorCount: previewRows.filter((r) => r.status === 'error').length,
  };
}

export function buildSampleImportCsv(): string {
  const rows = [
    [
      'Exhibition Name',
      'Full Name',
      'Email',
      'Phone',
      'Company',
      'Job Title',
      'Product Interests',
      'Tags',
      'Stage',
      'Estimated Value',
      'Stand Location',
      'Notes',
    ],
    [
      'East Africa Industrial Expo 2026',
      'Amina Ochieng',
      'amina@savannahlogistics.co.ke',
      '+254 712 889 410',
      'Savannah Logistics Group',
      'Procurement Director',
      'Request a quotation; Book a product demo',
      'priority; decision-maker',
      'qualified',
      '28000',
      'Main Reception Desk',
      'Requested Q1 bulk quotation and warehouse demo',
    ],
    [
      'Nairobi Manufacturing Summit 2026',
      'David Kamau',
      'dkamau@apexpackaging.ke',
      '+254 722 441 903',
      'Apex Packaging Ltd',
      'Operations Manager',
      'Technical specifications',
      'follow-up',
      'contacted',
      '14500',
      'Hall B Counter',
      'Interested in packaging line automation specs',
    ],
  ];

  return rows
    .map((row) =>
      row
        .map((cell) => (/[",\n\r]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell))
        .join(',')
    )
    .join('\r\n');
}
