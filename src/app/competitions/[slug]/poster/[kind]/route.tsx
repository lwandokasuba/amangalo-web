import { buildChampionPoster, buildListPoster, COMP_POSTER_KINDS, type CompPosterKind } from '@/lib/poster/model';
import { handler, notFound } from '@/server/http';
import { renderPoster } from '@/server/poster/render';
import { cacheFor, posterData, posterQuery, posterSite } from '@/server/poster/request';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Competition posters: fixtures, results, table, champion (PNG). ?round=main-3 picks a round. */
export const GET = handler(async (req: Request, { params }: { params: { slug: string; kind: string } }) => {
  if (!COMP_POSTER_KINDS.includes(params.kind as CompPosterKind)) throw notFound('Unknown poster.');
  const q = posterQuery(req, { allowOg: false });
  const data = await posterData(params.slug);
  const kind = params.kind as CompPosterKind;
  const model = kind === 'champion' ? buildChampionPoster(data, posterSite()) : buildListPoster(data, kind, posterSite(), q.round);
  if (!model) throw notFound('Nothing to show on this poster yet.');
  return renderPoster(model, { ...q, cache: cacheFor(model, q.v) });
});
