import { liveIntervals, overlaps } from './intervals';
import { closureFor, hoursFor } from './availability';
import { addDays, localToUtc, weekday } from './time';
import type { DayDoc, Venue } from './types';

export interface FixtureInput {
  id: string;
  label: string;
  homeId: string | null;
  awayId: string | null;
  /** Matches whose result decides a participant here (knockout sources). */
  after: string[];
}

export interface ScheduleOptions {
  from: string;
  weekdays: number[];
  windowFrom: number;
  windowTo: number;
  courtIds: string[];
  matchMinutes: number;
  /** Minimum gap between two matches for the same team. */
  restMinutes: number;
  /** Stop looking after this many weeks. */
  maxWeeks: number;
}

export interface Placement {
  matchId: string;
  courtId: string;
  date: string;
  startMin: number;
  endMin: number;
  startAt: number;
  endAt: number;
  /** Set when the match is played in teams' own booked slots (one, or several back to back). */
  bookingIds?: string[];
  /** Team whose slot hosts the match (the first slot's owner). */
  hostTeamId?: string;
}

/** A booked slot a team has put forward for its league matches. */
export interface TeamSlot {
  bookingId: string;
  teamId: string;
  courtId: string;
  date: string;
  startMin: number;
  endMin: number;
  startAt: number;
}

interface Candidate { slots: TeamSlot[]; date: string; courtId: string; startMin: number; startAt: number }

/**
 * Every way to fit one match into team slots: a single slot that is long enough,
 * or consecutive slots on the same court (Team A's 18:00 + Team B's 19:00 for a 2-hour match).
 */
export function teamSlotCandidates(slots: TeamSlot[], matchMinutes: number): Candidate[] {
  const groups = new Map<string, TeamSlot[]>();
  for (const s of slots) groups.set(`${s.date}|${s.courtId}`, [...(groups.get(`${s.date}|${s.courtId}`) ?? []), s]);
  const out: Candidate[] = [];
  for (const list of groups.values()) {
    list.sort((a, b) => a.startMin - b.startMin);
    for (let i = 0; i < list.length; i += 1) {
      for (let j = i; j < list.length; j += 1) {
        if (j > i && list[j].startMin !== list[j - 1].endMin) break;
        if (list[j].endMin - list[i].startMin >= matchMinutes) {
          out.push({ slots: list.slice(i, j + 1), date: list[i].date, courtId: list[i].courtId, startMin: list[i].startMin, startAt: list[i].startAt });
          break;
        }
      }
    }
  }
  return out.sort((a, b) => a.startAt - b.startAt);
}

/** Dates the scheduler may use, in order. */
export function scheduleDates(opts: Pick<ScheduleOptions, 'from' | 'weekdays' | 'maxWeeks'>): string[] {
  const out: string[] = [];
  for (let i = 0; i < opts.maxWeeks * 7; i += 1) {
    const d = addDays(opts.from, i);
    if (opts.weekdays.includes(weekday(d))) out.push(d);
  }
  return out;
}

/**
 * Greedy, deterministic placement of fixtures, earliest date first.
 * On each date a match first tries the teams' own slots (`teamSlots`): the home team's,
 * then the away team's, then another league team's. Then free court time on `courtIds`.
 * - never overlaps a booking, block, live hold or another fixture on the court
 * - a team never plays twice at once, and gets `restMinutes` between matches
 * - a knockout match starts after the matches that feed it (+ rest)
 * Returns placements in order plus the ids that didn't fit.
 */
export function placeFixtures(
  venue: Venue,
  fixtures: FixtureInput[],
  days: Record<string, DayDoc | null>,
  opts: ScheduleOptions,
  now: number,
  teamSlots: TeamSlot[] = [],
): { placed: Placement[]; unplaced: string[] } {
  const freeDates = new Set(scheduleDates(opts));
  const candidates = teamSlotCandidates(teamSlots, opts.matchMinutes);
  const dates = [...new Set([...freeDates, ...candidates.map((c) => c.date)])].sort();
  const usedSlots = new Set<string>();
  const used = new Map<string, { s: number; e: number }[]>(); // `${date}|${court}`
  const teamBusy = new Map<string, { s: number; e: number }[]>(); // UTC ms
  const endOf = new Map<string, number>();
  const placed: Placement[] = [];
  const unplaced: string[] = [];
  const rest = opts.restMinutes * 60000;
  const courts = opts.courtIds.filter((id) => venue.courts.some((c) => c.id === id && c.active));

  for (const f of fixtures) {
    const ready = Math.max(now, ...f.after.map((id) => (endOf.has(id) ? endOf.get(id)! + rest : Infinity)));
    if (!Number.isFinite(ready)) { unplaced.push(f.id); continue; }
    let done = false;
    const teams = [f.homeId, f.awayId].filter(Boolean) as string[];
    const free = (startAt: number, endAt: number) => !teams.some((team) => (teamBusy.get(team) ?? []).some((b) => startAt < b.e + rest && b.s < endAt + rest));
    const take = (p: Placement) => {
      for (const team of teams) teamBusy.set(team, [...(teamBusy.get(team) ?? []), { s: p.startAt, e: p.endAt }]);
      endOf.set(f.id, p.endAt);
      placed.push(p);
      done = true;
    };
    for (const date of dates) {
      if (done) break;
      const rank = (c: Candidate) => (c.slots.some((x) => x.teamId === f.homeId) ? 0 : c.slots.some((x) => x.teamId === f.awayId) ? 1 : 2);
      const today = candidates.filter((c) => c.date === date && c.startAt >= ready && c.slots.every((x) => !usedSlots.has(x.bookingId)))
        .sort((a, b) => rank(a) - rank(b) || a.startAt - b.startAt);
      for (const c of today) {
        const endAt = c.startAt + opts.matchMinutes * 60000;
        if (!free(c.startAt, endAt)) continue;
        c.slots.forEach((x) => usedSlots.add(x.bookingId));
        take({
          matchId: f.id, courtId: c.courtId, date, startMin: c.startMin, endMin: c.startMin + opts.matchMinutes, startAt: c.startAt, endAt,
          bookingIds: c.slots.map((x) => x.bookingId), hostTeamId: c.slots[0].teamId,
        });
        break;
      }
      if (done || !freeDates.has(date)) continue;
      const hours = hoursFor(venue, date);
      if (!hours || closureFor(venue, date)) continue;
      const from = Math.max(hours.open, opts.windowFrom);
      const to = Math.min(hours.close, opts.windowTo);
      for (let t = from; t + opts.matchMinutes <= to && !done; t += venue.slotMinutes) {
        const startAt = localToUtc(date, t, venue.timezone);
        const endAt = startAt + opts.matchMinutes * 60000;
        if (startAt < ready || !free(startAt, endAt)) continue;
        for (const courtId of courts) {
          const key = `${date}|${courtId}`;
          const cand = { s: t, e: t + opts.matchMinutes };
          const taken = [...liveIntervals(days[date]?.busy[courtId], now), ...(used.get(key) ?? [])];
          if (taken.some((i) => overlaps(i, cand))) continue;
          used.set(key, [...(used.get(key) ?? []), cand]);
          take({ matchId: f.id, courtId, date, startMin: t, endMin: t + opts.matchMinutes, startAt, endAt });
          break;
        }
      }
    }
    if (!done) unplaced.push(f.id);
  }
  return { placed, unplaced };
}
