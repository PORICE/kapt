import type { Lead, LeadStage } from '../types/expolead';

export interface PipelineStageChange {
  id: string;
  leadId: string;
  from: LeadStage;
  to: LeadStage;
  fromLabel: string;
  toLabel: string;
  undoOf?: string;
}

const stageUpdated = 'Pipeline Stage Updated';
const stageUndone = 'Pipeline Stage Move Undone';

export function getPipelineStagePatch(
  lead: Pick<Lead, 'stage' | 'timeline'> | undefined,
  change: PipelineStageChange,
): Pick<Lead, 'stage' | 'timeline'> | null {
  if (lead?.stage !== change.from) return null;
  const timeline = lead.timeline || [];
  if (change.undoOf) {
    const latestMove = [...timeline].reverse().find((item) => item.label === stageUpdated || item.label === stageUndone);
    if (latestMove?.id !== change.undoOf) return null;
  }

  return {
    stage: change.to,
    timeline: [...timeline.slice(-99), {
      id: change.id,
      label: change.undoOf ? stageUndone : stageUpdated,
      detail: `Moved from ${change.fromLabel} to ${change.toLabel}`,
      timestamp: 'Just now',
    }],
  };
}
