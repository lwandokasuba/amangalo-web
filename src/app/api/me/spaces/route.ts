import { requireCaller } from '@/server/auth';
import { handler, ok } from '@/server/http';
import { getSpaceSignals } from '@/server/spacesService';

export const dynamic = 'force-dynamic';

export const GET = handler(async (req: Request) => ok(await getSpaceSignals(await requireCaller(req))));
