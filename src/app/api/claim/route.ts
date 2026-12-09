import { z } from 'zod';
import { requireCaller } from '@/server/auth';
import { handler, ok, parseBody } from '@/server/http';
import { claimSpot } from '@/server/service';

const schema = z.object({ code: z.string().min(4).max(8), token: z.string().min(10).max(200) });

export const POST = handler(async (req: Request) => {
  const caller = await requireCaller(req);
  const { code, token } = await parseBody(req, schema);
  return ok(await claimSpot(caller, code, token));
});
