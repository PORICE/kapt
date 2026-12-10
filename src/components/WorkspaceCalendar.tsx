import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { buildFollowUpQueue, localTaskDate } from '../lib/followUpTasks';
import type { CalendarMeetingChange } from '../lib/leadMeetings';
import type { EventItem, Lead, LeadMeeting, WorkspaceMember } from '../types/expolead';
import { ArrowLeft, ArrowRight, Calendar, CheckCircle2, Clock, Plus } from './ui/icons';
import { Select } from './ui/Primitives';
import { CalendarMeetingEditor } from './CalendarMeetingEditor';
import { CalendarMonthPicker } from './CalendarMonthPicker';

interface WorkspaceCalendarProps {
  events: EventItem[];
  leads: Lead[];
  members: WorkspaceMember[];
  viewer: { id: string; uid: string; name: string };
  onSaveMeeting: (leadId: string, change: CalendarMeetingChange) => Promise<void>;
  defaultMeetingDuration: number;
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
  meeting?: { lead: Lead; meeting: LeadMeeting };
  open: () => void;
};

const monthFormatter = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });
const fullDateFormatter = new Intl.DateTimeFormat(undefined, { dateStyle: 'full' });
const timeFormatter = new Intl.DateTimeFormat(undefined, { timeStyle: 'short' });
const weekDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const itemIcons = { Exhibition: Calendar, Meeting: Clock, 'Follow-up': CheckCircle2 };
const itemKinds = ['Exhibition', 'Meeting', 'Follow-up'] as const;
const exhibitionDateFormatter = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

function calendarDay(year: number, month: number, day: number) {
  const date = new Date(2000, 0, 1);
  date.setFullYear(year, month, day);
  return date;
}

