import type { PageSchedule } from '../types/expolead';

export type PublicPageMode = 'meetings' | 'visitor';

function getZonedDateAndTime(now: Date, timezone: string) {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(now);
    const value = (type: Intl.DateTimeFormatPartTypes) =>
      parts.find((part) => part.type === type)?.value || '';
    return {
      date: `${value('year')}-${value('month')}-${value('day')}`,
      time: `${value('hour')}:${value('minute')}`,
    };
  } catch {
    return {
      date: now.toISOString().slice(0, 10),
      time: now.toISOString().slice(11, 16),
    };
  }
}

export function getPublicPageMode(
  schedule: PageSchedule | undefined,
  now: Date = new Date()
): PublicPageMode {
  if (!schedule?.enabled) return 'visitor';
  const zoned = getZonedDateAndTime(now, schedule.timezone || 'Africa/Nairobi');
  const duringEventDates =
    zoned.date >= schedule.eventStartDate && zoned.date <= schedule.eventEndDate;
  const duringDailyHours =
    zoned.time >= schedule.dailyStartTime && zoned.time < schedule.dailyEndTime;
  return duringEventDates && duringDailyHours ? 'visitor' : 'meetings';
}

export function formatScheduleDateRange(schedule: PageSchedule) {
  const format = (date: string) => {
    const parsed = new Date(`${date}T12:00:00Z`);
    return Number.isNaN(parsed.getTime())
      ? date
      : new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', year: 'numeric' }).format(parsed);
  };
  return schedule.eventStartDate === schedule.eventEndDate
    ? format(schedule.eventStartDate)
    : `${format(schedule.eventStartDate)} – ${format(schedule.eventEndDate)}`;
}
