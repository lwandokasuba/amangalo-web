import { cancelBookingSchema, collectSchema } from '@/lib/schemas';
import { optionalCaller } from '@/server/auth';
import { handler, notFound, ok, originOf, parseBody } from '@/server/http';
import { collectPayment, customerCancel, getBookingForCustomer } from '@/server/venueService';

/** Customer actions via the manage link: cancel or pay a deposit. */
export const POST = handler(async (req: Request, { params }: { params: { token: string; action: string } }) => {
  const caller = await optionalCaller(req).catch(() => null);
  if (params.action === 'cancel') {
    const { reason } = await parseBody(req, cancelBookingSchema);
    await customerCancel(params.token, caller, reason);
    return ok();
  }
  if (params.action === 'pay') {
    const { venue, booking } = await getBookingForCustomer(params.token, caller);
    return ok(await collectPayment(caller, venue.id, booking.id, await parseBody(req, collectSchema), { asCustomer: true, origin: originOf(req) }));
  }
  throw notFound('Unknown action.');
});
