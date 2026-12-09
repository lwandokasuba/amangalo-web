import { z } from 'zod';
import { updateParticipantSchema } from '@/lib/schemas';
import { requireCaller } from '@/server/auth';
import { handler, ok, parseBody } from '@/server/http';
import { removeParticipant, updateParticipant } from '@/server/service';

type Ctx = { params: { id: string; pid: string } };
const patchSchema = updateParticipantSchema.extend({ pending: z.literal(false).optional() });

export const PATCH = handler(async (req: Request, { params }: Ctx) => {
  const caller = await requireCaller(req);
  await updateParticipant(caller, params.id, params.pid, await parseBody(req, patchSchema));
  return ok();
});

export const DELETE = handler(async (req: Request, { params }: Ctx) => {
  const caller = await requireCaller(req);
  await removeParticipant(caller, params.id, params.pid);
  return ok();
});
