import { requireCaller } from '@/server/auth';
import { handler, ok } from '@/server/http';
import { myBookings, myVenues } from '@/server/venueService';

export const dynamic = 'force-dynamic';

export const GET = handler(async (req: Request) => {
  const caller = await requireCaller(req);
  const [bookings, venues] = await Promise.all([myBookings(caller), myVenues(caller)]);
  return ok({ bookings, venues });
});
