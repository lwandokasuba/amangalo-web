import { moveBookingSchema } from '@/lib/schemas';
import { requireCaller } from '@/server/auth';
import { handler, ok, parseBody } from '@/server/http';
import { moveBooking } from '@/server/venueService';

export const PATCH = handler(async (req: Request, { params }: { params: { id: string; bid: string } }) => {
  await moveBooking(await requireCaller(req), params.id, params.bid, await parseBody(req, moveBookingSchema));
  return ok();
});
