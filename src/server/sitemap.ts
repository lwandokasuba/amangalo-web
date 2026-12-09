import 'server-only';
import { unstable_cache } from 'next/cache';
import { adminDb } from './firebaseAdmin';
import { isListedVenue } from '@/lib/venues/types';
import { COLLECTIONS } from './repo';
import { VENUE_COLLECTIONS } from './venueRepo';

export interface SitemapEntry { path: string; updatedAt: number }

/** Public competitions and listed venues (newest 5000 of each), for sitemap.xml. Mirrors the browse pages' filters.
 * Hourly, with no list tags: those clear on every score update, and crawlers don't need it that fresh. */
export const sitemapEntries = unstable_cache(async (): Promise<SitemapEntry[]> => {
  const [comps, venues] = await Promise.all([
    adminDb.collection(COLLECTIONS.competitions).where('visibility', '==', 'public')
      .select('slug', 'updatedAt').orderBy('createdAt', 'desc').limit(5000).get(),
    adminDb.collection(VENUE_COLLECTIONS.venues).where('visibility', '==', 'public').where('status', '==', 'active')
      .select('slug', 'updatedAt', 'visibility', 'status', 'ownerIsAnonymous').orderBy('createdAt', 'desc').limit(5000).get(),
  ]);
  return [
    ...comps.docs.map((d) => ({ path: `/competitions/${d.get('slug')}`, updatedAt: d.get('updatedAt') as number })),
    ...venues.docs.filter((d) => isListedVenue(d.data() as Parameters<typeof isListedVenue>[0])).map((d) => ({ path: `/venues/${d.get('slug')}`, updatedAt: d.get('updatedAt') as number })),
  ];
}, ['sitemap'], { revalidate: 3600 });
