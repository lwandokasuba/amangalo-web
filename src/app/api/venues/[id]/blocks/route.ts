import { blockSchema } from '@/lib/schemas';
import { requireCaller } from '@/server/auth';
import { handler, ok, parseBody } from '@/server/http';
import { createBlock } from '@/server/venueService';

export const POST = handler(async (req: Request, { params }: { params: { id: string } }) => (
  ok(await createBlock(await requireCaller(req), params.id, await parseBody(req, blockSchema)))
));
