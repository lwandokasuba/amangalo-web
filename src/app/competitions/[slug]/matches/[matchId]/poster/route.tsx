import { buildMatchPoster } from '@/lib/poster/model';
import { handler, notFound } from '@/server/http';
import { renderPoster } from '@/server/poster/render';
import { cacheFor, posterData, posterQuery, posterSite } from '@/server/poster/request';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Matchday or full-time poster for one match (PNG). ?style=split|floodlight|terrace&size=story|feed|og&photo=1&hd=1&v=… */
export const GET = handler(async (req: Request, { params }: { params: { slug: string; matchId: string } }) => {
  const q = posterQuery(req, { allowOg: true });
  const data = await posterData(params.slug);
  const model = buildMatchPoster(data, params.matchId, posterSite());
  if (!model) throw notFound('No poster for this match yet.');
  return renderPoster(model, { ...q, cache: cacheFor(model, q.v) });
});
