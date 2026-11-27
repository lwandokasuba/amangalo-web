import { scoreEntrySchema } from '@/lib/schemas';
import { requireCaller } from '@/server/auth';
import { handler, ok, parseBody } from '@/server/http';
import { addScore } from '@/server/service';

export const POST = handler(async (req: Request, { params }: { params: { id: string } }) => {
  const caller = await requireCaller(req);
  await addScore(caller, params.id, await parseBody(req, scoreEntrySchema));
  return ok();
});
