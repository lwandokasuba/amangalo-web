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
 * Greedy, deterministic placement of fixtures into free court time.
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
): { placed: Placement[]; unplaced: string[] } {
  const dates = scheduleDates(opts);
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
    for (const date of dates) {
      if (done) break;
      const hours = hoursFor(venue, date);
      if (!hours || closureFor(venue, date)) continue;
      const from = Math.max(hours.open, opts.windowFrom);
      const to = Math.min(hours.close, opts.windowTo);
      for (let t = from; t + opts.matchMinutes <= to && !done; t += venue.slotMinutes) {
        const startAt = localToUtc(date, t, venue.timezone);
        const endAt = startAt + opts.matchMinutes * 60000;
        if (startAt < ready) continue;
        const teams = [f.homeId, f.awayId].filter(Boolean) as string[];
        const clash = teams.some((team) => (teamBusy.get(team) ?? []).some((b) => startAt < b.e + rest && b.s < endAt + rest));
        if (clash) continue;
        for (const courtId of courts) {
          const key = `${date}|${courtId}`;
          const cand = { s: t, e: t + opts.matchMinutes };
          const taken = [...liveIntervals(days[date]?.busy[courtId], now), ...(used.get(key) ?? [])];
          if (taken.some((i) => overlaps(i, cand))) continue;
          used.set(key, [...(used.get(key) ?? []), cand]);
          for (const team of teams) teamBusy.set(team, [...(teamBusy.get(team) ?? []), { s: startAt, e: endAt }]);
          endOf.set(f.id, endAt);
          placed.push({ matchId: f.id, courtId, date, startMin: t, endMin: t + opts.matchMinutes, startAt, endAt });
          done = true;
          break;
        }
      }
    }
    if (!done) unplaced.push(f.id);
  }
  return { placed, unplaced };
}
