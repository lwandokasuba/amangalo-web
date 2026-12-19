import type { Metadata } from 'next';
import { Desk } from '@/components/venues/desk/Desk';
import { staffDates, venueForPage } from '@/server/venuePage';

export const metadata: Metadata = { title: 'Calendar', robots: { index: false } };
export const dynamic = 'force-dynamic';

export default async function CalendarPage({ params }: { params: { slug: string } }) {
  const venue = await venueForPage(params.slug);
  const { today, dates } = staffDates(venue);
  return <Desk venue={venue} today={today} dates={dates} mode="calendar" />;
}
