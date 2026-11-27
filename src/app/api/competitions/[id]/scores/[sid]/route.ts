import { requireCaller } from '@/server/auth';
import { handler, ok } from '@/server/http';
import { deleteScore } from '@/server/service';

export const DELETE = handler(async (req: Request, { params }: { params: { id: string; sid: string } }) => {
  const caller = await requireCaller(req);
  await deleteScore(caller, params.id, params.sid);
  return ok();
});
