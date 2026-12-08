import type { ResourceLink, ScoreCategory, ScoringRules } from '../types/expolead';

export const DEFAULT_SCORING_RULES: ScoringRules = {
  seniorityPoints: 22,
  companyPoints: 12,
  quotationInterestPoints: 24,
  resourcePerItemPoints: 10,
  qualifyingAnswerPoints: 12,
  durationMaxPoints: 18,
  highIntentResourceBonus: 6,
  smartScoringEnabled: true,
  hotThreshold: 75,
  warmThreshold: 45,
};

const SENIOR_KEYWORDS = [
  'ceo',
  'cto',
  'cfo',
  'coo',
  'director',
  'vp',
  'vice president',
  'head',
  'founder',
  'owner',
  'partner',
  'manager',
  'lead',
  'procurement',
];

const HIGH_INTENT_KEYWORDS = [
  'quotation',
  'quote',
  'pricing',
  'demo',
  'meeting',
  'enterprise',
  'custom',
  'proposal',
];

export type ResourceIntentTier = 'booking' | 'commercial' | 'technical' | 'media' | 'awareness';

export function classifyResourceIntent(
  label: string,
  catalogItem?: ResourceLink
): { tier: ResourceIntentTier; weightMultiplier: number; tierLabel: string } {
  const lower = label.toLowerCase();
  const type = catalogItem?.type;

  if (
    type === 'booking' ||
    /\b(book|schedule|meeting|demo|consultation|call|appointment|stand visit)\b/.test(lower)
  ) {
    return { tier: 'booking', weightMultiplier: 1.7, tierLabel: 'Meeting / Demo' };
  }

  if (
    type === 'price_list' ||
    /\b(price|pricing|moq|quote|quotation|rate|cost|proposal|tender|roi|commercial)\b/.test(lower)
  ) {
    return { tier: 'commercial', weightMultiplier: 1.5, tierLabel: 'Commercial / Pricing' };
  }

  if (
    type === 'catalogue' ||
    type === 'product' ||
    /\b(spec|specification|technical|datasheet|data sheet|cad|catalogue|catalog|manual|api|architecture)\b/.test(
      lower
    )
  ) {
    return { tier: 'technical', weightMultiplier: 1.1, tierLabel: 'Technical / Catalogue' };
  }

  if (type === 'video' || /\b(video|walkthrough|webinar|case stud|tour)\b/.test(lower)) {
    return { tier: 'media', weightMultiplier: 0.9, tierLabel: 'Walkthrough / Case Study' };
  }

  return { tier: 'awareness', weightMultiplier: 0.55, tierLabel: 'General Brochure' };
}

export function scoreInteractionDuration(
  durationSeconds?: number,
  maxBonus = 18
): { points: number; label: string | null; engagementBand: string } {
  if (durationSeconds === undefined || durationSeconds === null || Number.isNaN(durationSeconds) || durationSeconds < 0) {
    return { points: 0, label: null, engagementBand: 'Not measured' };
  }

  const secs = Math.round(durationSeconds);
  if (secs < 10) {
    return {
      points: -5,
      label: `Brief scan (${secs}s · -5)`,
      engagementBand: 'Brief (<10s)',
    };
  }
  if (secs < 30) {
    const pts = Math.max(2, Math.round(maxBonus * 0.15));
    return {
      points: pts,
      label: `Quick capture (${secs}s · +${pts})`,
      engagementBand: 'Quick (10–29s)',
    };
  }
  if (secs < 90) {
    const pts = Math.max(5, Math.round(maxBonus * 0.45));
    return {
      points: pts,
      label: `Focused review (${formatDuration(secs)} · +${pts})`,
      engagementBand: 'Focused (30–89s)',
    };
  }
  if (secs < 240) {
    const pts = Math.max(10, Math.round(maxBonus * 0.78));
    return {
      points: pts,
      label: `Deep evaluation (${formatDuration(secs)} · +${pts})`,
      engagementBand: 'Deep (1.5–4m)',
    };
  }

  return {
    points: maxBonus,
    label: `Extended engagement (${formatDuration(secs)} · +${maxBonus})`,
    engagementBand: 'Extended (4m+)',
  };
}

export function formatDuration(seconds?: number): string {
  if (seconds === undefined || seconds === null || seconds < 0) return '—';
  const s = Math.round(seconds);
  if (s < 60) return `${s}s`;
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
}

