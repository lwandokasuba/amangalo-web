import { requireCaller } from '@/server/auth';
import { handler, ok } from '@/server/http';
import { deletePhoto } from '@/server/venueService';

export const DELETE = handler(async (req: Request, { params }: { params: { id: string; pid: string } }) => {
  await deletePhoto(await requireCaller(req), params.id, params.pid);
  return ok();
});
