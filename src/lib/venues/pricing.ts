import type { Court, PriceLine, PriceRule, Venue } from './types';
import { weekday } from './time';

/** Hourly rate for a court at a venue-local minute (minutes may run past midnight). */
export function rateAt(venue: Pick<Venue, 'priceRules'>, court: Pick<Court, 'id' | 'baseRate'>, date: string, minute: number): { rate: number; rule: PriceRule | null } {
  const dayShift = Math.floor(minute / 1440);
  const day = (weekday(date) + dayShift) % 7;
  const m = minute % 1440;
  let best: PriceRule | null = null;
  let bestSpecific = false;
  for (const rule of venue.priceRules) {
    if (!rule.days.includes(day) || m < rule.fromMin || m >= rule.toMin) continue;
    if (rule.courtIds && !rule.courtIds.includes(court.id)) continue;
    const specific = Boolean(rule.courtIds);
    // Court-specific beats all-court; among equals the later rule wins.
    if (specific || !bestSpecific) {
      best = rule;
      bestSpecific = specific;
    }
  }
  return best ? { rate: best.rate, rule: best } : { rate: court.baseRate, rule: null };
}

/** Price of a booking, split into slot segments and merged into lines. Rounded to whole kwacha. */
export function priceBooking(
  venue: Pick<Venue, 'priceRules' | 'slotMinutes'>,
  court: Pick<Court, 'id' | 'baseRate'>,
  date: string,
  startMin: number,
  endMin: number,
): { total: number; lines: PriceLine[] } {
  const lines: PriceLine[] = [];
  let exact = 0;
  for (let t = startMin; t < endMin; t += venue.slotMinutes) {
    const segEnd = Math.min(t + venue.slotMinutes, endMin);
    const { rate, rule } = rateAt(venue, court, date, t);
    exact += (rate * (segEnd - t)) / 60;
    const last = lines[lines.length - 1];
    if (last && last.rate === rate && last.rule === (rule?.id ?? null) && last.toMin === t) last.toMin = segEnd;
    else lines.push({ fromMin: t, toMin: segEnd, rate, rule: rule?.id ?? null });
  }
  return { total: Math.round(exact), lines };
}

export function depositFor(venue: Pick<Venue, 'deposit'>, price: number): number {
  if (!venue.deposit || price <= 0) return 0;
  const raw = venue.deposit.kind === 'percent' ? (price * venue.deposit.value) / 100 : venue.deposit.value;
  return Math.min(price, Math.max(0, Math.round(raw)));
}

export function formatKwacha(n: number): string {
  return `K${Math.round(n).toLocaleString('en-US')}`;
}

/** "K300–K450 / hour" for venue cards. */
export function priceRange(venue: Pick<Venue, 'courts' | 'priceRules'>): string {
  const rates = [...venue.courts.filter((c) => c.active).map((c) => c.baseRate), ...venue.priceRules.map((r) => r.rate)].filter((r) => r > 0);
  if (!rates.length) return 'Ask for prices';
  const lo = Math.min(...rates);
  const hi = Math.max(...rates);
  return lo === hi ? `${formatKwacha(lo)} / hour` : `${formatKwacha(lo)}–${formatKwacha(hi)} / hour`;
}
