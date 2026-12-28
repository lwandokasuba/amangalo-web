import type { Metadata } from 'next';
import { ManageVenue } from '@/components/venues/ManageVenue';
import { venueForPage } from '@/server/venuePage';

export const metadata: Metadata = { title: 'Venue settings', robots: { index: false } };
export const dynamic = 'force-dynamic';

export default async function ManageVenuePage({ params }: { params: { slug: string } }) {
  return <ManageVenue venue={await venueForPage(params.slug)} />;
}
