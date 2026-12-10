import { useEffect, useState } from 'react';
import { doc, getDocFromServer } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { createDemoDataset } from '../lib/demoData';
import { prepareSampleTestPage, readSampleTestPage } from '../lib/campaignTestPage';
import { getPublicPageMode } from '../lib/pageSchedule';
import type { PublicPage } from '../types/expolead';
import { PublicVisitorPage } from './PublicVisitorPage';

function findSamplePage(slug: string): PublicPage | null {
  const sample = createDemoDataset({ uid: 'sample-viewer', displayName: 'Sample workspace' });
  const campaign = sample.campaigns.find((item) => item.slug === slug);
  const page = sample.pages.find((item) => item.id === campaign?.pageId);
  return campaign && page ? prepareSampleTestPage(campaign, page) : null;
}

export function CampaignTestPage({ slug, sample }: { slug: string; sample: boolean }) {
  const [page, setPage] = useState<PublicPage | null>();
  const [failedToLoad, setFailedToLoad] = useState(false);

  useEffect(() => {
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(slug)) {
      setPage(null);
      return;
    }
    if (sample) {
      setPage(readSampleTestPage(slug) || findSamplePage(slug));
      return;
    }

    let active = true;
    getDocFromServer(doc(db, 'publicPages', slug)).then((snapshot) => {
      if (active) setPage(snapshot.exists() ? snapshot.data() as PublicPage : null);
    }).catch(() => {
      if (!active) return;
      setFailedToLoad(true);
      setPage(null);
    });
    return () => { active = false; };
  }, [slug, sample]);

  return (
    <main>
      <div className="campaign-test-banner">
        <strong>{sample ? 'Sample campaign test' : 'Campaign test mode'}</strong>
        {page?.campaignName && <span>{page.campaignName}</span>}
        <p>Use sample contact details. This page does not record scans, create leads, or send messages.</p>
        {page && getPublicPageMode(page.schedule) === 'meetings' && <p>The published schedule currently shows the meeting page. This test opens the lead form.</p>}
      </div>
      {page ? <PublicVisitorPage page={page} isTest modeOverride="visitor" /> : (
        <div className="mx-auto max-w-lg px-5 py-12 text-center" role="status">
          {page === undefined ? 'Opening test form…' : failedToLoad
            ? 'Couldn’t load the published form. Check your connection and reload this page.'
            : 'No published form was found for this QR. Publish the visitor page for this campaign and try again.'}
        </div>
      )}
    </main>
  );
}
