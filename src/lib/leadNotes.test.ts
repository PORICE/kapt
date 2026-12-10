import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_LEAD_NOTES,
  addQuickLeadNote,
  deleteLeadNoteById,
  getPrimaryPinnedNote,
  sortLeadNotes,
  togglePinLeadNote,
} from './leadNotes';
import type { LeadNote } from '../types/expolead';

test('addQuickLeadNote creates a pinned or unpinned remark and enforces max 50 notes', () => {
  const existing: LeadNote[] = Array.from({ length: MAX_LEAD_NOTES }, (_, i) => ({
    id: `n_${i}`,
    author: 'Rep',
    text: `Remark ${i}`,
    createdAt: 'Dec 10',
    ...(i === 0 ? { pinned: true, pinnedAt: '2026-12-10T08:00:00.000Z' } : {}),
  }));

  const res = addQuickLeadNote(existing, {
    text: 'Call procurement tomorrow at 10am',
    author: 'Sarah',
    pin: true,
    pinnedAtIso: '2026-12-10T10:00:00.000Z',
  });

  assert.equal(res.trimmedOldest, true);
  assert.equal(res.nextNotes.length, MAX_LEAD_NOTES);
  assert.equal(res.createdNote.pinned, true);
  assert.equal(res.nextNotes[0].id, 'n_0'); // oldest pinned note preserved
  assert.equal(getPrimaryPinnedNote(res.nextNotes)?.id, res.createdNote.id);
});

test('sortLeadNotes places pinned remarks first followed by newest unpinned remarks', () => {
  const notes: LeadNote[] = [
    { id: '1', author: 'A', text: 'First unpinned', createdAt: '10:00' },
    { id: '2', author: 'A', text: 'Older pinned', createdAt: '10:05', pinned: true, pinnedAt: '2026-12-10T10:05:00.000Z' },
    { id: '3', author: 'B', text: 'Latest unpinned', createdAt: '10:10' },
    { id: '4', author: 'B', text: 'Newest pinned', createdAt: '10:15', pinned: true, pinnedAt: '2026-12-10T10:15:00.000Z' },
  ];

  const sorted = sortLeadNotes(notes);
  assert.deepEqual(
    sorted.map((n) => n.id),
    ['4', '2', '3', '1']
  );
});

test('togglePinLeadNote toggles pin metadata and deleteLeadNoteById removes target note', () => {
  const base: LeadNote[] = [
    { id: 'n1', author: 'A', text: 'Follow up', createdAt: 'Just now' },
    { id: 'n2', author: 'B', text: 'Send quote', createdAt: 'Just now' },
  ];

  const pinnedRes = togglePinLeadNote(base, 'n1', '2026-12-10T11:00:00.000Z');
  assert.equal(pinnedRes.pinned, true);
  assert.equal(pinnedRes.nextNotes[0].pinned, true);

  const unpinnedRes = togglePinLeadNote(pinnedRes.nextNotes, 'n1');
  assert.equal(unpinnedRes.pinned, false);
  assert.equal(unpinnedRes.nextNotes[0].pinned, undefined);
  assert.equal(unpinnedRes.nextNotes[0].pinnedAt, undefined);

  const afterDelete = deleteLeadNoteById(unpinnedRes.nextNotes, 'n1');
  assert.deepEqual(
    afterDelete.map((n) => n.id),
    ['n2']
  );
});
