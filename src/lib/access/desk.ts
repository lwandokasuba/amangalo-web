import type { Booking, BookingStatus, PaymentEntry } from '@/lib/venues/types';
import { can, type Role } from './roles';

interface MoneyFields {
  kind: Booking['kind'];
  class?: Pick<NonNullable<Booking['class']>, 'attendees'> | null;
  status: BookingStatus;
  price: number;
  paid: number;
  payments: PaymentEntry[];
}

/**
 * What a role may see of a booking's payments. Front desk staff see only the payments they took themselves;
 * the price and amount still owed stay visible because they collect it.
 */
export function bookingForRole<B extends MoneyFields>(b: B, role: Role, uid: string): B {
  if (can(role, 'money')) return b;
  return { ...b, payments: b.payments.filter((p) => p.by === uid) };
}

export type DeskSummary =
  | { kind: 'money'; expected: number; collected: number }
  | { kind: 'cash'; cashTaken: number };

/** Bookings the venue is owed for: accepted, whether played yet or not. */
export const DUE_STATUSES: BookingStatus[] = ['awaiting_payment', 'confirmed', 'completed', 'no_show'];

/** What a booking brings in: its price, or for a class what each person on it pays. */
const dueFor = (b: MoneyFields) => (b.kind === 'class' ? (b.class?.attendees ?? []).reduce((a, x) => a + x.price, 0) : b.price);

/** The desk's money strip: totals for managers and owners, only their own cash for front desk staff. */
export function deskSummary(bookings: MoneyFields[], role: Role, uid: string): DeskSummary {
  if (can(role, 'money')) {
    const real = bookings.filter((b) => b.kind !== 'block');
    return {
      kind: 'money',
      expected: real.filter((b) => DUE_STATUSES.includes(b.status)).reduce((a, b) => a + dueFor(b), 0),
      collected: real.reduce((a, b) => a + b.paid, 0),
    };
  }
  const cashTaken = bookings
    .flatMap((b) => b.payments)
    .filter((p) => p.by === uid && p.method === 'cash' && !p.voided)
    .reduce((a, p) => a + p.amount, 0);
  return { kind: 'cash', cashTaken };
}
