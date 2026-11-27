import { requireCaller } from '@/server/auth';
import { handler, ok } from '@/server/http';
import { removeVenueMember } from '@/server/venueService';

export const DELETE = handler(async (req: Request, { params }: { params: { id: string; uid: string } }) => {
  await removeVenueMember(await requireCaller(req), params.id, params.uid);
  return ok();
});
