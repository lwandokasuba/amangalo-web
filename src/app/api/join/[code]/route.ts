import { joinSchema } from '@/lib/schemas';
import { requireCaller } from '@/server/auth';
import { handler, ok, parseBody } from '@/server/http';
import { joinCompetition } from '@/server/service';

export const POST = handler(async (req: Request, { params }: { params: { code: string } }) => {
  const caller = await requireCaller(req);
  const { name } = await parseBody(req, joinSchema);
  return ok(await joinCompetition(caller, params.code, name));
});
