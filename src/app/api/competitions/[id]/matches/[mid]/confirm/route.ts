import { requireCaller } from '@/server/auth';
import { handler, ok } from '@/server/http';
import { confirmResult } from '@/server/service';

export const POST = handler(async (req: Request, { params }: { params: { id: string; mid: string } }) => {
  const caller = await requireCaller(req);
  await confirmResult(caller, params.id, params.mid);
  return ok();
});
