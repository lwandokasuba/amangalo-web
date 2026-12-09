import { requireCaller } from '@/server/auth';
import { handler, ok } from '@/server/http';
import { getDashboard } from '@/server/service';

export const dynamic = 'force-dynamic';

export const GET = handler(async (req: Request) => ok(await getDashboard(await requireCaller(req))));
