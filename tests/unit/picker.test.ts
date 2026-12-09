import { describe, expect, it } from 'vitest';
import { buildRows, canGrow, freeRun, nextSelection, periodOf, shrink, stillFree } from '@/lib/venues/picker';
import type { SlotCell } from '@/lib/venues/types';

const cell = (h: number, state: SlotCell['state'] = 'free'): SlotCell => ({ start: h * 60, end: h * 60 + 60, state, price: 300, tier: 'base' });
const courts = [
  { courtId: 'c1', slots: [cell(6, 'past'), cell(7), cell(8), cell(9, 'busy'), cell(10), cell(11), cell(12)] },
  { courtId: 'c2', slots: [cell(6, 'past'), cell(7, 'held'), cell(8), cell(9), cell(10), cell(11), cell(12)] },
];
const T = (h: number) => h * 60;

describe('picker', () => {
  it('first tap selects an hour', () => {
    expect(nextSelection(null, { courtId: 'c1', start: T(7) }, courts, 60, 180)).toEqual({ courtId: 'c1', start: T(7), end: T(8) });
  });
  it('30-minute venues default to 60 minutes when free', () => {
    const half = [{ courtId: 'c', slots: [0, 30, 60].map((m) => ({ start: 600 + m, end: 630 + m, state: 'free' as const, price: 300, tier: 'base' as const })) }];
    expect(nextSelection(null, { courtId: 'c', start: 600 }, half, 30, 180)).toEqual({ courtId: 'c', start: 600, end: 660 });
  });
  it('extends below and above, shrinks inside, clears a single cell', () => {
    let sel = nextSelection(null, { courtId: 'c1', start: T(10) }, courts, 60, 180)!;
    sel = nextSelection(sel, { courtId: 'c1', start: T(11) }, courts, 60, 180)!;
    expect(sel).toEqual({ courtId: 'c1', start: T(10), end: T(12) });
    sel = nextSelection(sel, { courtId: 'c1', start: T(10) }, courts, 60, 180)!;
    expect(sel).toEqual({ courtId: 'c1', start: T(10), end: T(11) });
    expect(nextSelection(sel, { courtId: 'c1', start: T(10) }, courts, 60, 180)).toBeNull();
  });
  it('respects the maximum and booked cells', () => {
    const sel = { courtId: 'c1', start: T(10), end: T(13) };
    expect(canGrow(sel, courts, 60, 180)).toEqual({ ok: false, reason: 'Max 3 h' });
    expect(canGrow({ courtId: 'c1', start: T(7), end: T(9) }, courts, 60, 180).reason).toMatch(/Booked/);
    expect(freeRun(courts, 'c1', T(7), 60, 300)).toBe(120);
    expect(shrink({ courtId: 'c1', start: T(7), end: T(9) }, 60)).toEqual({ courtId: 'c1', start: T(7), end: T(8) });
  });
  it('tapping a held or booked cell selects nothing', () => {
    expect(nextSelection(null, { courtId: 'c2', start: T(7) }, courts, 60, 180)).toBeNull();
  });
  it('detects a selection taken by a live update', () => {
    expect(stillFree({ courtId: 'c1', start: T(8), end: T(10) }, courts, 60)).toBe(false);
  });
  it('groups rows by period and folds past rows', () => {
    const { past, groups } = buildRows(courts);
    expect(past).toEqual([T(6)]);
    expect(groups.map((g) => g.period)).toEqual(['morning', 'afternoon']);
    expect(periodOf(T(18))).toBe('evening');
    expect(periodOf(T(24) + 30)).toBe('late');
  });
});
