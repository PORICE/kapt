import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { Lead, LeadNote } from '../types/expolead';
import {
  addQuickLeadNote,
  deleteLeadNoteById,
  sortLeadNotes,
  togglePinLeadNote,
} from '../lib/leadNotes';
import { MOTION, prefersReducedMotion } from '../lib/motion';
import {
  ArrowRight,
  Pin,
  PinOff,
  StickyNote,
  Trash2,
  X,
} from './ui/icons';

interface QuickNotesDrawerProps {
  lead: Lead | null;
  authorName: string;
  onClose: () => void;
  onOpenFullProfile: (lead: Lead) => void;
  onUpdateLead: (
    leadId: string,
    patch: Partial<Lead>,
    auditAction?: string
  ) => Promise<void>;
  onToast: (
    title: string,
    kind?: 'success' | 'error' | 'warning' | 'info',
    description?: string
  ) => void;
}

const QUICK_REMARK_STARTERS = [
  'Send pricing quote',
  'Call tomorrow morning',
  'Book technical demo',
  'Share product specs',
];

export function QuickNotesDrawer({
  lead,
  authorName,
  onClose,
  onOpenFullProfile,
  onUpdateLead,
  onToast,
}: QuickNotesDrawerProps) {
  const [draft, setDraft] = useState('');
  const [pinOnSave, setPinOnSave] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyNoteId, setBusyNoteId] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const reduceMotion = prefersReducedMotion();

  useEffect(() => {
    if (!lead) return;
    setDraft('');
    const hasPinned = (lead.notes || []).some((note) => Boolean(note.pinned));
    setPinOnSave(!hasPinned);

    const focusTimer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 60);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [lead?.id, onClose]);

  const sortedNotes = useMemo(
    () => sortLeadNotes(lead?.notes || []),
    [lead?.notes]
  );
  const pinnedNotes = useMemo(
    () => sortedNotes.filter((note) => Boolean(note.pinned)),
    [sortedNotes]
  );
  const regularNotes = useMemo(
    () => sortedNotes.filter((note) => !note.pinned),
    [sortedNotes]
  );

  const handleSaveRemark = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!lead || !draft.trim() || saving) return;
    setSaving(true);
    try {
      const { nextNotes } = addQuickLeadNote(lead.notes || [], {
        text: draft,
        author: authorName,
        pin: pinOnSave,
      });

      const nextTimeline = [
        ...(lead.timeline || []),
        {
          id: `tl_${Date.now().toString(36)}`,
          label: pinOnSave ? 'Pinned Follow-Up Remark' : 'Follow-Up Remark Added',
          detail: draft.trim().slice(0, 80),
          timestamp: new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          }),
        },
      ].slice(-100);

      await onUpdateLead(
        lead.id,
        { notes: nextNotes, timeline: nextTimeline },
        pinOnSave ? 'Pinned Follow-Up Remark' : 'Follow-Up Remark Added'
      );
      setDraft('');
      onToast(
        pinOnSave ? 'Follow-up remark saved & pinned to row' : 'Follow-up remark saved',
        'success'
      );
      inputRef.current?.focus();
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePin = async (note: LeadNote) => {
    if (!lead || busyNoteId) return;
    setBusyNoteId(note.id);
    try {
      const { nextNotes, pinned } = togglePinLeadNote(lead.notes || [], note.id);
      await onUpdateLead(
        lead.id,
        { notes: nextNotes },
        pinned ? 'Remark Pinned' : 'Remark Unpinned'
      );
      onToast(pinned ? 'Remark pinned to table row' : 'Remark unpinned', 'info');
    } finally {
      setBusyNoteId(null);
    }
  };

  const handleDeleteNote = async (noteId: string) => {
    if (!lead || busyNoteId) return;
    setBusyNoteId(noteId);
    try {
      const nextNotes = deleteLeadNoteById(lead.notes || [], noteId);
      await onUpdateLead(lead.id, { notes: nextNotes }, 'Follow-Up Remark Deleted');
      onToast('Remark removed', 'info');
    } finally {
      setBusyNoteId(null);
    }
  };

  return (
    <AnimatePresence>
      {lead && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={`Quick notes for ${lead.fullName}`}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{
              duration: reduceMotion ? 0 : MOTION.durations.overlay / 1000,
              ease: [0.16, 1, 0.3, 1],
            }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-[1px]"
          />

          <motion.aside
            initial={reduceMotion ? { opacity: 0 } : { x: '100%' }}
            animate={reduceMotion ? { opacity: 1 } : { x: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { x: '100%' }}
            transition={{
              duration: reduceMotion ? 0 : MOTION.durations.sheet / 1000,
              ease: [0.32, 0.72, 0, 1],
            }}
            className="relative z-10 w-full max-w-md h-full bg-white dark:bg-[var(--dark-surface)] border-l border-slate-200 dark:border-slate-800 shadow-[var(--shadow-lg)] flex flex-col overflow-hidden"
          >
            {/* Header */}
            <header className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <StickyNote className="w-3.5 h-3.5 text-[var(--brand)]" />
                  <span>Quick follow-up notes</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular">{sortedNotes.length} saved</span>
                </div>
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white truncate mt-0.5">
                  {lead.fullName}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {[lead.company || 'Individual', lead.position, lead.phone ? `${lead.countryCode} ${lead.phone}`.trim() : lead.email]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close quick notes drawer"
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </header>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* Immediate Remark Composer */}
              <form
                onSubmit={handleSaveRemark}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[var(--dark-page)] p-3.5 space-y-3"
              >
                <label
                  htmlFor="quick-note-textarea"
                  className="block text-xs font-semibold text-slate-900 dark:text-white"
                >
                  New follow-up remark
                </label>
                <textarea
                  id="quick-note-textarea"
                  ref={inputRef}
                  rows={3}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                      e.preventDefault();
                      void handleSaveRemark();
                    }
                  }}
                  placeholder="Type immediate stand follow-up notes, next actions, or commitments..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--dark-surface)] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-[var(--brand)]/30 focus:border-[var(--brand)] resize-none"
                />

                {/* One-tap Remark Starters */}
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_REMARK_STARTERS.map((starter) => (
                    <button
                      key={starter}
                      type="button"
                      onClick={() => {
                        setDraft((prev) =>
                          prev.trim() ? `${prev.trim()} — ${starter}` : starter
                        );
                        inputRef.current?.focus();
                      }}
                      className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[var(--dark-surface)] text-[11px] text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600 hover:text-slate-900 dark:hover:text-white transition-colors"
                    >
                      + {starter}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    aria-pressed={pinOnSave}
                    onClick={() => setPinOnSave((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition-colors ${
                      pinOnSave
                        ? 'border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[var(--dark-surface)] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Pin className="w-3.5 h-3.5" />
                    {pinOnSave ? 'Pinned to row' : 'Pin to row'}
                  </button>

                  <button
                    type="submit"
                    disabled={!draft.trim() || saving}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--brand)] text-[var(--brand-foreground)] text-xs font-semibold hover:bg-[var(--brand-hover)] disabled:opacity-50 whitespace-nowrap"
                  >
                    {saving ? 'Saving...' : 'Save remark'}
                  </button>
                </div>
              </form>

              {/* Pinned Remarks */}
              {pinnedNotes.length > 0 && (
                <section className="space-y-2.5" aria-label="Pinned remarks">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                      <Pin className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                      Pinned to lead row
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
                      {pinnedNotes.length}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {pinnedNotes.map((note) => (
                      <article
                        key={note.id}
                        className="rounded-xl border border-amber-200/90 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/25 p-3.5 space-y-2 text-xs"
                      >
                        <p className="text-slate-900 dark:text-slate-100 leading-relaxed whitespace-pre-wrap">
                          {note.text}
                        </p>
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="truncate">
                            {note.author} · {note.createdAt}
                          </span>
                          <div className="inline-flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={busyNoteId === note.id}
                              onClick={() => void handleTogglePin(note)}
                              title="Unpin remark from table row"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md hover:bg-amber-100 dark:hover:bg-amber-900/40 text-amber-800 dark:text-amber-300 font-medium disabled:opacity-50"
                            >
                              <PinOff className="w-3 h-3" />
                              Unpin
                            </button>
                            <button
                              type="button"
                              disabled={busyNoteId === note.id}
                              onClick={() => void handleDeleteNote(note.id)}
                              aria-label="Delete remark"
                              className="p-1.5 rounded-md hover:bg-red-50 dark:hover:bg-red-950/40 text-slate-400 hover:text-red-600 disabled:opacity-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              )}

              {/* Other Remarks */}
              <section className="space-y-2.5" aria-label="Follow-up history">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {pinnedNotes.length > 0 ? 'Earlier remarks' : 'Follow-up remarks'}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
                    {regularNotes.length}
                  </span>
                </div>

                {regularNotes.length === 0 && pinnedNotes.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    No follow-up remarks yet. Type an immediate note above and pin it so your team sees it right in the table.
                  </div>
                ) : regularNotes.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    All remarks for this lead are currently pinned above.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {regularNotes.map((note) => (
                      <article
                        key={note.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--dark-page)] p-3.5 space-y-2 text-xs"
                      >
                        <p className="text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                          {note.text}
                        </p>
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="truncate">
                            {note.author} · {note.createdAt}
                          </span>
                          <div className="inline-flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={busyNoteId === note.id}
                              onClick={() => void handleTogglePin(note)}
                              title="Pin remark to table row"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium disabled:opacity-50"
                            >
                              <Pin className="w-3 h-3" />
                              Pin
                            </button>
                            <button
                              type="button"
                              disabled={busyNoteId === note.id}
                              onClick={() => void handleDeleteNote(note.id)}
                              aria-label="Delete remark"
                              className="p-1.5 rounded-md hover:bg-red-50 dark:hover:bg-red-950/40 text-slate-400 hover:text-red-600 disabled:opacity-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            </div>

            {/* Footer */}
            <footer className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[var(--dark-page)] flex items-center justify-between gap-3 shrink-0">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Cmd/Ctrl + Enter to save
              </span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenFullProfile(lead);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand)] hover:underline"
              >
                Open full profile
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </footer>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
