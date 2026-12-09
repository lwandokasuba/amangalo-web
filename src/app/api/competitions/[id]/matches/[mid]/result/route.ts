import { resultSchema } from '@/lib/schemas';
import { requireCaller } from '@/server/auth';
import { handler, ok, parseBody } from '@/server/http';
import { submitResult } from '@/server/service';

export const POST = handler(async (req: Request, { params }: { params: { id: string; mid: string } }) => {
  const caller = await requireCaller(req);
  return ok(await submitResult(caller, params.id, params.mid, await parseBody(req, resultSchema)));
});
