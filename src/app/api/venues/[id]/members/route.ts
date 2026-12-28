import { addMemberSchema } from '@/lib/schemas';
import { requireCaller } from '@/server/auth';
import { handler, ok, parseBody } from '@/server/http';
import { addMember, listMembers } from '@/server/memberService';

export const dynamic = 'force-dynamic';

export const GET = handler(async (req: Request, { params }: { params: { id: string } }) => ok(await listMembers(await requireCaller(req), params.id)));

export const POST = handler(async (req: Request, { params }: { params: { id: string } }) =>
  ok(await addMember(await requireCaller(req), params.id, await parseBody(req, addMemberSchema))));
