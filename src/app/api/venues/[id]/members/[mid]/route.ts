import { updateMemberSchema } from '@/lib/schemas';
import { requireCaller } from '@/server/auth';
import { handler, ok, parseBody } from '@/server/http';
import { removeMember, updateMember } from '@/server/memberService';

type Ctx = { params: { id: string; mid: string } };

export const PATCH = handler(async (req: Request, { params }: Ctx) => {
  await updateMember(await requireCaller(req), params.id, params.mid, await parseBody(req, updateMemberSchema));
  return ok();
});

export const DELETE = handler(async (req: Request, { params }: Ctx) => {
  await removeMember(await requireCaller(req), params.id, params.mid);
  return ok();
});
