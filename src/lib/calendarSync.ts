export interface CalendarEventPayload {
  title: string;
  description: string;
  location: string;
  startIso: string;
  endIso: string;
  timezone: string;
  attendeeEmail?: string;
  attendeeName?: string;
}

export async function createGoogleCalendarEvent(
  accessToken: string,
  payload: CalendarEventPayload
): Promise<{ id: string; htmlLink: string }> {
  const attendees = payload.attendeeEmail
    ? [{ email: payload.attendeeEmail, displayName: payload.attendeeName || undefined }]
    : undefined;

  const res = await fetch(
    'https://www.googleapis.com/calendar/v3/calendars/primary/events?sendUpdates=all',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        summary: payload.title,
        location: payload.location,
        description: payload.description,
        start: {
          dateTime: payload.startIso,
          timeZone: payload.timezone || 'UTC',
        },
        end: {
          dateTime: payload.endIso,
          timeZone: payload.timezone || 'UTC',
        },
        attendees,
        reminders: {
          useDefault: false,
          overrides: [
            { method: 'popup', minutes: 15 },
            { method: 'email', minutes: 60 },
          ],
        },
      }),
    }
  );

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errMsg =
      data?.error?.message ||
      (res.status === 401
        ? 'Google Calendar session expired. Reconnect Google Calendar and try again.'
        : 'Failed to create Google Calendar event.');
    throw new Error(errMsg);
  }

  return {
    id: data.id || '',
    htmlLink: data.htmlLink || 'https://calendar.google.com',
  };
}

export async function deleteGoogleCalendarEvent(
  accessToken: string,
  eventId: string
): Promise<void> {
  if (!eventId) return;
  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}?sendUpdates=all`,
    {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );
  if (!res.ok && res.status !== 404 && res.status !== 410) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data?.error?.message || 'Failed to delete Google Calendar event.');
  }
}

export async function rescheduleGoogleCalendarEvent(
  accessToken: string,
  eventId: string,
  { startIso, endIso, timezone }: Pick<CalendarEventPayload, 'startIso' | 'endIso' | 'timezone'>,
): Promise<void> {
  const response = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}?sendUpdates=none`,
    {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ start: { dateTime: startIso, timeZone: timezone }, end: { dateTime: endIso, timeZone: timezone } }),
    },
  );
  if (!response.ok) throw new Error('Google Calendar could not update this meeting.');
}

function toCompactUtc(iso: string): string {
  return new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

export function buildGoogleCalendarTemplateUrl(payload: CalendarEventPayload): string {
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: payload.title,
    dates: `${toCompactUtc(payload.startIso)}/${toCompactUtc(payload.endIso)}`,
    details: payload.description,
    location: payload.location,
  });
  if (payload.attendeeEmail) {
    params.set('add', payload.attendeeEmail);
  }
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function buildGmailComposeUrl(input: {
  to?: string;
  subject: string;
  body: string;
}): string {
  const params = new URLSearchParams({
    view: 'cm',
    fs: '1',
    su: input.subject,
    body: input.body,
  });
  if (input.to) {
    params.set('to', input.to);
  }
  return `https://mail.google.com/mail/?${params.toString()}`;
}

export function buildMailtoUrl(input: {
  to?: string;
  subject: string;
  body: string;
}): string {
  const recipient = input.to ? encodeURIComponent(input.to) : '';
  const query = `subject=${encodeURIComponent(input.subject)}&body=${encodeURIComponent(input.body)}`;
  return `mailto:${recipient}?${query}`;
}

export function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua)) {
    return true;
  }
  if (
    typeof window !== 'undefined' &&
    navigator.maxTouchPoints > 1 &&
    window.matchMedia?.('(pointer: coarse)').matches &&
    window.innerWidth <= 1024
  ) {
    return true;
  }
  return false;
}

function triggerAnchorNavigation(href: string, newTab: boolean): void {
  const a = document.createElement('a');
  a.href = href;
  if (newTab) {
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
  }
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/**
 * On mobile phones, triggers the native app chooser popup (Web Share sheet or mailto: app picker)
 * asking the user which app to open. On desktop browsers, directs the user straight to Gmail Compose.
 */
export async function openGmailOrPhoneChooser(input: {
  to?: string;
  subject: string;
  body: string;
  calendarUrl?: string;
}): Promise<'phone_chooser' | 'gmail' | 'cancelled'> {
  if (isMobileDevice()) {
    const shareText = input.calendarUrl
      ? `${input.body}\n\nGoogle Calendar link: ${input.calendarUrl}`
      : input.body;

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: input.subject,
          text: shareText,
          ...(input.calendarUrl ? { url: input.calendarUrl } : {}),
        });
        return 'phone_chooser';
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return 'cancelled';
        }
        // Fall through to mailto: app picker popup on mobile
      }
    }

    triggerAnchorNavigation(
      buildMailtoUrl({ to: input.to, subject: input.subject, body: shareText }),
      false
    );
    return 'phone_chooser';
  }

  triggerAnchorNavigation(
    buildGmailComposeUrl({
      to: input.to,
      subject: input.subject,
      body: input.calendarUrl ? `${input.body}\n\nAdd to Google Calendar: ${input.calendarUrl}` : input.body,
    }),
    true
  );
  return 'gmail';
}

function escapeIcsText(val: string): string {
  return (val || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

export function downloadMeetingIcs(
  payload: CalendarEventPayload & { uid: string; organizerEmail?: string; organizerName?: string }
): void {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Kapt//Exhibition Meeting Sync//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:REQUEST',
    'BEGIN:VEVENT',
    `UID:${payload.uid}@kapt.app`,
    `DTSTAMP:${toCompactUtc(new Date().toISOString())}`,
    `DTSTART:${toCompactUtc(payload.startIso)}`,
    `DTEND:${toCompactUtc(payload.endIso)}`,
    `SUMMARY:${escapeIcsText(payload.title)}`,
    `LOCATION:${escapeIcsText(payload.location)}`,
    `DESCRIPTION:${escapeIcsText(payload.description)}`,
  ];

  if (payload.organizerEmail) {
    lines.push(
      `ORGANIZER;CN="${escapeIcsText(payload.organizerName || 'Staff')}":mailto:${payload.organizerEmail}`
    );
  }
  if (payload.attendeeEmail) {
    lines.push(
      `ATTENDEE;CN="${escapeIcsText(payload.attendeeName || 'Visitor')}";RSVP=TRUE:mailto:${payload.attendeeEmail}`
    );
  }

  lines.push('END:VEVENT', 'END:VCALENDAR');

  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${payload.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48) || 'exhibition-meeting'}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
