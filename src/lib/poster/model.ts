/**
 * Maps competition data to what a poster shows. Pure, so it is unit-tested and the
 * server can hash the result into a cache version (a corrected score changes the URL).
 */
import type { Competition, Match, Participant } from '@/lib/models';
import { badgeShape, monogram, shortCode, stripEmoji, type BadgeShape } from './monogram';
import { fnv1a, kitFor, resolveClash, type Kit } from './palette';
import { formatKickoff } from './time';

export const POSTER_STYLES = ['split', 'floodlight', 'terrace'] as const;
export type PosterStyle = (typeof POSTER_STYLES)[number];
export const POSTER_SIZES = ['story', 'feed', 'og'] as const;
export type PosterSize = (typeof POSTER_SIZES)[number];
export const STYLE_LABEL: Record<PosterStyle, string> = { split: 'Split', floodlight: 'Floodlight', terrace: 'Terrace' };
/** Styles that can sit on a photo backdrop (Terrace is paper). */
export const PHOTO_STYLES: PosterStyle[] = ['split', 'floodlight'];

export type MatchPosterKind = 'matchday' | 'fulltime';
export const LIST_KINDS = ['fixtures', 'results', 'table'] as const;
export type ListKind = (typeof LIST_KINDS)[number];
export const COMP_POSTER_KINDS = [...LIST_KINDS, 'champion'] as const;
export type CompPosterKind = (typeof COMP_POSTER_KINDS)[number];

export interface PosterTeam {
  id: string;
  name: string;
  mono: string;
  code: string;
  shape: BadgeShape;
  kit: Kit;
  score: number | null;
  /** The losing side: drawn at reduced opacity, never greyed out. */
  dim: boolean;
}

interface Base { competition: string; footer: string; alt: string }

export interface MatchPoster extends Base {
  type: 'match';
  kind: MatchPosterKind;
  headline: string;
  round: string;
  home: PosterTeam;
  away: PosterTeam;
  date: string | null;
  time: string | null;
  venue: string | null;
  /** "DRAW" or "KABWE GO THROUGH". */
  chip: string | null;
}

export interface ListRow {
  home?: PosterTeam;
  away?: PosterTeam;
  /** Kick-off time or score. */
  centre?: string;
  team?: PosterTeam;
  rank?: number;
  cells?: string[];
  highlight?: boolean;
}

export interface ListPoster extends Base {
  type: 'list';
  kind: ListKind;
  headline: string;
  subtitle: string;
  columns: string[] | null;
  rows: ListRow[];
  more: number;
}

export interface ChampionPoster extends Base {
  type: 'champion';
  headline: string;
  team: PosterTeam;
  line: string | null;
}

export type PosterModel = MatchPoster | ListPoster | ChampionPoster;

export interface PosterData {
  competition: Pick<Competition, 'name' | 'joinCode' | 'format' | 'status' | 'settings' | 'standings' | 'leaderboard' | 'summary' | 'venueName'>;
  participants: (Pick<Participant, 'id' | 'name'> & { kit?: string | null })[];
  matches: Match[];
}

type P = { id: string; name: string; kit?: string | null };
const MAX_ROWS = 8;

function team(p: P, kit: Kit, score: number | null = null, dim = false): PosterTeam {
  const name = stripEmoji(p.name) || p.name;
  return { id: p.id, name, mono: monogram(name), code: shortCode(name), shape: badgeShape(p.id), kit, score, dim };
}

function pair(h: P, a: P): [Kit, Kit] {
  return resolveClash(kitFor(h), kitFor(a));
}

const footerFor = (site: string, joinCode: string) => `${site}/c/${joinCode}`;
const knockout = (f: Competition['format']) => f === 'single_elim' || f === 'double_elim';

