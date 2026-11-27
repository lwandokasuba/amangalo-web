import { handler, ok } from '@/server/http';
import { getSummaries } from '@/server/repo';

/** Public summaries for competitions a visitor follows on this device. */
export const dynamic = 'force-dynamic';

export const GET = handler(async (req: Request) => {
  const ids = (new URL(req.url).searchParams.get('ids') ?? '').split(',').filter((id) => /^[A-Za-z0-9]{10,40}$/.test(id));
  return ok({ items: await getSummaries(ids) }, { headers: { 'Cache-Control': 'public, max-age=30' } });
});
