import test from 'node:test';
import assert from 'node:assert/strict';
import type { Campaign, EventItem, Lead } from '../types/expolead';
import { buildLeadReportSummary, generateLeadsPdfDocument } from './pdfLeadReport';

const EVENTS: EventItem[] = [
  {
    id: 'evt_1',
    workspaceId: 'ws_1',
    name: 'Africa Build Expo',
    venue: 'KICC Nairobi',
    country: 'Kenya',
    timezone: 'Africa/Nairobi',
    startDate: '2026-08-08',
    endDate: '2026-08-11',
    boothNumber: 'Hall A · B-14',
    description: '',
    status: 'live',
    leadGoal: 120,
    boothCost: 5000,
  },
  {
    id: 'evt_2',
    workspaceId: 'ws_1',
    name: 'Manufacturing Summit',
    venue: 'Sarit Expo',
    country: 'Kenya',
    timezone: 'Africa/Nairobi',
    startDate: '2026-10-14',
    endDate: '2026-10-16',
    boothNumber: 'Pavilion 2 · M-08',
    description: '',
    status: 'upcoming',
    leadGoal: 100,
    boothCost: 4000,
  },
];

const CAMPAIGNS: Campaign[] = [
  {
    id: 'camp_1',
    workspaceId: 'ws_1',
    eventId: 'evt_1',
    pageId: 'page_1',
    slug: 'entrance',
    name: 'Main Entrance Banner',
    placement: 'Main Entrance',
    offer: 'Catalogue',
    description: '',
    status: 'active',
    qrColor: '#191A1E',
    qrBgColor: '#FFFFFF',
    errorLevel: 'M',
    showLabel: true,
    scans: 100,
    uniqueScans: 80,
    formStarts: 50,
    leadsCount: 2,
  },
];

const LEADS: Lead[] = [
  {
    id: 'lead_1',
    workspaceId: 'ws_1',
    eventId: 'evt_1',
    campaignId: 'camp_1',
    campaignName: 'Main Entrance Banner',
    fullName: 'Amina Mwangi',
    company: 'BuildCore Ltd',
    position: 'Procurement Director',
    email: 'amina@buildcore.example',
    phone: '712000111',
    countryCode: '+254',
    interests: ['Solar Microgrids', 'Bulk Pricing'],
    requestedResources: ['Spec Sheet'],
    consentGiven: true,
    consentVersion: 'v2.1',
    score: 88,
    scoreCategory: 'hot',
    stage: 'qualified',
    assignedTo: '',
    assignedName: '',
    deliveryStatus: 'delivered',
    deliveryChannel: 'whatsapp',
    referenceCode: 'KP-1001',
    tags: ['priority', 'enterprise'],
    notes: [],
    tasks: [],
    timeline: [],
    estimatedValue: 30000,
  },
  {
    id: 'lead_2',
    workspaceId: 'ws_1',
    eventId: 'evt_2',
    campaignId: 'camp_missing',
    campaignName: 'Hall B Desk',
    fullName: 'David Ochieng',
    company: 'Metro Engineering',
    position: 'Operations Lead',
    email: 'david@metro.example',
    phone: '712000222',
    countryCode: '+254',
    interests: ['Solar Microgrids'],
    requestedResources: ['Brochure'],
    consentGiven: true,
    consentVersion: 'v2.1',
    score: 60,
    scoreCategory: 'warm',
    stage: 'won',
    assignedTo: '',
    assignedName: '',
    deliveryStatus: 'sent',
    deliveryChannel: 'email',
    referenceCode: 'KP-1002',
    tags: ['follow-up'],
    notes: [],
    tasks: [],
    timeline: [],
    estimatedValue: 18000,
  },
];

test('buildLeadReportSummary aggregates KPIs, stages, tiers, interests, and events', () => {
  const summary = buildLeadReportSummary({
    leads: LEADS,
    events: EVENTS,
    campaigns: CAMPAIGNS,
    eventFilter: 'all',
  });

  assert.equal(summary.totalLeads, 2);
  assert.equal(summary.hotCount, 1);
  assert.equal(summary.warmCount, 1);
  assert.equal(summary.averageScore, 74);
  assert.equal(summary.qualifiedCount, 2);
  assert.equal(summary.wonCount, 1);
  assert.equal(summary.qualificationRate, 100);
  assert.equal(summary.pipelineValue, 48000);
  assert.equal(summary.wonValue, 18000);
  assert.equal(summary.interestSeries[0].label, 'Solar Microgrids');
  assert.equal(summary.interestSeries[0].count, 2);
  assert.equal(summary.eventSeries.length, 2);
});

test('generateLeadsPdfDocument produces a valid multi-page PDF with charts and directory', () => {
  const doc = generateLeadsPdfDocument({
    leads: LEADS,
    events: EVENTS,
    campaigns: CAMPAIGNS,
    eventFilter: 'all',
  });

  assert.ok(doc.getNumberOfPages() >= 2);
  const bytes = new Uint8Array(doc.output('arraybuffer'));
  const header = new TextDecoder().decode(bytes.slice(0, 5));
  assert.equal(header, '%PDF-');
});
