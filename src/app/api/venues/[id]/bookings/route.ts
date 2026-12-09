import { createBookingSchema } from '@/lib/schemas';
import { requireCaller } from '@/server/auth';
import { handler, ok, parseBody } from '@/server/http';
import { createBooking } from '@/server/venueService';

export const POST = handler(async (req: Request, { params }: { params: { id: string } }) => {
  const caller = await requireCaller(req);
  return ok(await createBooking(caller, params.id, await parseBody(req, createBookingSchema)), { status: 201 });
});
