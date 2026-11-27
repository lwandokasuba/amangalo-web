import { handler, ok, unauthorized } from '@/server/http';
import { autoAcceptAll } from '@/server/service';

export const dynamic = 'force-dynamic';

/** Called daily by Cloud Scheduler with `Authorization: Bearer $CRON_SECRET`. */
export const GET = handler(async (req: Request) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) throw unauthorized('Bad cron secret.');
  return ok({ accepted: await autoAcceptAll() });
});
