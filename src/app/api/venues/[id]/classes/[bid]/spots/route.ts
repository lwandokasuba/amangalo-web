import { takeSpotSchema } from '@/lib/schemas';
import { requireCaller } from '@/server/auth';
import { handler, ok, parseBody } from '@/server/http';
import { takeSpot } from '@/server/memberService';

export const POST = handler(async (req: Request, { params }: { params: { id: string; bid: string } }) =>
  ok(await takeSpot(await requireCaller(req), params.id, params.bid, await parseBody(req, takeSpotSchema))));
