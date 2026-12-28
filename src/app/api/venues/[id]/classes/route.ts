import { createClassSchema } from '@/lib/schemas';
import { requireCaller } from '@/server/auth';
import { handler, ok, parseBody } from '@/server/http';
import { createClass, upcomingClasses } from '@/server/memberService';

export const dynamic = 'force-dynamic';

export const GET = handler(async (_req: Request, { params }: { params: { id: string } }) => ok({ items: await upcomingClasses(params.id) }));

export const POST = handler(async (req: Request, { params }: { params: { id: string } }) =>
  ok(await createClass(await requireCaller(req), params.id, await parseBody(req, createClassSchema))));
