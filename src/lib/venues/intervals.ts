import type { Booking, Interval } from './types';

/** Half-open [s, e) overlap: touching intervals don't conflict. */
export function overlaps(a: { s: number; e: number }, b: { s: number; e: number }): boolean {
  return a.s < b.e && b.s < a.e;
}

/** A request or unpaid booking still holds its slot until `holdExpiresAt`; null means no time limit. */
export const holdIsLive = (b: Pick<Booking, 'holdExpiresAt'>, now: number) => (b.holdExpiresAt ?? Infinity) > now;

/** Holds stop blocking once `until` has passed. */
export function isLive(i: Interval, now: number): boolean {
  return i.k !== 'hold' || i.until == null || i.until > now;
}

export function liveIntervals(list: Interval[] | undefined, now: number): Interval[] {
  return (list ?? []).filter((i) => isLive(i, now));
}

export function findConflict(list: Interval[] | undefined, candidate: { s: number; e: number }, now: number, ignoreRef?: string): Interval | null {
  return liveIntervals(list, now).find((i) => i.ref !== ignoreRef && overlaps(i, candidate)) ?? null;
}

export function removeRef(list: Interval[] | undefined, ref: string): Interval[] {
  return (list ?? []).filter((i) => i.ref !== ref);
}

export function upsert(list: Interval[] | undefined, interval: Interval): Interval[] {
  return [...removeRef(list, interval.ref), interval].sort((a, b) => a.s - b.s);
}
