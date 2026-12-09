import { requireCaller } from '@/server/auth';
import { handler, ok } from '@/server/http';
import { createClaimLink } from '@/server/service';

export const POST = handler(async (req: Request, { params }: { params: { id: string; pid: string } }) => {
  const caller = await requireCaller(req);
  return ok(await createClaimLink(caller, params.id, params.pid));
});
