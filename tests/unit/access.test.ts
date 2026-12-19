import { describe, expect, it } from 'vitest';
import {
  atLeast, bookingForRole, can, deskSummary, grantsFromLegacy, grantVenue, higher, legacyRole, needsMigration, revokeVenue, roleAtVenue,
} from '@/lib/access';
import type { BookingStatus, PaymentEntry } from '@/lib/venues';

const pay = (by: string, amount: number, method: PaymentEntry['method'] = 'cash', voided = false): PaymentEntry =>
  ({ id: `${by}${amount}`, at: 0, by, byName: by, amount, method, ref: '', ...(voided ? { voided } : {}) });

const booking = (patch: Partial<{ kind: 'booking' | 'block'; status: BookingStatus; price: number; paid: number; payments: PaymentEntry[] }> = {}) =>
  ({ kind: 'booking' as const, status: 'confirmed' as BookingStatus, price: 300, paid: 0, payments: [] as PaymentEntry[], ...patch });

describe('roles', () => {
  it('ranks roles and answers capabilities', () => {
    expect(atLeast('manager', 'staff')).toBe(true);
    expect(atLeast('staff', 'manager')).toBe(false);
    expect(atLeast(null, 'staff')).toBe(false);
    expect(higher('staff', 'manager')).toBe('manager');
    expect(higher(null, 'staff')).toBe('staff');
    expect(can('staff', 'desk')).toBe(true);
    expect(can('staff', 'money')).toBe(false);
    expect(can('manager', 'money')).toBe(true);
    expect(can('manager', 'inviteManagers')).toBe(false);
    expect(can('owner', 'ownerOnly')).toBe(true);
  });
});

describe('member grants', () => {
  const m = (venueRoles: Record<string, 'manager' | 'staff'>, owner = false) => ({ owner, venueRoles });

  it('owners run every venue', () => {
    expect(roleAtVenue(m({}, true), 'any')).toBe('owner');
    expect(grantVenue(m({ a: 'staff' }), 'owner', 'b')).toEqual(m({ a: 'staff' }, true));
  });

  it('keeps a separate role at each venue', () => {
    const g = m({ a: 'staff', b: 'manager' });
    expect(roleAtVenue(g, 'a')).toBe('staff');
    expect(roleAtVenue(g, 'b')).toBe('manager');
    expect(roleAtVenue(g, 'c')).toBeNull();
    expect(roleAtVenue(null, 'a')).toBeNull();
  });

  it('a new venue never changes the role at another venue', () => {
    expect(grantVenue(null, 'staff', 'a')).toEqual(m({ a: 'staff' }));
    expect(grantVenue(m({ a: 'staff' }), 'manager', 'b')).toEqual(m({ a: 'staff', b: 'manager' }));
    expect(grantVenue(m({ a: 'manager' }), 'staff', 'b')).toEqual(m({ a: 'manager', b: 'staff' }));
  });

  it('never lowers a role at the same venue', () => {
    expect(grantVenue(m({ a: 'manager' }), 'staff', 'a')).toEqual(m({ a: 'manager' }));
    expect(grantVenue(m({ a: 'staff' }), 'manager', 'a')).toEqual(m({ a: 'manager' }));
  });

  it('removes one venue, and the member when none are left', () => {
    expect(revokeVenue(m({ a: 'staff', b: 'manager' }), 'a')).toEqual(m({ b: 'manager' }));
    expect(revokeVenue(m({ a: 'staff' }), 'a')).toBeNull();
    expect(revokeVenue(m({}, true), 'a')).toEqual(m({}, true));
  });
});

describe('legacy venue roles', () => {
  const v = { id: 'v1', ownerId: 'o', managerIds: ['m', 'x'], staffIds: ['s', 'x'] };
  it('reads the old lists', () => {
    expect(legacyRole(v, 'o')).toBe('owner');
    expect(legacyRole(v, 'm')).toBe('manager');
    expect(legacyRole(v, 's')).toBe('staff');
    expect(legacyRole(v, 'nobody')).toBeNull();
    expect(legacyRole(v, null)).toBeNull();
  });
  it('turns them into one grant per person, highest role wins', () => {
    expect(grantsFromLegacy(v)).toEqual(expect.arrayContaining([
      { uid: 'o', role: 'owner', venueId: 'v1' },
      { uid: 'm', role: 'manager', venueId: 'v1' },
      { uid: 's', role: 'staff', venueId: 'v1' },
      { uid: 'x', role: 'manager', venueId: 'v1' },
    ]));
    expect(grantsFromLegacy(v)).toHaveLength(4);
  });
});

describe('desk money by role', () => {
  const b = booking({ paid: 250, payments: [pay('grace', 100), pay('mutale', 150, 'mtn')] });

  it('front desk sees only the payments they took', () => {
    expect(bookingForRole(b, 'staff', 'grace').payments.map((p) => p.by)).toEqual(['grace']);
    expect(bookingForRole(b, 'staff', 'grace').price).toBe(300);
    expect(bookingForRole(b, 'manager', 'mutale')).toBe(b);
  });

  it('gives managers totals and front desk their own cash', () => {
    const list = [
      b,
      booking({ status: 'pending', price: 400 }),
      booking({ kind: 'block', price: 0 }),
      booking({ status: 'completed', price: 200, paid: 200, payments: [pay('grace', 200), pay('grace', 50, 'cash', true)] }),
    ];
    expect(deskSummary(list, 'owner', 'o')).toEqual({ kind: 'money', expected: 500, collected: 450 });
    expect(deskSummary(list, 'staff', 'grace')).toEqual({ kind: 'cash', cashTaken: 300 });
  });
  it('counts a class by what each person on it pays', () => {
    const spin = { kind: 'class' as const, status: 'confirmed' as BookingStatus, price: 0, paid: 50, payments: [pay('grace', 50)], class: { attendees: [{ price: 50 }, { price: 40 }] as never } };
    expect(deskSummary([spin], 'manager', 'm')).toEqual({ kind: 'money', expected: 90, collected: 50 });
  });
});

describe('org migration', () => {
  it('runs until a venue has an organisation, no public role lists and no keys of its own', () => {
    expect(needsMigration({})).toBe(true);
    expect(needsMigration({ orgId: 'o' })).toBe(false);
    expect(needsMigration({ orgId: 'o', managerIds: [] })).toBe(true);
    expect(needsMigration({ orgId: 'o', staffIds: ['s'] })).toBe(true);
    expect(needsMigration({ orgId: 'o', paymentsConnected: true })).toBe(true);
    expect(needsMigration({ orgId: 'o', paymentsConnected: true, paymentAccountId: 'a' })).toBe(false);
  });
});
