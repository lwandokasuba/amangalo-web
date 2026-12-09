import { JsonLd } from '@/components/seo/JsonLd';
import { venueJsonLd } from '@/lib/seo';
import { getVenue, venueIdForSlug } from '@/server/venueRepo';

/** Structured data for public venues (the page itself 404s when the venue doesn't exist). */
export default async function VenueLayout({ children, params }: { children: React.ReactNode; params: { slug: string } }) {
  const id = await venueIdForSlug(params.slug);
  const venue = id ? await getVenue(id) : null;
  return (
    <>
      {venue?.visibility === 'public' ? <JsonLd data={venueJsonLd(venue)} /> : null}
      {children}
    </>
  );
}
