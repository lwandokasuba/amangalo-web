import type { Format, Match, Participant, Settings } from '../models';
import { applyBracketResult, bracketChampion, generateDoubleElim, generateSingleElim } from './bracket';
import { ResultError, type ResultInput } from './match';
import { applyRoundRobinResult, computeStandings, generateRoundRobin } from './roundRobin';

export * from './bracket';
export * from './leaderboard';
export * from './match';
export * from './parseNames';
export * from './roundRobin';

/** Participants ordered by seed (1 first). */
export function bySeed<T extends Pick<Participant, 'seed' | 'name'>>(participants: T[]): T[] {
  return [...participants].sort((a, b) => a.seed - b.seed || a.name.localeCompare(b.name));
}

export function generateMatches(format: Format, participants: Participant[], settings: Settings): Match[] {
  const ids = bySeed(participants).map((p) => p.id);
  switch (format) {
    case 'round_robin': return generateRoundRobin(ids, settings.legs);
    case 'single_elim': return generateSingleElim(ids, { thirdPlace: settings.thirdPlace });
    case 'double_elim': return generateDoubleElim(ids, { grandFinalReset: settings.grandFinalReset });
    default: return [];
  }
}

/** Applies a confirmed result. Returns every match plus the ids that changed. */
export function applyResult(format: Format, matches: Match[], matchId: string, input: ResultInput) {
  if (!Number.isFinite(input.homeScore) || !Number.isFinite(input.awayScore)
    || input.homeScore < 0 || input.awayScore < 0) {
    throw new ResultError('Scores must be zero or more.');
  }
  if (format === 'round_robin') {
    const idx = matches.findIndex((m) => m.id === matchId);
    if (idx < 0) throw new ResultError('Match not found.');
    const updated = applyRoundRobinResult(matches[idx], input);
    const next = [...matches];
    next[idx] = updated;
    return { matches: next, changed: [matchId] };
  }
  return applyBracketResult(matches, matchId, input);
}

export function championOf(
  format: Format,
  matches: Match[],
  participants: { id: string; name: string }[],
  settings: Settings,
): string | null {
  if (format === 'round_robin') {
    if (!matches.length || matches.some((m) => m.status !== 'confirmed')) return null;
    const table = computeStandings(participants, matches, settings);
    return table[0] && table[1]?.rank !== 1 ? table[0].participantId : null;
  }
  if (format === 'leaderboard') return null;
  return bracketChampion(matches);
}

/** Matches still to be played, in order, for "next up" lists. */
export function upcoming(matches: Match[]): Match[] {
  return matches
    .filter((m) => ['scheduled', 'live', 'reported', 'disputed'].includes(m.status))
    .sort((a, b) => (a.scheduledAt ?? Infinity) - (b.scheduledAt ?? Infinity) || a.round - b.round || a.position - b.position);
}

/** Bye count shown while creating a knockout: "11 players: 5 byes". */
export function byeCount(format: Format, n: number): number {
  if (format !== 'single_elim' && format !== 'double_elim') return 0;
  if (n < 2) return 0;
  let size = 1;
  while (size < n) size *= 2;
  return size - n;
}
