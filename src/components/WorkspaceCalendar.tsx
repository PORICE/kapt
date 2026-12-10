import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { buildFollowUpQueue, localTaskDate } from '../lib/followUpTasks';
import type { EventItem, Lead, WorkspaceMember } from '../types/expolead';
import { ArrowLeft, ArrowRight, Calendar, CheckCircle2, Clock } from './ui/icons';
import { Select } from './ui/Primitives';
import { WorkspaceHeading } from './ui/WorkspaceDesign';

interface WorkspaceCalendarProps {
  events: EventItem[];
  leads: Lead[];
  members: WorkspaceMember[];
  viewer: { id: string; uid: string; name: string };
  onOpenLead: (lead: Lead) => void;
  onOpenEvent: (eventId: string) => void;
}

type CalendarItem = {
  id: string;
  kind: 'Exhibition' | 'Meeting' | 'Follow-up';
  title: string;
  startDay: string;
  endDay: string;
  time?: Date;
  detail?: string;
  open: () => void;
};

const monthFormatter = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });
const fullDateFormatter = new Intl.DateTimeFormat(undefined, { dateStyle: 'full' });
const timeFormatter = new Intl.DateTimeFormat(undefined, { timeStyle: 'short' });
const weekDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const itemIcons = { Exhibition: Calendar, Meeting: Clock, 'Follow-up': CheckCircle2 };

