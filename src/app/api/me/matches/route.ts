import { requireCaller } from '@/server/auth';
import { handler, ok } from '@/server/http';
import { getMyMatches } from '@/server/spacesService';

export const dynamic = 'force-dynamic';

export const GET = handler(async (req: Request) => ok({ items: await getMyMatches(await requireCaller(req)) }));
