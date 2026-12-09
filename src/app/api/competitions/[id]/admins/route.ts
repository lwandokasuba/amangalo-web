import { requireCaller } from '@/server/auth';
import { handler, ok } from '@/server/http';
import { createAdminInvite } from '@/server/service';

export const POST = handler(async (req: Request, { params }: { params: { id: string } }) => {
  const caller = await requireCaller(req);
  return ok(await createAdminInvite(caller, params.id));
});
