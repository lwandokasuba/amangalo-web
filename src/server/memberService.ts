import 'server-only';
import type { z } from 'zod';
import { can } from '@/lib/access';
import type {
  addMemberSchema, attendeeActionSchema, checkInSchema, createClassSchema, memberCashSchema, memberMomoSchema, takeSpotSchema, updateMemberSchema,
} from '@/lib/schemas';
import {
  addDays, applyMemberPayment, applyPayment, featuresOf, isActiveMember, memberPrice, memberStatus, normalizePhone, spotsLeft, todayIn,
  type Attendee, type Booking, type Member, type MemberView, type Venue,
} from '@/lib/venues';
import type { Caller } from './auth';
import { adminDb } from './firebaseAdmin';
import { badRequest, conflict, forbidden, notFound } from './http';
import { randomSuffix, secretToken, sha256 } from './ids';
import { activePerks, memberByUid, planOf } from './memberRepo';
import { rateLimit } from './shared';
import { actorName, createBooking, loadVenue, requireCap, startCollection } from './venueService';
import { bookingsRef, checkinsRef, membersRef, touchVenue, venueRef } from './venueRepo';

const HOUR = 3600_000;

function requireFeature(v: Venue, f: 'memberships' | 'checkIn' | 'classes') {
  if (!featuresOf(v)[f]) throw badRequest('Switch this on in the venue settings first.');
}

async function loadMember(venueId: string, id: string): Promise<Member> {
  const snap = await membersRef(venueId).doc(id).get();
  if (!snap.exists) throw notFound('Member not found.');
  return { ...(snap.data() as Member), id };
}

/** Front desk sees who's in and paid up; money (payment history) is for managers and owners. */
function memberView(m: Member, today: string, money: boolean): MemberView {
  const { claimTokenHash: _h, payments, ...rest } = m;
  return { ...rest, status: memberStatus(m, today), claimed: !!m.uid, payments: money ? payments : [] };
}

/* ------------------------------------------------------------------ */
/* Members                                                             */
/* ------------------------------------------------------------------ */

export async function listMembers(caller: Caller, venueId: string) {
  const v = await loadVenue(venueId);
  const role = await requireCap(v, caller, 'desk');
  const snap = await membersRef(venueId).orderBy('name').limit(2000).get();
  const today = todayIn(v.timezone);
  const money = can(role, 'money');
  return {
    role,
    today,
    plans: v.plans ?? [],
    members: snap.docs.map((d) => memberView({ ...(d.data() as Member), id: d.id }, today, money)),
  };
}

/** Signs someone up (front desk can). Returns the claim link for phone-only members to attach their account. */
export async function addMember(caller: Caller, venueId: string, input: z.output<typeof addMemberSchema>) {
  const v = await loadVenue(venueId);
  await requireCap(v, caller, 'desk');
  requireFeature(v, 'memberships');
  if (!planOf(v, input.planId)?.active) throw badRequest('Pick a plan that is on sale.');
  const secret = secretToken();
  const now = Date.now();
  const member: Omit<Member, 'id'> = {
    name: input.name, phone: input.phone ? normalizePhone(input.phone) : null, uid: null, planId: input.planId, paidUntil: null,
    payments: [], claimTokenHash: sha256(secret), lastCheckInAt: null, createdAt: now, updatedAt: now, createdBy: caller.uid,
  };
  const ref = membersRef(venueId).doc(input.requestId);
  try {
    await ref.create(member);
  } catch (err) {
    // ALREADY_EXISTS: the same add was sent twice (a retry after a dropped connection).
    if ((err as { code?: number }).code === 6) throw conflict('That member was already added.');
    throw err;
  }
  return { id: ref.id, claimPath: `/m/${venueId}.${ref.id}.${secret}` };
}

export async function updateMember(caller: Caller, venueId: string, id: string, input: z.output<typeof updateMemberSchema>) {
  const v = await loadVenue(venueId);
  await requireCap(v, caller, 'desk');
  if (input.planId && !planOf(v, input.planId)) throw badRequest('That plan no longer exists.');
  await loadMember(venueId, id);
  await membersRef(venueId).doc(id).update({
    ...input, ...(input.phone !== undefined ? { phone: input.phone ? normalizePhone(input.phone) : null } : {}), updatedAt: Date.now(),
  });
}

export async function removeMember(caller: Caller, venueId: string, id: string) {
  const v = await loadVenue(venueId);
  await requireCap(v, caller, 'settings');
  await membersRef(venueId).doc(id).delete();
}

