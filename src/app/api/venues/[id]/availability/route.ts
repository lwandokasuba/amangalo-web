import { venueSlots } from '@/lib/venues';
import { badRequest, handler, notFound, ok } from '@/server/http';
import { getDay, getVenue } from '@/server/venueRepo';

export const dynamic = 'force-dynamic';

/** Public slot grid: states and prices only, no customer details. */
export const GET = handler(async (req: Request, { params }: { params: { id: string } }) => {
  const date = new URL(req.url).searchParams.get('date') ?? '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw badRequest('date must be YYYY-MM-DD');
  const venue = await getVenue(params.id);
  if (!venue) throw notFound('Venue not found.');
  const day = await getDay(params.id, date);
  return ok({ date, courts: venueSlots(venue, date, day, Date.now()) }, { headers: { 'Cache-Control': 'public, max-age=10' } });
});
