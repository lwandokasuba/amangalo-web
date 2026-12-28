import { addDays } from './time';
import type { PaymentEntry } from './types';

/**
 * Memberships, check-in and classes: features any venue can switch on (a gym,
 * or a futsal venue selling a monthly plan). Pure so the server, the desk and
 * the tests share one set of rules.
 */
export interface VenueFeatures {
  classes: boolean;
  memberships: boolean;
  checkIn: boolean;
}

export const NO_FEATURES: VenueFeatures = { classes: false, memberships: false, checkIn: false };
export const featuresOf = (v: { features?: Partial<VenueFeatures> | null }): VenueFeatures => ({ ...NO_FEATURES, ...(v.features ?? {}) });

export type PlanPeriod = 'week' | 'month' | 'year';
export const PERIOD_LABEL: Record<PlanPeriod, string> = { week: 'a week', month: 'a month', year: 'a year' };
export const PERIOD_DAYS: Record<PlanPeriod, number> = { week: 7, month: 30, year: 365 };

/** Two perks only, so a plan reads in one line: a member rate on courts and classes, and no deposit. */
export interface PlanPerks {
  /** Percent off court and class prices, 0 to 50. */
  memberRatePct: number;
  noDeposit: boolean;
}

export interface Plan {
  id: string;
  name: string;
  price: number;
  period: PlanPeriod;
  perks: PlanPerks;
  active: boolean;
}

/** A member. Phone-only members (no account) get a claim link to attach the plan to their phone's account. */
export interface Member {
  id: string;
  name: string;
  phone: string | null;
  uid: string | null;
  planId: string;
  /** Last day (venue-local, inclusive) the plan covers; null until the first payment. */
  paidUntil: string | null;
  payments: PaymentEntry[];
  claimTokenHash: string | null;
  lastCheckInAt: number | null;
  createdAt: number;
  updatedAt: number;
  createdBy: string;
}

export type MemberStatus = 'active' | 'due_soon' | 'expired' | 'unpaid';

/** A member as staff see them: no claim secret; payments only for people who see money. */
export type MemberView = Omit<Member, 'claimTokenHash'> & { status: MemberStatus; claimed: boolean };

export const MEMBER_STATUS_TEXT: Record<MemberStatus, { label: string; tone: 'success' | 'warning' | 'live' | 'neutral' }> = {
  active: { label: 'Active', tone: 'success' },
  due_soon: { label: 'Due soon', tone: 'warning' },
  expired: { label: 'Expired', tone: 'live' },
  unpaid: { label: 'Not paid yet', tone: 'neutral' },
};

/** Due soon = the last 3 days of cover. */
export function memberStatus(m: Pick<Member, 'paidUntil'>, today: string): MemberStatus {
  if (!m.paidUntil) return 'unpaid';
  if (m.paidUntil < today) return 'expired';
  return m.paidUntil < addDays(today, 3) ? 'due_soon' : 'active';
}

export const isActiveMember = (m: Pick<Member, 'paidUntil'>, today: string) => !!m.paidUntil && m.paidUntil >= today;

/**
 * The new last day after paying for `periods` of a plan. Paying early adds on to
 * the current cover; paying after it lapsed starts from today. Never renews on
 * its own: MoMo needs the payer's PIN each time.
 */
export function extendCover(paidUntil: string | null, today: string, period: PlanPeriod, periods = 1): string {
  const from = paidUntil && paidUntil >= today ? addDays(paidUntil, 1) : today;
  return addDays(from, PERIOD_DAYS[period] * periods - 1);
}

/** How many whole periods an amount pays for (cash can cover several at once). */
export const periodsFor = (amount: number, plan: Pick<Plan, 'price'>) => (plan.price > 0 ? Math.floor(amount / plan.price) : 0);

/** A court or class price after the member rate. */
export function memberPrice(price: number, perks: PlanPerks | null): number {
  if (!perks || perks.memberRatePct <= 0) return price;
  return Math.round(price * (1 - Math.min(50, perks.memberRatePct) / 100));
}

export function planLine(p: Pick<Plan, 'perks'>): string {
  const bits = [p.perks.memberRatePct > 0 ? `${p.perks.memberRatePct}% off courts and classes` : null, p.perks.noDeposit ? 'no deposit' : null].filter(Boolean);
  return bits.length ? bits.join(', ') : 'Members list only';
}

/** Name or phone search for the check-in box: every word must match the start of a name word, or digits match the phone. */
export function searchMembers<T extends Pick<Member, 'name' | 'phone'>>(members: T[], q: string, limit = 8): T[] {
  const query = q.trim().toLowerCase();
  if (!query) return [];
  const digits = query.replace(/\D/g, '');
  const words = query.split(/\s+/);
  return members.filter((m) => {
    if (digits.length >= 3 && m.phone?.replace(/\D/g, '').includes(digits)) return true;
    const names = m.name.toLowerCase().split(/\s+/);
    return words.every((w) => names.some((n) => n.startsWith(w)));
  }).slice(0, limit);
}

/** A class spot. Members pay the member rate; anyone else the class price. */
export interface Attendee {
  id: string;
  name: string;
  phone: string | null;
  uid: string | null;
  memberId: string | null;
  price: number;
  paid: boolean;
  checkedInAt: number | null;
  at: number;
}

export interface ClassInfo {
  name: string;
  spots: number;
  price: number;
  attendees: Attendee[];
}

export const spotsLeft = (c: Pick<ClassInfo, 'spots' | 'attendees'>) => Math.max(0, c.spots - c.attendees.length);

/**
 * Records a payment on a member and extends their cover by the whole periods it
 * pays for. Returns the updated member; the caller writes it.
 */
export function applyMemberPayment(m: Member, plan: Pick<Plan, 'price' | 'period'> | null, today: string, p: PaymentEntry, now: number): Member {
  return {
    ...m,
    payments: [...m.payments, p].slice(-60),
    // No plan (removed while the payment was pending): the money is recorded, the cover doesn't move.
    paidUntil: plan ? extendCover(m.paidUntil, today, plan.period, Math.max(1, periodsFor(p.amount, plan))) : m.paidUntil,
    updatedAt: now,
  };
}
