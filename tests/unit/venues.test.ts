import { describe, expect, it } from 'vitest';
import {
  bookingIcs, courtSlots, depositFor, expandWeekly, findConflict, localToUtc, normalizePhone, overlaps, placeFixtures,
  holdIsLive, priceBooking, priceRange, SlotError, utcToLocal, validateSlot, weekday, type DayDoc, type FixtureInput, type Venue,
} from '@/lib/venues';

const TZ = 'Africa/Lusaka';

function venue(patch: Partial<Venue> = {}): Venue {
  return {
    id: 'v1', slug: 'east-park', code: 'ABC123', name: 'East Park Courts', area: 'East Park', city: 'Lusaka', address: 'Great East Rd',
    description: '', sports: ['futsal'], phone: '0977000000', whatsapp: '0977000000', timezone: TZ, slotMinutes: 60,
    hours: Array.from({ length: 7 }, () => ({ open: 6 * 60, close: 22 * 60 })),
    closures: [],
    courts: [
      { id: 'c1', name: 'Court 1', sport: 'futsal', surface: 'turf', lit: true, baseRate: 300, active: true, order: 0 },
      { id: 'c2', name: 'Court 2', sport: 'basketball', surface: 'hard', lit: false, baseRate: 200, active: true, order: 1 },
    ],
    priceRules: [], bookingMode: 'request', holdMinutes: 60, advanceDays: 30, cancelCutoffHours: 6, deposit: null,
    payTo: 'MTN 0977000000', paymentsConnected: false, paymentProvider: null,
    ownerId: 'o', ownerName: 'Owner', ownerIsAnonymous: false, managerIds: [], staffIds: [], visibility: 'public', status: 'active',
    createdAt: 0, updatedAt: 0,
    ...patch,
  };
}

const day = (busy: DayDoc['busy']): DayDoc => ({ date: '2026-12-05', busy, updatedAt: 0 });
// Saturday 5 Dec 2026, 08:00 Lusaka = 06:00 UTC
const EARLY = Date.UTC(2026, 11, 5, 6, 0);

describe('time', () => {
  it('converts Lusaka local time to UTC (+2) and back', () => {
    const utc = localToUtc('2026-12-05', 18 * 60, TZ);
    expect(new Date(utc).toISOString()).toBe('2026-12-05T16:00:00.000Z');
    expect(utcToLocal(utc, TZ)).toEqual({ date: '2026-12-05', minutes: 18 * 60 });
  });
  it('keeps past-midnight minutes on the start day', () => {
    const utc = localToUtc('2026-12-05', 25 * 60, TZ); // 01:00 next morning
    expect(new Date(utc).toISOString()).toBe('2026-12-05T23:00:00.000Z');
  });
  it('weekday is Monday-based', () => {
    expect(weekday('2026-12-05')).toBe(5); // Saturday
    expect(weekday('2026-12-07')).toBe(0); // Monday
  });
});

describe('intervals', () => {
  it('half-open: touching slots do not overlap', () => {
    expect(overlaps({ s: 600, e: 660 }, { s: 660, e: 720 })).toBe(false);
    expect(overlaps({ s: 600, e: 690 }, { s: 660, e: 720 })).toBe(true);
    expect(overlaps({ s: 600, e: 780 }, { s: 660, e: 720 })).toBe(true);
  });
  it('expired holds do not block, live ones do', () => {
    const list = [{ s: 600, e: 660, k: 'hold' as const, ref: 'h', until: 1000 }];
    expect(findConflict(list, { s: 600, e: 660 }, 999)).not.toBeNull();
    expect(findConflict(list, { s: 600, e: 660 }, 1001)).toBeNull();
  });
});

describe('holdIsLive', () => {
  it('a request stops counting once its hold runs out', () => {
    expect(holdIsLive({ holdExpiresAt: 1000 }, 999)).toBe(true);
    expect(holdIsLive({ holdExpiresAt: 1000 }, 1000)).toBe(false);
    expect(holdIsLive({ holdExpiresAt: null }, 1000)).toBe(true);
  });
});

