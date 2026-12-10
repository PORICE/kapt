import type { Campaign, EventItem, Lead } from '../types/expolead';

export const MAX_LEAD_TAGS = 10;
export const MAX_TAG_LENGTH = 40;

export interface SegmentationOption {
  label: string;
  count: number;
  kind?: 'booth' | 'placement';
}

export interface SegmentationOptions {
  interests: SegmentationOption[];
  standLocations: SegmentationOption[];
  tags: SegmentationOption[];
}

export interface LeadSegmentFilters {
  interests: string[];
  locations: string[];
  tags: string[];
}

export function normalizeTagLabel(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, MAX_TAG_LENGTH);
}

export function dedupeTags(tags: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of tags) {
    const clean = normalizeTagLabel(raw);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(clean);
    if (result.length >= MAX_LEAD_TAGS) break;
  }
  return result;
}

export function getLeadStandLocations(
  lead: Pick<Lead, 'eventId' | 'campaignId' | 'campaignName'>,
  campaigns: Campaign[],
  events: EventItem[]
): string[] {
  const locations: string[] = [];
  const seen = new Set<string>();
  const pushUnique = (val?: string) => {
    const clean = (val || '').trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    locations.push(clean);
  };

  const campaign = campaigns.find((c) => c.id === lead.campaignId);
  const event = events.find((e) => e.id === lead.eventId);

  if (campaign?.placement) pushUnique(campaign.placement);
  if (event?.boothNumber) pushUnique(event.boothNumber);
  if (locations.length === 0 && lead.campaignName) {
    pushUnique(lead.campaignName);
  }

  return locations;
}

export function buildSegmentationOptions(
  leads: Lead[],
  campaigns: Campaign[],
  events: EventItem[],
  activeFilters?: Partial<LeadSegmentFilters>
): SegmentationOptions {
  const interestCounts = new Map<string, { label: string; count: number }>();
  const locationCounts = new Map<string, { label: string; kind: 'booth' | 'placement'; count: number }>();
  const tagCounts = new Map<string, { label: string; count: number }>();

  for (const lead of leads) {
    const leadInterests = new Set<string>();
    for (const interest of lead.interests || []) {
      const clean = interest.trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (leadInterests.has(key)) continue;
      leadInterests.add(key);
      const existing = interestCounts.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        interestCounts.set(key, { label: clean, count: 1 });
      }
    }

    const campaign = campaigns.find((c) => c.id === lead.campaignId);
    const event = events.find((e) => e.id === lead.eventId);
    const seenLocs = new Set<string>();
    const addLoc = (raw: string | undefined, kind: 'booth' | 'placement') => {
      const clean = (raw || '').trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (seenLocs.has(key)) return;
      seenLocs.add(key);
      const existing = locationCounts.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        locationCounts.set(key, { label: clean, kind, count: 1 });
      }
    };
    addLoc(campaign?.placement, 'placement');
    addLoc(event?.boothNumber, 'booth');
    if (seenLocs.size === 0 && lead.campaignName) {
      addLoc(lead.campaignName, 'placement');
    }

    const seenTags = new Set<string>();
    for (const rawTag of lead.tags || []) {
      const clean = normalizeTagLabel(rawTag);
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (seenTags.has(key)) continue;
      seenTags.add(key);
      const existing = tagCounts.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        tagCounts.set(key, { label: clean, count: 1 });
      }
    }
  }

  for (const activeInterest of activeFilters?.interests || []) {
    const key = activeInterest.trim().toLowerCase();
    if (key && !interestCounts.has(key)) {
      interestCounts.set(key, { label: activeInterest.trim(), count: 0 });
    }
  }
  for (const activeLoc of activeFilters?.locations || []) {
    const key = activeLoc.trim().toLowerCase();
    if (key && !locationCounts.has(key)) {
      locationCounts.set(key, { label: activeLoc.trim(), kind: 'placement', count: 0 });
    }
  }
  for (const activeTag of activeFilters?.tags || []) {
    const key = activeTag.trim().toLowerCase();
    if (key && !tagCounts.has(key)) {
      tagCounts.set(key, { label: activeTag.trim(), count: 0 });
    }
  }

  const byCountThenName = <T extends { count: number; label: string }>(a: T, b: T) =>
    b.count - a.count || a.label.localeCompare(b.label);

  return {
    interests: Array.from(interestCounts.values()).sort(byCountThenName),
    standLocations: Array.from(locationCounts.values()).sort(byCountThenName),
    tags: Array.from(tagCounts.values()).sort(byCountThenName),
  };
}

