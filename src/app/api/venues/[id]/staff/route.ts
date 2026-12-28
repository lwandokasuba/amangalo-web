import { venueInviteSchema } from '@/lib/schemas';
import { requireCaller } from '@/server/auth';
import { handler, ok, parseBody } from '@/server/http';
import { createVenueInvite, getVenueTeam } from '@/server/venueService';

export const dynamic = 'force-dynamic';

export const GET = handler(async (req: Request, { params }: { params: { id: string } }) => ok(await getVenueTeam(await requireCaller(req), params.id)));

export const POST = handler(async (req: Request, { params }: { params: { id: string } }) => {
  const { role } = await parseBody(req, venueInviteSchema);
  return ok(await createVenueInvite(await requireCaller(req), params.id, role));
});
