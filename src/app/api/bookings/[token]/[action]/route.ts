import { cancelBookingSchema, collectSchema, moveBookingSchema, swapOfferSchema, swapReplySchema } from '@/lib/schemas';
import { optionalCaller } from '@/server/auth';
import { handler, notFound, ok, originOf, parseBody } from '@/server/http';
import { collectPayment, customerCancel, customerMove, getBookingForCustomer, offerSwap, replySwap } from '@/server/venueService';

/** Customer actions via the manage link: cancel, pay a deposit, reschedule, or swap slots with another team. */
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
  if (params.action === 'move') {
    await customerMove(params.token, caller, await parseBody(req, moveBookingSchema));
    return ok();
  }
  if (params.action === 'swap-offer') {
    const { code } = await parseBody(req, swapOfferSchema);
    return ok(await offerSwap(params.token, caller, code));
  }
  if (params.action === 'swap-reply') {
    const { offerId, accept } = await parseBody(req, swapReplySchema);
    return ok(await replySwap(params.token, caller, offerId, accept));
  }
  throw notFound('Unknown action.');
});
