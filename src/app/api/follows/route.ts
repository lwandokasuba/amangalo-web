import { followSchema } from '@/lib/schemas';
import { requireCaller } from '@/server/auth';
import { handler, ok, parseBody } from '@/server/http';
import { setFollow } from '@/server/service';

export const POST = handler(async (req: Request) => {
  const caller = await requireCaller(req);
  const { competitionId, follow } = await parseBody(req, followSchema);
  await setFollow(caller, competitionId, follow);
  return ok();
});
