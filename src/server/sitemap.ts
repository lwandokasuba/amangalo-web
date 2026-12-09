import 'server-only';
import { unstable_cache } from 'next/cache';
import { adminDb } from './firebaseAdmin';
import { COLLECTIONS } from './repo';
import { VENUE_COLLECTIONS, VENUE_LIST_TAG } from './venueRepo';

export interface SitemapEntry { path: string; updatedAt: number }

/** Every public competition and listed venue, for sitemap.xml. Mirrors the browse pages' filters. */
export const sitemapEntries = unstable_cache(async (): Promise<SitemapEntry[]> => {
  const [comps, venues] = await Promise.all([
    adminDb.collection(COLLECTIONS.competitions).where('visibility', '==', 'public')
      .select('slug', 'updatedAt').limit(5000).get(),
    adminDb.collection(VENUE_COLLECTIONS.venues).where('visibility', '==', 'public').where('status', '==', 'active')
      .select('slug', 'updatedAt', 'ownerIsAnonymous').limit(5000).get(),
  ]);
  return [
    ...comps.docs.map((d) => ({ path: `/competitions/${d.get('slug')}`, updatedAt: d.get('updatedAt') as number })),
    ...venues.docs.filter((d) => !d.get('ownerIsAnonymous')).map((d) => ({ path: `/venues/${d.get('slug')}`, updatedAt: d.get('updatedAt') as number })),
  ];
}, ['sitemap'], { tags: [VENUE_LIST_TAG], revalidate: 3600 });