export function matchesSegmentationFilters(
  lead: Lead,
  filters: LeadSegmentFilters,
  campaigns: Campaign[],
  events: EventItem[]
): boolean {
  if (filters.interests.length > 0) {
    const selected = new Set(filters.interests.map((x) => x.trim().toLowerCase()));
    const hasMatch = (lead.interests || []).some((i) => selected.has(i.trim().toLowerCase()));
    if (!hasMatch) return false;
  }

  if (filters.locations.length > 0) {
    const selected = new Set(filters.locations.map((x) => x.trim().toLowerCase()));
    const leadLocations = getLeadStandLocations(lead, campaigns, events);
    const hasMatch = leadLocations.some((loc) => selected.has(loc.toLowerCase()));
    if (!hasMatch) return false;
  }

  if (filters.tags.length > 0) {
    const selected = new Set(filters.tags.map((x) => x.trim().toLowerCase()));
    const hasMatch = (lead.tags || []).some((t) => selected.has(t.trim().toLowerCase()));
    if (!hasMatch) return false;
  }

  return true;
}

export function applyBatchTagMutation(
  existingTags: string[] | undefined,
  addTags: string[],
  removeTags: string[]
): { nextTags: string[]; truncated: boolean } {
  const removeSet = new Set(removeTags.map((t) => normalizeTagLabel(t).toLowerCase()).filter(Boolean));
  const kept = dedupeTags(existingTags || []).filter(
    (t) => !removeSet.has(t.toLowerCase())
  );

  const seen = new Set(kept.map((t) => t.toLowerCase()));
  const combined = [...kept];
  let truncated = false;

  for (const raw of addTags) {
    const clean = normalizeTagLabel(raw);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    if (combined.length >= MAX_LEAD_TAGS) {
      truncated = true;
      break;
    }
    seen.add(key);
    combined.push(clean);
  }

  return { nextTags: combined, truncated };
}

export function summarizeSelectionTags(
  selectedLeads: Lead[]
): { tag: string; count: number; total: number }[] {
  const total = selectedLeads.length;
  const map = new Map<string, { tag: string; count: number }>();

  for (const lead of selectedLeads) {
    const seen = new Set<string>();
    for (const raw of lead.tags || []) {
      const clean = normalizeTagLabel(raw);
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(key, { tag: clean, count: 1 });
      }
    }
  }

  return Array.from(map.values())
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
    .map((item) => ({ ...item, total }));
}

export function buildSuggestedTagGroups(
  leads: Lead[],
  campaigns: Campaign[],
  events: EventItem[]
): {
  workspaceTags: string[];
  interestAndLocationTags: string[];
} {
  const workspaceSet = new Map<string, string>();
  for (const lead of leads) {
    for (const raw of lead.tags || []) {
      const clean = normalizeTagLabel(raw);
      if (clean && !workspaceSet.has(clean.toLowerCase())) {
        workspaceSet.set(clean.toLowerCase(), clean);
      }
    }
  }

  const contextSet = new Map<string, string>();
  const pushContext = (raw?: string) => {
    const clean = normalizeTagLabel(raw || '');
    if (!clean) return;
    const key = clean.toLowerCase();
    if (!workspaceSet.has(key) && !contextSet.has(key)) {
      contextSet.set(key, clean);
    }
  };

  for (const lead of leads) {
    for (const interest of lead.interests || []) pushContext(interest);
  }
  for (const campaign of campaigns) {
    pushContext(campaign.placement);
  }
  for (const event of events) {
    pushContext(event.boothNumber);
  }

  return {
    workspaceTags: Array.from(workspaceSet.values()).sort((a, b) => a.localeCompare(b)),
    interestAndLocationTags: Array.from(contextSet.values()).sort((a, b) => a.localeCompare(b)),
  };
}
