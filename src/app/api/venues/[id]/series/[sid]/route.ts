import { seriesActionSchema } from '@/lib/schemas';
import { requireCaller } from '@/server/auth';
import { handler, ok, parseBody } from '@/server/http';
import { getSeries, seriesAction } from '@/server/venueService';

export const dynamic = 'force-dynamic';

type Ctx = { params: { id: string; sid: string } };

/** A regular booking with every session, its totals, and the leagues its team can join. */
export const GET = handler(async (req: Request, { params }: Ctx) => (
  ok(await getSeries(await requireCaller(req), params.id, params.sid))
));

/** move | end | extend | pay | team | rename */
export const POST = handler(async (req: Request, { params }: Ctx) => (
  ok(await seriesAction(await requireCaller(req), params.id, params.sid, await parseBody(req, seriesActionSchema)))
));
