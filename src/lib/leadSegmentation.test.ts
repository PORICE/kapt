import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Campaign, EventItem, Lead } from '../types/expolead';
import {
  MAX_LEAD_TAGS,
  applyBatchTagMutation,
  buildSegmentationOptions,
  getLeadStandLocations,
  matchesSegmentationFilters,
  summarizeSelectionTags,
} from './leadSegmentation';

const events: EventItem[] = [
  {
    id: 'evt_1',
    workspaceId: 'ws_1',
    name: 'Build Expo',
    venue: 'KICC',
    country: 'Kenya',
    timezone: 'Africa/Nairobi',
    startDate: '2027-08-08',
    endDate: '2027-08-11',
    boothNumber: 'Hall A · B-14',
    description: '',
    status: 'live',
    leadGoal: 100,
    boothCost: 5000,
  },
];

const campaigns: Campaign[] = [
  {
    id: 'camp_1',
    workspaceId: 'ws_1',
    eventId: 'evt_1',
    pageId: 'page_1',
    slug: 'demo-counter',
    name: 'Demo Counter QR',
    placement: 'Demo counter',
    offer: '',
    description: '',
    status: 'active',
    qrColor: '#000',
    qrBgColor: '#fff',
    errorLevel: 'M',
    showLabel: true,
    scans: 10,
    uniqueScans: 8,
    formStarts: 5,
    leadsCount: 2,
  },
  {
    id: 'camp_2',
    workspaceId: 'ws_1',
    eventId: 'evt_1',
    pageId: 'page_1',
    slug: 'entrance',
    name: 'Entrance Banner QR',
    placement: 'Entrance banner',
    offer: '',
    description: '',
    status: 'active',
    qrColor: '#000',
    qrBgColor: '#fff',
    errorLevel: 'M',
    showLabel: true,
    scans: 20,
    uniqueScans: 15,
    formStarts: 8,
    leadsCount: 3,
  },
];

function makeLead(overrides: Partial<Lead>): Lead {
  return {
    id: 'lead_1',
    workspaceId: 'ws_1',
    eventId: 'evt_1',
    campaignId: 'camp_1',
    campaignName: 'Demo Counter QR',
    fullName: 'Amina Yusuf',
    company: 'Mara Construction',
    position: 'Director',
    email: 'amina@example.com',
    phone: '712000001',
    countryCode: '+254',
    interests: ['Request a quotation'],
    requestedResources: [],
    consentGiven: true,
    consentVersion: 'v2.1',
    score: 85,
    scoreCategory: 'hot',
    stage: 'new',
    assignedTo: '',
    assignedName: '',
    deliveryStatus: 'sent',
    deliveryChannel: 'whatsapp',
    referenceCode: 'KPT-1001',
    tags: ['priority'],
    notes: [],
    tasks: [],
    timeline: [],
    ...overrides,
  };
}

test('extracts stand locations from campaign placement and event booth', () => {
  const lead = makeLead({});
  assert.deepEqual(getLeadStandLocations(lead, campaigns, events), ['Demo counter', 'Hall A · B-14']);
});

test('builds segmentation options with accurate counts and preserves active zero-count pills', () => {
  const leads = [
    makeLead({ id: '1', interests: ['Request a quotation', 'Book a product demo'], tags: ['priority', 'vip'] }),
    makeLead({ id: '2', campaignId: 'camp_2', interests: ['Book a product demo'], tags: ['priority'] }),
  ];

  const options = buildSegmentationOptions(leads, campaigns, events, {
    interests: ['Archived interest'],
  });

  assert.equal(options.interests[0].label, 'Book a product demo');
  assert.equal(options.interests[0].count, 2);
  assert.ok(options.interests.some((o) => o.label === 'Archived interest' && o.count === 0));
  assert.ok(options.standLocations.some((o) => o.label === 'Hall A · B-14' && o.count === 2));
  assert.ok(options.standLocations.some((o) => o.label === 'Demo counter' && o.count === 1));
  assert.equal(options.tags[0].label, 'priority');
  assert.equal(options.tags[0].count, 2);
});

test('filters leads with OR within a segment group and AND across segment groups', () => {
  const leads = [
    makeLead({ id: '1', campaignId: 'camp_1', interests: ['Request a quotation'], tags: ['priority'] }),
    makeLead({ id: '2', campaignId: 'camp_2', interests: ['Book a product demo'], tags: ['technical'] }),
    makeLead({ id: '3', campaignId: 'camp_1', interests: ['Distribution partnership'], tags: ['priority'] }),
  ];

  const matched = leads.filter((lead) =>
    matchesSegmentationFilters(
      lead,
      {
        interests: ['Request a quotation', 'Book a product demo'],
        locations: ['Demo counter'],
        tags: ['priority'],
      },
      campaigns,
      events
    )
  );

  assert.deepEqual(
    matched.map((l) => l.id),
    ['1']
  );
});

test('batch tag mutation removes, adds, deduplicates, and enforces Firestore max 10 tag limit', () => {
  const initial = ['priority', 't1', 't2', 't3', 't4', 't5', 't6', 't7', 't8'];
  const res = applyBatchTagMutation(initial, ['Priority', 'new-tag-1', 'new-tag-2', 'new-tag-3'], ['t1']);
  assert.equal(res.nextTags.length, MAX_LEAD_TAGS);
  assert.equal(res.truncated, true);
  assert.ok(!res.nextTags.includes('t1'));
  assert.ok(res.nextTags.includes('new-tag-1'));
  assert.ok(res.nextTags.includes('new-tag-2'));
  assert.ok(!res.nextTags.includes('new-tag-3'));
});

test('summarizes tags across multi-selected leads', () => {
  const leads = [
    makeLead({ id: '1', tags: ['priority', 'technical'] }),
    makeLead({ id: '2', tags: ['priority'] }),
  ];
  assert.deepEqual(summarizeSelectionTags(leads), [
    { tag: 'priority', count: 2, total: 2 },
    { tag: 'technical', count: 1, total: 2 },
  ]);
});