describe('pricing', () => {
  const peak = { id: 'p', name: 'Evenings', courtIds: null, days: [0, 1, 2, 3, 4], fromMin: 17 * 60, toMin: 22 * 60, rate: 450 };
  const weekend = { id: 'w', name: 'Weekend', courtIds: null, days: [5, 6], fromMin: 0, toMin: 1440, rate: 400 };
  const c1Weekend = { id: 'w1', name: 'Court 1 weekend', courtIds: ['c1'], days: [5, 6], fromMin: 0, toMin: 1440, rate: 500 };

  it('uses the base rate with no rules', () => {
    expect(priceBooking(venue(), venue().courts[0], '2026-12-07', 600, 720).total).toBe(600);
  });
  it('splits a booking across a peak boundary', () => {
    const v = venue({ priceRules: [peak] });
    const res = priceBooking(v, v.courts[0], '2026-12-07', 16 * 60, 18 * 60); // Mon 16:00–18:00
    expect(res.total).toBe(300 + 450);
    expect(res.lines).toHaveLength(2);
  });
  it('court-specific rules beat all-court rules regardless of order', () => {
    const v = venue({ priceRules: [c1Weekend, weekend] });
    expect(priceBooking(v, v.courts[0], '2026-12-05', 600, 660).total).toBe(500);
    expect(priceBooking(v, v.courts[1], '2026-12-05', 600, 660).total).toBe(400);
  });
  it('30-minute slots at an odd rate round to whole kwacha', () => {
    const v = venue({ slotMinutes: 30, courts: [{ ...venue().courts[0], baseRate: 275 }] });
    expect(priceBooking(v, v.courts[0], '2026-12-07', 600, 630).total).toBe(138);
  });
  it('deposits and range labels', () => {
    expect(depositFor({ deposit: { kind: 'percent', value: 50 } }, 300)).toBe(150);
    expect(depositFor({ deposit: { kind: 'fixed', value: 500 } }, 300)).toBe(300);
    expect(depositFor({ deposit: null }, 300)).toBe(0);
    expect(priceRange(venue({ priceRules: [peak] }))).toBe('K200–K450 / hour');
  });
});

describe('availability', () => {
  it('marks past, busy, held and free cells', () => {
    const v = venue();
    const d = day({ c1: [
      { s: 9 * 60, e: 10 * 60, k: 'booking', ref: 'b1' },
      { s: 10 * 60, e: 11 * 60, k: 'hold', ref: 'h1', until: EARLY + 3_600_000 },
      { s: 11 * 60, e: 12 * 60, k: 'hold', ref: 'h2', until: EARLY - 1 },
    ] });
    const cells = courtSlots(v, 'c1', '2026-12-05', d, EARLY);
    const at = (h: number) => cells.find((c) => c.start === h * 60)!.state;
    expect(cells).toHaveLength(16);
    expect(at(6)).toBe('past');
    expect(at(9)).toBe('busy');
    expect(at(10)).toBe('held');
    expect(at(11)).toBe('free'); // expired hold
  });
  it('closed days, closures and inactive courts', () => {
    const hours = venue().hours.map((h, i) => (i === 6 ? null : h));
    expect(courtSlots(venue({ hours }), 'c1', '2026-12-06', null, EARLY)).toEqual([]);
    const closed = courtSlots(venue({ closures: [{ from: '2026-12-05', to: '2026-12-05', note: 'Gala' }] }), 'c1', '2026-12-05', null, EARLY);
    expect(closed.every((c) => c.state === 'closed')).toBe(true);
  });
  it('validates requests', () => {
    const v = venue();
    const ok = { courtId: 'c1', date: '2026-12-05', startMin: 600, endMin: 720 };
    expect(() => validateSlot(v, ok, EARLY, { staff: false })).not.toThrow();
    expect(() => validateSlot(v, { ...ok, startMin: 630 }, EARLY, { staff: false })).toThrow(SlotError);
    expect(() => validateSlot(v, { ...ok, startMin: 21 * 60, endMin: 23 * 60 }, EARLY, { staff: false })).toThrow(/opening hours/);
    expect(() => validateSlot(v, { ...ok, startMin: 7 * 60, endMin: 8 * 60 }, EARLY, { staff: false })).toThrow(/passed/);
    expect(() => validateSlot(v, { ...ok, date: '2027-03-01' }, EARLY, { staff: false })).toThrow(/days ahead/);
    expect(() => validateSlot(v, { ...ok, date: '2027-03-01' }, EARLY, { staff: true })).not.toThrow();
    // A whole-day block is allowed when the caller lifts the length cap.
    const day = { ...ok, startMin: 6 * 60, endMin: 22 * 60 };
    expect(() => validateSlot(v, day, EARLY, { staff: true })).toThrow(/too long/);
    expect(() => validateSlot(v, day, EARLY, { staff: true, maxMinutes: 48 * 60 })).not.toThrow();
  });
});

