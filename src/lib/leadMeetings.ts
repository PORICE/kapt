import type { Lead, LeadMeeting } from '../types/expolead';
import { localTaskDate } from './followUpTasks';

type MeetingSlot = Pick<LeadMeeting, 'startIso' | 'endIso' | 'timezone'>;
type MeetingLead = Pick<Lead, 'id' | 'fullName' | 'meetings'>;

export type CalendarMeetingChange =
  | { kind: 'create'; id: string; title: string; location: string; notes: string; slot: MeetingSlot }
  | { kind: 'reschedule'; previous: LeadMeeting; slot: MeetingSlot };

export function localMeetingTime(date: Date) {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export function buildMeetingSlot(date: string, time: string, duration: number): MeetingSlot | null {
  const start = new Date(`${date}T${time}`);
  if (!Number.isInteger(duration) || duration < 1 || duration > 1440 || Number.isNaN(start.getTime()) ||
      localTaskDate(start) !== date || localMeetingTime(start) !== time) return null;
  return {
    startIso: start.toISOString(),
    endIso: new Date(start.getTime() + duration * 60_000).toISOString(),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  };
}

export function sameMeetingSlot(a: MeetingSlot, b: MeetingSlot) {
  return a.startIso === b.startIso && a.endIso === b.endIso && a.timezone === b.timezone;
}

export function nearbyLeadMeetings(
  leads: MeetingLead[],
  slot: MeetingSlot,
  current?: { leadId: string; meetingId: string },
) {
  const start = Date.parse(slot.startIso);
  const end = Date.parse(slot.endIso);
  const nearbyWindow = 60 * 60_000;

  return leads.flatMap((lead) => (lead.meetings || []).flatMap((meeting) => {
    if (current?.leadId === lead.id && current.meetingId === meeting.id) return [];
    const bookingStart = Date.parse(meeting.startIso);
    const bookingEnd = Date.parse(meeting.endIso);
    if (!Number.isFinite(bookingStart) || !Number.isFinite(bookingEnd) || bookingEnd <= bookingStart) return [];
    const overlaps = bookingStart < end && bookingEnd > start;
    const gap = overlaps ? 0 : Math.max(start - bookingEnd, bookingStart - end);
    return gap <= nearbyWindow ? [{ lead, meeting, overlaps, gap, bookingStart }] : [];
  })).sort((a, b) => Number(b.overlaps) - Number(a.overlaps) || a.gap - b.gap || a.bookingStart - b.bookingStart);
}

export function prepareLeadMeetingChange(
  lead: Pick<Lead, 'meetings' | 'timeline' | 'email'>,
  change: CalendarMeetingChange,
  organizer: Pick<LeadMeeting, 'organizerName' | 'organizerEmail'>,
  activityId: string,
): { meeting: LeadMeeting; patch?: Pick<Lead, 'meetings' | 'timeline'> } {
  const meetings = lead.meetings || [];
  let meeting: LeadMeeting;
  let next: LeadMeeting[];

  if (change.kind === 'create') {
    const existing = meetings.find(({ id }) => id === change.id);
    if (existing) return { meeting: existing };
    if (meetings.length >= 30) throw new Error('This lead has reached its 30-meeting limit.');
    const title = change.title.trim();
    if (!title) throw new Error('Enter a meeting title.');
    meeting = {
      id: change.id, title, ...change.slot, location: change.location.trim(), notes: change.notes.trim(),
      attendeeEmail: lead.email || '', ...organizer, provider: 'local', syncStatus: 'local_only',
      createdAt: new Date().toISOString(),
    };
    next = [...meetings, meeting];
  } else {
    const existing = meetings.find(({ id }) => id === change.previous.id);
    if (!existing || !sameMeetingSlot(existing, change.previous) || existing.externalEventId !== change.previous.externalEventId) {
      throw new Error('This meeting changed while you were editing it. Open it again to use the latest time.');
    }
    if (sameMeetingSlot(existing, change.slot)) return { meeting: existing };
    meeting = {
      ...existing,
      ...change.slot,
      syncStatus: existing.provider === 'google' && existing.externalEventId ? 'error' : 'local_only',
      ...(existing.provider === 'gmail' ? { externalEventUrl: '' } : {}),
    };
    next = meetings.map((item) => item.id === meeting.id ? meeting : item);
  }

  return { meeting, patch: {
    meetings: next,
    timeline: [...(lead.timeline || []).slice(-99), {
      id: activityId,
      label: change.kind === 'create' ? 'Exhibition Meeting Scheduled' : 'Exhibition Meeting Rescheduled',
      detail: meeting.title,
      timestamp: 'Just now',
    }],
  } };
}
