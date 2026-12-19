import { connectPaymentsSchema } from '@/lib/schemas';
import { requireCaller } from '@/server/auth';
import { handler, ok, parseBody } from '@/server/http';
import { connectPayments, disconnectPayments } from '@/server/venueService';

export const POST = handler(async (req: Request, { params }: { params: { id: string } }) => {
  await connectPayments(await requireCaller(req), params.id, await parseBody(req, connectPaymentsSchema));
  return ok();
});

export const DELETE = handler(async (req: Request, { params }: { params: { id: string } }) => {
  await disconnectPayments(await requireCaller(req), params.id);
  return ok();
});
