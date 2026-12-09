import { describe, expect, it } from 'vitest';
import { expandWeekly, localToUtc, placeFixtures, sameWeekOn, teamSlotCandidates, type FixtureInput, type TeamSlot, type Venue } from '@/lib/venues';

const TZ = 'Africa/Lusaka';
const venue = {
  id: 'v1', timezone: TZ, slotMinutes: 60, closures: [],
  hours: Array.from({ length: 7 }, () => ({ open: 360, close: 1320 })),
  courts: [{ id: 'c1', name: 'Court 1', sport: 'futsal', surface: '', lit: true, baseRate: 300, active: true, order: 0 }],
} as unknown as Venue;
const EARLY = Date.UTC(2026, 11, 1, 4, 0); // Tue 1 Dec 2026, 06:00 Lusaka
const slot = (bookingId: string, teamId: string, date: string, startMin: number, endMin = startMin + 60, courtId = 'c1'): TeamSlot => ({
  bookingId, teamId, courtId, date, startMin, endMin, startAt: localToUtc(date, startMin, TZ),
});
// Team slots only: no free courts.
const opts = { from: '2026-12-01', weekdays: [1], windowFrom: 1080, windowTo: 1260, courtIds: [] as string[], matchMinutes: 60, restMinutes: 0, maxWeeks: 4 };

describe('long-term bookings', () => {
  it('expands several weekdays across the weeks', () => {
    // Tue 1 Dec, 26 weeks, Tuesdays and Thursdays → 52 sessions
    const { dates } = expandWeekly(venue, { from: '2026-12-01', weekdays: [1, 3], weeks: 26, startMin: 720, endMin: 780 });
    expect(dates).toHaveLength(52);
    expect(dates.slice(0, 3)).toEqual(['2026-12-01', '2026-12-03', '2026-12-08']);
  });
  it('maps a date to another weekday in the same week', () => {
    expect(sameWeekOn('2026-12-01', 3)).toBe('2026-12-03'); // Tue → Thu
    expect(sameWeekOn('2026-12-03', 0)).toBe('2026-11-30'); // Thu → Mon
  });
});

describe('league matches in teams’ own slots', () => {
  it('plays a match in the home team’s slot first', () => {
    const slots = [slot('bA', 'A', '2026-12-01', 1080), slot('bB', 'B', '2026-12-01', 1140)];
    const f: FixtureInput[] = [{ id: 'm1', label: '', homeId: 'B', awayId: 'A', after: [] }];
    const { placed } = placeFixtures(venue, f, {}, opts, EARLY, slots);
    expect(placed[0]).toMatchObject({ bookingIds: ['bB'], hostTeamId: 'B', startMin: 1140 });
  });

  it('uses another team’s slot when the two teams have none that day', () => {
    const slots = [slot('bC', 'C', '2026-12-01', 1080)];
    const { placed, unplaced } = placeFixtures(venue, [{ id: 'm1', label: '', homeId: 'A', awayId: 'B', after: [] }], {}, opts, EARLY, slots);
    expect(unplaced).toEqual([]);
    expect(placed[0].hostTeamId).toBe('C');
  });

  it('joins back-to-back slots of two teams for a longer match', () => {
    const slots = [slot('bA', 'A', '2026-12-01', 1080), slot('bB', 'B', '2026-12-01', 1140)];
    expect(teamSlotCandidates(slots, 120).map((c) => c.slots.map((s) => s.bookingId))).toEqual([['bA', 'bB']]);
    const { placed } = placeFixtures(venue, [{ id: 'm1', label: '', homeId: 'A', awayId: 'B', after: [] }], {}, { ...opts, matchMinutes: 120 }, EARLY, slots);
    expect(placed[0]).toMatchObject({ bookingIds: ['bA', 'bB'], startMin: 1080, endMin: 1200 });
  });

  it('never joins slots with a gap or on different courts', () => {
    const slots = [slot('bA', 'A', '2026-12-01', 1080), slot('bB', 'B', '2026-12-01', 1200), slot('bC', 'C', '2026-12-01', 1140, 1200, 'c2')];
    expect(teamSlotCandidates(slots, 120)).toEqual([]);
  });

  it('uses each slot once and plays the next match the following week', () => {
    const slots = [slot('w1', 'A', '2026-12-01', 1080), slot('w2', 'A', '2026-12-08', 1080)];
    const f: FixtureInput[] = [
      { id: 'm1', label: '', homeId: 'A', awayId: 'B', after: [] },
      { id: 'm2', label: '', homeId: 'A', awayId: 'C', after: [] },
    ];
    const { placed } = placeFixtures(venue, f, {}, opts, EARLY, slots);
    expect(placed.map((p) => [p.matchId, p.date])).toEqual([['m1', '2026-12-01'], ['m2', '2026-12-08']]);
  });

  it('falls back to free court time when teams’ slots run out', () => {
    const slots = [slot('bA', 'A', '2026-12-01', 1080)];
    const f: FixtureInput[] = [
      { id: 'm1', label: '', homeId: 'A', awayId: 'B', after: [] },
      { id: 'm2', label: '', homeId: 'C', awayId: 'D', after: [] },
    ];
    const { placed } = placeFixtures(venue, f, { '2026-12-01': { date: '2026-12-01', busy: { c1: [{ s: 1080, e: 1140, k: 'booking', ref: 'bA' }] }, updatedAt: 0 } }, { ...opts, courtIds: ['c1'] }, EARLY, slots);
    expect(placed.find((p) => p.matchId === 'm1')?.bookingIds).toEqual(['bA']);
    const m2 = placed.find((p) => p.matchId === 'm2')!;
    expect(m2.bookingIds).toBeUndefined();
    expect(m2.startMin).not.toBe(1080); // never on top of team A's booking
  });
});
