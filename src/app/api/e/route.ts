import { eventSchema } from '@/lib/schemas';
import { optionalCaller } from '@/server/auth';
import { handler, ok, parseBody } from '@/server/http';
import { recordEvent } from '@/server/service';

/** Tiny analytics beacon (navigator.sendBeacon). No third-party SDK. */
export const POST = handler(async (req: Request) => {
  const { name, props } = await parseBody(req, eventSchema);
  const caller = await optionalCaller(req).catch(() => null);
  await recordEvent(name, props, caller?.uid ?? null);
  return ok();
});
