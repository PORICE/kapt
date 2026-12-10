import assert from 'node:assert/strict';
import test from 'node:test';
import type { Lead, LeadTask, WorkspaceMember } from '../types/expolead';
import { applyLeadTaskChange, buildFollowUpQueue, localTaskDate } from './followUpTasks.ts';

const viewer = { id: 'member-1', uid: 'uid-1', name: 'Jordan' };
const today = '2026-12-10';

function task(id: string, dueDate: string, overrides: Partial<LeadTask> = {}): LeadTask {
  return { id, title: id, dueDate, done: false, assignee: viewer.name, assigneeId: viewer.id, ...overrides };
}

function lead(tasks: LeadTask[], assignedTo = '', assignedName = ''): Lead {
  return { id: 'lead-1', assignedTo, assignedName, tasks } as Lead;
}

test('sorts personal unfinished tasks by due date and keeps undated tasks visible', () => {
  const queue = buildFollowUpQueue([lead([
    task('future', '2026-12-12'),
    task('done', today, { done: true }),
    task('today', `${today}T23:50:00Z`, { assigneeId: viewer.uid }),
    task('old', '2026-12-09'),
    task('oldest', '2026-12-01'),
    task('invalid', '2026-02-30'),
    task('undated', ''),
    task('other member', today, { assigneeId: 'member-2' }),
  ])], [], viewer, today);

  const ids = (items: typeof queue.overdue) => items.map(({ task }) => task.id);
  assert.deepEqual(ids(queue.overdue), ['oldest', 'old']);
  assert.deepEqual(ids(queue.today), ['today']);
  assert.deepEqual(ids(queue.upcoming), ['future', 'invalid', 'undated']);
});

test('keeps name-only assignments and excludes ambiguous names without a matching lead owner', () => {
  const otherMember = { id: 'member-2', name: viewer.name } as WorkspaceMember;
  const viewerMember = { id: viewer.id, name: viewer.name } as WorkspaceMember;
  const named = task('named', today, { assigneeId: undefined });
  const team = task('team', today, { assigneeId: undefined, assignee: 'Sales Team' });

  assert.equal(buildFollowUpQueue([lead([named])], [viewerMember], viewer, today).today.length, 1);
  assert.equal(buildFollowUpQueue([lead([named, team])], [viewerMember, otherMember], viewer, today).today.length, 0);
  assert.equal(buildFollowUpQueue([lead([named, team], viewer.id, viewer.name)], [viewerMember, otherMember], viewer, today).today.length, 2);
});

test('merges an individual task change without overwriting unrelated tasks or fields', () => {
  const original = [task('first', today), task('second', today)];
  const rescheduled = applyLeadTaskChange(original, { type: 'update', taskId: 'first', updates: { dueDate: '2026-12-11' } })!;
  const completed = applyLeadTaskChange(rescheduled, { type: 'update', taskId: 'first', updates: { done: true } })!;
  assert.deepEqual(completed[0], { ...original[0], done: true, dueDate: '2026-12-11' });
  assert.equal(completed[1], original[1]);
  assert.equal(applyLeadTaskChange(completed, { type: 'add', task: original[0] }), completed);
  assert.equal(applyLeadTaskChange(completed, { type: 'update', taskId: 'missing', updates: { done: true } }), null);
});

test('computes next dates using the local calendar across month boundaries', () => {
  const localLateEvening = new Date(2026, 11, 31, 23, 30);
  assert.equal(localTaskDate(localLateEvening), '2026-12-31');
  assert.equal(localTaskDate(localLateEvening, 1), '2027-01-01');
});
