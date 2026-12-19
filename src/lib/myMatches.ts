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
  /** Players report their own results in this competition, and this match is open for one. */
  canReport: boolean;
  /** The caller sent the result now waiting on the other side. */
  reportedByMe: boolean;
  /** Knockouts can't end level: a tie needs a winner picked on the match page. */
  knockout: boolean;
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

/**
 * The match a captain should act on first: a result to confirm, else one that has
 * started (or has no time set) and still needs a score.
 */
export function captainAction(items: MyMatch[], now: number): { kind: 'confirm' | 'report'; match: MyMatch } | null {
  const confirm = items.find((m) => m.needsMe);
  if (confirm) return { kind: 'confirm', match: confirm };
  const report = items
    .filter((m) => m.canReport && (m.scheduledAt == null || m.scheduledAt <= now))
    .sort((a, b) => (a.scheduledAt ?? 0) - (b.scheduledAt ?? 0))[0];
  return report ? { kind: 'report', match: report } : null;
}

/** A level score in a knockout needs the match page, where the winner is picked. */
export const needsWinnerPick = (m: Pick<MyMatch, 'knockout'>, home: number, away: number) => m.knockout && home === away;