describe('weekly series', () => {
  it('expands, starts on the right weekday and skips closures', () => {
    const v = venue({ closures: [{ from: '2026-12-21', to: '2026-12-21', note: 'Holiday' }] });
    const res = expandWeekly(v, { from: '2026-12-02', weekday: 0, weeks: 4, startMin: 1080, endMin: 1140 });
    expect(res.dates).toEqual(['2026-12-07', '2026-12-14', '2026-12-28']);
    expect(res.skipped).toEqual([{ date: '2026-12-21', reason: 'Venue closure' }]);
  });
  it('stops at until', () => {
    expect(expandWeekly(venue(), { from: '2026-12-07', weekday: 0, weeks: 8, until: '2026-12-20', startMin: 600, endMin: 660 }).dates)
      .toEqual(['2026-12-07', '2026-12-14']);
  });
});

describe('fixture placement', () => {
  const opts = { from: '2026-12-05', weekdays: [5], windowFrom: 9 * 60, windowTo: 13 * 60, courtIds: ['c1', 'c2'], matchMinutes: 60, restMinutes: 60, maxWeeks: 4 };

  it('never double-books a team or a court and respects rest', () => {
    const fixtures: FixtureInput[] = [
      { id: 'm1', label: 'R1', homeId: 'A', awayId: 'B', after: [] },
      { id: 'm2', label: 'R1', homeId: 'C', awayId: 'D', after: [] },
      { id: 'm3', label: 'R2', homeId: 'A', awayId: 'C', after: [] },
      { id: 'm4', label: 'R2', homeId: 'B', awayId: 'D', after: [] },
    ];
    const { placed, unplaced } = placeFixtures(venue(), fixtures, {}, opts, EARLY);
    expect(unplaced).toEqual([]);
    const byId = Object.fromEntries(placed.map((p) => [p.matchId, p]));
    expect(byId.m1.startMin).toBe(540);
    expect(byId.m2.startMin).toBe(540);
    expect(byId.m1.courtId).not.toBe(byId.m2.courtId);
    // A played 09:00–10:00, needs 1h rest → 11:00 earliest
    expect(byId.m3.startMin).toBeGreaterThanOrEqual(660);
  });

  it('avoids existing bookings and orders knockout rounds', () => {
    const fixtures: FixtureInput[] = [
      { id: 'sf1', label: 'SF1', homeId: 'A', awayId: 'B', after: [] },
      { id: 'sf2', label: 'SF2', homeId: 'C', awayId: 'D', after: [] },
      { id: 'f', label: 'Final', homeId: null, awayId: null, after: ['sf1', 'sf2'] },
    ];
    const days = { '2026-12-05': day({ c1: [{ s: 540, e: 600, k: 'booking', ref: 'x' }] }) };
    const { placed } = placeFixtures(venue(), fixtures, days, opts, EARLY);
    const sf1 = placed.find((p) => p.matchId === 'sf1')!;
    expect(sf1.courtId === 'c1' ? sf1.startMin >= 600 : true).toBe(true);
    const final = placed.find((p) => p.matchId === 'f')!;
    const latestSemi = Math.max(...placed.filter((p) => p.matchId.startsWith('sf')).map((p) => p.endAt));
    expect(final.startAt).toBeGreaterThanOrEqual(latestSemi + 3_600_000);
  });

  it('reports fixtures that do not fit', () => {
    const many: FixtureInput[] = Array.from({ length: 20 }, (_, i) => ({ id: `m${i}`, label: '', homeId: `T${i}a`, awayId: `T${i}b`, after: [] }));
    const res = placeFixtures(venue(), many, {}, { ...opts, maxWeeks: 1 }, EARLY);
    expect(res.placed).toHaveLength(8); // 2 courts × 4 hours
    expect(res.unplaced).toHaveLength(12);
  });
});

describe('messages', () => {
  it('normalises Zambian numbers for wa.me', () => {
    expect(normalizePhone('0977 123 456')).toBe('260977123456');
    expect(normalizePhone('+260 97 7123456')).toBe('260977123456');
    expect(normalizePhone('977123456')).toBe('260977123456');
    expect(normalizePhone('12')).toBeNull();
  });
  it('builds an .ics event', () => {
    const ics = bookingIcs(venue(), { id: 'b1', courtId: 'c1', startAt: Date.UTC(2026, 11, 5, 16), endAt: Date.UTC(2026, 11, 5, 17), code: 'K7M2QD' }, 'https://x/b/t');
    expect(ics).toContain('DTSTART:20261205T160000Z');
    expect(ics).toContain('SUMMARY:Court 1 at East Park Courts');
    expect(ics).toContain('TRIGGER:-PT2H');
  });
});

import { guessNetwork } from '@/lib/venues';
describe('guessNetwork', () => {
  it('maps Zambian prefixes', () => {
    expect(guessNetwork('0966 123456')).toBe('mtn');
    expect(guessNetwork('0977123456')).toBe('airtel');
    expect(guessNetwork('+260955123456')).toBe('zamtel');
    expect(guessNetwork('0211123456')).toBeNull();
  });
});
