import 'server-only';
import { notFound } from 'next/navigation';
import { upcomingDates } from '@/lib/venues/availability';
import { addDays, todayIn } from '@/lib/venues/time';
import { getVenue, venueIdForSlug } from './venueRepo';

/** The venue behind a /venues/{slug}/... staff page, or a 404. Access is checked by the API each page calls. */
export async function venueForPage(slug: string) {
  const id = await venueIdForSlug(slug);
  const venue = id ? await getVenue(id) : null;
  if (!venue) notFound();
  return venue;
}

/** Today in the venue's time zone, plus the days staff can page through (a week back, a month ahead). */
export function staffDates(venue: Awaited<ReturnType<typeof venueForPage>>) {
  const today = todayIn(venue.timezone);
  const dates = [...Array.from({ length: 7 }, (_, i) => addDays(today, i - 7)), ...upcomingDates({ ...venue, advanceDays: Math.max(venue.advanceDays, 30) }, Date.now(), 31)];
  return { today, dates };
}
