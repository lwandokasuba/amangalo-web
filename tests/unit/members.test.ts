import { describe, expect, it } from 'vitest';
import {
  applyMemberPayment, extendCover, featuresOf, isActiveMember, memberPrice, memberStatus, periodsFor, planLine, searchMembers, spotsLeft, type Member,
} from '@/lib/venues/members';

const member = (over: Partial<Member> = {}): Member => ({
  id: 'm1', name: 'Thabo Banda', phone: '260977123456', uid: null, planId: 'p1', paidUntil: null, payments: [], claimTokenHash: null,
  lastCheckInAt: null, createdAt: 0, updatedAt: 0, createdBy: 'staff', ...over,
});

describe('features', () => {
  it('everything is off until switched on', () => {
    expect(featuresOf({})).toEqual({ classes: false, memberships: false, checkIn: false });
    expect(featuresOf({ features: { memberships: true } }).memberships).toBe(true);
  });
});

describe('member status', () => {
  it('reads unpaid, active, due soon and expired from the last covered day', () => {
    expect(memberStatus(member(), '2026-12-10')).toBe('unpaid');
    expect(memberStatus(member({ paidUntil: '2026-12-31' }), '2026-12-10')).toBe('active');
    expect(memberStatus(member({ paidUntil: '2026-12-12' }), '2026-12-10')).toBe('due_soon');
    expect(memberStatus(member({ paidUntil: '2026-12-10' }), '2026-12-10')).toBe('due_soon');
    expect(memberStatus(member({ paidUntil: '2026-12-09' }), '2026-12-10')).toBe('expired');
    expect(isActiveMember(member({ paidUntil: '2026-12-10' }), '2026-12-10')).toBe(true);
  });
});

describe('cover', () => {
  it('starts today when new or lapsed', () => {
    expect(extendCover(null, '2026-12-10', 'month')).toBe('2027-01-08');
    expect(extendCover('2026-11-01', '2026-12-10', 'week')).toBe('2026-12-16');
  });
  it('adds on after the current cover when paying early', () => {
    expect(extendCover('2026-12-20', '2026-12-10', 'week')).toBe('2026-12-27');
    expect(extendCover('2026-12-20', '2026-12-10', 'week', 2)).toBe('2027-01-03');
  });
  it('cash can pay several periods at once', () => {
    expect(periodsFor(900, { price: 300 })).toBe(3);
    expect(periodsFor(299, { price: 300 })).toBe(0);
    const paid = applyMemberPayment(member(), { price: 300, period: 'week' }, '2026-12-10', { id: 'x', at: 1, by: 's', byName: 'S', amount: 600, method: 'cash', ref: '' }, 5);
    expect(paid.paidUntil).toBe('2026-12-23');
    expect(paid.payments).toHaveLength(1);
    expect(paid.updatedAt).toBe(5);
  });
});

describe('perks', () => {
  it('applies the member rate, capped at 50%', () => {
    expect(memberPrice(250, { memberRatePct: 20, noDeposit: false })).toBe(200);
    expect(memberPrice(250, { memberRatePct: 90, noDeposit: false })).toBe(125);
    expect(memberPrice(250, null)).toBe(250);
  });
  it('describes a plan in one line', () => {
    expect(planLine({ perks: { memberRatePct: 20, noDeposit: true } })).toBe('20% off courts and classes, no deposit');
    expect(planLine({ perks: { memberRatePct: 0, noDeposit: false } })).toBe('Members list only');
  });
});

describe('check-in search', () => {
  const list = [member({ id: 'a', name: 'Thabo Banda' }), member({ id: 'b', name: 'Chipo Mwale', phone: '260966555444' }), member({ id: 'c', name: 'Bwalya Tembo' })];
  it('matches the start of any name word, every word', () => {
    expect(searchMembers(list, 'tha').map((m) => m.id)).toEqual(['a']);
    expect(searchMembers(list, 'b').map((m) => m.id)).toEqual(['a', 'c']);
    expect(searchMembers(list, 'chipo mw').map((m) => m.id)).toEqual(['b']);
    expect(searchMembers(list, 'anda')).toEqual([]);
  });
  it('matches phone digits', () => {
    expect(searchMembers(list, '555').map((m) => m.id)).toEqual(['b']);
  });
  it('nothing for an empty box', () => {
    expect(searchMembers(list, '  ')).toEqual([]);
  });
});

describe('classes', () => {
  it('counts spots left', () => {
    expect(spotsLeft({ spots: 2, attendees: [] })).toBe(2);
    expect(spotsLeft({ spots: 1, attendees: [{} as never, {} as never] })).toBe(0);
  });
});
