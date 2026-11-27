import type { Match, MatchSource, Slot } from '../models';
import { blankMatch, ResultError, type ResultInput } from './match';

/* ------------------------------------------------------------------ */
/* Seeding                                                             */
/* ------------------------------------------------------------------ */

export function nextPowerOfTwo(n: number): number {
  let size = 1;
  while (size < n) size *= 2;
  return Math.max(size, 2);
}

/**
 * Standard bracket seed order, e.g. size 8 → [1, 8, 4, 5, 2, 7, 3, 6].
 * Adjacent pairs meet in round one, so seeds 1 and 2 can only meet in the final
 * and byes (seeds above the participant count) go to the top seeds.
 */
export function seedOrder(size: number): number[] {
  let order = [1, 2];
  while (order.length < size) {
    const next = order.length * 2 + 1;
    order = order.flatMap((s) => [s, next - s]);
  }
  return order;
}

export function roundLabel(round: number, totalRounds: number): string {
  const remaining = 2 ** (totalRounds - round + 1);
  if (remaining === 2) return 'Final';
  if (remaining === 4) return 'Semi-finals';
  if (remaining === 8) return 'Quarter-finals';
  return `Round of ${remaining}`;
}

function shortRound(round: number, totalRounds: number): string {
  const remaining = 2 ** (totalRounds - round + 1);
  if (remaining === 2) return 'Final';
  if (remaining === 4) return 'SF';
  if (remaining === 8) return 'QF';
  return `R${remaining}`;
}

/* ------------------------------------------------------------------ */
/* Generation                                                          */
/* ------------------------------------------------------------------ */

function link(from: Match, to: Match, slot: Slot, kind: MatchSource['kind']) {
  if (kind === 'winner') {
    from.nextMatchId = to.id;
    from.nextSlot = slot;
  } else {
    from.loserNextMatchId = to.id;
    from.loserNextSlot = slot;
  }
  if (slot === 'home') to.homeFrom = { kind, matchId: from.id };
  else to.awayFrom = { kind, matchId: from.id };
}

function buildWinnersBracket(participantIds: string[], prefix: string, bracket: 'winners'): Match[][] {
  const size = nextPowerOfTwo(participantIds.length);
  const totalRounds = Math.log2(size);
  const order = seedOrder(size);
  const rounds: Match[][] = [];

  for (let r = 1; r <= totalRounds; r += 1) {
    const count = size / 2 ** r;
    const round: Match[] = [];
    for (let p = 0; p < count; p += 1) {
      const short = shortRound(r, totalRounds);
      const label = count === 1 ? `${prefix}${short}` : `${prefix}${short} ${p + 1}`;
      round.push(blankMatch(`${bracket === 'winners' ? 'W' : 'X'}${r}-${p}`, r, p, bracket, label));
    }
    rounds.push(round);
  }

  // Round one: seeds straight in; missing seeds are byes (dead slots).
  rounds[0].forEach((m, p) => {
    const homeSeed = order[p * 2];
    const awaySeed = order[p * 2 + 1];
    m.homeId = participantIds[homeSeed - 1] ?? null;
    m.awayId = participantIds[awaySeed - 1] ?? null;
    m.homeDead = m.homeId == null;
    m.awayDead = m.awayId == null;
  });

  for (let r = 1; r < rounds.length; r += 1) {
    rounds[r].forEach((m, p) => {
      link(rounds[r - 1][p * 2], m, 'home', 'winner');
      link(rounds[r - 1][p * 2 + 1], m, 'away', 'winner');
    });
  }
  return rounds;
}

export function generateSingleElim(participantIds: string[], opts: { thirdPlace: boolean }): Match[] {
  const rounds = buildWinnersBracket(participantIds, '', 'winners');
  const matches = rounds.flat();
  if (opts.thirdPlace && rounds.length >= 2) {
    const semis = rounds[rounds.length - 2];
    const third = blankMatch('3P', 1, 0, 'third_place', 'Third place');
    link(semis[0], third, 'home', 'loser');
    link(semis[1], third, 'away', 'loser');
    matches.push(third);
  }
  return initialise(matches);
}

/**
 * Double elimination. The losers bracket has 2(k-1) rounds for a winners
 * bracket of k rounds: odd rounds pair losers-bracket survivors, even rounds
 * bring in the players who just lost in the winners bracket (in reverse order
 * to avoid immediate rematches).
 */