/** Which match poster a match can have right now, if any. */
export function posterKindFor(m: Pick<Match, 'status' | 'homeId' | 'awayId' | 'homeScore' | 'awayScore'>): MatchPosterKind | null {
  if (!m.homeId || !m.awayId) return null;
  if (m.status === 'scheduled' || m.status === 'live') return 'matchday';
  if (m.status === 'confirmed' && m.homeScore != null && m.awayScore != null) return 'fulltime';
  return null;
}

export function buildMatchPoster(d: PosterData, matchId: string, site: string): MatchPoster | null {
  const m = d.matches.find((x) => x.id === matchId);
  if (!m) return null;
  const kind = posterKindFor(m);
  if (!kind) return null;
  const hp = d.participants.find((p) => p.id === m.homeId) as P | undefined;
  const ap = d.participants.find((p) => p.id === m.awayId) as P | undefined;
  if (!hp || !ap) return null;
  const c = d.competition;
  const [hk, ak] = pair(hp, ap);
  const full = kind === 'fulltime';
  const winner = full ? (m.winnerId ?? (m.homeScore! > m.awayScore! ? m.homeId : m.awayScore! > m.homeScore! ? m.awayId : null)) : null;
  const home = team(hp, hk, full ? m.homeScore : null, Boolean(winner && winner !== hp.id));
  const away = team(ap, ak, full ? m.awayScore : null, Boolean(winner && winner !== ap.id));
  const level = full && m.homeScore === m.awayScore;
  const chip = !full ? null : level && winner ? `${(winner === home.id ? home : away).name} go through`.toUpperCase() : level ? 'DRAW' : null;
  const ko = m.scheduledAt ? formatKickoff(m.scheduledAt) : null;
  const venue = stripEmoji(m.venue ?? c.venueName ?? '') || null;
  const round = stripEmoji(m.label ?? '');
  const special = knockout(c.format) && round && !/^round\s+\d+/i.test(round);
  const headline = full ? 'FULL TIME' : special ? round.toUpperCase() : 'MATCHDAY';
  const competition = stripEmoji(c.name) || c.name;
  const alt = full
    ? `Full time: ${home.name} ${m.homeScore}, ${away.name} ${m.awayScore}.${chip && chip !== 'DRAW' ? ` ${chip.toLowerCase().replace(/^./, (x) => x.toUpperCase())}.` : ''} ${competition}${round ? `, ${round}` : ''}.`
    : `${headline === 'MATCHDAY' ? 'Matchday' : round}: ${home.name} v ${away.name}${ko ? `, ${ko.date.toLowerCase()} at ${ko.time}` : ''}${venue ? `, ${venue}` : ''}. ${competition}.`;
  return {
    type: 'match', kind, headline, round, home, away, chip, competition,
    date: ko?.date ?? (full ? null : 'DATE TBC'), time: ko?.time ?? null, venue,
    footer: footerFor(site, c.joinCode), alt,
  };
}

/* --- rounds ------------------------------------------------------------- */

export interface RoundGroup { key: string; label: string; matches: Match[] }

/** Matches grouped by bracket and round, in play order. */
export function roundGroups(matches: Match[]): RoundGroup[] {
  const groups = new Map<string, RoundGroup>();
  for (const m of matches) {
    const key = `${m.bracket ?? 'main'}-${m.round}`;
    if (!groups.has(key)) groups.set(key, { key, label: stripEmoji(m.label ?? `Round ${m.round}`).replace(/\s*\(.*\)$/, ''), matches: [] });
    groups.get(key)!.matches.push(m);
  }
  return [...groups.values()];
}

/** Default round: the first with matches still to play (fixtures), or the latest with results. */
export function pickRound(matches: Match[], kind: 'fixtures' | 'results'): RoundGroup | null {
  const groups = roundGroups(matches);
  if (kind === 'fixtures') return groups.find((g) => g.matches.some((m) => posterKindFor(m) === 'matchday')) ?? null;
  const done = groups.filter((g) => g.matches.some((m) => posterKindFor(m) === 'fulltime'));
  return done.length ? done.reduce((best, g) => (latestResult(g) > latestResult(best) ? g : best)) : null;
}
const latestResult = (g: RoundGroup) => Math.max(...g.matches.filter((m) => m.status === 'confirmed').map((m) => (m.history ?? []).reduce((a, h) => Math.max(a, h.at), 0)), 0);

