import type { Member } from './members';
import type { Booking, PaymentEntry, PaymentMethod } from './types';

/**
 * The Money tab's sums, from bookings, class spots and member payments. Pure:
 * the server loads the documents, this decides what counts.
 */
export interface Received {
  id: string;
  at: number;
  amount: number;
  method: PaymentMethod;
  byName: string;
  /** What it paid for, in words: "Court 1 · Mwila", "Gold plan · Thabo". */
  what: string;
  kind: 'booking' | 'member';
}

export interface Owed {
  bookingId: string;
  code: string;
  date: string;
  startMin: number;
  customerName: string;
  customerPhone: string | null;
  price: number;
  paid: number;
  due: number;
}

const OWING_STATUSES: Booking['status'][] = ['confirmed', 'completed', 'no_show', 'awaiting_payment'];
const live = (p: PaymentEntry) => !p.voided;
const sum = (xs: { amount: number }[]) => xs.reduce((a, x) => a + x.amount, 0);

/** Every payment taken between `from` and `to` (UTC ms), newest first. Voided ones don't count. */
export function received(
  bookings: Pick<Booking, 'id' | 'kind' | 'customerName' | 'courtId' | 'payments'>[],
  members: Pick<Member, 'id' | 'name' | 'payments' | 'planId'>[],
  from: number,
  to: number,
  names: { court: (id: string) => string; plan: (id: string) => string },
): Received[] {
  const inRange = (p: PaymentEntry) => live(p) && p.at >= from && p.at < to;
  const out: Received[] = [
    ...bookings.filter((b) => b.kind !== 'block').flatMap((b) => b.payments.filter(inRange).map((p): Received => ({
      id: `${b.id}:${p.id}`, at: p.at, amount: p.amount, method: p.method, byName: p.byName,
      // A class spot's payment carries "Class · Person" as its ref.
      what: b.kind === 'class' ? p.ref : `${names.court(b.courtId)} · ${b.customerName}`, kind: 'booking',
    }))),
    ...members.flatMap((m) => m.payments.filter(inRange).map((p): Received => ({
      id: `${m.id}:${p.id}`, at: p.at, amount: p.amount, method: p.method, byName: p.byName, what: `${names.plan(m.planId)} · ${m.name}`, kind: 'member',
    }))),
  ];
  return out.sort((a, b) => b.at - a.at);
}

/** Totals by how it was paid, largest first: cash is counted at the end of the day, MoMo checked on the phone. */
export function byMethod(items: Received[]): { method: PaymentMethod; amount: number }[] {
  const t = new Map<PaymentMethod, number>();
  items.forEach((r) => t.set(r.method, (t.get(r.method) ?? 0) + r.amount));
  return [...t].map(([method, amount]) => ({ method, amount })).sort((a, b) => b.amount - a.amount);
}

/** Bookings played (or due today) that aren't fully paid, oldest first. */
export function owed(bookings: Booking[], today: string): Owed[] {
  return bookings
    .filter((b) => b.kind === 'booking' && OWING_STATUSES.includes(b.status) && b.date <= today)
    .map((b) => ({ b, paid: sum(b.payments.filter(live)) }))
    .filter(({ b, paid }) => b.price - paid > 0)
    .map(({ b, paid }) => ({
      bookingId: b.id, code: b.code, date: b.date, startMin: b.startMin, customerName: b.customerName, customerPhone: b.customerPhone, price: b.price, paid, due: b.price - paid,
    }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.startMin - b.startMin);
}

