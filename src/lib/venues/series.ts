import { closureFor, hoursFor } from './availability';
import { addDays, weekday } from './time';
import type { Venue } from './types';

/**
 * Dates of a weekly series from `from` (inclusive), skipping closed days and closures.
 * `weekdays` (0 = Monday) may hold several days, e.g. a company's Tuesday and Thursday slots;
 * `weeks` counts calendar weeks from the first one, so 2 days × 26 weeks ≈ 52 sessions.
 */
export function expandWeekly(
  venue: Pick<Venue, 'hours' | 'closures'>,
  opts: { from: string; weekday?: number; weekdays?: number[]; weeks: number; until?: string | null; startMin: number; endMin: number },
): { dates: string[]; skipped: { date: string; reason: string }[] } {
  const days = [...new Set(opts.weekdays ?? (opts.weekday != null ? [opts.weekday] : []))];
  const dates: string[] = [];
  const skipped: { date: string; reason: string }[] = [];
  if (!days.length) return { dates, skipped };
  for (let i = 0; i < opts.weeks * 7; i += 1) {
    const date = addDays(opts.from, i);
    if (!days.includes(weekday(date))) continue;
    if (opts.until && date > opts.until) break;
    const hours = hoursFor(venue, date);
    if (!hours || hours.open > opts.startMin || hours.close < opts.endMin) skipped.push({ date, reason: 'Closed at that time' });
    else if (closureFor(venue, date)) skipped.push({ date, reason: 'Venue closure' });
    else dates.push(date);
  }
  return { dates, skipped };
}

/** The date in the same Monday-start week as `date` that falls on `day` (0 = Monday). */
export function sameWeekOn(date: string, day: number): string {
  return addDays(date, day - weekday(date));
}
