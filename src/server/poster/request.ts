import 'server-only';
import { POSTER_SIZES, POSTER_STYLES, posterVersion, type PosterModel, type PosterSize, type PosterStyle } from '@/lib/poster/model';
import { badRequest, notFound } from '../http';
import { competitionIdForSlug, getCompetitionData, type CompetitionData } from '../repo';

/** Host printed in poster footers ("amangalo.app/c/CODE"). */
export function posterSite(): string {
  const host = (() => {
    try { return new URL(process.env.NEXT_PUBLIC_SITE_URL ?? '').host.replace(/^www\./, ''); } catch { return ''; }
  })();
  return !host || /^(localhost|127\.)/.test(host) ? 'amangalo.app' : host;
}

export async function posterData(slug: string): Promise<CompetitionData> {
  const id = await competitionIdForSlug(slug);
  const data = id ? await getCompetitionData(id) : null;
  if (!data) throw notFound('Competition not found.');
  return data;
}

/** Validates the query: unknown values are refused so the cache can't be flooded with variants. */
export function posterQuery(req: Request, opts: { allowOg: boolean }) {
  const q = new URL(req.url).searchParams;
  const style = (q.get('style') ?? 'split') as PosterStyle;
  const size = (q.get('size') ?? 'story') as PosterSize;
  if (!POSTER_STYLES.includes(style)) throw badRequest('Unknown style.');
  if (!POSTER_SIZES.includes(size) || (size === 'og' && !opts.allowOg)) throw badRequest('Unknown size.');
  const round = q.get('round');
  if (round && !/^[a-z_]+-\d{1,3}$/.test(round)) throw badRequest('Unknown round.');
  return { style, size, round, hd: q.get('hd') === '1', photo: q.get('photo') === '1', v: q.get('v') };
}

/** A URL carrying the current version never changes: cache it for a year. */
export function cacheFor(model: PosterModel, v: string | null) {
  const version = posterVersion(model);
  return v === version ? 'public, max-age=31536000, immutable' : 'public, max-age=60, s-maxage=300, stale-while-revalidate=86400';
}
