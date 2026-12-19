import 'server-only';
import type { QuerySnapshot } from 'firebase-admin/firestore';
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
  const fromMs = localToUtc(from, 0, v.timezone);
  const toMs = localToUtc(addDays(today, 1), 0, v.timezone);
  const asBookings = (q: QuerySnapshot) => q.docs.map((d) => ({ ...(d.data() as Booking), id: d.id }));
  // Received goes by when the money came in, whatever day was played: taking a payment touches updatedAt.
  // Owed looks back a month whatever the range: an unpaid booking from last week still matters today.
  // Members load even with memberships switched off, so money already taken still shows.
  const [touched, played, membersSnap] = await Promise.all([
    bookingsRef(venueId).where('updatedAt', '>=', fromMs).limit(3000).get(),
    bookingsRef(venueId).where('date', '>=', addDays(today, -30)).where('date', '<=', today).limit(3000).get(),
    membersRef(venueId).where('updatedAt', '>=', fromMs).limit(2000).get(),
  ]);
  const members = membersSnap.docs.map((d) => ({ ...(d.data() as Member), id: d.id }));
  const court = (id: string) => v.courts.find((c) => c.id === id)?.name ?? 'Court';
  const plan = (id: string) => v.plans?.find((p) => p.id === id)?.name ?? 'Plan';
  const items = received(asBookings(touched), members, fromMs, toMs, { court, plan });
  return {
    range,
    today,
    from,
    received: items.slice(0, 300),
    total: items.reduce((a, r) => a + r.amount, 0),
    byMethod: byMethod(items),
    owed: owed(asBookings(played), today),
    momo: { connected: v.paymentsConnected, provider: v.paymentProvider },
  };
}
