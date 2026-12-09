import { handler, ok, unauthorized } from '@/server/http';
import { venueCron } from '@/server/venueService';

export const dynamic = 'force-dynamic';

/** Daily (or more often): expire holds, complete past bookings, reconcile payments, drop old phone numbers. */
export const GET = handler(async (req: Request) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) throw unauthorized('Bad cron secret.');
  return ok(await venueCron());
});
