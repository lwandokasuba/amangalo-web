import { scheduleSchema } from '@/lib/schemas';
import { requireCaller } from '@/server/auth';
import { handler, ok, parseBody } from '@/server/http';
import { scheduleMatch } from '@/server/service';

export const POST = handler(async (req: Request, { params }: { params: { id: string; mid: string } }) => {
  const caller = await requireCaller(req);
  await scheduleMatch(caller, params.id, params.mid, await parseBody(req, scheduleSchema));
  return ok();
});