/** A fresh claim link (the old one stops working). */
export async function memberClaimLink(caller: Caller, venueId: string, id: string) {
  const v = await loadVenue(venueId);
  await requireCap(v, caller, 'desk');
  const m = await loadMember(venueId, id);
  if (m.uid) throw badRequest('This member already has the plan on their phone.');
  const secret = secretToken();
  await membersRef(venueId).doc(id).update({ claimTokenHash: sha256(secret), updatedAt: Date.now() });
  return { claimPath: `/m/${venueId}.${id}.${secret}` };
}

function parseClaim(token: string) {
  const [venueId, memberId, secret] = token.split('.');
  if (!venueId || !memberId || !secret) throw notFound('This link is not valid.');
  return { venueId, memberId, secret };
}

export async function getMemberClaim(token: string) {
  const { venueId, memberId, secret } = parseClaim(token);
  const [v, m] = await Promise.all([loadVenue(venueId), loadMember(venueId, memberId)]);
  if (!m.claimTokenHash || m.claimTokenHash !== sha256(secret)) throw notFound('This link has been used or replaced. Ask the venue for a new one.');
  const plan = planOf(v, m.planId);
  return { venue: { name: v.name, slug: v.slug }, member: { name: m.name }, plan: plan ? { name: plan.name, perks: plan.perks } : null };
}

/** Attaches a phone-only member to the caller's account (a guest account is fine). One use. */
export async function claimMember(caller: Caller, token: string) {
  const { venueId, memberId, secret } = parseClaim(token);
  await rateLimit(`claim-member:${caller.uid}`, 10, HOUR);
  const ref = membersRef(venueId).doc(memberId);
  await adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const m = snap.data() as Member | undefined;
    if (!m || !m.claimTokenHash || m.claimTokenHash !== sha256(secret)) throw notFound('This link has been used or replaced. Ask the venue for a new one.');
    const other = await tx.get(membersRef(venueId).where('uid', '==', caller.uid).limit(1));
    if (!other.empty && other.docs[0].id !== memberId) throw conflict('You already have a membership here.');
    tx.update(ref, { uid: caller.uid, claimTokenHash: null, updatedAt: Date.now() });
  });
  const v = await loadVenue(venueId);
  return { slug: v.slug };
}

/** Cash (or a transfer) taken at the desk. Never auto-renews: each payment extends cover by the whole periods it pays for. */
export async function recordMemberPayment(caller: Caller, venueId: string, id: string, input: z.output<typeof memberCashSchema>) {
  const v = await loadVenue(venueId);
  await requireCap(v, caller, 'desk');
  const ref = membersRef(venueId).doc(id);
  return adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw notFound('Member not found.');
    const m = { ...(snap.data() as Member), id };
    if (m.payments.some((p) => p.id === input.requestId)) return { paidUntil: m.paidUntil };
    const plan = planOf(v, m.planId);
    if (!plan) throw badRequest('This member’s plan no longer exists. Pick another plan first.');
    if (input.amount < plan.price) throw badRequest(`That’s less than one ${plan.period} (K${plan.price}).`);
    const next = applyMemberPayment(m, plan, todayIn(v.timezone), {
      id: input.requestId, at: Date.now(), by: caller.uid, byName: actorName(caller, v), amount: input.amount, method: input.method, ref: input.ref,
    }, Date.now());
    tx.update(ref, { payments: next.payments, paidUntil: next.paidUntil, updatedAt: next.updatedAt });
    return { paidUntil: next.paidUntil };
  });
}

/**
 * Sends a MoMo prompt for one period of the member's plan: from the desk ("Send
 * MoMo request") or by the member on their own phone. The payer enters their PIN.
 */
export async function requestMemberMomo(caller: Caller, venueId: string, id: string, input: z.output<typeof memberMomoSchema>, origin: string) {
  const v = await loadVenue(venueId);
  const m = await loadMember(venueId, id);
  const self = m.uid === caller.uid;
  if (!self) await requireCap(v, caller, 'desk');
  if (!v.paymentsConnected) throw badRequest('This venue takes cash only for now.');
  const plan = planOf(v, m.planId);
  if (!plan) throw badRequest('This plan no longer exists.');
  const phone = normalizePhone(input.phone ?? m.phone);
  if (!phone) throw badRequest('Add the member’s phone number first.');
  await rateLimit(`member-momo:${venueId}:${id}`, 6, HOUR);
  const paymentId = await startCollection(v, {
    target: { memberId: id }, amount: plan.price, phone, network: input.network, description: `${v.name} ${plan.name}`, origin, requestedBy: caller.uid,
  });
  return { paymentId, amount: plan.price };
}

