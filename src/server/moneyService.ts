import 'server-only';
import { addDays, byMethod, localToUtc, owed, received, todayIn, type Booking, type Member } from '@/lib/venues';
import type { Caller } from './auth';
import { loadVenue, requireCap } from './venueService';
import { bookingsRef, membersRef } from './venueRepo';

export type MoneyRange = 'today' | 'week' | 'month';
const DAYS: Record<MoneyRange, number> = { today: 1, week: 7, month: 30 };

/**
 * The Money tab for managers and owners: what came in (and how), and what's
 * still owed on bookings already played. Front desk never gets here.
 */
export async function getMoney(caller: Caller, venueId: string, range: MoneyRange) {
  const v = await loadVenue(venueId);
  await requireCap(v, caller, 'money');
  const today = todayIn(v.timezone);
  const from = addDays(today, 1 - DAYS[range]);
  // Owed looks back a month whatever the range: an unpaid booking from last week still matters today.
  const since = addDays(today, -30);
  const [bookingsSnap, membersSnap] = await Promise.all([
    bookingsRef(venueId).where('date', '>=', since < from ? since : from).where('date', '<=', addDays(today, 30)).limit(3000).get(),
    v.features?.memberships ? membersRef(venueId).limit(2000).get() : Promise.resolve(null),
  ]);
  const bookings = bookingsSnap.docs.map((d) => ({ ...(d.data() as Booking), id: d.id }));
  const members = membersSnap ? membersSnap.docs.map((d) => ({ ...(d.data() as Member), id: d.id })) : [];
  const fromMs = localToUtc(from, 0, v.timezone);
  const toMs = localToUtc(addDays(today, 1), 0, v.timezone);
  const court = (id: string) => v.courts.find((c) => c.id === id)?.name ?? 'Court';
  const plan = (id: string) => v.plans?.find((p) => p.id === id)?.name ?? 'Plan';
  const items = received(bookings, members, fromMs, toMs, { court, plan });
  return {
    range,
    today,
    from,
    received: items.slice(0, 300),
    total: items.reduce((a, r) => a + r.amount, 0),
    byMethod: byMethod(items),
    owed: owed(bookings, today),
    momo: { connected: v.paymentsConnected, provider: v.paymentProvider },
  };
}
