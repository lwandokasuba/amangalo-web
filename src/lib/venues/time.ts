/**
 * Venue-local time helpers. Dates are 'YYYY-MM-DD' in the venue's time zone;
 * slot times are minutes since that local midnight. Offsets come from Intl,
 * never a hard-coded +2, so a venue anywhere works.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

/** Offset (minutes) of `timeZone` from UTC at the given instant. */
export function tzOffsetMinutes(utcMs: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(new Date(utcMs));
  const get = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return Math.round((asUtc - Math.floor(utcMs / 1000) * 1000) / 60000);
}

export function parseDate(date: string): { y: number; m: number; d: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) throw new Error(`Invalid date ${date}`);
  return { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) };
}

/** UTC ms for venue-local `date` + `minutes` (minutes may exceed 1440). */
export function localToUtc(date: string, minutes: number, timeZone: string): number {
  const { y, m, d } = parseDate(date);
  const naive = Date.UTC(y, m - 1, d) + minutes * 60000;
  // Two passes handle offset changes (DST zones); Zambia has none but stay correct.
  let utc = naive - tzOffsetMinutes(naive, timeZone) * 60000;
  utc = naive - tzOffsetMinutes(utc, timeZone) * 60000;
  return utc;
}

/** Venue-local date and minutes for an instant. */
export function utcToLocal(utcMs: number, timeZone: string): { date: string; minutes: number } {
  const local = utcMs + tzOffsetMinutes(utcMs, timeZone) * 60000;
  const d = new Date(local);
  const date = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
  return { date, minutes: d.getUTCHours() * 60 + d.getUTCMinutes() };
}

export function todayIn(timeZone: string, now = Date.now()): string {
  return utcToLocal(now, timeZone).date;
}

export function addDays(date: string, n: number): string {
  const { y, m, d } = parseDate(date);
  const t = new Date(Date.UTC(y, m - 1, d) + n * DAY_MS);
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
}

/** 0 = Monday … 6 = Sunday. */
export function weekday(date: string): number {
  const { y, m, d } = parseDate(date);
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
}

export function dayKey(date: string): string {
  return date.replace(/-/g, '');
}

export function diffDays(a: string, b: string): number {
  const pa = parseDate(a);
  const pb = parseDate(b);
  return Math.round((Date.UTC(pb.y, pb.m - 1, pb.d) - Date.UTC(pa.y, pa.m - 1, pa.d)) / DAY_MS);
}

export function fmtMinutes(min: number): string {
  const m = ((min % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

export function fmtRange(s: number, e: number): string {
  return `${fmtMinutes(s)}–${fmtMinutes(e)}`;
}

export function fmtDate(date: string, opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }): string {
  const { y, m, d } = parseDate(date);
  return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString('en-GB', { ...opts, timeZone: 'UTC' });
}

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