export function buildListPoster(d: PosterData, kind: ListKind, site: string, roundKey?: string | null): ListPoster | null {
  const c = d.competition;
  const competition = stripEmoji(c.name) || c.name;
  const footer = footerFor(site, c.joinCode);
  const people = new Map(d.participants.map((p) => [p.id, p as P]));

  if (kind === 'table') {
    if (c.format === 'round_robin' && c.standings.length) {
      const rows = c.standings.slice(0, MAX_ROWS).map((r) => {
        const p = people.get(r.participantId) ?? { id: r.participantId, name: r.name };
        return { rank: r.rank, team: team(p, kitFor(p).kit), cells: [r.played, r.won, r.drawn, r.lost, r.gd > 0 ? `+${r.gd}` : r.gd, r.points].map(String), highlight: r.rank === 1 };
      });
      const alt = `${competition} table: ${rows.slice(0, 3).map((r) => `${r.rank}. ${r.team.name} ${r.cells[5]} points`).join(', ')}.`;
      return { type: 'list', kind, headline: 'TABLE', subtitle: (() => { const g = Math.max(...c.standings.map((r) => r.played)); return `After ${g} game${g === 1 ? '' : 's'}`; })(), competition, columns: ['P', 'W', 'D', 'L', 'GD', 'PTS'], rows, more: Math.max(0, c.standings.length - MAX_ROWS), footer, alt };
    }
    if (c.format === 'leaderboard') {
      const ranked = c.leaderboard.filter((r) => r.rank != null && r.value != null);
      if (!ranked.length) return null;
      const rows = ranked.slice(0, MAX_ROWS).map((r) => {
        const p = people.get(r.participantId) ?? { id: r.participantId, name: r.name };
        return { rank: r.rank!, team: team(p, kitFor(p).kit), cells: [String(r.value)], highlight: r.rank === 1 };
      });
      const alt = `${competition} leaderboard: ${rows.slice(0, 3).map((r) => `${r.rank}. ${r.team.name} ${r.cells[0]}`).join(', ')}.`;
      return { type: 'list', kind, headline: c.status === 'completed' ? 'FINAL STANDINGS' : 'LEADERBOARD', subtitle: c.settings.scoreLabel, competition, columns: [c.settings.scoreLabel.toUpperCase()], rows, more: Math.max(0, ranked.length - MAX_ROWS), footer, alt };
    }
    return null;
  }

  const group = roundKey ? roundGroups(d.matches).find((g) => g.key === roundKey) ?? null : pickRound(d.matches, kind);
  if (!group) return null;
  const want = kind === 'fixtures' ? 'matchday' : 'fulltime';
  const list = group.matches.filter((m) => posterKindFor(m) === want)
    .sort((a, b) => (a.scheduledAt ?? Infinity) - (b.scheduledAt ?? Infinity) || a.position - b.position);
  if (!list.length) return null;
  const rows: ListRow[] = list.slice(0, MAX_ROWS).map((m) => {
    const hp = people.get(m.homeId!)!;
    const ap = people.get(m.awayId!)!;
    const [hk, ak] = pair(hp, ap);
    if (kind === 'results') {
      const w = m.winnerId ?? (m.homeScore! > m.awayScore! ? m.homeId : m.awayScore! > m.homeScore! ? m.awayId : null);
      return { home: team(hp, hk, m.homeScore, Boolean(w && w !== hp.id)), away: team(ap, ak, m.awayScore, Boolean(w && w !== ap.id)), centre: `${m.homeScore}–${m.awayScore}` };
    }
    return { home: team(hp, hk), away: team(ap, ak), centre: m.scheduledAt ? formatKickoff(m.scheduledAt).time.replace(/ \w+$/, '') : 'TBC' };
  });
  const dates = [...new Set(list.filter((m) => m.scheduledAt).map((m) => formatKickoff(m.scheduledAt!).date))];
  const subtitle = [group.label, dates.length === 1 ? dates[0] : dates.length > 1 ? `${dates[0]} – ${dates[dates.length - 1]}` : null].filter(Boolean).join(' · ');
  const alt = `${competition} ${kind === 'results' ? 'results' : 'fixtures'}, ${group.label}: ${rows.map((r) => `${r.home!.name} ${kind === 'results' ? r.centre : 'v'} ${r.away!.name}`).join('; ')}.`;
  return { type: 'list', kind, headline: kind === 'results' ? 'RESULTS' : 'FIXTURES', subtitle, competition, columns: null, rows, more: Math.max(0, list.length - MAX_ROWS), footer, alt };
}

