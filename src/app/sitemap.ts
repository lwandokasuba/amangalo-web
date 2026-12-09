import type { MetadataRoute } from 'next';
import { absoluteUrl } from '@/lib/site';
import { sitemapEntries } from '@/server/sitemap';

export const dynamic = 'force-dynamic'; // read Firestore at request time, not during the build

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages: MetadataRoute.Sitemap = [
    { url: absoluteUrl('/'), changeFrequency: 'weekly', priority: 1 },
    { url: absoluteUrl('/competitions'), changeFrequency: 'hourly', priority: 0.8 },
    { url: absoluteUrl('/venues'), changeFrequency: 'daily', priority: 0.8 },
  ];
  try {
    const entries = await sitemapEntries();
    return [...pages, ...entries.map((e) => ({ url: absoluteUrl(e.path), lastModified: e.updatedAt ? new Date(e.updatedAt) : undefined }))];
  } catch (err) {
    console.error(err); // still serve the fixed pages
    return pages;
  }
}
