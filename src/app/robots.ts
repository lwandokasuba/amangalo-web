import type { MetadataRoute } from 'next';
import { absoluteUrl } from '@/lib/site';

/**
 * Public competitions and venues are crawlable. Signed-in, private-link and staff pages are not.
 * Pages that are merely uninteresting (sign-in, join, create) stay crawlable so crawlers see their noindex.
 * Venue photos under /api stay open: venue pages and link previews use them.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: ['/', '/api/venues/*/photos/'],
      disallow: [
        '/api/', '/dashboard', '/profile', '/b/', '/invite/', '/venues/invite/', '/c/*/claim/',
        '/competitions/*/manage', '/venues/*/manage', '/venues/*/desk',
      ],
    },
    sitemap: absoluteUrl('/sitemap.xml'),
  };
}
