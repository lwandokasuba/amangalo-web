import { handler, ok } from '@/server/http';
import { handleWebhook } from '@/server/venueService';

export const dynamic = 'force-dynamic';

/** Provider callbacks. The outcome is always re-checked with the provider's API. */
export const POST = handler(async (req: Request, { params }: { params: { provider: string } }) => {
  const raw = await req.text();
  const venue = new URL(req.url).searchParams.get('v');
  return ok(await handleWebhook(params.provider, venue, raw, req.headers));
});
