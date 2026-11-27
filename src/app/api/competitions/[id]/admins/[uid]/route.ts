import { requireCaller } from '@/server/auth';
import { handler, ok } from '@/server/http';
import { removeAdmin } from '@/server/service';

export const DELETE = handler(async (req: Request, { params }: { params: { id: string; uid: string } }) => {
  const caller = await requireCaller(req);
  await removeAdmin(caller, params.id, params.uid);
  return ok();
});
