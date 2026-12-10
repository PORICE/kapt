import { useMemo, useState, type FormEvent } from 'react';
import { localTaskDate } from '../lib/followUpTasks';
import { buildMeetingSlot, localMeetingTime, nearbyLeadMeetings, type CalendarMeetingChange } from '../lib/leadMeetings';
import type { Lead, LeadMeeting } from '../types/expolead';
import { LeadMeetingPicker } from './LeadMeetingPicker';
import { Clock } from './ui/icons';
import { Modal } from './ui/Primitives';

interface CalendarMeetingEditorProps {
  date: string;
  leadOptions: Lead[];
  workspaceLeads: Lead[];
  existing?: { lead: Lead; meeting: LeadMeeting };
  defaultDuration: number;
  onClose: () => void;
  onSave: (leadId: string, change: CalendarMeetingChange) => Promise<void>;
  onSaved: (date: Date) => void;
}

const bookingTime = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

function readMeetingSlot(fields: FormData) {
  return buildMeetingSlot(String(fields.get('date') || ''), String(fields.get('time') || ''), Number(fields.get('duration')));
}

export function CalendarMeetingEditor({ date, leadOptions, workspaceLeads, existing, defaultDuration, onClose, onSave, onSaved }: CalendarMeetingEditorProps) {
  const [id] = useState(() => `mtg_${crypto.randomUUID()}`);
  const [selectedLeadId, setSelectedLeadId] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const meeting = existing?.meeting;
  const start = meeting ? new Date(meeting.startIso) : null;
  const duration = meeting ? Math.round((Date.parse(meeting.endIso) - Date.parse(meeting.startIso)) / 60_000) : defaultDuration;
  const initialDate = start ? localTaskDate(start) : date;
  const initialTime = start ? localMeetingTime(start) : '10:00';
  const initialDuration = Number.isFinite(duration) && duration > 0 ? duration : defaultDuration;
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const selected = leadOptions.find(({ id }) => id === selectedLeadId);
  const [proposedSlot, setProposedSlot] = useState(() => buildMeetingSlot(initialDate, initialTime, initialDuration));
  const nearby = useMemo(() => proposedSlot ? nearbyLeadMeetings(workspaceLeads, proposedSlot,
    existing ? { leadId: existing.lead.id, meetingId: existing.meeting.id } : undefined) : [], [workspaceLeads, proposedSlot, existing]);
  const overlapCount = nearby.filter(({ overlaps }) => overlaps).length;

  const refreshBookingPreview = (event: FormEvent<HTMLInputElement>) => {
    const form = event.currentTarget.form;
    if (form) setProposedSlot(readMeetingSlot(new FormData(form)));
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    const fields = new FormData(event.currentTarget);
    const field = (name: string) => String(fields.get(name) || '');
    const leadId = existing?.lead.id || selected?.id;
    const slot = readMeetingSlot(fields);
    const title = field('title').trim();
    if (!leadId || !slot || (!meeting && !title)) {
      setError(!slot ? 'Choose a valid local date, time, and duration.' : 'Choose a lead and enter a meeting title.');
      return;
    }
    const change: CalendarMeetingChange = meeting
      ? { kind: 'reschedule', previous: meeting, slot }
      : { kind: 'create', id, title, location: field('location'), notes: field('notes'), slot };
    setError('');
    setSaving(true);
    try {
      await onSave(leadId, change);
      onSaved(new Date(slot.startIso));
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Couldn’t save the meeting. Try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={() => { if (!saving) onClose(); }} title={meeting ? 'Reschedule meeting' : 'Schedule a lead meeting'} subtitle={existing ? `${meeting?.title} · ${existing.lead.fullName}` : undefined}>
      <form className="calendar-meeting-form" onSubmit={(event) => void submit(event)}>
        {!meeting && <>
          <LeadMeetingPicker leads={leadOptions} selected={selected} onSelect={setSelectedLeadId} disabled={saving} />
          <label>Meeting title<input name="title" required maxLength={140} placeholder="Qualification call" disabled={saving} /></label>
        </>}
        <div className="calendar-meeting-fields">
          <label>Date<input name="date" type="date" required defaultValue={initialDate} onInput={refreshBookingPreview} onBlur={refreshBookingPreview} data-dialog-initial-focus={meeting ? '' : undefined} disabled={saving} /></label>
          <label>Start time<input name="time" type="time" required defaultValue={initialTime} onInput={refreshBookingPreview} onBlur={refreshBookingPreview} disabled={saving} /></label>
          <label>Duration (minutes)<input name="duration" type="number" min={1} max={1440} required defaultValue={initialDuration} onInput={refreshBookingPreview} onBlur={refreshBookingPreview} disabled={saving} /></label>
        </div>
        <p className="calendar-meeting-hint">Times use your device timezone ({timezone.replaceAll('_', ' ')}).</p>
        <section className="meeting-bookings" aria-label="Nearby bookings">
          <h4><Clock className="w-4 h-4" aria-hidden="true" /> Nearby bookings</h4>
          <p role="status" className={overlapCount ? 'meeting-bookings-warning' : undefined}>
            {!proposedSlot ? 'Enter a valid date, time, and duration to check bookings.'
              : overlapCount ? `${overlapCount} overlapping Kapt ${overlapCount === 1 ? 'meeting' : 'meetings'}`
              : nearby.length ? 'Kapt meetings within an hour of this time.' : 'No Kapt meetings within an hour of this time.'}
          </p>
          {nearby.length > 0 && <ul aria-label="Nearby Kapt meetings" tabIndex={nearby.length > 4 ? 0 : undefined}>
            {nearby.map(({ lead, meeting, overlaps, gap }) => (
              <li key={`${lead.id}:${meeting.id}`}>
                <div><strong>{meeting.title}</strong><span>{lead.fullName} · {bookingTime.formatRange(new Date(meeting.startIso), new Date(meeting.endIso))}</span></div>
                <span className={overlaps ? 'meeting-bookings-warning' : 'meeting-bookings-gap'}>{overlaps ? 'Overlap' : gap === 0 ? 'Back-to-back' : `${Math.ceil(gap / 60_000)} min gap`}</span>
              </li>
            ))}
          </ul>}
        </section>
        {!meeting && <>
          <label>Location or meeting link<input name="location" maxLength={250} placeholder="Stand B-14 or meeting URL" disabled={saving} /></label>
          <label>Notes<textarea name="notes" rows={2} maxLength={2000} disabled={saving} /></label>
        </>}
        <p className="calendar-meeting-hint">{meeting?.provider === 'google' && meeting.externalEventId ? 'Kapt will also try to update the linked Google Calendar event without emailing guests.' : 'The meeting is saved on the lead record. No invitation is sent from this form.'}</p>
        {error && <p className="calendar-meeting-error" role="alert">{error}</p>}
        <div className="calendar-controls justify-end">
          <button type="button" className="reference-button" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" className="reference-button reference-button-dark" disabled={saving}>{saving ? 'Saving…' : meeting ? 'Save new time' : 'Schedule meeting'}</button>
        </div>
      </form>
    </Modal>
  );
}
