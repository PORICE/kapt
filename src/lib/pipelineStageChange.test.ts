import assert from 'node:assert/strict';
import test from 'node:test';
import type { Lead, TimelineItem } from '../types/expolead';
import { getPipelineStagePatch, type PipelineStageChange } from './pipelineStageChange.ts';

const move: PipelineStageChange = {
  id: 'first-move', leadId: 'lead-1', from: 'new', to: 'assigned', fromLabel: 'New', toLabel: 'Assigned',
};
const undo: PipelineStageChange = {
  id: 'undo-1', leadId: move.leadId, from: move.to, to: move.from, fromLabel: move.toLabel, toLabel: move.fromLabel, undoOf: move.id,
};
const note: TimelineItem = { id: 'note', label: 'Note added', detail: 'A teammate added context', timestamp: 'Today' };

test('restores the prior stage and preserves activity added after the move', () => {
  const moved = getPipelineStagePatch({ stage: 'new', timeline: [] }, move)!;
  const updated = { ...moved, timeline: [...moved.timeline, note] };
  const restored = getPipelineStagePatch(updated, undo)!;
  assert.equal(restored.stage, 'new');
  assert.equal(restored.timeline[1], note);
  assert.equal(restored.timeline.at(-1)?.label, 'Pipeline Stage Move Undone');
  assert.equal(getPipelineStagePatch(restored, undo), null);
});

test('skips missing leads, changed stages, and later moves that returned to the same stage', () => {
  const moved = getPipelineStagePatch({ stage: 'new', timeline: [] }, move)!;
  const changed = getPipelineStagePatch(moved, { ...move, id: 'teammate-1', from: 'assigned', to: 'contacted' })!;
  const returned = getPipelineStagePatch(changed, { ...move, id: 'teammate-2', from: 'contacted' })!;
  assert.equal(getPipelineStagePatch(undefined, undo), null);
  assert.equal(getPipelineStagePatch(changed, undo), null);
  assert.equal(returned.stage, move.to);
  assert.equal(getPipelineStagePatch(returned, undo), null);
});

test('keeps the activity timeline within the document limit', () => {
  const lead: Pick<Lead, 'stage' | 'timeline'> = {
    stage: 'new', timeline: Array.from({ length: 100 }, (_, index) => ({ ...note, id: `note-${index}` })),
  };
  const patch = getPipelineStagePatch(lead, move)!;
  assert.equal(patch.timeline.length, 100);
  assert.equal(patch.timeline[0].id, 'note-1');
  assert.equal(patch.timeline.at(-1)?.id, move.id);
});
