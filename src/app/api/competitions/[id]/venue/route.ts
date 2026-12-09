import { z } from 'zod';
import { requireCaller } from '@/server/auth';
import { handler, ok, parseBody } from '@/server/http';
import { linkCompetitionVenue } from '@/server/venueService';

export const POST = handler(async (req: Request, { params }: { params: { id: string } }) => {
  const { venueId } = await parseBody(req, z.object({ venueId: z.string().min(1).max(40).nullable() }));
  await linkCompetitionVenue(await requireCaller(req), params.id, venueId);
  return ok();
});
