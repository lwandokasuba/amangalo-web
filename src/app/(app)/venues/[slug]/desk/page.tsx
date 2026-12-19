import type { Metadata } from 'next';
import { Desk } from '@/components/venues/desk/Desk';
import { staffDates, venueForPage } from '@/server/venuePage';

export const metadata: Metadata = { title: 'Today', robots: { index: false } };
export const dynamic = 'force-dynamic';

export default async function TodayPage({ params, searchParams }: { params: { slug: string }; searchParams: { welcome?: string } }) {
  const venue = await venueForPage(params.slug);
  const { today, dates } = staffDates(venue);
  return <Desk venue={venue} today={today} dates={dates} welcome={searchParams.welcome === '1'} mode="today" />;
}