export function WorkspaceCalendar({ events, leads, members, viewer, onOpenLead, onOpenEvent }: WorkspaceCalendarProps) {
  const [selected, setSelected] = useState(() => new Date());
  const [eventFilter, setEventFilter] = useState('all');
  const selectedButton = useRef<HTMLButtonElement>(null);
  const focusSelected = useRef(false);
  const today = localTaskDate();
  const selectedDay = localTaskDate(selected);
  const year = selected.getFullYear();
  const month = selected.getMonth();
  const leadingBlanks = (new Date(year, month, 1).getDay() + 6) % 7;
  const dayCount = new Date(year, month + 1, 0).getDate();

  const items = useMemo(() => {
    const visibleEvents = events.filter((event) => eventFilter === 'all' || event.id === eventFilter);
    const scopedLeads = leads.filter((lead) => eventFilter === 'all' || lead.eventId === eventFilter);
    const tasks = buildFollowUpQueue(scopedLeads, members, viewer, today);
    const exhibitions: CalendarItem[] = visibleEvents.filter((event) => event.startDate).map((event) => ({
      id: event.id,
      kind: 'Exhibition',
      title: event.name,
      startDay: event.startDate,
      endDay: event.endDate >= event.startDate ? event.endDate : event.startDate,
      detail: [event.venue, event.boothNumber].filter(Boolean).join(' · '),
      open: () => onOpenEvent(event.id),
    }));
    const meetings: CalendarItem[] = scopedLeads.flatMap((lead) => (lead.meetings || []).flatMap((meeting) => {
      const time = new Date(meeting.startIso);
      if (Number.isNaN(time.getTime())) return [];
      const day = localTaskDate(time);
      return [{
        id: `${lead.id}:${meeting.id}`,
        kind: 'Meeting' as const,
        title: meeting.title,
        startDay: day,
        endDay: day,
        time,
        detail: [lead.fullName, meeting.location].filter(Boolean).join(' · '),
        open: () => onOpenLead(lead),
      }];
    }));
    const followUps: CalendarItem[] = [...tasks.overdue, ...tasks.today, ...tasks.upcoming].flatMap(({ lead, task, date }) => date ? [{
      id: `${lead.id}:${task.id}`,
      kind: 'Follow-up' as const,
      title: task.title,
      startDay: date,
      endDay: date,
      detail: lead.fullName,
      open: () => onOpenLead(lead),
    }] : []);
    return [...exhibitions, ...followUps, ...meetings.sort((a, b) => Number(a.time) - Number(b.time))];
  }, [eventFilter, events, leads, members, viewer, today, onOpenLead, onOpenEvent]);

  const days = Array.from({ length: dayCount }, (_, index) => {
    const date = new Date(year, month, index + 1);
    const key = localTaskDate(date);
    return { date, key, items: items.filter(({ startDay, endDay }) => startDay <= key && endDay >= key) };
  });
  const selectedItems = days.find(({ key }) => key === selectedDay)?.items || [];

  useLayoutEffect(() => {
    if (!focusSelected.current) return;
    focusSelected.current = false;
    selectedButton.current?.focus();
  }, [selectedDay]);

  const moveDay = (event: KeyboardEvent<HTMLButtonElement>) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
    if (step === undefined) return;
    event.preventDefault();
    focusSelected.current = true;
    setSelected(new Date(year, month, selected.getDate() + step));
  };

  return (
    <div className="workspace-refined calendar-workspace">
      <WorkspaceHeading title="Calendar" description="Exhibitions, lead meetings, and your follow-ups." />
      <div className="calendar-layout">
        <section className="calendar-panel" aria-label="Monthly calendar">
          <div className="calendar-panel-header">
            <h2 aria-live="polite">{monthFormatter.format(selected)}</h2>
            <div className="calendar-controls">
              <button type="button" className="reference-button" onClick={() => setSelected(new Date())}>Today</button>
              <button type="button" className="reference-button calendar-arrow" aria-label="Previous month" onClick={() => setSelected(new Date(year, month - 1, 1))}><ArrowLeft className="w-4 h-4" aria-hidden="true" /></button>
              <button type="button" className="reference-button calendar-arrow" aria-label="Next month" onClick={() => setSelected(new Date(year, month + 1, 1))}><ArrowRight className="w-4 h-4" aria-hidden="true" /></button>
            </div>
          </div>
          <div className="calendar-grid" role="group" aria-label="Choose a date with the arrow keys">
            {weekDays.map((name) => <span key={name} className="calendar-weekday" aria-hidden="true">{name}</span>)}
            {Array.from({ length: leadingBlanks }, (_, index) => <span key={`blank-${index}`} aria-hidden="true" />)}
            {days.map(({ date, key, items: dailyItems }) => (
              <button
                key={key}
                ref={key === selectedDay ? selectedButton : undefined}
                type="button"
                className="calendar-day"
                aria-label={`${fullDateFormatter.format(date)}, ${dailyItems.length} ${dailyItems.length === 1 ? 'item' : 'items'}`}
                aria-current={key === today ? 'date' : undefined}
                aria-pressed={key === selectedDay}
                tabIndex={key === selectedDay ? 0 : -1}
                onClick={() => setSelected(date)}
                onKeyDown={moveDay}
              >
                <span>{date.getDate()}</span>
                {dailyItems.length > 0 && <span className="calendar-day-count" aria-hidden="true">{dailyItems.length}</span>}
              </button>
            ))}
          </div>
        </section>
        <section className="calendar-panel calendar-agenda" aria-label="Selected day agenda">
          <div className="calendar-panel-header">
            <h2 aria-live="polite">{fullDateFormatter.format(selected)}</h2>
            <Select ariaLabel="Filter calendar by event" size="sm" value={eventFilter} onChange={setEventFilter} options={[{ value: 'all', label: 'All events' }, ...events.map(({ id, name }) => ({ value: id, label: name }))]} />
          </div>
          {selectedItems.length === 0 ? <p className="calendar-empty">Nothing scheduled for this day.</p> : (
            <ul className="calendar-agenda-list">
              {selectedItems.map((item) => {
                const Icon = itemIcons[item.kind];
                return <li key={`${item.kind}:${item.id}`}>
                  <button type="button" className="calendar-item" onClick={item.open}>
                    <span className="calendar-item-icon"><Icon className="w-4 h-4" aria-hidden="true" /></span>
                    <span className="calendar-item-text">
                      <span>{item.kind}{item.time ? ` · ${timeFormatter.format(item.time)}` : ''}</span>
                      <strong>{item.title}</strong>
                      {item.detail && <span>{item.detail}</span>}
                    </span>
                    <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                  </button>
                </li>;
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