const FAILED_PRECONDITION = 9;

/**
 * Member records attached to an account, across venues. The query needs the collection-group index on
 * members.uid, which is deployed apart from the app: until it is built, this finds nothing instead of
 * failing, so the menus and Playing home keep working.
 */
export async function memberDocsOf(uid: string, limit: number) {
  try {
    return (await adminDb.collectionGroup('members').where('uid', '==', uid).limit(limit).get()).docs;
  } catch (err) {
    if ((err as { code?: unknown }).code !== FAILED_PRECONDITION) throw err;
    console.error('members.uid index is missing: deploy firestore.indexes.json', err);
    return [];
  }
}

/** Memberships attached to the caller's account, for Playing home. */
export async function myMemberships(caller: Caller) {
  const docs = await memberDocsOf(caller.uid, 10);
  const venueIds = docs.map((d) => d.ref.parent.parent!.id);
  if (!venueIds.length) return [];
  const venues = await adminDb.getAll(...venueIds.map((id) => venueRef(id)));
  return docs.flatMap((d, i) => {
    const v = venues[i].exists ? ({ ...(venues[i].data() as Venue), id: venues[i].id }) : null;
    if (!v) return [];
    const m = { ...(d.data() as Member), id: d.id };
    const plan = planOf(v, m.planId);
    const today = todayIn(v.timezone);
    return [{
      venueId: v.id, venueName: v.name, venueSlug: v.slug, memberId: m.id, name: m.name, paidUntil: m.paidUntil, status: memberStatus(m, today),
      plan: plan ? { name: plan.name, price: plan.price, period: plan.period, perks: plan.perks } : null, canPayOnline: v.paymentsConnected,
    }];
  });
}

/* ------------------------------------------------------------------ */
/* Check-in                                                            */
/* ------------------------------------------------------------------ */

/**
 * Checks a member in by name. Idempotent on requestId, so a check-in queued
 * offline and replayed later counts once (at the time it happened).
 */
export async function checkIn(caller: Caller, venueId: string, input: z.output<typeof checkInSchema>) {
  const v = await loadVenue(venueId);
  await requireCap(v, caller, 'desk');
  requireFeature(v, 'checkIn');
  const at = Math.min(Date.now(), input.at ?? Date.now());
  const ref = checkinsRef(venueId).doc(input.requestId);
  return adminDb.runTransaction(async (tx) => {
    const [existing, mSnap] = await Promise.all([tx.get(ref), tx.get(membersRef(venueId).doc(input.memberId))]);
    if (!mSnap.exists) throw notFound('Member not found.');
    const m = { ...(mSnap.data() as Member), id: mSnap.id };
    const status = memberStatus(m, todayIn(v.timezone, at));
    if (existing.exists) return { status, duplicate: true };
    tx.create(ref, { memberId: m.id, name: m.name, at, by: caller.uid, byName: actorName(caller, v), status, date: todayIn(v.timezone, at) });
    tx.update(mSnap.ref, { lastCheckInAt: Math.max(m.lastCheckInAt ?? 0, at) });
    return { status, duplicate: false };
  });
}

export async function todaysCheckIns(caller: Caller, venueId: string) {
  const v = await loadVenue(venueId);
  await requireCap(v, caller, 'desk');
  const snap = await checkinsRef(venueId).where('date', '==', todayIn(v.timezone)).limit(500).get();
  return snap.docs.map((d) => d.data() as { memberId: string; name: string; at: number; status: string }).sort((a, b) => b.at - a.at);
}

/* ------------------------------------------------------------------ */
/* Classes                                                             */
/* ------------------------------------------------------------------ */

/** A class holds a court (a studio is just a court) and repeats weekly for `weeks`. */
export async function createClass(caller: Caller, venueId: string, input: z.output<typeof createClassSchema>) {
  const v = await loadVenue(venueId);
  await requireCap(v, caller, 'settings');
  requireFeature(v, 'classes');
  const made: string[] = [];
  const skipped: { date: string; reason: string }[] = [];
  for (let w = 0; w < input.weeks; w += 1) {
    const date = addDays(input.date, 7 * w);
    try {
      await createBooking(caller, venueId, {
        requestId: `${input.requestId}${w ? `-${w}` : ''}`.slice(0, 40), courtId: input.courtId, date, startMin: input.startMin, endMin: input.endMin,
        customerName: input.name, customerPhone: null, source: 'walk_in', note: '',
      }, { kind: 'class', classInfo: { name: input.name, spots: input.spots, price: input.price }, quiet: true });
      made.push(date);
    } catch (err) {
      skipped.push({ date, reason: err instanceof Error ? err.message : 'Could not add' });
    }
  }
  if (made.length) await touchVenue(venueId, made);
  return { made, skipped };
}

