import { seriesSchema } from '@/lib/schemas';
import { requireCaller } from '@/server/auth';
import { handler, ok, parseBody } from '@/server/http';
import { createSeries, listSeries } from '@/server/venueService';

export const dynamic = 'force-dynamic';

export const GET = handler(async (req: Request, { params }: { params: { id: string } }) => (
  ok(await listSeries(await requireCaller(req), params.id))
));

export const POST = handler(async (req: Request, { params }: { params: { id: string } }) => (
  ok(await createSeries(await requireCaller(req), params.id, await parseBody(req, seriesSchema)))
));