export function calculateLeadScore(
  input: {
    position?: string;
    company?: string;
    interests?: string[];
    requestedResources?: string[];
    answers?: Record<string, string>;
    interactionDurationSeconds?: number;
    resourceCatalog?: ResourceLink[];
  },
  rules: ScoringRules = DEFAULT_SCORING_RULES
): { score: number; category: ScoreCategory; breakdown: string[] } {
  const smartEnabled = rules.smartScoringEnabled !== false;
  let score = 10; // Base capture points
  const breakdown: string[] = ['Base capture (+10)'];

  const posLower = (input.position || '').toLowerCase();
  if (posLower && SENIOR_KEYWORDS.some((kw) => posLower.includes(kw))) {
    score += rules.seniorityPoints;
    breakdown.push(`Decision-maker title (+${rules.seniorityPoints})`);
  } else if (posLower) {
    score += 7;
    breakdown.push('Job title provided (+7)');
  }

  if (input.company && input.company.trim().length > 1) {
    score += rules.companyPoints;
    breakdown.push(`Verified company (+${rules.companyPoints})`);
  }

  const interests = input.interests || [];
  const hasHighIntentInterest = interests.some((item) =>
    HIGH_INTENT_KEYWORDS.some((kw) => item.toLowerCase().includes(kw))
  );
  if (hasHighIntentInterest) {
    score += rules.quotationInterestPoints;
    breakdown.push(`High-intent interest (+${rules.quotationInterestPoints})`);
  } else if (interests.length > 0) {
    score += 8;
    breakdown.push('Topic interest selected (+8)');
  }

  const requested = input.requestedResources || [];
  let hasHighIntentResource = false;
  let hasTechnicalResource = false;

  if (requested.length > 0) {
    if (smartEnabled) {
      let resourcePoints = 0;
      const tierDetails: string[] = [];
      const bonusBoost = rules.highIntentResourceBonus ?? 6;

      for (const resLabel of requested) {
        const catalogMatch = input.resourceCatalog?.find(
          (r) => r.label.toLowerCase() === resLabel.toLowerCase()
        );
        const classified = classifyResourceIntent(resLabel, catalogMatch);
        let pts = Math.round(rules.resourcePerItemPoints * classified.weightMultiplier);
        if (classified.tier === 'booking' || classified.tier === 'commercial') {
          hasHighIntentResource = true;
          pts = Math.round((rules.resourcePerItemPoints + bonusBoost * 0.5) * classified.weightMultiplier);
        } else if (classified.tier === 'technical') {
          hasTechnicalResource = true;
        }
        resourcePoints += pts;
        tierDetails.push(`${classified.tierLabel} +${pts}`);
      }

      if (hasHighIntentResource && hasTechnicalResource) {
        resourcePoints += 4;
        tierDetails.push('Buyer-pack synergy +4');
      }

      const cappedResourcePts = Math.min(38, resourcePoints);
      score += cappedResourcePts;
      breakdown.push(
        `Specific resources (${tierDetails.slice(0, 3).join(', ')}) (+${cappedResourcePts})`
      );
    } else {
      const pts = Math.min(30, requested.length * rules.resourcePerItemPoints);
      score += pts;
      breakdown.push(`${requested.length} resource(s) requested (+${pts})`);
    }
  }

  if (smartEnabled) {
    const durationResult = scoreInteractionDuration(
      input.interactionDurationSeconds,
      rules.durationMaxPoints ?? 18
    );
    if (durationResult.label) {
      score += durationResult.points;
      breakdown.push(durationResult.label);
    }

    if (
      input.interactionDurationSeconds !== undefined &&
      input.interactionDurationSeconds >= 60 &&
      hasHighIntentResource
    ) {
      score += 4;
      breakdown.push('Engaged commercial buyer signal (+4)');
    }
  }

  const answerCount = Object.values(input.answers || {}).filter((v) => v && v.trim().length > 0).length;
  if (answerCount > 0) {
    score += rules.qualifyingAnswerPoints;
    breakdown.push(`Qualifying response (+${rules.qualifyingAnswerPoints})`);
  }

  const bounded = Math.min(100, Math.max(0, Math.round(score)));
  let category: ScoreCategory = 'cold';
  if (bounded >= rules.hotThreshold) category = 'hot';
  else if (bounded >= rules.warmThreshold) category = 'warm';
  else if (bounded < 20) category = 'unqualified';

  return { score: bounded, category, breakdown };
}
