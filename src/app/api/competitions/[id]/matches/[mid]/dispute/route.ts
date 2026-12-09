import { disputeSchema } from '@/lib/schemas';
import { requireCaller } from '@/server/auth';
import { handler, ok, parseBody } from '@/server/http';
import { disputeResult } from '@/server/service';

export const POST = handler(async (req: Request, { params }: { params: { id: string; mid: string } }) => {
  const caller = await requireCaller(req);
  const { note } = await parseBody(req, disputeSchema);
  await disputeResult(caller, params.id, params.mid, note);
  return ok();
});