export function generateDoubleElim(participantIds: string[], opts: { grandFinalReset: boolean }): Match[] {
  const wb = buildWinnersBracket(participantIds, 'W ', 'winners');
  const size = nextPowerOfTwo(participantIds.length);
  const k = Math.log2(size);
  const lb: Match[][] = [];
  const lbRounds = 2 * (k - 1);

  for (let r = 1; r <= lbRounds; r += 1) {
    let count: number;
    if (r === 1) count = size / 4;
    else if (r % 2 === 0) count = size / 2 ** (r / 2 + 1);
    else count = size / 2 ** ((r - 1) / 2 + 2);
    const round: Match[] = [];
    for (let p = 0; p < count; p += 1) {
      const label = r === lbRounds ? 'L Final' : `L R${r}${count > 1 ? ` ${p + 1}` : ''}`;
      round.push(blankMatch(`L${r}-${p}`, r, p, 'losers', label));
    }
    lb.push(round);

    if (r === 1) {
      round.forEach((m, p) => {
        link(wb[0][p * 2], m, 'home', 'loser');
        link(wb[0][p * 2 + 1], m, 'away', 'loser');
      });
    } else if (r % 2 === 0) {
      const dropping = wb[r / 2]; // winners-bracket round (r/2 + 1), zero-indexed
      round.forEach((m, p) => {
        link(lb[r - 2][p], m, 'home', 'winner');
        link(dropping[count - 1 - p], m, 'away', 'loser');
      });
    } else {
      round.forEach((m, p) => {
        link(lb[r - 2][p * 2], m, 'home', 'winner');
        link(lb[r - 2][p * 2 + 1], m, 'away', 'winner');
      });
    }
  }

  const wbFinal = wb[wb.length - 1][0];
  const gf = blankMatch('GF', 1, 0, 'grand_final', 'Grand final');
  link(wbFinal, gf, 'home', 'winner');
  if (lb.length) link(lb[lb.length - 1][0], gf, 'away', 'winner');
  else link(wbFinal, gf, 'away', 'loser'); // two participants: the loser gets a second life

  const matches = [...wb.flat(), ...lb.flat(), gf];
  if (opts.grandFinalReset) {
    const reset = blankMatch('GF2', 2, 0, 'grand_final', 'Grand final (reset)');
    reset.resetOf = gf.id;
    matches.push(reset);
  }
  return initialise(matches);
}

/* ------------------------------------------------------------------ */
/* Bye propagation                                                     */
/* ------------------------------------------------------------------ */

type MatchMap = Map<string, Match>;

/**
 * Marks structurally dead slots (fed by a void match's winner or a bye's
 * loser), then auto-advances byes. Matches must be in dependency order.
 */
function initialise(matches: Match[]): Match[] {
  const map: MatchMap = new Map(matches.map((m) => [m.id, m]));
  const sourceDead = (src: MatchSource | null): boolean => {
    if (!src) return false;
    const from = map.get(src.matchId)!;
    if (src.kind === 'winner') return from.homeDead && from.awayDead;
    return from.homeDead || from.awayDead;
  };

  for (const m of matches) {
    if (m.homeFrom) m.homeDead = sourceDead(m.homeFrom);
    if (m.awayFrom) m.awayDead = sourceDead(m.awayFrom);
  }
  for (const m of matches) refresh(map, m.id, new Set());
  return matches;
}

/** Re-evaluates a match after a slot change, auto-advancing byes. */
function refresh(map: MatchMap, id: string, changed: Set<string>) {
  const m = map.get(id)!;
  if (m.status === 'confirmed' || m.resetOf) return;
  const before = m.status;
  if (m.homeDead && m.awayDead) {
    m.status = 'void';
  } else if (m.homeDead || m.awayDead) {
    const survivor = m.homeDead ? m.awayId : m.homeId;
    if (survivor) {
      m.status = 'bye';
      m.winnerId = survivor;
      if (m.nextMatchId) place(map, m.nextMatchId, m.nextSlot!, survivor, changed);
    } else {
      m.status = 'pending';
    }
  } else if (m.homeId && m.awayId) {
    if (m.status === 'pending') m.status = 'scheduled';
  } else {
    m.status = 'pending';
  }
  if (m.status !== before) changed.add(id);
}

function place(map: MatchMap, id: string, slot: Slot, participantId: string, changed: Set<string>) {
  const m = map.get(id)!;
  if (slot === 'home') m.homeId = participantId;
  else m.awayId = participantId;
  changed.add(id);
  refresh(map, id, changed);
}

const PLAYED: Match['status'][] = ['confirmed', 'live', 'reported', 'disputed'];

