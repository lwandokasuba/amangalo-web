import { requireCaller } from '@/server/auth';
import { handler, ok } from '@/server/http';
import { myMemberships } from '@/server/memberService';

export const dynamic = 'force-dynamic';

export const GET = handler(async (req: Request) => ok({ items: await myMemberships(await requireCaller(req)) }));
