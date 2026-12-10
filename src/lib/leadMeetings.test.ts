import assert from 'node:assert/strict';
import test from 'node:test';
import type { Lead, LeadMeeting } from '../types/expolead';
import { buildMeetingSlot, prepareLeadMeetingChange } from './leadMeetings.ts';

const organizer = { organizerName: 'Organizer', organizerEmail: 'organizer@example.test' };
const original: LeadMeeting = {
  id: 'meeting-1', title: 'Demo', location: 'Stand 12', notes: 'Notes', organizerName: organizer.organizerName,
  provider: 'google', syncStatus: 'synced', externalEventId: 'google-1',
  startIso: '2026-12-10T07:00:00.000Z', endIso: '2026-12-10T07:30:00.000Z', timezone: 'Africa/Nairobi',
  createdAt: '2026-12-09T07:00:00.000Z',
};
const change = {
  kind: 'reschedule', previous: original,
  slot: { startIso: '2026-12-11T08:00:00.000Z', endIso: '2026-12-11T08:30:00.000Z', timezone: original.timezone },
} as const;

test('interprets the form in the device timezone and keeps the duration across midnight', () => {
  const slot = buildMeetingSlot('2026-12-10', '23:45', 45)!;
  assert.equal(new Date(slot.startIso).getHours(), 23);
  assert.equal(new Date(slot.endIso).getDate(), 11);
  assert.equal(Date.parse(slot.endIso) - Date.parse(slot.startIso), 45 * 60_000);
  assert.equal(buildMeetingSlot('2027-02-30', '09:00', 30), null);
  assert.equal(buildMeetingSlot('2026-12-10', '09:00', 0), null);
});

test('reschedules in place and preserves unrelated meetings and latest metadata', () => {
  const another = { ...original, id: 'meeting-2' };
  const latest = { ...original, notes: 'Updated notes from a teammate' };
  const lead: Pick<Lead, 'meetings' | 'timeline' | 'email'> = { meetings: [latest, another], timeline: [], email: '' };
  const edited = prepareLeadMeetingChange(lead, change, organizer, 'activity-1');
  assert.equal(edited.meeting.notes, latest.notes);
  assert.equal(edited.meeting.externalEventId, original.externalEventId);
  assert.equal(edited.meeting.startIso, change.slot.startIso);
  assert.equal(edited.meeting.syncStatus, 'error');
  assert.equal(edited.patch?.meetings?.[1], another);
  assert.throws(() => prepareLeadMeetingChange({ ...lead, ...edited.patch }, change, organizer, 'activity-2'), /changed while you were editing/);
});

test('saves a new meeting on the lead once when the same request is retried', () => {
  const lead: Pick<Lead, 'meetings' | 'timeline' | 'email'> = { meetings: [], timeline: [], email: 'visitor@example.test' };
  const slot = { startIso: original.startIso, endIso: original.endIso, timezone: original.timezone };
  const request = { kind: 'create', id: 'meeting-3', title: '  Follow-up  ', location: '', notes: '', slot } as const;
  const saved = prepareLeadMeetingChange(lead, request, organizer, 'activity-3');
  assert.equal(saved.meeting.title, 'Follow-up');
  assert.equal(saved.meeting.attendeeEmail, lead.email);
  assert.equal(saved.meeting.provider, 'local');
  assert.equal(prepareLeadMeetingChange({ ...lead, ...saved.patch }, request, organizer, 'activity-4').patch, undefined);
});
