import type { Campaign, PublicPage, VisitorPage } from '../types/expolead';

const sampleKey = 'kapt_campaign_test_sample';
const sampleLifetimeMs = 30 * 60 * 1000;

export function prepareSampleTestPage(campaign: Campaign, page: VisitorPage): PublicPage {
  return {
    ...page,
    slug: campaign.slug,
    campaignId: campaign.id,
    eventId: campaign.eventId,
    campaignName: campaign.name,
    eventName: page.content.eventName,
    boothNumber: page.content.boothNumber,
    companyName: page.content.companyName,
    status: campaign.status === 'active' ? 'active' : 'paused',
  };
}

export function saveSampleTestPage(page: PublicPage): void {
  try {
    localStorage.setItem(sampleKey, JSON.stringify({ page, expiresAt: Date.now() + sampleLifetimeMs }));
  } catch {
    // The built-in sample is still available if storage is disabled or full.
  }
}

export function readSampleTestPage(slug: string): PublicPage | null {
  try {
    const snapshot = JSON.parse(localStorage.getItem(sampleKey) || 'null');
    if (snapshot?.expiresAt <= Date.now()) localStorage.removeItem(sampleKey);
    if (snapshot?.expiresAt > Date.now() && snapshot.page?.slug === slug) return snapshot.page as PublicPage;
  } catch {
    // Treat blocked storage or an invalid snapshot as a missing sample.
  }
  return null;
}
