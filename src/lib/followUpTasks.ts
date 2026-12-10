import type { Lead, LeadTask, WorkspaceMember } from '../types/expolead';

export type LeadTaskChange =
  | { type: 'add'; task: LeadTask }
  | { type: 'update'; taskId: string; updates: { done: boolean } | { dueDate: string } };

export function applyLeadTaskChange(tasks: LeadTask[], change: LeadTaskChange): LeadTask[] | null {
  if (change.type === 'add') {
    if (tasks.some((task) => task.id === change.task.id)) return tasks;
    return tasks.length < 50 ? [...tasks, change.task] : null;
  }
  const taskIndex = tasks.findIndex((task) => task.id === change.taskId);
  if (taskIndex < 0) return null;
  return tasks.map((task, index) => index === taskIndex ? { ...task, ...change.updates } : task);
}

export function localTaskDate(date: Date = new Date(), daysFromDate = 0): string {
  const localDate = new Date(date);
  localDate.setDate(localDate.getDate() + daysFromDate);
  const year = String(localDate.getFullYear()).padStart(4, '0');
  const month = String(localDate.getMonth() + 1).padStart(2, '0');
  const day = String(localDate.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function taskDateKey(value: string): string | null {
  const date = /^(\d{4}-\d{2}-\d{2})(?:$|T)/.exec(value)?.[1];
  if (!date) return null;
  const parsed = new Date(`${date}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().startsWith(date) ? date : null;
}

type FollowUpViewer = { id: string; uid: string; name: string };
type FollowUpItem = { lead: Lead; task: LeadTask; date: string | null };

export function buildFollowUpQueue(
  leads: Lead[],
  members: WorkspaceMember[],
  viewer: FollowUpViewer,
  today: string,
) {
  const normalizeName = (name: string) => name.trim().toLowerCase();
  const isViewer = (id: string) => Boolean(id) && (id === viewer.id || id === viewer.uid);
  const belongsToViewer = (task: LeadTask, lead: Lead) => {
    if (task.assigneeId) return isViewer(task.assigneeId);
    const name = normalizeName(task.assignee || '');
    if (!name || name === 'sales team') return isViewer(lead.assignedTo);
    const matches = members.filter((member) => normalizeName(member.name) === name);
    if (matches.length === 1) return isViewer(matches[0].id);
    if (lead.assignedTo && name === normalizeName(lead.assignedName || '')) return isViewer(lead.assignedTo);
    return matches.length === 0 && name === normalizeName(viewer.name);
  };

  const items: FollowUpItem[] = leads.flatMap((lead) => (lead.tasks || [])
    .filter((task) => !task.done && belongsToViewer(task, lead))
    .map((task) => ({ lead, task, date: taskDateKey(task.dueDate) })));
  items.sort((a, b) => (a.date ?? '9999-12-31').localeCompare(b.date ?? '9999-12-31'));

  return {
    overdue: items.filter(({ date }) => date && date < today),
    today: items.filter(({ date }) => date === today),
    upcoming: items.filter(({ date }) => !date || date > today),
  };
}
