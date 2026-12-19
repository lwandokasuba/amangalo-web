import type { Member } from './members';
import { DUE_STATUSES, VENUE_LIMITS, type Booking, type PaymentEntry, type PaymentMethod } from './types';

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

/** Today: what came in and what's owed. Month: what came in over 30 days (Owed isn't loaded). */
export type MoneyRange = 'today' | 'month';

/** The Money tab's data, as the API sends it. */
export interface Money {
  /** First day counted, in the venue's time zone. */
  from: string;
  /** Newest first, at most 300; `total` and `byMethod` count them all. */
  received: Received[];
  total: number;
  byMethod: { method: PaymentMethod; amount: number }[];
  owed: Owed[];
}

const live = (p: PaymentEntry) => !p.voided;

/** What has been paid: every payment that wasn't voided (refunds are negative). */
export const paidOf = (payments: PaymentEntry[]) => payments.filter(live).reduce((a, p) => a + p.amount, 0);

export function withHistory(b: Pick<Booking, 'history'>, e: Booking['history'][number]): Booking['history'] {
  return [...(b.history ?? []), e].slice(-VENUE_LIMITS.historyMax);
}

/**
 * Adds a payment to a booking in place: the paid total, the history line, updatedAt (the Money tab finds
 * payments by it), and a held booking confirmed once its deposit is in.
 */
export function applyPayment(b: Booking, p: PaymentEntry) {
  b.payments = [...(b.payments ?? []), p];
  b.paid = paidOf(b.payments);
  b.updatedAt = Math.max(b.updatedAt ?? 0, p.at);
  if (b.status === 'awaiting_payment' && b.paid >= b.depositDue) {
    b.status = 'confirmed';
    b.holdExpiresAt = null;
  }
  b.history = withHistory(b, { at: p.at, by: p.by, byName: p.byName, action: p.amount < 0 ? 'refunded' : 'paid', note: `K${p.amount} ${p.method}${p.ref ? ` ${p.ref}` : ''}` });
}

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
      what: b.kind === 'class' ? p.ref : `${names.court(b.courtId)} · ${b.customerName}`,
    }))),
    ...members.flatMap((m) => m.payments.filter(inRange).map((p): Received => ({
      id: `${m.id}:${p.id}`, at: p.at, amount: p.amount, method: p.method, byName: p.byName, what: `${names.plan(m.planId)} · ${m.name}`,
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
    .filter((b) => b.kind === 'booking' && DUE_STATUSES.includes(b.status) && b.date <= today && b.price > b.paid)
    .map((b) => ({
      bookingId: b.id, code: b.code, date: b.date, startMin: b.startMin, customerName: b.customerName, customerPhone: b.customerPhone, price: b.price, paid: b.paid, due: b.price - b.paid,
    }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.startMin - b.startMin);
}

