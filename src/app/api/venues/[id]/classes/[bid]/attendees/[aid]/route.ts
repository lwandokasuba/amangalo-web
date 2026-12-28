import { attendeeActionSchema } from '@/lib/schemas';
import { requireCaller } from '@/server/auth';
import { handler, ok, parseBody } from '@/server/http';
import { attendeeAction } from '@/server/memberService';

export const POST = handler(async (req: Request, { params }: { params: { id: string; bid: string; aid: string } }) => {
  await attendeeAction(await requireCaller(req), params.id, params.bid, params.aid, await parseBody(req, attendeeActionSchema));
  return ok();
});
