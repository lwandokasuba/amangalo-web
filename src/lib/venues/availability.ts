import { liveIntervals, overlaps } from './intervals';
import { rateAt } from './pricing';
import { addDays, diffDays, localToUtc, todayIn, weekday } from './time';
import { VENUE_LIMITS, type DayDoc, type SlotCell, type Venue } from './types';

export function hoursFor(venue: Pick<Venue, 'hours'>, date: string) {
  return venue.hours[weekday(date)] ?? null;
}

export function closureFor(venue: Pick<Venue, 'closures'>, date: string) {
  return venue.closures.find((c) => c.from <= date && date <= c.to) ?? null;
}

/**
 * Slot grid for one court: opening hours − closures − live intervals.
 * Public output: state and hourly price only, never customer names.
 */
export function courtSlots(venue: Venue, courtId: string, date: string, day: DayDoc | null, now: number): SlotCell[] {
  const court = venue.courts.find((c) => c.id === courtId);
  const hours = hoursFor(venue, date);
  if (!court || !hours) return [];
  const closed = !court.active || Boolean(closureFor(venue, date));
  const intervals = liveIntervals(day?.busy[courtId], now);
  const cells: SlotCell[] = [];
  for (let t = hours.open; t + venue.slotMinutes <= hours.close; t += venue.slotMinutes) {
    const cell = { start: t, end: t + venue.slotMinutes };
    const { rate: price, rule } = rateAt(venue, court, date, t);
    const tier: SlotCell['tier'] = !rule || price === court.baseRate ? 'base' : price > court.baseRate ? 'peak' : 'off';
    let state: SlotCell['state'] = 'free';
    if (closed) state = 'closed';
    else if (localToUtc(date, t, venue.timezone) <= now) state = 'past';
    else {
      const hit = intervals.find((i) => overlaps(i, { s: cell.start, e: cell.end }));
      if (hit) state = hit.k === 'hold' ? 'held' : 'busy';
    }
    cells.push({ ...cell, state, price, tier });
  }
  return cells;
}

export function venueSlots(venue: Venue, date: string, day: DayDoc | null, now: number) {
  return venue.courts
    .filter((c) => c.active)
    .sort((a, b) => a.order - b.order)
    .map((c) => ({ courtId: c.id, name: c.name, sport: c.sport, lit: c.lit, surface: c.surface, slots: courtSlots(venue, c.id, date, day, now) }));
}

export class SlotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SlotError';
  }
}

/** Throws a SlotError with a human message if a booking request doesn't fit the venue's rules. */
export function validateSlot(
  venue: Venue,
  req: { courtId: string; date: string; startMin: number; endMin: number },
  now: number,
  opts: { staff: boolean; maxMinutes?: number },
) {
  const court = venue.courts.find((c) => c.id === req.courtId);
  if (!court || !court.active) throw new SlotError('That court is not available.');
  const hours = hoursFor(venue, req.date);
  if (!hours) throw new SlotError('The venue is closed that day.');
  if (closureFor(venue, req.date)) throw new SlotError('The venue is closed that day.');
  const len = req.endMin - req.startMin;
  if (len <= 0 || len % venue.slotMinutes !== 0) throw new SlotError(`Bookings are in ${venue.slotMinutes}-minute steps.`);
  if (len > (opts.maxMinutes ?? VENUE_LIMITS.maxDurationMin)) throw new SlotError('That booking is too long.');
  if ((req.startMin - hours.open) % venue.slotMinutes !== 0) throw new SlotError('Pick a start time from the grid.');
  if (req.startMin < hours.open || req.endMin > hours.close) throw new SlotError('That time is outside opening hours.');
  const startAt = localToUtc(req.date, req.startMin, venue.timezone);
  if (startAt <= now && !opts.staff) throw new SlotError('That time has already passed.');
  if (!opts.staff && diffDays(todayIn(venue.timezone, now), req.date) > venue.advanceDays) {
    throw new SlotError(`Bookings open ${venue.advanceDays} days ahead.`);
  }
  return { court, startAt, endAt: localToUtc(req.date, req.endMin, venue.timezone) };
}

/** Next N venue-local dates starting today, for the date strip. */
export function upcomingDates(venue: Pick<Venue, 'timezone' | 'advanceDays'>, now: number, max = 14): string[] {
  const today = todayIn(venue.timezone, now);
  return Array.from({ length: Math.min(max, venue.advanceDays + 1) }, (_, i) => addDays(today, i));
}
