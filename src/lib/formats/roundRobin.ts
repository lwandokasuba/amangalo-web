import type { Match, Settings, StandingRow, Tiebreaker } from '../models';
import { blankMatch, ResultError, type ResultInput } from './match';

/**
 * Circle-method round-robin schedule. With an odd number of participants one
 * participant sits out (bye) each round; no match document is created for it.
 * `legs: 2` appends a mirrored second half with home and away swapped.
 */
export function generateRoundRobin(participantIds: string[], legs: 1 | 2 = 1): Match[] {
  const slots: (string | null)[] = [...participantIds];
  if (slots.length % 2 === 1) slots.push(null);
  const n = slots.length;
  const rounds = n - 1;
  const half = n / 2;
  const firstLeg: Match[] = [];

  let arr = slots;
  for (let r = 0; r < rounds; r += 1) {
    let position = 0;
    for (let i = 0; i < half; i += 1) {
      let home = arr[i];
      let away = arr[n - 1 - i];
      if (home == null || away == null) continue;
      // Alternate home/away so nobody is always at home.
      const swap = i === 0 ? r % 2 === 1 : i % 2 === 1;
      if (swap) [home, away] = [away, home];
      const m = blankMatch(`r${r + 1}-${position}`, r + 1, position, null, `Round ${r + 1}`);
      m.homeId = home;
      m.awayId = away;
      m.status = 'scheduled';
      firstLeg.push(m);
      position += 1;
    }
    // Rotate every slot except the first.
    arr = [arr[0], arr[n - 1], ...arr.slice(1, n - 1)];
  }

  if (legs === 1) return firstLeg;

  const secondLeg = firstLeg.map((m) => {
    const round = m.round + rounds;
    const copy = blankMatch(`r${round}-${m.position}`, round, m.position, null, `Round ${round}`);
    copy.homeId = m.awayId;
    copy.awayId = m.homeId;
    copy.status = 'scheduled';
    return copy;
  });
  return [...firstLeg, ...secondLeg];
}

export function applyRoundRobinResult(match: Match, input: ResultInput): Match {
  if (!match.homeId || !match.awayId) throw new ResultError('This match has no participants yet.');
  const { homeScore, awayScore } = input;
  let winnerId: string | null = null;
  let loserId: string | null = null;
  if (homeScore > awayScore) {
    winnerId = match.homeId;
    loserId = match.awayId;
  } else if (awayScore > homeScore) {
    winnerId = match.awayId;
    loserId = match.homeId;
  }
  return { ...match, homeScore, awayScore, winnerId, loserId, status: 'confirmed' };
}

interface Tally {
  participantId: string;
  name: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  points: number;
  formSeq: { order: number; r: 'W' | 'D' | 'L' }[];
}

function counted(m: Match): boolean {
  return m.status === 'confirmed' && m.homeId != null && m.awayId != null
    && m.homeScore != null && m.awayScore != null;
}

function outcomePoints(gf: number, ga: number, settings: Settings): number {
  if (gf > ga) return settings.points.win;
  if (gf < ga) return settings.points.loss;
  return settings.points.draw;
}

/** Points/goal difference among a subset of participants (head-to-head mini table). */
function headToHead(ids: Set<string>, matches: Match[], settings: Settings) {
  const pts = new Map<string, number>();
  const gd = new Map<string, number>();
  ids.forEach((id) => { pts.set(id, 0); gd.set(id, 0); });
  for (const m of matches) {
    if (!counted(m) || !ids.has(m.homeId!) || !ids.has(m.awayId!)) continue;
    const h = m.homeScore!;
    const a = m.awayScore!;
    pts.set(m.homeId!, pts.get(m.homeId!)! + outcomePoints(h, a, settings));
    pts.set(m.awayId!, pts.get(m.awayId!)! + outcomePoints(a, h, settings));
    gd.set(m.homeId!, gd.get(m.homeId!)! + h - a);
    gd.set(m.awayId!, gd.get(m.awayId!)! + a - h);
  }
  return { pts, gd };
}

