import { cancelBookingSchema, collectSchema, recordPaymentSchema, swapSchema, voidPaymentSchema } from '@/lib/schemas';
import { requireCaller } from '@/server/auth';
import { handler, notFound, ok, originOf, parseBody } from '@/server/http';
import {
  acceptBooking, cancelBooking, checkIn, collectPayment, declineBooking, markNoShow, recordPayment, swapBookings, voidPayment,
} from '@/server/venueService';

type Ctx = { params: { id: string; bid: string; action: string } };

/** Staff actions on a booking: accept, decline, cancel, no-show, check-in, payments, void-payment, collect, swap. */
export const POST = handler(async (req: Request, { params }: Ctx) => {
  const caller = await requireCaller(req);
  const { id, bid } = params;
  switch (params.action) {
    case 'accept': await acceptBooking(caller, id, bid); return ok();
    case 'decline': { const { reason } = await parseBody(req, cancelBookingSchema); await declineBooking(caller, id, bid, reason); return ok(); }
    case 'cancel': { const { reason } = await parseBody(req, cancelBookingSchema); await cancelBooking(caller, id, bid, reason); return ok(); }
    case 'no-show': await markNoShow(caller, id, bid); return ok();
    case 'check-in': await checkIn(caller, id, bid); return ok();
    case 'payments': await recordPayment(caller, id, bid, await parseBody(req, recordPaymentSchema)); return ok();
    case 'void-payment': { const v = await parseBody(req, voidPaymentSchema); await voidPayment(caller, id, bid, v.paymentId, v.reason); return ok(); }
    case 'collect': return ok(await collectPayment(caller, id, bid, await parseBody(req, collectSchema), { asCustomer: false, origin: originOf(req) }));
    case 'swap': { const w = await parseBody(req, swapSchema); await swapBookings(caller, id, bid, w); return ok(); }
    default: throw notFound('Unknown action.');
  }
});
