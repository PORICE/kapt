import type { Workspace } from '../types/expolead';

export function createSettingsDraft(workspace: Workspace) {
  const preferences = workspace.integrations?.calendar_preferences;
  return {
    profile: { name: workspace.name, industry: workspace.industry || '', website: workspace.website || '', primaryContact: workspace.primaryContact || '', retentionDays: workspace.retentionDays || 365 },
    scoring: { ...workspace.scoringRules },
    preferences: {
      primaryChannel: workspace.primaryChannel,
      preferredProvider: ((preferences?.preferredProvider as string) === 'outlook' ? 'gmail' : preferences?.preferredProvider || 'google') as 'google' | 'gmail' | 'ask',
      defaultDurationMinutes: preferences?.defaultDurationMinutes || 30,
      includeBoothLocation: preferences?.includeBoothLocation !== false,
    },
  };
}
export type SettingsDraft = ReturnType<typeof createSettingsDraft>;
export const sameSettings = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function buildSettingsPatch(draft: SettingsDraft, saved: SettingsDraft, workspace: Workspace): Partial<Workspace> {
  const patch: Partial<Workspace> = {};
  if (!sameSettings(draft.profile, saved.profile)) Object.assign(patch, draft.profile);
  if (!sameSettings(draft.scoring, saved.scoring)) patch.scoringRules = draft.scoring;
  if (!sameSettings(draft.preferences, saved.preferences)) {
    const { primaryChannel, ...calendar } = draft.preferences;
    patch.primaryChannel = primaryChannel;
    patch.integrations = { ...workspace.integrations, calendar_preferences: { ...workspace.integrations?.calendar_preferences, ...calendar, connected: true } };
  }
  return patch;
}

export function validateSettingsDraft(draft: SettingsDraft): string | null {
  if (!draft.profile.name.trim()) return 'Enter a company name.';
  if (!Number.isInteger(draft.profile.retentionDays) || draft.profile.retentionDays < 30 || draft.profile.retentionDays > 3650) return 'Choose a retention period between 30 and 3,650 days.';
  if (Object.values(draft.scoring).some(value => typeof value === 'number' && (!Number.isFinite(value) || value < 0 || value > 100))) return 'Scoring weights and thresholds must be between 0 and 100.';
  if (draft.scoring.hotThreshold <= draft.scoring.warmThreshold) return 'The hot threshold must be higher than the warm threshold.';
  return null;
}
