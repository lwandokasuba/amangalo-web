import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Desk } from '@/components/venues/desk/Desk';
import { upcomingDates } from '@/lib/venues/availability';
import { addDays, todayIn } from '@/lib/venues/time';
import { getVenue, venueIdForSlug } from '@/server/venueRepo';

export const metadata: Metadata = { title: 'Desk', robots: { index: false } };
export const dynamic = 'force-dynamic';

export default async function DeskPage({ params, searchParams }: { params: { slug: string }; searchParams: { welcome?: string } }) {
  const id = await venueIdForSlug(params.slug);
  const venue = id ? await getVenue(id) : null;
  if (!venue) notFound();
  const today = todayIn(venue.timezone);
  // Staff can look back a week and ahead past the public window.
  const dates = [...Array.from({ length: 7 }, (_, i) => addDays(today, i - 7)), ...upcomingDates({ ...venue, advanceDays: Math.max(venue.advanceDays, 30) }, Date.now(), 31)];
  return <Desk venue={venue} today={today} dates={dates} welcome={searchParams.welcome === '1'} />;
}
