import { FORMATS, type Format } from '@/lib/models';
import { createCompetitionSchema } from '@/lib/schemas';
import { requireCaller } from '@/server/auth';
import { handler, ok, parseBody } from '@/server/http';
import { listPublicCompetitions } from '@/server/repo';
import { createCompetition } from '@/server/service';

export const dynamic = 'force-dynamic';

export const GET = handler(async (req: Request) => {
  const url = new URL(req.url);
  const format = url.searchParams.get('format');
  const status = url.searchParams.get('status');
  const cursor = Number(url.searchParams.get('cursor')) || undefined;
  const result = await listPublicCompetitions({
    q: url.searchParams.get('q') ?? undefined,
    format: FORMATS.includes(format as Format) ? (format as Format) : undefined,
    status: ['draft', 'active', 'completed', 'live'].includes(status ?? '') ? (status as 'live') : undefined,
    cursor,
  });
  return ok(result, { headers: { 'Cache-Control': 'public, max-age=30, stale-while-revalidate=120' } });
});

export const POST = handler(async (req: Request) => {
  const caller = await requireCaller(req);
  const input = await parseBody(req, createCompetitionSchema);
  return ok(await createCompetition(caller, input), { status: 201 });
});