/** Classes in the next week, with spots left (public). */
export async function upcomingClasses(venueId: string) {
  const v = await loadVenue(venueId);
  if (!featuresOf(v).classes) return [];
  const today = todayIn(v.timezone);
  const snap = await bookingsRef(venueId).where('date', '>=', today).where('date', '<=', addDays(today, 7)).limit(300).get();
  return snap.docs
    .map((d) => ({ ...(d.data() as Booking), id: d.id }))
    .filter((b) => b.kind === 'class' && b.class && b.status === 'confirmed' && b.endAt > Date.now())
    .sort((a, b) => a.startAt - b.startAt)
    .map((b) => ({
      id: b.id, date: b.date, startMin: b.startMin, endMin: b.endMin, courtId: b.courtId, name: b.class!.name, price: b.class!.price,
      spots: b.class!.spots, left: spotsLeft(b.class!),
    }));
}

/** Takes a spot in a class (anyone with a phone; members pay their rate). */
export async function takeSpot(caller: Caller, venueId: string, bookingId: string, input: z.output<typeof takeSpotSchema>) {
  const v = await loadVenue(venueId);
  requireFeature(v, 'classes');
  await rateLimit(`spot:${caller.uid}`, 10, HOUR);
  const member = await memberByUid(venueId, caller.uid);
  const ref = bookingsRef(venueId).doc(bookingId);
  return adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const b = snap.data() as Booking | undefined;
    if (!b || b.kind !== 'class' || !b.class || b.status !== 'confirmed') throw notFound('Class not found.');
    if (b.endAt <= Date.now()) throw badRequest('This class has finished.');
    if (b.class.attendees.some((a) => a.uid === caller.uid)) return { price: b.class.attendees.find((a) => a.uid === caller.uid)!.price, already: true };
    if (!spotsLeft(b.class)) throw conflict('This class is full.');
    const perks = activePerks(v, member, b.date);
    const attendee: Attendee = {
      id: randomSuffix(8), name: input.name, phone: normalizePhone(input.phone), uid: caller.uid, memberId: member && isActiveMember(member, b.date) ? member.id : null,
      price: memberPrice(b.class.price, perks), paid: false, checkedInAt: null, at: Date.now(),
    };
    tx.update(ref, { 'class.attendees': [...b.class.attendees, attendee], updatedAt: Date.now() });
    return { price: attendee.price, already: false };
  });
}

/** Desk actions on one person in a class: check in, mark paid, remove. */
export async function attendeeAction(caller: Caller, venueId: string, bookingId: string, attendeeId: string, input: z.output<typeof attendeeActionSchema>) {
  const v = await loadVenue(venueId);
  const role = await requireCap(v, caller, 'desk');
  const ref = bookingsRef(venueId).doc(bookingId);
  await adminDb.runTransaction(async (tx) => {
    const b = (await tx.get(ref)).data() as Booking | undefined;
    if (!b?.class) throw notFound('Class not found.');
    const a = b.class.attendees.find((x) => x.id === attendeeId);
    if (!a) throw notFound('Not on this class.');
    if (input.action === 'remove' && a.paid && !can(role, 'money')) throw forbidden('A manager needs to remove someone who has paid.');
    const now = Date.now();
    const attendees = input.action === 'remove'
      ? b.class.attendees.filter((x) => x.id !== attendeeId)
      : b.class.attendees.map((x) => (x.id !== attendeeId ? x : input.action === 'check_in' ? { ...x, checkedInAt: x.checkedInAt ?? now } : { ...x, paid: true }));
    // The desk marks a spot paid when it takes the money in person, so it counts as cash in the desk and Money totals.
    if (input.action === 'paid' && !a.paid && a.price > 0) {
      applyPayment(b, { id: randomSuffix(8), at: now, by: caller.uid, byName: actorName(caller, v), amount: a.price, method: 'cash', ref: `${b.class.name} · ${a.name}` });
    }
    tx.update(ref, { 'class.attendees': attendees, payments: b.payments, paid: b.paid, history: b.history ?? [], updatedAt: now });
  });
  await touchVenue(venueId);
}
