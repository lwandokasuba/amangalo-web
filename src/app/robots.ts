import type { MetadataRoute } from 'next';
import { absoluteUrl } from '@/lib/site';

/**
 * Public competitions and venues are crawlable. Signed-in, private-link and staff pages are not.
 * Pages that are merely uninteresting (sign-in, join, create) stay crawlable so crawlers see their noindex.
 * /api stays open: public pages load slots and photos from it in the browser, and it has no pages to index.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/dashboard', '/profile', '/b/', '/invite/', '/venues/invite/', '/c/*/claim/', '/m/',
        '/competitions/*/manage', '/venues/*/manage', '/venues/*/desk', '/venues/*/calendar', '/venues/*/people', '/venues/*/money', '/venues/all', '/organise', '/matches', '/bookings', '/following',
      ],
    },
    sitemap: absoluteUrl('/sitemap.xml'),
  };
}
