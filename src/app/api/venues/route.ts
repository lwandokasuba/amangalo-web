import { createVenueSchema } from '@/lib/schemas';
import { requireCaller } from '@/server/auth';
import { handler, ok, parseBody } from '@/server/http';
import { listPublicVenues } from '@/server/venueRepo';
import { createVenue } from '@/server/venueService';

export const dynamic = 'force-dynamic';

export const GET = handler(async (req: Request) => {
  const url = new URL(req.url);
  const items = await listPublicVenues(url.searchParams.get('q') ?? undefined, url.searchParams.get('sport') ?? undefined);
  return ok({ items }, { headers: { 'Cache-Control': 'public, max-age=30' } });
});

export const POST = handler(async (req: Request) => {
  const caller = await requireCaller(req);
  return ok(await createVenue(caller, await parseBody(req, createVenueSchema)), { status: 201 });
});
