import type { Lead, LeadMeeting } from '../types/expolead';
import { localTaskDate } from './followUpTasks';

type MeetingSlot = Pick<LeadMeeting, 'startIso' | 'endIso' | 'timezone'>;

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
