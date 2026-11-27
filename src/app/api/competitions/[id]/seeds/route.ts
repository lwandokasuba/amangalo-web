import { seedOrderSchema } from '@/lib/schemas';
import { requireCaller } from '@/server/auth';
import { handler, ok, parseBody } from '@/server/http';
import { reorderSeeds } from '@/server/service';

export const POST = handler(async (req: Request, { params }: { params: { id: string } }) => {
  const caller = await requireCaller(req);
  const { order } = await parseBody(req, seedOrderSchema);
  await reorderSeeds(caller, params.id, order);
  return ok();
});
