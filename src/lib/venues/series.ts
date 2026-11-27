import { closureFor, hoursFor } from './availability';
import { addDays, weekday } from './time';
import type { Venue } from './types';

/** Dates of a weekly series from `from` (inclusive), skipping closed days and closures. */
export function expandWeekly(
  venue: Pick<Venue, 'hours' | 'closures'>,
  opts: { from: string; weekday: number; weeks: number; until?: string | null; startMin: number; endMin: number },
): { dates: string[]; skipped: { date: string; reason: string }[] } {
  let first = opts.from;
  while (weekday(first) !== opts.weekday) first = addDays(first, 1);
  const dates: string[] = [];
  const skipped: { date: string; reason: string }[] = [];
  for (let i = 0; i < opts.weeks; i += 1) {
    const date = addDays(first, i * 7);
    if (opts.until && date > opts.until) break;
    const hours = hoursFor(venue, date);
    if (!hours || hours.open > opts.startMin || hours.close < opts.endMin) skipped.push({ date, reason: 'Closed at that time' });
    else if (closureFor(venue, date)) skipped.push({ date, reason: 'Venue closure' });
    else dates.push(date);
  }
  return { dates, skipped };
}
