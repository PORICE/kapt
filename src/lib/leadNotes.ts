import type { LeadNote } from '../types/expolead';

export const MAX_LEAD_NOTES = 50;

/**
 * Returns notes ordered with pinned remarks first (most recently pinned first),
 * followed by unpinned remarks in reverse insertion order (newest first).
 */
export function sortLeadNotes(notes: LeadNote[] = []): LeadNote[] {
  const indexed = notes.map((note, idx) => ({ note, idx }));

  const pinned = indexed
    .filter((entry) => Boolean(entry.note.pinned))
    .sort((a, b) => {
      const aTime = a.note.pinnedAt ? Date.parse(a.note.pinnedAt) : 0;
      const bTime = b.note.pinnedAt ? Date.parse(b.note.pinnedAt) : 0;
      if (!Number.isNaN(aTime) && !Number.isNaN(bTime) && bTime !== aTime) {
        return bTime - aTime;
      }
      return b.idx - a.idx;
    })
    .map((entry) => entry.note);

  const unpinned = indexed
    .filter((entry) => !entry.note.pinned)
    .sort((a, b) => b.idx - a.idx)
    .map((entry) => entry.note);

  return [...pinned, ...unpinned];
}

export function getPinnedLeadNotes(notes: LeadNote[] = []): LeadNote[] {
  return sortLeadNotes(notes).filter((note) => Boolean(note.pinned));
}

export function getPrimaryPinnedNote(notes: LeadNote[] = []): LeadNote | null {
  return getPinnedLeadNotes(notes)[0] || null;
}

export function addQuickLeadNote(
  notes: LeadNote[] = [],
  input: {
    text: string;
    author: string;
    pin?: boolean;
    createdAt?: string;
    pinnedAtIso?: string;
  }
): { nextNotes: LeadNote[]; createdNote: LeadNote; trimmedOldest: boolean } {
  const cleanText = input.text.trim();
  const cleanAuthor = input.author.trim() || 'Team Member';
  const nowIso = input.pinnedAtIso || new Date().toISOString();
  const createdAt =
    input.createdAt ||
    new Date().toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

  const createdNote: LeadNote = {
    id: `n_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    author: cleanAuthor,
    text: cleanText,
    createdAt,
    ...(input.pin ? { pinned: true, pinnedAt: nowIso } : {}),
  };

  let working = [...notes, createdNote];
  let trimmedOldest = false;

  if (working.length > MAX_LEAD_NOTES) {
    trimmedOldest = true;
    // Prefer dropping the oldest unpinned note before dropping pinned notes
    while (working.length > MAX_LEAD_NOTES) {
      const oldestUnpinnedIdx = working.findIndex(
        (n, idx) => idx < working.length - 1 && !n.pinned
      );
      if (oldestUnpinnedIdx !== -1) {
        working.splice(oldestUnpinnedIdx, 1);
      } else {
        working = working.slice(working.length - MAX_LEAD_NOTES);
        break;
      }
    }
  }

  return {
    nextNotes: working,
    createdNote,
    trimmedOldest,
  };
}

export function togglePinLeadNote(
  notes: LeadNote[] = [],
  noteId: string,
  pinnedAtIso = new Date().toISOString()
): { nextNotes: LeadNote[]; pinned: boolean } {
  let resultPinned = false;
  const nextNotes = notes.map((note) => {
    if (note.id !== noteId) return note;
    const nextPinned = !note.pinned;
    resultPinned = nextPinned;
    if (nextPinned) {
      return {
        ...note,
        pinned: true,
        pinnedAt: pinnedAtIso,
      };
    }
    const { pinned: _removedPinned, pinnedAt: _removedPinnedAt, ...rest } = note;
    return rest;
  });

  return { nextNotes, pinned: resultPinned };
}

export function deleteLeadNoteById(
  notes: LeadNote[] = [],
  noteId: string
): LeadNote[] {
  return notes.filter((note) => note.id !== noteId);
}
