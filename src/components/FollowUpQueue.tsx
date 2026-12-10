import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { buildFollowUpQueue, localTaskDate, type LeadTaskChange } from '../lib/followUpTasks';
import type { Lead, WorkspaceMember } from '../types/expolead';
import { ArrowRight, Calendar, Check } from './ui/icons';

interface FollowUpQueueProps {
  leads: Lead[];
  members: WorkspaceMember[];
  viewer: { id: string; uid: string; name: string };
  eventNames: Record<string, string>;
  onOpenLead: (lead: Lead) => void;
  onChangeTask: (leadId: string, change: LeadTaskChange) => Promise<void>;
}

const dateFormatter = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' });

export function FollowUpQueue({ leads, members, viewer, eventNames, onOpenLead, onChangeTask }: FollowUpQueueProps) {
  const [today, setToday] = useState(() => localTaskDate());
  const [editing, setEditing] = useState<{ key: string; date: string } | null>(null);
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ message: string; error?: boolean } | null>(null);
  const nextLeadRef = useRef<HTMLButtonElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const refreshDate = () => setToday(localTaskDate());
    const timer = window.setInterval(refreshDate, 60_000);
    window.addEventListener('focus', refreshDate);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refreshDate);
    };
  }, []);

  const queue = useMemo(() => buildFollowUpQueue(leads, members, viewer, today), [leads, members, viewer, today]);
  const groups = [
    { key: 'overdue', label: 'Overdue', items: queue.overdue },
    { key: 'today', label: 'Due today', items: queue.today },
    { key: 'upcoming', label: 'Upcoming', items: queue.upcoming },
  ];
  const next = queue.overdue[0] ?? queue.today[0] ?? queue.upcoming[0];

  const saveTask = async (key: string, leadId: string, taskId: string, updates: { done: true } | { dueDate: string }) => {
    if (pendingKey) return;
    setPendingKey(key);
    setFeedback(null);
    try {
      await onChangeTask(leadId, { type: 'update', taskId, updates });
      setEditing((current) => current?.key === key ? null : current);
      setFeedback({ message: 'done' in updates ? 'Task completed.' : 'Task rescheduled.' });
      (nextLeadRef.current || titleRef.current)?.focus({ preventScroll: true });
    } catch {
      setFeedback({ message: 'Couldn’t save the task. Try again when you’re connected.', error: true });
    } finally {
      setPendingKey(null);
    }
  };

  const submitDate = (event: FormEvent<HTMLFormElement>, key: string, leadId: string, taskId: string) => {
    event.preventDefault();
    if (!editing?.date || editing.key !== key) return;
    void saveTask(key, leadId, taskId, { dueDate: editing.date });
  };

  return (
    <section className="follow-up-queue" aria-labelledby="follow-up-title">
      <div className="follow-up-queue-header">
        <div><h2 id="follow-up-title" ref={titleRef} tabIndex={-1}>My follow-ups</h2><p className="follow-up-scope">All events</p></div>
        {next && (
          <button ref={nextLeadRef} type="button" className="reference-button reference-button-dark follow-up-primary" onClick={() => onOpenLead(next.lead)}>
            Open next lead <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>
      <div className={feedback?.error ? 'follow-up-feedback follow-up-error' : 'follow-up-feedback'} role="status">
        {feedback?.message}
      </div>
      {next ? (
        <div className="follow-up-groups">
          {groups.map(({ key: group, label, items }) => (
            <section key={group} className={`follow-up-group follow-up-${group}`} aria-label={label}>
              <h3>{label} <span>{items.length}</span></h3>
              {items.length === 0 ? <p className="follow-up-empty">No tasks</p> : (
                <ul className="follow-up-list">
                  {items.map(({ lead, task, date }) => {
                    const key = `${lead.id}:${task.id}`;
                    const isEditing = editing?.key === key;
                    const taskLabel = `${task.title} for ${lead.fullName}`;
                    return (
                      <li key={key} className="follow-up-row">
                        <div className="follow-up-row-main">
                          <div className="follow-up-task">
                            <strong>{task.title}</strong>
                            <span>{lead.fullName}{eventNames[lead.eventId] ? ` · ${eventNames[lead.eventId]}` : ''}</span>
                          </div>
                          <div className="follow-up-actions">
                            {date ? <time dateTime={date}>{dateFormatter.format(new Date(`${date}T00:00:00Z`))}</time> : <span>No due date</span>}
                            <button type="button" className="reference-button" aria-label={`Open lead ${lead.fullName} for ${task.title}`} onClick={() => onOpenLead(lead)}>
                              Open lead
                            </button>
                            <button type="button" className="reference-button" aria-label={`Reschedule ${taskLabel}`} aria-expanded={isEditing} disabled={pendingKey !== null} onClick={() => setEditing(isEditing ? null : { key, date: date || today })}>
                              <Calendar className="w-3.5 h-3.5" aria-hidden="true" /> Reschedule
                            </button>
                            <button type="button" className="reference-button" aria-label={`Complete ${taskLabel}`} disabled={pendingKey !== null} onClick={() => void saveTask(key, lead.id, task.id, { done: true })}>
                              <Check className="w-3.5 h-3.5" aria-hidden="true" /> Complete
                            </button>
                          </div>
                        </div>
                        {isEditing && (
                          <form className="follow-up-reschedule" onSubmit={(event) => submitDate(event, key, lead.id, task.id)}>
                            <label>
                              New due date
                              <input type="date" value={editing.date} required disabled={pendingKey !== null} onChange={(event) => setEditing({ key, date: event.target.value })} />
                            </label>
                            <button type="submit" className="reference-button reference-button-dark" disabled={!editing.date || editing.date === date || pendingKey !== null}>
                              {pendingKey === key ? 'Saving…' : 'Save date'}
                            </button>
                            <button type="button" className="reference-button" disabled={pendingKey !== null} onClick={() => setEditing(null)}>Cancel</button>
                          </form>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          ))}
        </div>
      ) : <p className="follow-up-empty">No open follow-up tasks assigned to you.</p>}
    </section>
  );
}
