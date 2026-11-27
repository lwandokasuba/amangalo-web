import { unstable_cache } from 'next/cache';
import { courtSlots, upcomingDates } from '@/lib/venues/availability';
import type { DayDoc } from '@/lib/venues/types';
import { adminDb } from '@/server/firebaseAdmin';
import { handler, notFound, ok } from '@/server/http';
import { dayRef, getVenue, venueTag } from '@/server/venueRepo';

export const dynamic = 'force-dynamic';

/** Free-slot counts per day for the date strip ("8 free", "Full", "Closed"). */
export const GET = handler(async (_req: Request, { params }: { params: { id: string } }) => {
  const venue = await getVenue(params.id);
  if (!venue) throw notFound('Venue not found.');
  const days = await unstable_cache(async () => {
    const now = Date.now();
    const dates = upcomingDates(venue, now, 14);
    const snaps = await adminDb.getAll(...dates.map((d) => dayRef(venue.id, d)));
    return dates.map((date, i) => {
      const day = snaps[i].exists ? (snaps[i].data() as DayDoc) : null;
      const cells = venue.courts.filter((c) => c.active).flatMap((c) => courtSlots(venue, c.id, date, day, now));
      const free = cells.filter((c) => c.state === 'free');
      return {
        date,
        free: free.length,
        total: cells.filter((c) => c.state !== 'past').length,
        closed: cells.length === 0 || cells.every((c) => c.state === 'closed'),
        firstFree: free.length ? Math.min(...free.map((c) => c.start)) : null,
      };
    });
  }, ['venue-summary', venue.id], { tags: [venueTag(venue.id)], revalidate: 60 })();
  return ok({ days }, { headers: { 'Cache-Control': 'public, max-age=30' } });
});