/** Removes a participant from a downstream slot, undoing any bye it triggered. */
function retract(map: MatchMap, id: string, slot: Slot, changed: Set<string>) {
  const m = map.get(id)!;
  if (PLAYED.includes(m.status)) {
    throw new ResultError(`${m.label} has already been played. Undo that result first.`);
  }
  if (slot === 'home') m.homeId = null;
  else m.awayId = null;
  if (m.status === 'bye') {
    const advanced = m.winnerId;
    m.winnerId = null;
    if (advanced && m.nextMatchId) retract(map, m.nextMatchId, m.nextSlot!, changed);
  }
  m.status = 'pending';
  changed.add(id);
  refresh(map, id, changed);
}

/* ------------------------------------------------------------------ */
/* Results                                                             */
/* ------------------------------------------------------------------ */

/**
 * Applies a knockout result and advances winner/loser. Re-entering a result
 * with a different winner first retracts the previous advancement, which is
 * refused if a downstream match has been played.
 *
 * Returns the full updated list and the ids of matches that changed.
 */
export function applyBracketResult(
  matches: Match[],
  matchId: string,
  input: ResultInput,
): { matches: Match[]; changed: string[] } {
  const map: MatchMap = new Map(matches.map((m) => [m.id, structuredClone(m)]));
  const m = map.get(matchId);
  if (!m) throw new ResultError('Match not found.');
  if (!m.homeId || !m.awayId) throw new ResultError('This match is still waiting for its participants.');
  if (m.status === 'bye' || m.status === 'void') throw new ResultError('This match is not played.');

  const { homeScore, awayScore } = input;
  let winnerId: string;
  if (homeScore > awayScore) winnerId = m.homeId;
  else if (awayScore > homeScore) winnerId = m.awayId;
  else if (input.winnerId === m.homeId || input.winnerId === m.awayId) winnerId = input.winnerId;
  else throw new ResultError('Knockout matches need a winner. Pick who went through (e.g. on penalties).');
  const loserId = winnerId === m.homeId ? m.awayId : m.homeId;

  const changed = new Set<string>([matchId]);
  const reset = [...map.values()].find((x) => x.resetOf === matchId);

  if (m.status === 'confirmed' && m.winnerId !== winnerId) {
    if (m.nextMatchId) retract(map, m.nextMatchId, m.nextSlot!, changed);
    if (m.loserNextMatchId) retract(map, m.loserNextMatchId, m.loserNextSlot!, changed);
    if (reset) {
      if (PLAYED.includes(reset.status)) throw new ResultError('The grand-final reset has been played. Undo it first.');
      Object.assign(reset, { homeId: null, awayId: null, status: 'pending' as const });
      changed.add(reset.id);
    }
  }

  const sameAdvancement = m.status === 'confirmed' && m.winnerId === winnerId;
  Object.assign(m, { homeScore, awayScore, winnerId, loserId, status: 'confirmed' as const });

  if (!sameAdvancement) {
    if (m.nextMatchId) place(map, m.nextMatchId, m.nextSlot!, winnerId, changed);
    if (m.loserNextMatchId) place(map, m.loserNextMatchId, m.loserNextSlot!, loserId, changed);
    if (reset) {
      // A reset is only needed when the losers-bracket finalist (away) wins.
      if (winnerId === m.awayId) {
        Object.assign(reset, { homeId: m.homeId, awayId: m.awayId, status: 'scheduled' as const });
      } else {
        Object.assign(reset, { homeId: null, awayId: null, status: 'void' as const });
      }
      changed.add(reset.id);
    }
  }

  return { matches: matches.map((x) => map.get(x.id)!), changed: [...changed] };
}

/** The champion once the deciding match is confirmed, otherwise null. */
export function bracketChampion(matches: Match[]): string | null {
  const gf = matches.find((m) => m.bracket === 'grand_final' && !m.resetOf);
  if (gf) {
    const reset = matches.find((m) => m.resetOf === gf.id);
    if (gf.status !== 'confirmed') return null;
    if (!reset || reset.status === 'void') return gf.winnerId;
    return reset.status === 'confirmed' ? reset.winnerId : null;
  }
  const final = matches.find((m) => m.bracket === 'winners' && !m.nextMatchId);
  if (!final) return null;
  return final.status === 'confirmed' || final.status === 'bye' ? final.winnerId : null;
}

/** "Winner of QF 2" style description for an empty slot. */
export function describeSource(src: MatchSource | null, matches: Match[]): string {
  if (!src) return 'TBD';
  const from = matches.find((m) => m.id === src.matchId);
  if (!from) return 'TBD';
  return `${src.kind === 'winner' ? 'Winner' : 'Loser'} of ${from.label}`;
}
