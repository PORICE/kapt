import { useState, type FormEvent } from 'react';
import { localTaskDate } from '../lib/followUpTasks';
import { buildMeetingSlot, localMeetingTime, type CalendarMeetingChange } from '../lib/leadMeetings';
import type { Lead, LeadMeeting } from '../types/expolead';
import { Modal } from './ui/Primitives';

interface CalendarMeetingEditorProps {
  date: string;
  leadOptions: Lead[];
  existing?: { lead: Lead; meeting: LeadMeeting };
  defaultDuration: number;
  onClose: () => void;
  onSave: (leadId: string, change: CalendarMeetingChange) => Promise<void>;
  onSaved: (date: Date) => void;
}

export function CalendarMeetingEditor({ date, leadOptions, existing, defaultDuration, onClose, onSave, onSaved }: CalendarMeetingEditorProps) {
  const [id] = useState(() => `mtg_${crypto.randomUUID()}`);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const meeting = existing?.meeting;
  const start = meeting ? new Date(meeting.startIso) : null;
  const duration = meeting ? Math.round((Date.parse(meeting.endIso) - Date.parse(meeting.startIso)) / 60_000) : defaultDuration;
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    const fields = new FormData(event.currentTarget);
    const field = (name: string) => String(fields.get(name) || '');
    const leadId = existing?.lead.id || field('lead');
    const slot = buildMeetingSlot(field('date'), field('time'), Number(field('duration')));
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
          <label>Lead
            <select name="lead" defaultValue="" required autoFocus disabled={saving}>
              <option value="" disabled>Choose a lead</option>
              {leadOptions.map((lead) => <option key={lead.id} value={lead.id}>{lead.fullName}{lead.company ? ` · ${lead.company}` : ''}</option>)}
            </select>
          </label>
          <label>Meeting title<input name="title" required maxLength={140} placeholder="Qualification call" disabled={saving} /></label>
        </>}
        <div className="calendar-meeting-fields">
          <label>Date<input name="date" type="date" required defaultValue={start ? localTaskDate(start) : date} autoFocus={!!meeting} disabled={saving} /></label>
          <label>Start time<input name="time" type="time" required defaultValue={start ? localMeetingTime(start) : '10:00'} disabled={saving} /></label>
          <label>Duration (minutes)<input name="duration" type="number" min={1} max={1440} required defaultValue={Number.isFinite(duration) && duration > 0 ? duration : defaultDuration} disabled={saving} /></label>
        </div>
        <p className="calendar-meeting-hint">Times use your device timezone ({timezone.replaceAll('_', ' ')}).</p>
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
