import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ManageVenue } from '@/components/venues/ManageVenue';
import { getVenue, venueIdForSlug } from '@/server/venueRepo';

export const metadata: Metadata = { title: 'Manage venue', robots: { index: false } };
export const dynamic = 'force-dynamic';

export default async function ManageVenuePage({ params }: { params: { slug: string } }) {
  const id = await venueIdForSlug(params.slug);
  const venue = id ? await getVenue(id) : null;
  if (!venue) notFound();
  return <ManageVenue venue={venue} />;
}
