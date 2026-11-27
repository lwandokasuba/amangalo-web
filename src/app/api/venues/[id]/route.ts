import { updateVenueSchema } from '@/lib/schemas';
import { requireCaller } from '@/server/auth';
import { handler, ok, parseBody } from '@/server/http';
import { deleteVenue, updateVenue } from '@/server/venueService';

type Ctx = { params: { id: string } };

export const PATCH = handler(async (req: Request, { params }: Ctx) => {
  await updateVenue(await requireCaller(req), params.id, await parseBody(req, updateVenueSchema));
  return ok();
});

export const DELETE = handler(async (req: Request, { params }: Ctx) => {
  await deleteVenue(await requireCaller(req), params.id);
  return ok();
});
