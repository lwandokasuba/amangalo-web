/** The public origin, for metadataBase, canonical URLs, the sitemap and JSON-LD. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/$/, '');

export const SITE_NAME = 'Amangalo';

/** An absolute URL on this site. */
export const absoluteUrl = (path: string) => new URL(path, SITE_URL).toString();

/** Link-preview defaults; a page that sets its own openGraph spreads these first (Next doesn't merge them). */
export const OG_BASE = { siteName: SITE_NAME, locale: 'en_ZM', type: 'website', url: './' } as const;

/** App icon URLs. Bump the version when the icon changes: the PNGs are cached for a year. */
export const iconUrl = (size: 180 | 192 | 512) => `/icons/${size}?v=2`;
