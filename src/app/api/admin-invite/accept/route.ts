import { z } from 'zod';
import { requireCaller } from '@/server/auth';
import { handler, ok, parseBody } from '@/server/http';
import { acceptAdminInvite } from '@/server/service';

export const POST = handler(async (req: Request) => {
  const caller = await requireCaller(req);
  const { token } = await parseBody(req, z.object({ token: z.string().min(10).max(200) }));
  return ok(await acceptAdminInvite(caller, token));
});
