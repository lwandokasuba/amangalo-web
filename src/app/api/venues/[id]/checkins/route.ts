import { checkInSchema } from '@/lib/schemas';
import { requireCaller } from '@/server/auth';
import { handler, ok, parseBody } from '@/server/http';
import { checkIn, todaysCheckIns } from '@/server/memberService';

export const dynamic = 'force-dynamic';

export const GET = handler(async (req: Request, { params }: { params: { id: string } }) => ok({ items: await todaysCheckIns(await requireCaller(req), params.id) }));

export const POST = handler(async (req: Request, { params }: { params: { id: string } }) =>
  ok(await checkIn(await requireCaller(req), params.id, await parseBody(req, checkInSchema))));