/**
 * Orders participants by the configured tiebreakers. Returns groups of
 * participants that remain level on every tiebreaker (they share a rank).
 */
function rankGroups(rows: Tally[], criteria: Tiebreaker[], matches: Match[], settings: Settings): Tally[][] {
  if (rows.length <= 1 || criteria.length === 0) return [rows];
  const [criterion, ...rest] = criteria;

  let key: (t: Tally) => number[];
  if (criterion === 'h2h') {
    const { pts, gd } = headToHead(new Set(rows.map((r) => r.participantId)), matches, settings);
    key = (t) => [pts.get(t.participantId)!, gd.get(t.participantId)!];
  } else {
    key = (t) => {
      switch (criterion) {
        case 'points': return [t.points];
        case 'gd': return [t.gf - t.ga];
        case 'gf': return [t.gf];
        case 'wins': return [t.won];
        default: return [0];
      }
    };
  }

  const keyed = rows.map((r) => ({ r, k: key(r) }));
  keyed.sort((x, y) => {
    for (let i = 0; i < x.k.length; i += 1) {
      if (y.k[i] !== x.k[i]) return y.k[i] - x.k[i];
    }
    return 0;
  });

  const groups: Tally[][] = [];
  let current: typeof keyed = [];
  for (const item of keyed) {
    if (current.length && current[0].k.some((v, i) => v !== item.k[i])) {
      groups.push(current.map((c) => c.r));
      current = [];
    }
    current.push(item);
  }
  if (current.length) groups.push(current.map((c) => c.r));

  return groups.flatMap((g) => (g.length > 1 ? rankGroups(g, rest, matches, settings) : [g]));
}

export function computeStandings(
  participants: { id: string; name: string }[],
  matches: Match[],
  settings: Settings,
): StandingRow[] {
  const tallies = new Map<string, Tally>();
  for (const p of participants) {
    tallies.set(p.id, {
      participantId: p.id, name: p.name, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, points: 0, formSeq: [],
    });
  }

  for (const m of matches) {
    if (!counted(m)) continue;
    const order = m.round * 1000 + m.position;
    const sides: [string, number, number][] = [
      [m.homeId!, m.homeScore!, m.awayScore!],
      [m.awayId!, m.awayScore!, m.homeScore!],
    ];
    for (const [id, gf, ga] of sides) {
      const t = tallies.get(id);
      if (!t) continue;
      t.played += 1;
      t.gf += gf;
      t.ga += ga;
      t.points += outcomePoints(gf, ga, settings);
      if (gf > ga) { t.won += 1; t.formSeq.push({ order, r: 'W' }); }
      else if (gf < ga) { t.lost += 1; t.formSeq.push({ order, r: 'L' }); }
      else { t.drawn += 1; t.formSeq.push({ order, r: 'D' }); }
    }
  }

  const criteria = settings.tiebreakers.length ? settings.tiebreakers : ['points' as Tiebreaker];
  // Points always decide first even if an organizer removed it from the list.
  const ordered = criteria[0] === 'points' ? criteria : (['points', ...criteria.filter((c) => c !== 'points')] as Tiebreaker[]);
  const groups = rankGroups([...tallies.values()], ordered, matches, settings);

  const rows: StandingRow[] = [];
  let rank = 1;
  for (const group of groups) {
    const sorted = [...group].sort((a, b) => a.name.localeCompare(b.name));
    for (const t of sorted) {
      rows.push({
        participantId: t.participantId,
        name: t.name,
        rank,
        played: t.played,
        won: t.won,
        drawn: t.drawn,
        lost: t.lost,
        gf: t.gf,
        ga: t.ga,
        gd: t.gf - t.ga,
        points: Math.round(t.points * 100) / 100,
        form: t.formSeq.sort((a, b) => a.order - b.order).slice(-5).map((f) => f.r),
      });
    }
    rank += group.length;
  }
  return rows;
}
