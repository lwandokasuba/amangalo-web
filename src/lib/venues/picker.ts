import type { SlotCell } from './types';

/** Pure helpers for the time-by-court slot picker (no React). */

export type Period = 'morning' | 'afternoon' | 'evening' | 'late';
export const PERIOD_LABEL: Record<Period, string> = { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening', late: 'After midnight' };

export function periodOf(min: number): Period {
  if (min >= 1440) return 'late';
  if (min < 12 * 60) return 'morning';
  if (min < 17 * 60) return 'afternoon';
  return 'evening';
}

export interface Selection { courtId: string; start: number; end: number }

export interface PickerCourt { courtId: string; slots: SlotCell[] }

function cellAt(courts: PickerCourt[], courtId: string, start: number) {
  return courts.find((c) => c.courtId === courtId)?.slots.find((s) => s.start === start) ?? null;
}

function isFree(courts: PickerCourt[], courtId: string, start: number) {
  return cellAt(courts, courtId, start)?.state === 'free';
}

/** Longest free run (in minutes) starting at `start` on a court, capped at `max`. */
export function freeRun(courts: PickerCourt[], courtId: string, start: number, step: number, max: number) {
  let len = 0;
  while (len < max && isFree(courts, courtId, start + len)) len += step;
  return len;
}

/**
 * Tap behaviour (no drag):
 * - first tap selects 60 min if free (else one slot)
 * - tapping the free cell just below/above extends; tapping inside shrinks to that cell
 * - tapping the only selected cell clears; anything else starts over
 */
export function nextSelection(sel: Selection | null, tap: { courtId: string; start: number }, courts: PickerCourt[], step: number, max: number): Selection | null {
  const fresh = (): Selection | null => {
    if (!isFree(courts, tap.courtId, tap.start)) return null;
    const want = Math.max(step, Math.min(60, max));
    const len = Math.max(step, Math.min(want, freeRun(courts, tap.courtId, tap.start, step, want)));
    return { courtId: tap.courtId, start: tap.start, end: tap.start + len };
  };
  if (!sel || sel.courtId !== tap.courtId) return fresh();
  const inside = tap.start >= sel.start && tap.start < sel.end;
  if (inside) {
    if (sel.end - sel.start === step) return null;
    return { ...sel, end: tap.start + step };
  }
  if (tap.start === sel.end && isFree(courts, sel.courtId, tap.start) && sel.end + step - sel.start <= max) {
    return { ...sel, end: sel.end + step };
  }
  if (tap.start + step === sel.start && isFree(courts, sel.courtId, tap.start) && sel.end - tap.start <= max) {
    return { ...sel, start: tap.start };
  }
  return fresh();
}

export function canGrow(sel: Selection, courts: PickerCourt[], step: number, max: number): { ok: boolean; reason: string | null } {
  if (sel.end - sel.start + step > max) return { ok: false, reason: `Max ${max / 60} h` };
  const next = cellAt(courts, sel.courtId, sel.end);
  if (!next) return { ok: false, reason: 'Closes then' };
  if (next.state !== 'free') return { ok: false, reason: `${next.state === 'held' ? 'Held' : 'Booked'} from then` };
  return { ok: true, reason: null };
}

export function grow(sel: Selection, step: number): Selection {
  return { ...sel, end: sel.end + step };
}

export function shrink(sel: Selection, step: number): Selection {
  return sel.end - sel.start > step ? { ...sel, end: sel.end - step } : sel;
}

/** Is the selection still entirely free after a live update? */
export function stillFree(sel: Selection, courts: PickerCourt[], step: number) {
  for (let t = sel.start; t < sel.end; t += step) if (!isFree(courts, sel.courtId, t)) return false;
  return true;
}

/** Union of slot start times across courts, grouped by period, with past ones split out. */
export function buildRows(courts: PickerCourt[]) {
  const starts = [...new Set(courts.flatMap((c) => c.slots.map((s) => s.start)))].sort((a, b) => a - b);
  const past = starts.filter((t) => courts.every((c) => (c.slots.find((s) => s.start === t)?.state ?? 'past') === 'past'));
  const upcoming = starts.filter((t) => !past.includes(t));
  const groups: { period: Period; starts: number[] }[] = [];
  for (const t of upcoming) {
    const p = periodOf(t);
    const g = groups[groups.length - 1];
    if (g && g.period === p) g.starts.push(t);
    else groups.push({ period: p, starts: [t] });
  }
  return { past, groups };
}

/** For merging consecutive booked/selected cells into one visual block. */
export function runPosition(slots: SlotCell[], index: number, same: (a: SlotCell, b: SlotCell) => boolean) {
  const cur = slots[index];
  const prev = slots[index - 1];
  const next = slots[index + 1];
  return { joinUp: Boolean(prev && same(prev, cur)), joinDown: Boolean(next && same(cur, next)) };
}
