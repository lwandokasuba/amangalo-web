/** The public origin, for metadataBase, canonical URLs, the sitemap and JSON-LD. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/$/, '');

export const SITE_NAME = 'Amangalo';

/** An absolute URL on this site. */
export const absoluteUrl = (path: string) => new URL(path, SITE_URL).toString();
