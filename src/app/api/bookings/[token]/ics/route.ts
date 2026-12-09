import { bookingIcs } from '@/lib/venues';
import { optionalCaller } from '@/server/auth';
import { handler, originOf } from '@/server/http';
import { getBookingForCustomer } from '@/server/venueService';

export const dynamic = 'force-dynamic';

export const GET = handler(async (req: Request, { params }: { params: { token: string } }) => {
  const { venue, booking } = await getBookingForCustomer(params.token, await optionalCaller(req).catch(() => null));
  const ics = bookingIcs({ name: venue.name, address: venue.address || venue.area, courts: venue.courts as never }, booking, `${originOf(req)}/b/${params.token}`);
  return new Response(ics, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `attachment; filename="booking-${booking.code}.ics"`,
    },
  });
});
