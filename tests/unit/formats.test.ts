import { describe, expect, it } from 'vitest';
import {
  applyResult, bracketChampion, byeCount, championOf, computeLeaderboard, computeStandings,
  generateDoubleElim, generateRoundRobin, generateSingleElim, parseNames, seedOrder, ResultError,
} from '@/lib/formats';
import { DEFAULT_SETTINGS, type Match } from '@/lib/models';

const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`);
const people = (n: number) => ids(n).map((id) => ({ id, name: id.toUpperCase() }));

function pairKey(m: Match) {
  return [m.homeId, m.awayId].sort().join('|');
}

/** Plays a bracket to completion: lower seed number (p1 < p2 ...) always wins. */
function playOut(format: 'single_elim' | 'double_elim', matches: Match[], pick?: (m: Match) => 'home' | 'away') {
  let current = matches;
  for (let guard = 0; guard < 1000; guard += 1) {
    const next = current.find((m) => m.homeId && m.awayId && m.status === 'scheduled');
    if (!next) break;
    const side = pick ? pick(next) : (Number(next.homeId!.slice(1)) < Number(next.awayId!.slice(1)) ? 'home' : 'away');
    current = applyResult(format, current, next.id, side === 'home'
      ? { homeScore: 2, awayScore: 0 } : { homeScore: 0, awayScore: 2 }).matches;
  }
  return current;
}

describe('round robin', () => {
  it.each([2, 3, 4, 7, 10])('every pair meets exactly once for %i participants', (n) => {
    const matches = generateRoundRobin(ids(n), 1);
    expect(matches).toHaveLength((n * (n - 1)) / 2);
    expect(new Set(matches.map(pairKey)).size).toBe(matches.length);
    // nobody plays twice in a round
    const byRound = new Map<number, string[]>();
    for (const m of matches) {
      const list = byRound.get(m.round) ?? [];
      list.push(m.homeId!, m.awayId!);
      byRound.set(m.round, list);
    }
    for (const list of byRound.values()) expect(new Set(list).size).toBe(list.length);
  });

  it('second leg mirrors home and away', () => {
    const matches = generateRoundRobin(ids(4), 2);
    expect(matches).toHaveLength(12);
    const pairs = new Map<string, Match[]>();
    for (const m of matches) pairs.set(pairKey(m), [...(pairs.get(pairKey(m)) ?? []), m]);
    for (const [, [a, b]] of pairs) {
      expect(a.homeId).toBe(b.awayId);
      expect(a.awayId).toBe(b.homeId);
    }
  });

  it('home games are balanced within one', () => {
    const matches = generateRoundRobin(ids(6), 1);
    const home = new Map<string, number>();
    for (const m of matches) home.set(m.homeId!, (home.get(m.homeId!) ?? 0) + 1);
    const counts = ids(6).map((id) => home.get(id) ?? 0);
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
  });

  it('computes standings with points, goal difference and form', () => {
    let matches = generateRoundRobin(ids(3), 1);
    const find = (a: string, b: string) => matches.find((m) => pairKey(m) === [a, b].sort().join('|'))!;
    const score = (a: string, b: string, sa: number, sb: number) => {
      const m = find(a, b);
      const home = m.homeId === a;
      matches = applyResult('round_robin', matches, m.id, home ? { homeScore: sa, awayScore: sb } : { homeScore: sb, awayScore: sa }).matches;
    };
    score('p1', 'p2', 2, 0);
    score('p2', 'p3', 1, 1);
    score('p1', 'p3', 0, 1);
    const table = computeStandings(people(3), matches, DEFAULT_SETTINGS);
    // p3: W1 D1 = 4 pts, p1: W1 L1 = 3 pts, p2: D1 L1 = 1 pt
    expect(table.map((r) => r.participantId)).toEqual(['p3', 'p1', 'p2']);
    expect(table[0]).toMatchObject({ points: 4, played: 2, won: 1, drawn: 1, gd: 1, rank: 1 });
    expect(table[2].form).toHaveLength(2);
    expect(championOf('round_robin', matches, people(3), DEFAULT_SETTINGS)).toBe('p3');
  });

  it('uses head-to-head when points, goal difference and goals are level', () => {
    // p1 and p2 finish identical overall, but p2 beat p1.
    const settings = { ...DEFAULT_SETTINGS, tiebreakers: ['points', 'gd', 'gf', 'h2h'] as const };
    const m = (id: string, h: string, a: string, hs: number, as: number): Match => ({
      ...generateRoundRobin(['x', 'y'])[0], id, homeId: h, awayId: a, homeScore: hs, awayScore: as, status: 'confirmed',
    });
    const matches = [
      m('a', 'p2', 'p1', 1, 0),
      m('b', 'p1', 'p3', 1, 0),
      m('c', 'p3', 'p2', 1, 0),
    ];
    const table = computeStandings(people(3), matches, { ...settings, tiebreakers: [...settings.tiebreakers] });
    // All three have 3 pts, GD 0, GF 1 → head-to-head among all three is also level,
    // so they share rank 1.
    expect(table.every((r) => r.rank === 1)).toBe(true);

    const two = computeStandings(people(3), matches.slice(0, 1).concat(m('d', 'p3', 'p1', 0, 0), m('e', 'p3', 'p2', 0, 0)),
      { ...settings, tiebreakers: [...settings.tiebreakers] });
    expect(two[0].participantId).toBe('p2');
  });

  it('supports decimal chess points', () => {
    let matches = generateRoundRobin(ids(2), 1);
    matches = applyResult('round_robin', matches, matches[0].id, { homeScore: 0, awayScore: 0 }).matches;
    const table = computeStandings(people(2), matches, { ...DEFAULT_SETTINGS, points: { win: 1, draw: 0.5, loss: 0 } });
    expect(table.map((r) => r.points)).toEqual([0.5, 0.5]);
    expect(table.every((r) => r.rank === 1)).toBe(true);
  });

  it('ignores reported but unconfirmed results', () => {
    const matches = generateRoundRobin(ids(2), 1).map((m) => ({ ...m, homeScore: 3, awayScore: 0, status: 'reported' as const }));
    const table = computeStandings(people(2), matches, DEFAULT_SETTINGS);
    expect(table.every((r) => r.played === 0)).toBe(true);
  });
});

describe('seeding', () => {
  it('produces the standard order', () => {
    expect(seedOrder(2)).toEqual([1, 2]);
    expect(seedOrder(4)).toEqual([1, 4, 2, 3]);
    expect(seedOrder(8)).toEqual([1, 8, 4, 5, 2, 7, 3, 6]);
  });
  it('counts byes', () => {
    expect(byeCount('single_elim', 11)).toBe(5);
    expect(byeCount('round_robin', 11)).toBe(0);
  });
});

describe('single elimination', () => {
  it.each([[5, 7], [8, 7], [13, 15], [2, 1]])('%i participants → %i matches', (n, count) => {
    const matches = generateSingleElim(ids(n), { thirdPlace: false });
    expect(matches).toHaveLength(count);
    const final = matches.find((m) => !m.nextMatchId)!;
    expect(final.label).toBe('Final');
  });

  it('auto-advances byes to the top seeds', () => {
    const matches = generateSingleElim(ids(5), { thirdPlace: false });
    const byes = matches.filter((m) => m.status === 'bye');
    // Size 8 with 5 players: seeds 6, 7 and 8 are missing, so seeds 1–3 get byes.
    expect(byes.map((m) => m.winnerId).sort()).toEqual(['p1', 'p2', 'p3']);
    // Seed 1's semi-final waits for the winner of 4 v 5.
    const sf1 = matches.find((m) => m.id === 'W2-0')!;
    expect([sf1.homeId, sf1.awayId]).toEqual(['p1', null]);
    expect(sf1.status).toBe('pending');
    const playable = matches.filter((m) => m.status === 'scheduled');
    // 4 v 5 in round one, and 2 v 3 (both via byes) already set in the other semi-final.
    expect(playable.map(pairKey).sort()).toEqual(['p2|p3', 'p4|p5']);
  });

  it('plays to a champion with a third-place match', () => {
    const matches = generateSingleElim(ids(8), { thirdPlace: true });
    const done = playOut('single_elim', matches);
    expect(bracketChampion(done)).toBe('p1');
    const third = done.find((m) => m.id === '3P')!;
    expect(third.status).toBe('confirmed');
    expect(third.winnerId).toBe('p3');
  });

  it('requires a winner on level scores', () => {
    const matches = generateSingleElim(ids(2), { thirdPlace: false });
    expect(() => applyResult('single_elim', matches, matches[0].id, { homeScore: 1, awayScore: 1 })).toThrow(ResultError);
    const res = applyResult('single_elim', matches, matches[0].id, { homeScore: 1, awayScore: 1, winnerId: 'p2' });
    expect(bracketChampion(res.matches)).toBe('p2');
  });

  it('edits a result before the next round is played and refuses after', () => {
    let matches = generateSingleElim(ids(4), { thirdPlace: false });
    matches = applyResult('single_elim', matches, 'W1-0', { homeScore: 2, awayScore: 0 }).matches; // p1 beats p4
    expect(matches.find((m) => m.id === 'W2-0')!.homeId).toBe('p1');
    matches = applyResult('single_elim', matches, 'W1-0', { homeScore: 0, awayScore: 2 }).matches; // corrected: p4 won
    expect(matches.find((m) => m.id === 'W2-0')!.homeId).toBe('p4');
    matches = applyResult('single_elim', matches, 'W1-1', { homeScore: 2, awayScore: 0 }).matches;
    matches = applyResult('single_elim', matches, 'W2-0', { homeScore: 1, awayScore: 0 }).matches;
    expect(() => applyResult('single_elim', matches, 'W1-0', { homeScore: 3, awayScore: 0 })).toThrow(/already been played/);
    // Same winner, different score is fine.
    expect(() => applyResult('single_elim', matches, 'W1-0', { homeScore: 0, awayScore: 3 })).not.toThrow();
  });
});

describe('double elimination', () => {
  it.each([3, 4, 6, 8, 13])('every participant except the champion loses twice (%i)', (n) => {
    const matches = generateDoubleElim(ids(n), { grandFinalReset: true });
    const done = playOut('double_elim', matches);
    const champion = bracketChampion(done);
    expect(champion).toBe('p1');
    const losses = new Map<string, number>();
    for (const m of done) if (m.status === 'confirmed' && m.loserId) losses.set(m.loserId, (losses.get(m.loserId) ?? 0) + 1);
    for (const id of ids(n)) {
      if (id === champion) expect(losses.get(id) ?? 0).toBe(0);
      else expect(losses.get(id)).toBe(2);
    }
    // No playable match left over.
    expect(done.filter((m) => ['scheduled', 'pending'].includes(m.status))).toEqual([]);
  });

  it('plays the grand-final reset when the losers-bracket finalist wins', () => {
    const matches = generateDoubleElim(ids(4), { grandFinalReset: true });
    // p1 wins everything except the first grand final, which p2 (from the losers bracket) wins.
    let current = playOut('double_elim', matches, (m) => {
      if (m.id === 'GF') return 'away';
      return Number(m.homeId!.slice(1)) < Number(m.awayId!.slice(1)) ? 'home' : 'away';
    });
    const gf = current.find((m) => m.id === 'GF')!;
    const reset = current.find((m) => m.id === 'GF2')!;
    expect(gf.status).toBe('confirmed');
    expect(reset.status).toBe('confirmed');
    expect(bracketChampion(current)).toBe(reset.winnerId);

    // Without a reset win the reset match is void.
    current = playOut('double_elim', generateDoubleElim(ids(4), { grandFinalReset: true }));
    expect(current.find((m) => m.id === 'GF2')!.status).toBe('void');
  });

  it('works with two participants', () => {
    const done = playOut('double_elim', generateDoubleElim(ids(2), { grandFinalReset: false }));
    expect(bracketChampion(done)).toBe('p1');
  });
});

describe('leaderboard', () => {
  const entries = [
    { participantId: 'p1', value: 10 },
    { participantId: 'p2', value: 12 },
    { participantId: 'p3', value: 12 },
    { participantId: 'p1', value: 15 },
  ];
  it('ranks best scores with shared ranks', () => {
    const rows = computeLeaderboard(people(4), entries, { sort: 'highest', aggregate: 'best' });
    expect(rows.map((r) => [r.participantId, r.rank])).toEqual([['p1', 1], ['p2', 2], ['p3', 2], ['p4', null]]);
    expect(rows[0].attempts).toBe(2);
  });
  it('ranks totals and lowest-wins', () => {
    expect(computeLeaderboard(people(3), entries, { sort: 'highest', aggregate: 'total' })[0]).toMatchObject({ participantId: 'p1', value: 25 });
    expect(computeLeaderboard(people(3), entries, { sort: 'lowest', aggregate: 'best' })[0]).toMatchObject({ participantId: 'p1', value: 10 });
  });
});

describe('parseNames', () => {
  it('cleans a numbered WhatsApp list', () => {
    expect(parseNames('1. Chipolopolo FC\n2) Nkana  Rangers\n\n#3 Zesco\n- Power Dynamos\n• Red Arrows\n2. chipolopolo fc'))
      .toEqual(['Chipolopolo FC', 'Nkana Rangers', 'Zesco', 'Power Dynamos', 'Red Arrows']);
  });
  it('splits comma lists', () => {
    expect(parseNames('Mwila, Chanda, Bupe;Natasha')).toEqual(['Mwila', 'Chanda', 'Bupe', 'Natasha']);
  });
  it('keeps commas inside multi-line names list where only some lines have commas', () => {
    expect(parseNames('Smith, John\nBanda')).toEqual(['Smith, John', 'Banda']);
  });
});
