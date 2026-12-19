import type { MatchStatus } from './models';

/** A match the caller plays in, as /api/me/matches returns it. */
export interface MyMatch {
  competitionId: string;
  competitionName: string;
  slug: string;
  matchId: string;
  label: string;
  /** Which side the caller plays on. */
  side: 'home' | 'away';
  homeName: string;
  awayName: string;
  homeScore: number | null;
  awayScore: number | null;
  status: MatchStatus;
  scheduledAt: number | null;
  venue: string | null;
  /** The caller should confirm a result someone else reported. */
  needsMe: boolean;
}

const OPEN: MatchStatus[] = ['pending', 'scheduled', 'live', 'reported', 'disputed'];
const DONE: MatchStatus[] = ['confirmed'];

/** Splits matches into what's coming (needs you first, then soonest) and what's played (latest first). */
export function splitMatches(items: MyMatch[]): { upcoming: MyMatch[]; played: MyMatch[] } {
  const when = (m: MyMatch) => m.scheduledAt ?? Number.MAX_SAFE_INTEGER;
  const upcoming = items.filter((m) => OPEN.includes(m.status))
    .sort((a, b) => Number(b.needsMe) - Number(a.needsMe) || Number(b.status === 'live') - Number(a.status === 'live') || when(a) - when(b));
  const played = items.filter((m) => DONE.includes(m.status)).sort((a, b) => (b.scheduledAt ?? 0) - (a.scheduledAt ?? 0));
  return { upcoming, played };
}

/** Win, loss or draw from the caller's side, once a score is in. */
export function outcome(m: MyMatch): 'won' | 'lost' | 'drew' | null {
  if (m.homeScore == null || m.awayScore == null) return null;
  const mine = m.side === 'home' ? m.homeScore : m.awayScore;
  const theirs = m.side === 'home' ? m.awayScore : m.homeScore;
  return mine > theirs ? 'won' : mine < theirs ? 'lost' : 'drew';
}
