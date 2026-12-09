import { requireCaller } from '@/server/auth';
import { handler, ok } from '@/server/http';
import { startCompetition } from '@/server/service';

export const POST = handler(async (req: Request, { params }: { params: { id: string } }) => {
  const caller = await requireCaller(req);
  await startCompetition(caller, params.id);
  return ok();
});
