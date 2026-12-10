import test from 'node:test';
import assert from 'node:assert/strict';
import {
  autoDetectColumnMapping,
  buildImportedLeadsPreview,
  buildSampleImportCsv,
  parseCsvText,
} from './csvImport';
import type { Campaign, EventItem, Lead } from '../types/expolead';

const sampleEvents: EventItem[] = [
  {
    id: 'evt_expo_1',
    workspaceId: 'ws_1',
    name: 'East Africa Industrial Expo 2026',
    venue: 'KICC Nairobi',
    country: 'Kenya',
    timezone: 'Africa/Nairobi',
    startDate: '2026-10-12',
    endDate: '2026-10-14',
    boothNumber: 'Hall A · Stand 12',
    description: '',
    status: 'live',
    leadGoal: 150,
    boothCost: 4800,
  },
];

const sampleCampaigns: Campaign[] = [
  {
    id: 'camp_1',
    workspaceId: 'ws_1',
    eventId: 'evt_expo_1',
    pageId: 'page_1',
    slug: 'expo-1',
    name: 'Main Reception Stand',
    placement: 'Main Reception Desk',
    offer: 'Catalogue',
    description: '',
    status: 'active',
    qrColor: '#0f172a',
    qrBgColor: '#ffffff',
    errorLevel: 'M',
    showLabel: true,
    scans: 10,
    uniqueScans: 8,
    formStarts: 5,
    leadsCount: 3,
  },
];

const existingLeads: Lead[] = [
  {
    id: 'lead_existing',
    workspaceId: 'ws_1',
    eventId: 'evt_expo_1',
    campaignId: 'camp_1',
    campaignName: 'Main Reception Stand',
    fullName: 'Grace Wanjiku',
    company: 'BuildCore',
    position: 'CEO',
    email: 'grace@buildcore.co.ke',
    phone: '712000111',
    countryCode: '+254',
    interests: ['Request a quotation'],
    requestedResources: [],
    consentGiven: true,
    consentVersion: 'v2.1',
    score: 80,
    scoreCategory: 'hot',
    stage: 'qualified',
    assignedTo: '',
    assignedName: '',
    deliveryStatus: 'delivered',
    deliveryChannel: 'whatsapp',
    referenceCode: 'KAPT-1001',
    tags: [],
    notes: [],
    tasks: [],
    timeline: [],
  },
];

test('parseCsvText handles quoted commas, escaped quotes, BOM, and embedded newlines', () => {
  const raw =
    '\uFEFF"Exhibition Name","Full Name","Email","Notes"\r\n' +
    '"Industrial Expo 2026","Jane ""JJ"" Doe","jane@acme.com","Line 1\nLine 2, with comma"\r\n';
  const parsed = parseCsvText(raw);

  assert.equal(parsed.delimiter, ',');
  assert.deepEqual(parsed.headers, ['Exhibition Name', 'Full Name', 'Email', 'Notes']);
  assert.equal(parsed.rows.length, 1);
  assert.equal(parsed.rows[0][1], 'Jane "JJ" Doe');
  assert.equal(parsed.rows[0][3], 'Line 1\nLine 2, with comma');
});

test('autoDetectColumnMapping maps exhibition name, split names, and contact columns accurately', () => {
  const headers = [
    'Trade Show',
    'First Name',
    'Last Name',
    'Work Email',
    'WhatsApp Number',
    'Organization',
    'Job Title',
  ];
  const mapping = autoDetectColumnMapping(headers);
  assert.equal(mapping[0], 'exhibitionName');
  assert.equal(mapping[1], 'firstName');
  assert.equal(mapping[2], 'lastName');
  assert.equal(mapping[3], 'email');
  assert.equal(mapping[4], 'phone');
  assert.equal(mapping[5], 'company');
  assert.equal(mapping[6], 'position');
});

test('buildImportedLeadsPreview resolves existing and new exhibitions, detects duplicates, and computes smart score', () => {
  const parsed = parseCsvText(buildSampleImportCsv());
  const mapping = autoDetectColumnMapping(parsed.headers);

  // Add a duplicate row matching grace@buildcore.co.ke
  const rowsWithDuplicate = [
    ...parsed.rows,
    [
      'East Africa Industrial Expo 2026',
      'Grace Wanjiku',
      'grace@buildcore.co.ke',
      '+254 712 000 111',
      'BuildCore',
      'CEO',
      'Request a quotation',
      'vip',
      'qualified',
      '30000',
      'Main Reception Desk',
      'Duplicate check',
    ],
  ];

  const result = buildImportedLeadsPreview({
    rows: rowsWithDuplicate,
    mapping,
    workspaceId: 'ws_1',
    events: sampleEvents,
    campaigns: sampleCampaigns,
    existingLeads,
    fallbackEventId: 'evt_expo_1',
    createMissingEvents: true,
    skipDuplicates: true,
  });

  assert.equal(result.readyCount, 2);
  assert.equal(result.duplicateCount, 1);
  assert.equal(result.errorCount, 0);
  assert.equal(result.newEventsToCreate.length, 1);
  assert.equal(result.newEventsToCreate[0].name, 'Nairobi Manufacturing Summit 2026');

  const firstLead = result.leadsToImport[0];
  assert.equal(firstLead.eventId, 'evt_expo_1');
  assert.equal(firstLead.campaignId, 'camp_1');
  assert.equal(firstLead.countryCode, '+254');
  assert.equal(firstLead.phone, '712 889 410');
  assert.equal(firstLead.stage, 'qualified');
  assert.ok(firstLead.score >= 60);
  assert.ok(firstLead.tags.includes('CSV Import'));

  const secondLead = result.leadsToImport[1];
  assert.equal(secondLead.eventId, result.newEventsToCreate[0].id);
});