export function buildChampionPoster(d: PosterData, site: string): ChampionPoster | null {
  const c = d.competition;
  const id = c.summary?.championId;
  if (!id) return null;
  const p = (d.participants.find((x) => x.id === id) as P | undefined) ?? { id, name: c.summary.championName ?? 'Champion' };
  const t = team(p, kitFor(p).kit);
  const competition = stripEmoji(c.name) || c.name;
  let line: string | null = null;
  const s = c.standings.find((r) => r.participantId === id);
  if (c.format === 'round_robin' && s) line = `P${s.played} W${s.won} D${s.drawn} L${s.lost} · ${s.points} PTS`;
  const lb = c.leaderboard.find((r) => r.participantId === id);
  if (c.format === 'leaderboard' && lb?.value != null) line = `${lb.value} ${c.settings.scoreLabel.toUpperCase()}`;
  return { type: 'champion', headline: 'CHAMPIONS', team: t, line, competition, footer: footerFor(site, c.joinCode), alt: `${t.name}, champions of ${competition}.${line ? ` ${line}.` : ''}` };
}

/** What competition-level posters exist right now (for the share sheet). */
export function availablePosters(d: PosterData): CompPosterKind[] {
  const out: CompPosterKind[] = [];
  if (pickRound(d.matches, 'fixtures')) out.push('fixtures');
  if (pickRound(d.matches, 'results')) out.push('results');
  if ((d.competition.format === 'round_robin' && d.competition.standings.some((r) => r.played > 0)) || (d.competition.format === 'leaderboard' && d.competition.leaderboard.some((r) => r.rank != null))) out.push('table');
  if (d.competition.summary?.championId) out.push('champion');
  return out;
}

export function posterVersion(model: PosterModel): string {
  return fnv1a(JSON.stringify(model)).toString(36);
}

export interface PosterQuery { style?: PosterStyle; size?: PosterSize; photo?: boolean; hd?: boolean; v?: string; round?: string | null }

function qs(q: PosterQuery) {
  const p = new URLSearchParams();
  if (q.style) p.set('style', q.style);
  if (q.size) p.set('size', q.size);
  if (q.round) p.set('round', q.round);
  if (q.photo) p.set('photo', '1');
  if (q.hd) p.set('hd', '1');
  if (q.v) p.set('v', q.v);
  return p.toString();
}
export const matchPosterUrl = (slug: string, matchId: string, q: PosterQuery = {}) => `/competitions/${slug}/matches/${matchId}/poster?${qs(q)}`;
export const compPosterUrl = (slug: string, kind: CompPosterKind, q: PosterQuery = {}) => `/competitions/${slug}/poster/${kind}?${qs(q)}`;

/**
 * Photo backdrops: the phone draws the photo, then the poster PNG over it. The poster's own
 * scrim keeps white text readable on any photo (same 0.55 minimum as the venue hero).
 */
export const PHOTO_SCRIM = { split: 0.58, floodlight: 0.62, list: 0.72 } as const;
