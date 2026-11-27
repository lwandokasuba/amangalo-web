import { z } from 'zod';
import { requireCaller } from '@/server/auth';
import { handler, ok, parseBody } from '@/server/http';
import { acceptVenueInvite } from '@/server/venueService';

export const POST = handler(async (req: Request) => {
  const { token } = await parseBody(req, z.object({ token: z.string().min(10).max(200) }));
  return ok(await acceptVenueInvite(await requireCaller(req, {}), token));
});
