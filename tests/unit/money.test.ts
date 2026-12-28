import { describe, expect, it } from 'vitest';
import { applyPayment, byMethod, owed, paidOf, received } from '@/lib/venues/money';
import type { Booking, PaymentEntry } from '@/lib/venues/types';

const pay = (over: Partial<PaymentEntry> = {}): PaymentEntry => ({
  id: 'p1', at: 100, by: null, byName: 'Desk', amount: 50, method: 'cash', ref: '', ...over,
});

const booking = (over: Partial<Booking> = {}): Booking => {
  const b = {
    id: 'b1', code: 'AB12', kind: 'booking', status: 'confirmed', date: '2026-12-10', startMin: 600,
    customerName: 'Mwila', customerPhone: null, courtId: 'c1', price: 200, payments: [], ...over,
  } as Booking;
  return { ...b, paid: over.paid ?? paidOf(b.payments) };
};

const names = { court: () => 'Court 1', plan: () => 'Gold' };

describe('received', () => {
  it('counts live payments in range from bookings and members, newest first', () => {
    const rows = received(
      [booking({ payments: [pay({ at: 100 }), pay({ id: 'p2', at: 300, voided: true }), pay({ id: 'p3', at: 999 })] }),
        booking({ id: 'b2', kind: 'block', payments: [pay({ at: 150 })] }),
        booking({ id: 'c1', kind: 'class', payments: [pay({ at: 120, ref: 'Spin · Ana' })] })],
      [{ id: 'm1', name: 'Thabo', planId: 'g', payments: [pay({ at: 200, amount: 80, method: 'mtn' })] }],
      0, 500, names,
    );
    expect(rows.map((r) => r.id)).toEqual(['m1:p1', 'c1:p1', 'b1:p1']);
    expect(rows[1].what).toBe('Spin · Ana');
    expect(rows[0].what).toBe('Gold · Thabo');
    expect(rows[2].what).toBe('Court 1 · Mwila');
  });
});

describe('byMethod', () => {
  it('totals each method, largest first', () => {
    const rows = received([booking({ payments: [pay(), pay({ id: 'p2', amount: 30 })] })],
      [{ id: 'm1', name: 'T', planId: 'g', payments: [pay({ amount: 100, method: 'airtel' })] }], 0, 500, names);
    expect(byMethod(rows)).toEqual([{ method: 'airtel', amount: 100 }, { method: 'cash', amount: 80 }]);
  });
});

describe('owed', () => {
  it('lists played or due-today bookings with money still due, oldest first', () => {
    const list = owed([
      booking({ id: 'late', date: '2026-12-11', payments: [pay({ amount: 50 })] }),
      booking({ id: 'early', date: '2026-12-09' }),
      booking({ id: 'paid', payments: [pay({ amount: 200 })] }),
      booking({ id: 'voided', payments: [pay({ amount: 200, voided: true })], date: '2026-12-10', startMin: 700 }),
      booking({ id: 'future', date: '2026-12-20' }),
      booking({ id: 'cancelled', status: 'cancelled' }),
    ], '2026-12-11');
    expect(list.map((o) => o.bookingId)).toEqual(['early', 'voided', 'late']);
    expect(list[2]).toMatchObject({ paid: 50, due: 150 });
  });
});

describe('applyPayment', () => {
  it('adds to paid, writes history, bumps updatedAt and confirms a held booking once the deposit is in', () => {
    const b = booking({ status: 'awaiting_payment', depositDue: 100, holdExpiresAt: 5, history: [], updatedAt: 1 });
    applyPayment(b, pay({ amount: 100, at: 50 }));
    expect(b).toMatchObject({ paid: 100, status: 'confirmed', holdExpiresAt: null, updatedAt: 50 });
    expect(b.history.at(-1)).toMatchObject({ action: 'paid', note: 'K100 cash' });
  });
});
