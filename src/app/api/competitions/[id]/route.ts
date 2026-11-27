import { updateCompetitionSchema } from '@/lib/schemas';
import { requireCaller } from '@/server/auth';
import { handler, ok, parseBody } from '@/server/http';
import { deleteCompetition, updateCompetition } from '@/server/service';

type Ctx = { params: { id: string } };

export const PATCH = handler(async (req: Request, { params }: Ctx) => {
  const caller = await requireCaller(req);
  await updateCompetition(caller, params.id, await parseBody(req, updateCompetitionSchema));
  return ok();
});

export const DELETE = handler(async (req: Request, { params }: Ctx) => {
  const caller = await requireCaller(req);
  await deleteCompetition(caller, params.id);
  return ok();
});
