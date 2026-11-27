import { addParticipantsSchema } from '@/lib/schemas';
import { requireCaller } from '@/server/auth';
import { handler, ok, parseBody } from '@/server/http';
import { addParticipants } from '@/server/service';

export const POST = handler(async (req: Request, { params }: { params: { id: string } }) => {
  const caller = await requireCaller(req);
  const { names } = await parseBody(req, addParticipantsSchema);
  await addParticipants(caller, params.id, names);
  return ok();
});
