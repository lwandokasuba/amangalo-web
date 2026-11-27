import { venueInviteSchema } from '@/lib/schemas';
import { requireCaller } from '@/server/auth';
import { handler, ok, parseBody } from '@/server/http';
import { createVenueInvite } from '@/server/venueService';

export const POST = handler(async (req: Request, { params }: { params: { id: string } }) => {
  const { role } = await parseBody(req, venueInviteSchema);
  return ok(await createVenueInvite(await requireCaller(req), params.id, role));
});