export function WorkspaceCalendar({ events, leads, members, viewer, onSaveMeeting, defaultMeetingDuration, onOpenLead, onOpenEvent }: WorkspaceCalendarProps) {
  const [selected, setSelected] = useState(() => new Date());
  const [eventFilter, setEventFilter] = useState('all');
  const [editor, setEditor] = useState<{ date: string; existing?: { lead: Lead; meeting: LeadMeeting } } | null>(null);
  const selectedButton = useRef<HTMLButtonElement>(null);
  const focusSelected = useRef(false);
  const today = localTaskDate();
  const selectedDay = localTaskDate(selected);
  const year = selected.getFullYear();
  const month = selected.getMonth();
  const leadingBlanks = (calendarDay(year, month, 1).getDay() + 6) % 7;
  const dayCount = calendarDay(year, month + 1, 0).getDate();
  const scopedLeads = useMemo(() => leads.filter((lead) => eventFilter === 'all' || lead.eventId === eventFilter), [leads, eventFilter]);
  const exhibitionDates = useMemo(() => events.flatMap((event) => {
    const date = new Date(`${event.startDate}T00:00:00`);
    return Number.isNaN(date.getTime()) || localTaskDate(date) !== event.startDate ? [] : [{ event, date }];
  }).sort((a, b) => a.date.getTime() - b.date.getTime()), [events]);
  const jumpToExhibition = (id: string) => {
    const target = exhibitionDates.find(({ event }) => event.id === id);
    if (!target) return;
    if (eventFilter !== 'all') setEventFilter(id);
    setSelected(target.date);
  };

  const items = useMemo(() => {
    const visibleEvents = events.filter((event) => eventFilter === 'all' || event.id === eventFilter);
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
        meeting: { lead, meeting },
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
  }, [eventFilter, events, scopedLeads, members, viewer, today, onOpenLead, onOpenEvent]);

  const days = Array.from({ length: dayCount }, (_, index) => {
    const date = calendarDay(year, month, index + 1);
    const key = localTaskDate(date);
    return { date, key, items: items.filter(({ startDay, endDay }) => startDay <= key && endDay >= key) };
  });
  const selectedItems = days.find(({ key }) => key === selectedDay)?.items || [];
  const visibleItems = items.filter(({ startDay, endDay }) => startDay <= days[dayCount - 1].key && endDay >= days[0].key);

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
    setSelected(calendarDay(year, month, selected.getDate() + step));
  };

  return (
    <div className="workspace-refined calendar-workspace">
      <header className="calendar-hero">
        <div><h1>Calendar</h1><p>Plan lead meetings around your exhibitions.</p></div>
        <button type="button" className="calendar-schedule" disabled={!scopedLeads.length} onClick={() => setEditor({ date: selectedDay })}>
          <Plus className="w-4 h-4" aria-hidden="true" /> Schedule meeting
        </button>
      </header>
      <div className="calendar-toolbar">
        <div className="calendar-legend" aria-label="Items this month">
          {itemKinds.map((kind) => {
            const count = visibleItems.filter((item) => item.kind === kind).length;
            return <span key={kind} data-calendar-kind={kind}><i aria-hidden="true" />{count} {kind.toLowerCase()}{count !== 1 ? 's' : ''}</span>;
          })}
        </div>
        <div className="calendar-toolbar-filters">
          <Select ariaLabel="Filter calendar by event" size="sm" value={eventFilter} onChange={setEventFilter} options={[{ value: 'all', label: 'All events' }, ...events.map(({ id, name }) => ({ value: id, label: name }))]} />
          <Select ariaLabel="Jump to exhibition" size="sm" value="" placeholder="Jump to exhibition" disabled={!exhibitionDates.length} onChange={jumpToExhibition}
            options={exhibitionDates.map(({ event, date }) => ({ value: event.id, label: `${event.name} · ${exhibitionDateFormatter.format(date)}` }))} />
        </div>
      </div>
      <div className="calendar-layout">
        <section className="calendar-panel" aria-label="Monthly calendar">
          <div className="calendar-panel-header">
            <h2 aria-live="polite">{monthFormatter.format(selected)}</h2>
            <div className="calendar-controls">
              <button type="button" className="reference-button" onClick={() => setSelected(new Date())}>Today</button>
              <CalendarMonthPicker year={year} month={month} onPick={(pickedYear, pickedMonth) => setSelected(calendarDay(pickedYear, pickedMonth, 1))} />
              <button type="button" className="reference-button calendar-arrow" aria-label="Previous month" onClick={() => setSelected(calendarDay(year, month - 1, 1))}><ArrowLeft className="w-4 h-4" aria-hidden="true" /></button>
              <button type="button" className="reference-button calendar-arrow" aria-label="Next month" onClick={() => setSelected(calendarDay(year, month + 1, 1))}><ArrowRight className="w-4 h-4" aria-hidden="true" /></button>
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
                <span className="calendar-day-number">{date.getDate()}</span>
                {dailyItems.length > 0 && <span className="calendar-day-preview" aria-hidden="true">
                  <span className="calendar-day-dots">{itemKinds.filter((kind) => dailyItems.some((item) => item.kind === kind)).map((kind) => <i key={kind} data-calendar-kind={kind} />)}</span>
                  <span className="calendar-day-title">{dailyItems[0].title}</span>
                  {dailyItems.length > 1 && <span className="calendar-day-count">+{dailyItems.length - 1}</span>}
                </span>}
              </button>
            ))}
          </div>
        </section>
        <section className="calendar-panel calendar-agenda" aria-label="Selected day agenda">
          <div className="calendar-agenda-header">
            <Calendar className="w-5 h-5" aria-hidden="true" />
            <div><h2 aria-live="polite">{fullDateFormatter.format(selected)}</h2><p>{selectedItems.length} scheduled {selectedItems.length === 1 ? 'item' : 'items'}</p></div>
          </div>
          {selectedItems.length === 0 ? <div className="calendar-empty">
            <p>Nothing scheduled for this day.</p>
            {scopedLeads.length === 0 && <p>Add a lead before scheduling a meeting for this event.</p>}
          </div> : (
            <ul className="calendar-agenda-list">
              {selectedItems.map((item) => {
                const Icon = itemIcons[item.kind];
                return <li key={`${item.kind}:${item.id}`} className="calendar-agenda-entry" data-calendar-kind={item.kind}>
                  <button type="button" className="calendar-item" onClick={item.open}>
                    <span className="calendar-item-icon"><Icon className="w-4 h-4" aria-hidden="true" /></span>
                    <span className="calendar-item-text">
                      <span>{item.kind}{item.time ? ` · ${timeFormatter.format(item.time)}` : ''}</span>
                      <strong>{item.title}</strong>
                      {item.detail && <span>{item.detail}</span>}
                    </span>
                    <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                  </button>
                  {item.meeting && <div className="calendar-agenda-actions">
                    {item.meeting.meeting.syncStatus === 'error' && <span>Calendar sync needed</span>}
                    <button type="button" className="reference-button" onClick={() => setEditor({ date: selectedDay, existing: item.meeting })}>
                      Reschedule<span className="sr-only"> {item.title}</span>
                    </button>
                  </div>}
                </li>;
              })}
            </ul>
          )}
        </section>
      </div>
      {editor && <CalendarMeetingEditor date={editor.date} existing={editor.existing} leadOptions={scopedLeads} workspaceLeads={leads} defaultDuration={defaultMeetingDuration}
        onClose={() => setEditor(null)} onSave={onSaveMeeting} onSaved={(date) => { setSelected(date); setEditor(null); }} />}
    </div>
  );
}
