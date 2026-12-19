import 'server-only';
import { randomUUID } from 'node:crypto';
import { FieldValue, type QueryDocumentSnapshot, type Transaction } from 'firebase-admin/firestore';
import type { z } from 'zod';
import {
  atLeast, bookingForRole, can, deskSummary, minRoleFor, ROLE_LABEL, roleAtVenue, type Capability, type Role, type TeamRole,
} from '@/lib/access';
import type { Competition, Match } from '@/lib/models';
import type {
  autoScheduleSchema, blockSchema, collectSchema, connectPaymentsSchema, createBookingSchema, createVenueSchema,
  moveBookingSchema, recordPaymentSchema, seriesActionSchema, seriesSchema, updateVenueSchema,
} from '@/lib/schemas';
import {
  ACTIVE_STATUSES, addDays, applyMemberPayment, depositFor, memberPrice, expandWeekly, findConflict, localToUtc, normalizePhone, placeFixtures, priceBooking,
  removeRef, sameWeekOn, scheduleDates, SlotError, todayIn, upsert, validateSlot, VENUE_LIMITS, weekday,
  type Booking, type BookingStatus, type DayDoc, type FixtureInput, type Interval, type PaymentEntry, type Series,
  type Member, type SwapOffer, type TeamSlot, type Venue,
} from '@/lib/venues';
import type { Caller } from './auth';
import { adminDb } from './firebaseAdmin';
import { badRequest, conflict, forbidden, HttpError, notFound } from './http';
import { joinCode, randomSuffix, searchKeywords, secretToken, sha256, slugify } from './ids';
import { PaymentError, providerFor, type Network } from './payments';
import { decryptCreds, encryptCreds } from './payments/secrets';
import { compRef, matchesRef, participantsRef } from './repo';
import { activePerks, memberByUid, planOf } from './memberRepo';
import { paymentAccountsRef } from './orgRepo';
import { createOrg, forgetVenue, migrateVenuesToOrgs, myGrants, ownedOrgId, prepareGrant, prepareRevoke, venueRole, venueTeam } from './orgService';
import { rateLimit, touchCompetition } from './shared';
import {
  bookingsRef, dayRef, membersRef, paymentsRef, seriesRef, touchVenue, VENUE_COLLECTIONS, venueRef,
} from './venueRepo';

const MIN = 60 * 1000;
const HOUR = 60 * MIN;

/* ------------------------------------------------------------------ */
/* Roles                                                               */
/* ------------------------------------------------------------------ */

function assertCan(role: Role | null, cap: Capability): Role {
  if (!can(role, cap)) {
    const min = minRoleFor(cap);
    throw forbidden(min === 'staff' ? 'Only venue staff can do that.' : `Only a venue ${ROLE_LABEL[min].toLowerCase()} can do that.`);
  }
  return role!;
}

/** The caller's role at the venue, if it has the capability (see src/lib/access/roles.ts). */
export async function requireCap(v: Venue, caller: Caller, cap: Capability): Promise<Role> {
  return assertCan(await venueRole(v, caller.uid), cap);
}

export async function loadVenue(id: string, tx?: Transaction): Promise<Venue> {
  const snap = tx ? await tx.get(venueRef(id)) : await venueRef(id).get();
  if (!snap.exists) throw notFound('Venue not found.');
  return { ...(snap.data() as Venue), id };
}

export function actorName(caller: Caller | null, v: Venue) {
  if (!caller) return 'Amangalo';
  if (caller.uid === v.ownerId) return v.ownerName || caller.name;
  return caller.isAnonymous ? 'Staff' : caller.name;
}

export function entry(caller: Caller | null, v: Venue, action: string, note?: string) {
  return { at: Date.now(), by: caller?.uid ?? null, byName: actorName(caller, v), action, ...(note ? { note } : {}) };
}

function withHistory(b: Booking, e: Booking['history'][number]): Booking['history'] {
  return [...(b.history ?? []), e].slice(-VENUE_LIMITS.historyMax);
}

function asSlotError<T>(fn: () => T): T {
  try {
    return fn();
  } catch (err) {
    if (err instanceof SlotError) throw badRequest(err.message);
    throw err;
  }
}

function bookingDoc(b: Booking): Omit<Booking, 'id'> {
  const { id: _id, ...rest } = b;
  return rest;
}

/* ------------------------------------------------------------------ */
/* Venues                                                              */
/* ------------------------------------------------------------------ */

const defaultHours = (open = 360, close = 1320) => Array.from({ length: 7 }, () => ({ open, close }));

export async function createVenue(caller: Caller, input: z.output<typeof createVenueSchema>) {
  await rateLimit(`venue:${caller.uid}`, 5, 24 * HOUR);
  const id = adminDb.collection(VENUE_COLLECTIONS.venues).doc().id;
  const now = Date.now();
  const courts = Array.from({ length: input.courtCount }, (_, i) => ({
    id: `c${i + 1}`, name: `Court ${i + 1}`, sport: input.courtSport, surface: '', lit: true, baseRate: input.rate, active: true, order: i,
  }));
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const slug = `${slugify(input.name)}-${randomSuffix()}`;
    const code = joinCode();
    try {
      await adminDb.runTransaction(async (tx) => {
        const [s, c] = await Promise.all([
          tx.get(adminDb.collection(VENUE_COLLECTIONS.venueSlugs).doc(slug)),
          tx.get(adminDb.collection(VENUE_COLLECTIONS.venueCodes).doc(code)),
        ]);
        if (s.exists || c.exists) throw conflict('retry');
        // A second venue joins the organisation its owner already has.
        const owned = await ownedOrgId(tx, caller.uid);
        const ownerName = caller.isAnonymous ? 'Venue owner' : caller.name;
        const orgId = owned ?? createOrg(tx, { uid: caller.uid, name: ownerName }, input.name, true, now);
        const venue: Omit<Venue, 'id'> & { keywords: string[] } = {
          slug, code, name: input.name, area: input.area, city: input.city, address: '', description: '',
          sports: input.sports, phone: input.phone, whatsapp: input.phone, timezone: 'Africa/Lusaka', slotMinutes: 60,
          hours: input.hours ?? defaultHours(), closures: [], courts, priceRules: [],
          bookingMode: 'request', holdMinutes: 60, advanceDays: 30, cancelCutoffHours: 6, deposit: null, payTo: input.phone,
          paymentsConnected: false, paymentProvider: null,
          orgId, ownerId: caller.uid, ownerName, ownerIsAnonymous: caller.isAnonymous,
          visibility: 'public', status: 'active', createdAt: now, updatedAt: now,
          keywords: searchKeywords(`${input.name} ${input.area} ${input.city}`),
        };
        tx.create(adminDb.collection(VENUE_COLLECTIONS.venueSlugs).doc(slug), { venueId: id });
        tx.create(adminDb.collection(VENUE_COLLECTIONS.venueCodes).doc(code), { venueId: id, slug });
        tx.create(venueRef(id), venue);
      });
      await touchVenue(id);
      return { id, slug, code };
    } catch (err) {
      if (err instanceof HttpError && err.message === 'retry') continue;
      throw err;
    }
  }
  throw conflict('Could not reserve a link for this venue. Please try again.');
}

export async function updateVenue(caller: Caller, id: string, patch: z.output<typeof updateVenueSchema>) {
  const v = await loadVenue(id);
  const role = await requireCap(v, caller, 'settings');
  const update: Record<string, unknown> = { ...patch, updatedAt: Date.now() };
  if (patch.courts) {
    const ids = new Set<string>();
    update.courts = patch.courts.map((c, i) => {
      let cid = c.id && /^[a-z0-9]{1,20}$/.test(c.id) ? c.id : `c${randomSuffix(5)}`;
      while (ids.has(cid)) cid = `c${randomSuffix(5)}`;
      ids.add(cid);
      return { ...c, id: cid, order: i };
    });
  }
  if (patch.priceRules) update.priceRules = patch.priceRules.map((r) => ({ ...r, id: r.id ?? `p${randomSuffix(5)}` }));
  if (patch.plans) update.plans = patch.plans.map((p) => ({ ...p, id: p.id ?? `m${randomSuffix(5)}` }));
  if (patch.name || patch.area || patch.city) {
    update.keywords = searchKeywords(`${patch.name ?? v.name} ${patch.area ?? v.area} ${patch.city ?? v.city}`);
  }
  if (patch.visibility === 'public' && v.ownerIsAnonymous) {
    throw badRequest('Add an email or Google account before listing your venue publicly.');
  }
  if ((patch.deposit !== undefined || patch.payTo !== undefined) && role !== 'owner' && role !== 'manager') throw forbidden();
  await venueRef(id).update(update);
  await touchVenue(id);
}

export async function deleteVenue(caller: Caller, id: string) {
  const v = await loadVenue(id);
  await requireCap(v, caller, 'ownerOnly');
  await adminDb.recursiveDelete(venueRef(id));
  await Promise.all([
    adminDb.collection(VENUE_COLLECTIONS.venueSlugs).doc(v.slug).delete(),
    adminDb.collection(VENUE_COLLECTIONS.venueCodes).doc(v.code).delete(),
    adminDb.collection(VENUE_COLLECTIONS.venueSecrets).doc(id).delete(),
    ...(v.photos ?? []).flatMap((p) => (['lg', 'md', 'th'] as const).map((k) => photoDoc(id, p.id, k).delete())),
  ]);
  if (v.orgId) await forgetVenue(v.orgId, id);
  await touchVenue(id);
}

/* ------------------------------------------------------------------ */
/* Bookings                                                            */
/* ------------------------------------------------------------------ */

function holdUntil(v: Venue, startAt: number, now: number, extend = 0) {
  const latest = startAt - 2 * HOUR;
  const wanted = now + (extend || v.holdMinutes * MIN);
  return Math.min(startAt, Math.max(now + 15 * MIN, Math.min(wanted, latest)));
}

function intervalFor(b: Booking): Interval {
  const hold = b.status === 'pending' || b.status === 'awaiting_payment';
  return {
    s: b.startMin,
    e: b.endMin,
    k: b.kind === 'block' ? 'block' : hold ? 'hold' : 'booking',
    ref: b.id,
    ...(hold && b.holdExpiresAt ? { until: b.holdExpiresAt } : {}),
    label: b.kind === 'block' ? b.customerName : b.kind === 'class' ? b.class?.name : undefined,
  };
}

function writeDay(tx: Transaction, venueId: string, day: DayDoc) {
  tx.set(dayRef(venueId, day.date), { ...day, updatedAt: Date.now() });
}

async function readDay(tx: Transaction, venueId: string, date: string): Promise<DayDoc> {
  const snap = await tx.get(dayRef(venueId, date));
  return snap.exists ? (snap.data() as DayDoc) : { date, busy: {}, updatedAt: 0 };
}

export function manageToken(venueId: string, bookingId: string, secret: string) {
  return `${venueId}.${bookingId}.${secret}`;
}

interface CreateOpts {
  source?: Booking['source'];
  seriesId?: string | null;
  kind?: Booking['kind'];
  /** Skip the public rate limits (series expansion). */
  internal?: boolean;
  /** Don't bump caches; the caller touches every date once at the end. */
  quiet?: boolean;
  /** A class: the court is held and people take spots on it. */
  classInfo?: { name: string; spots: number; price: number };
}

export async function createBooking(caller: Caller, venueId: string, input: z.output<typeof createBookingSchema>, opts: CreateOpts = {}) {
  const now = Date.now();
  const venue = await loadVenue(venueId);
  const role = await venueRole(venue, caller.uid);
  const staff = Boolean(role);
  if (!staff) {
    if (venue.status !== 'active') throw badRequest('This venue is not taking bookings right now.');
    if (input.source !== 'online' || input.payment || input.priceOverride) throw forbidden('Only venue staff can do that.');
    if (!input.customerPhone || !normalizePhone(input.customerPhone)) throw badRequest('Add a phone number so the venue can reach you.');
    await rateLimit(`book:${caller.uid}`, 10, HOUR);
  }
  const { court, startAt, endAt } = asSlotError(() => validateSlot(venue, input, now, { staff }));
  const held = opts.kind === 'block' || opts.kind === 'class';
  // Members get their plan's perks on their own bookings: the member rate and no deposit.
  const perks = staff || held ? null : activePerks(venue, await memberByUid(venueId, caller.uid), todayIn(venue.timezone, now));
  const priced = priceBooking(venue, court, input.date, input.startMin, input.endMin);
  const price = held ? 0 : input.priceOverride ? input.priceOverride.amount : memberPrice(priced.total, perks);
  const depositDue = held || perks?.noDeposit ? 0 : depositFor(venue, price);

  let status: BookingStatus;
  if (staff || held) status = 'confirmed';
  else if (venue.bookingMode === 'instant') status = depositDue > 0 ? 'awaiting_payment' : 'confirmed';
  else status = 'pending';

  const secret = secretToken();
  const id = input.requestId;

  const result = await adminDb.runTransaction(async (tx) => {
    const existingSnap = await tx.get(bookingsRef(venueId).doc(id));
    if (existingSnap.exists) {
      const existing = existingSnap.data() as Booking;
      if (existing.createdBy !== caller.uid) throw conflict('Duplicate request id.');
      return { booking: { ...existing, id }, token: null as string | null, created: false };
    }
    if (!staff && !opts.internal) {
      const open = await tx.get(bookingsRef(venueId).where('customerUid', '==', caller.uid).where('status', 'in', ['pending', 'awaiting_payment']).limit(5));
      if (open.size >= VENUE_LIMITS.openRequestsPerSession) throw badRequest('You already have open requests here. Wait for the venue to reply.');
    }
    const day = await readDay(tx, venueId, input.date);
    const clash = findConflict(day.busy[input.courtId], { s: input.startMin, e: input.endMin }, now);
    if (clash) throw conflict('That slot was just taken. Pick another time.');

    let code = joinCode();
    for (let i = 0; i < 3; i += 1) {
      const codeSnap = await tx.get(adminDb.collection(VENUE_COLLECTIONS.bookingCodes).doc(code));
      if (!codeSnap.exists) break;
      code = joinCode();
    }

    const payments: PaymentEntry[] = input.payment && input.payment.amount > 0
      ? [{ id: randomSuffix(8), at: now, by: caller.uid, byName: actorName(caller, venue), amount: input.payment.amount, method: input.payment.method, ref: input.payment.ref }]
      : [];
    const booking: Booking = {
      id,
      code,
      kind: opts.kind ?? 'booking',
      courtId: input.courtId,
      date: input.date,
      startMin: input.startMin,
      endMin: input.endMin,
      startAt,
      endAt,
      status,
      source: opts.source ?? input.source,
      customerName: input.customerName,
      customerPhone: input.customerPhone ? normalizePhone(input.customerPhone) : null,
      customerUid: staff ? null : caller.uid,
      price,
      priceLines: held ? [] : priced.lines,
      priceOverride: input.priceOverride ?? null,
      ...(opts.classInfo ? { class: { ...opts.classInfo, attendees: [] } } : {}),
      depositDue,
      paid: payments.reduce((a, p) => a + p.amount, 0),
      payments,
      holdExpiresAt: status === 'pending' || status === 'awaiting_payment' ? holdUntil(venue, startAt, now) : null,
      seriesId: opts.seriesId ?? null,
      note: input.note,
      checkedInAt: null,
      cancelReason: null,
      history: [entry(caller, venue, staff ? (opts.kind === 'block' ? 'blocked' : opts.kind === 'class' ? 'class added' : 'booked') : 'requested')],
      createdBy: caller.uid,
      createdAt: now,
      updatedAt: now,
    };
    day.busy[input.courtId] = upsert(day.busy[input.courtId], intervalFor(booking));
    writeDay(tx, venueId, day);
    tx.create(bookingsRef(venueId).doc(id), { ...bookingDoc(booking), manageTokenHash: sha256(secret) });
    tx.create(adminDb.collection(VENUE_COLLECTIONS.bookingCodes).doc(code), { venueId, bookingId: id });
    return { booking, token: manageToken(venueId, id, secret), created: true };
  });

  if (result.created && !opts.quiet) await touchVenue(venueId, [input.date]);
  return { id: result.booking.id, code: result.booking.code, status: result.booking.status, token: result.token, price: result.booking.price, depositDue: result.booking.depositDue };
}

type Mutator = (b: Booking, venue: Venue, day: DayDoc, now: number) => void | Promise<void>;

/** Loads booking + day in a transaction, applies `mutate`, writes both back. */
async function mutateBooking(venueId: string, bookingId: string, mutate: Mutator, extraDates: string[] = []) {
  const now = Date.now();
  const touched = new Set<string>(extraDates);
  const comps = new Set<string>();
  const out = await adminDb.runTransaction(async (tx) => {
    comps.clear();
    const venue = await loadVenue(venueId, tx);
    const snap = await tx.get(bookingsRef(venueId).doc(bookingId));
    if (!snap.exists) throw notFound('Booking not found.');
    const b = { ...(snap.data() as Booking), id: bookingId };
    const day = await readDay(tx, venueId, b.date);
    const wasActive = ACTIVE_STATUSES.includes(b.status);
    await mutate(b, venue, day, now);
    b.updatedAt = now;
    if (wasActive && !ACTIVE_STATUSES.includes(b.status) && b.fixture) {
      const follow = await followFixtures(tx, venue, [b]);
      follow.write();
      follow.comps.forEach((c) => comps.add(c));
    }
    if (ACTIVE_STATUSES.includes(b.status)) day.busy[b.courtId] = upsert(day.busy[b.courtId], intervalFor(b));
    else if (b.status === 'completed' || b.status === 'no_show') { /* keep history in the past day */ }
    else day.busy[b.courtId] = removeRef(day.busy[b.courtId], b.id);
    writeDay(tx, venueId, day);
    tx.set(bookingsRef(venueId).doc(bookingId), bookingDoc(b), { merge: true });
    touched.add(b.date);
    return b;
  });
  await touchVenue(venueId, [...touched]);
  for (const c of comps) await touchCompetition(c);
  return out;
}

export async function acceptBooking(caller: Caller, venueId: string, bookingId: string) {
  return mutateBooking(venueId, bookingId, async (b, venue, day, now) => {
    await requireCap(venue, caller, 'desk');
    if (b.status !== 'pending') throw badRequest('Only pending requests can be accepted.');
    const clash = findConflict(day.busy[b.courtId], { s: b.startMin, e: b.endMin }, now, b.id);
    if (clash) throw conflict('That slot has been taken since the request. Decline it instead.');
    const owed = b.depositDue - b.paid;
    if (owed > 0) {
      b.status = 'awaiting_payment';
      b.holdExpiresAt = holdUntil(venue, b.startAt, now, Math.max(30 * MIN, (b.holdExpiresAt ?? 0) - now));
    } else {
      b.status = 'confirmed';
      b.holdExpiresAt = null;
    }
    b.history = withHistory(b, entry(caller, venue, 'accepted'));
  });
}

export async function declineBooking(caller: Caller, venueId: string, bookingId: string, reason: string) {
  return mutateBooking(venueId, bookingId, async (b, venue) => {
    await requireCap(venue, caller, 'desk');
    if (b.status !== 'pending' && b.status !== 'awaiting_payment') throw badRequest('Only open requests can be declined.');
    b.status = 'declined';
    b.cancelReason = reason || null;
    b.holdExpiresAt = null;
    b.history = withHistory(b, entry(caller, venue, 'declined', reason));
  });
}

/** Staff can always cancel; a customer only before the venue's cutoff. */
export async function cancelBooking(caller: Caller | null, venueId: string, bookingId: string, reason: string, asCustomer = false) {
  return mutateBooking(venueId, bookingId, async (b, venue, _day, now) => {
    const staff = caller ? await venueRole(venue, caller.uid) : null;
    if (!asCustomer && !staff) throw forbidden('Only venue staff can do that.');
    if (!ACTIVE_STATUSES.includes(b.status)) throw badRequest('This booking is no longer active.');
    if (asCustomer && !staff && b.status === 'confirmed' && b.startAt - venue.cancelCutoffHours * HOUR < now) {
      throw forbidden(`Too late to cancel online (cutoff is ${venue.cancelCutoffHours}h before). Message the venue.`);
    }
    b.status = 'cancelled';
    b.cancelReason = reason || null;
    b.holdExpiresAt = null;
    b.history = withHistory(b, { ...entry(caller, venue, 'cancelled', reason), byName: staff ? actorName(caller, venue) : b.customerName });
  });
}

export async function markNoShow(caller: Caller, venueId: string, bookingId: string) {
  return mutateBooking(venueId, bookingId, async (b, venue, _day, now) => {
    await requireCap(venue, caller, 'desk');
    if (b.status !== 'confirmed') throw badRequest('Only confirmed bookings can be marked no-show.');
    if (now < b.startAt + 10 * MIN) throw badRequest('You can mark a no-show 10 minutes after the start.');
    b.status = 'no_show';
    b.history = withHistory(b, entry(caller, venue, 'no_show'));
  });
}

export async function checkIn(caller: Caller, venueId: string, bookingId: string) {
  return mutateBooking(venueId, bookingId, async (b, venue, _day, now) => {
    await requireCap(venue, caller, 'desk');
    if (b.status !== 'confirmed') throw badRequest('Only confirmed bookings can check in.');
    b.checkedInAt = now;
    b.history = withHistory(b, entry(caller, venue, 'checked_in'));
  });
}

function applyPayment(b: Booking, venue: Venue, p: PaymentEntry) {
  b.payments = [...(b.payments ?? []), p];
  b.paid = b.payments.filter((x) => !x.voided).reduce((a, x) => a + x.amount, 0);
  if (b.status === 'awaiting_payment' && b.paid >= b.depositDue) {
    b.status = 'confirmed';
    b.holdExpiresAt = null;
  }
  b.history = withHistory(b, { at: p.at, by: p.by, byName: p.byName, action: p.amount < 0 ? 'refunded' : 'paid', note: `K${p.amount} ${p.method}${p.ref ? ` ${p.ref}` : ''}` });
  void venue;
}

export async function recordPayment(caller: Caller, venueId: string, bookingId: string, input: z.output<typeof recordPaymentSchema>) {
  return mutateBooking(venueId, bookingId, async (b, venue, _day, now) => {
    await requireCap(venue, caller, input.amount < 0 ? 'money' : 'desk');
    if (b.kind === 'block') throw badRequest('Blocks have no payments.');
    applyPayment(b, venue, { id: randomSuffix(8), at: now, by: caller.uid, byName: actorName(caller, venue), amount: input.amount, method: input.method, ref: input.ref });
  });
}

export async function voidPayment(caller: Caller, venueId: string, bookingId: string, paymentId: string, reason: string) {
  return mutateBooking(venueId, bookingId, async (b, venue) => {
    await requireCap(venue, caller, 'money');
    const p = b.payments.find((x) => x.id === paymentId);
    if (!p || p.voided) throw notFound('Payment not found.');
    p.voided = true;
    p.voidReason = reason;
    b.paid = b.payments.filter((x) => !x.voided).reduce((a, x) => a + x.amount, 0);
    b.history = withHistory(b, entry(caller, venue, 'payment_voided', `K${p.amount}: ${reason}`));
  });
}

/* ------------------------------------------------------------------ */
/* Rescheduling and swaps                                              */
/* ------------------------------------------------------------------ */

type Slot = { courtId: string; date: string; startMin: number; endMin: number };

/** Days read inside one transaction, written back together (all reads happen before writes). */
function dayCache(tx: Transaction, venueId: string) {
  const days = new Map<string, DayDoc>();
  return {
    async get(date: string) {
      if (!days.has(date)) days.set(date, await readDay(tx, venueId, date));
      return days.get(date)!;
    },
    writeAll() { for (const d of days.values()) writeDay(tx, venueId, d); },
    dates: () => [...days.keys()],
  };
}

/** Free when nothing live overlaps, ignoring the bookings that are moving. */
function slotFree(day: DayDoc, to: Slot, now: number, ignore: string[]) {
  return !findConflict((day.busy[to.courtId] ?? []).filter((i) => !ignore.includes(i.ref)), { s: to.startMin, e: to.endMin }, now);
}

/** Points the booking at a new slot and reprices it (a manual price override stays). */
function reslot(venue: Venue, b: Booking, to: Slot, startAt: number, endAt: number) {
  const court = venue.courts.find((c) => c.id === to.courtId)!;
  const priced = priceBooking(venue, court, to.date, to.startMin, to.endMin);
  Object.assign(b, {
    courtId: to.courtId, date: to.date, startMin: to.startMin, endMin: to.endMin, startAt, endAt,
    price: b.priceOverride ? b.priceOverride.amount : priced.total,
    priceLines: priced.lines,
  });
  if (b.status === 'awaiting_payment') b.depositDue = depositFor(venue, b.price);
}

const courtLabel = (venue: Venue, courtId: string) => `${venue.name} · ${venue.courts.find((c) => c.id === courtId)?.name ?? 'Court'}`;

/**
 * League matches follow the slot that hosts them. A match in one booking moves with it; a match
 * spread over several bookings (or whose booking is cancelled) goes back to "needs a slot".
 * Reads only: call before any write in the transaction, then call `write()`.
 */
async function followFixtures(tx: Transaction, venue: Venue, moved: Booking[]) {
  const writes: (() => void)[] = [];
  const comps = new Set<string>();
  for (const b of moved) {
    if (!b.fixture) continue;
    const { competitionId, matchId } = b.fixture;
    comps.add(competitionId);
    const mRef = matchesRef(competitionId).doc(matchId);
    const mSnap = await tx.get(mRef);
    if (!mSnap.exists) { b.fixture = null; continue; }
    const m = mSnap.data() as Match;
    const hosts = m.hostBookingIds ?? [];
    if (ACTIVE_STATUSES.includes(b.status) && hosts.length === 1 && hosts[0] === b.id) {
      const len = m.endAt && m.scheduledAt ? m.endAt - m.scheduledAt : b.endAt - b.startAt;
      const at = { scheduledAt: b.startAt, endAt: b.startAt + len, courtId: b.courtId, slotDate: b.date, venue: courtLabel(venue, b.courtId) };
      writes.push(() => tx.update(mRef, at));
      continue;
    }
    const others = hosts.filter((id) => !moved.some((x) => x.id === id));
    writes.push(() => {
      tx.update(mRef, { scheduledAt: null, endAt: null, venueId: null, courtId: null, slotDate: null, venue: null, hostBookingIds: null });
      for (const id of others) tx.set(bookingsRef(venue.id).doc(id), { fixture: null }, { merge: true });
    });
    b.history = withHistory(b, { ...entry(null, venue, 'fixture_released'), note: b.fixture.label });
    b.fixture = null;
  }
  return { write: () => writes.forEach((w) => w()), comps: [...comps] };
}

async function loadActive(tx: Transaction, venueId: string, id: string) {
  const snap = await tx.get(bookingsRef(venueId).doc(id));
  if (!snap.exists) throw notFound('Booking not found.');
  const b = { ...(snap.data() as Booking), id };
  if (!ACTIVE_STATUSES.includes(b.status) || b.kind !== 'booking') throw badRequest('This booking is no longer active.');
  return b;
}

/** A customer may change a confirmed booking only before the venue's cancel cutoff. */
function customerMayChange(venue: Venue, b: Booking, now: number) {
  if (b.status === 'confirmed' && b.startAt - venue.cancelCutoffHours * HOUR < now) {
    throw forbidden(`Too late to change online (cutoff is ${venue.cancelCutoffHours}h before). Message the venue.`);
  }
  if (b.startAt <= now) throw badRequest('This booking has started.');
}

interface MoveActor { caller: Caller | null; staff: boolean; name?: string }

async function relocate(venueId: string, bookingId: string, to: Slot, actor: MoveActor) {
  const now = Date.now();
  const comps = new Set<string>();
  const out = await adminDb.runTransaction(async (tx) => {
    comps.clear();
    const venue = await loadVenue(venueId, tx);
    if (actor.staff) await requireCap(venue, actor.caller!, 'desk');
    const b = await loadActive(tx, venueId, bookingId);
    if (!actor.staff) {
      customerMayChange(venue, b, now);
      if (to.endMin - to.startMin !== b.endMin - b.startMin) throw badRequest('Pick a slot of the same length.');
      if (b.fixture) throw forbidden('A league match is played in this slot. Ask the organiser to move it.');
    }
    const { startAt, endAt } = asSlotError(() => validateSlot(venue, to, now, { staff: actor.staff }));
    const days = dayCache(tx, venueId);
    const fromDay = await days.get(b.date);
    const toDay = await days.get(to.date);
    if (!slotFree(toDay, to, now, [b.id])) throw conflict('That slot is taken.');
    const oldDate = b.date;
    const was = `${b.date} ${b.startMin}`;
    fromDay.busy[b.courtId] = removeRef(fromDay.busy[b.courtId], b.id);
    reslot(venue, b, to, startAt, endAt);
    b.updatedAt = now;
    b.history = withHistory(b, { ...entry(actor.staff ? actor.caller : null, venue, actor.staff ? 'moved' : 'rescheduled'), byName: actor.name ?? (actor.staff ? actorName(actor.caller, venue) : b.customerName), note: `from ${was}` });
    const follow = await followFixtures(tx, venue, [b]);
    toDay.busy[to.courtId] = upsert(toDay.busy[to.courtId], intervalFor(b));
    days.writeAll();
    follow.write();
    follow.comps.forEach((c) => comps.add(c));
    tx.set(bookingsRef(venueId).doc(bookingId), bookingDoc(b), { merge: true });
    return { b, oldDate };
  });
  await touchVenue(venueId, [out.oldDate, out.b.date]);
  for (const c of comps) await touchCompetition(c);
  return out.b;
}

export async function moveBooking(caller: Caller, venueId: string, bookingId: string, to: z.output<typeof moveBookingSchema>) {
  return relocate(venueId, bookingId, to, { caller, staff: true });
}

/** Customer reschedule from the booking link: same length, free slot, before the cutoff. */
export async function customerMove(token: string, caller: Caller | null, to: z.output<typeof moveBookingSchema>) {
  const { venueId, bookingId } = parseToken(token);
  await getBookingForCustomer(token, caller);
  await rateLimit(`move:${bookingId}`, 6, HOUR);
  return relocate(venueId, bookingId, to, { caller, staff: false });
}

/** Both bookings trade slots in one transaction; each keeps its own payments, prices follow the slot. */
async function swapIn(tx: Transaction, venue: Venue, a: Booking, b: Booking, now: number, byName: string, by: string | null) {
  if (a.id === b.id) throw badRequest('Pick a different booking.');
  const days = dayCache(tx, venue.id);
  const slotA: Slot = { courtId: a.courtId, date: a.date, startMin: a.startMin, endMin: a.endMin };
  const slotB: Slot = { courtId: b.courtId, date: b.date, startMin: b.startMin, endMin: b.endMin };
  const dayA = await days.get(a.date);
  const dayB = await days.get(b.date);
  if (!slotFree(dayB, slotB, now, [a.id, b.id]) || !slotFree(dayA, slotA, now, [a.id, b.id])) throw conflict('One of the slots is no longer free.');
  dayA.busy[a.courtId] = removeRef(dayA.busy[a.courtId], a.id);
  dayB.busy[b.courtId] = removeRef(dayB.busy[b.courtId], b.id);
  const [atA, atB] = [{ s: a.startAt, e: a.endAt }, { s: b.startAt, e: b.endAt }];
  reslot(venue, a, slotB, atB.s, atB.e);
  reslot(venue, b, slotA, atA.s, atA.e);
  for (const [x, other] of [[a, b], [b, a]] as const) {
    x.updatedAt = now;
    x.history = withHistory(x, { at: now, by, byName, action: 'swapped', note: `with ${other.customerName}` });
  }
  const follow = await followFixtures(tx, venue, [a, b]);
  (await days.get(a.date)).busy[a.courtId] = upsert((await days.get(a.date)).busy[a.courtId], intervalFor(a));
  (await days.get(b.date)).busy[b.courtId] = upsert((await days.get(b.date)).busy[b.courtId], intervalFor(b));
  days.writeAll();
  follow.write();
  tx.set(bookingsRef(venue.id).doc(a.id), bookingDoc(a), { merge: true });
  tx.set(bookingsRef(venue.id).doc(b.id), bookingDoc(b), { merge: true });
  return { dates: [slotA.date, slotB.date], comps: follow.comps };
}

/** Staff swap: the other booking by id (same day, from the desk) or by its ref (any day). */
export async function swapBookings(caller: Caller, venueId: string, aId: string, other: { withBookingId?: string; code?: string }) {
  const now = Date.now();
  let bId = other.withBookingId ?? '';
  if (!bId && other.code) {
    const snap = await adminDb.collection(VENUE_COLLECTIONS.bookingCodes).doc(other.code.toUpperCase()).get();
    if (!snap.exists || snap.data()!.venueId !== venueId) throw notFound('No booking with that ref here.');
    bId = snap.data()!.bookingId as string;
  }
  const out = await adminDb.runTransaction(async (tx) => {
    const venue = await loadVenue(venueId, tx);
    await requireCap(venue, caller, 'desk');
    const a = await loadActive(tx, venueId, aId);
    const b = await loadActive(tx, venueId, bId);
    if (a.startAt <= now || b.startAt <= now) throw badRequest('Only upcoming bookings can be swapped.');
    return swapIn(tx, venue, a, b, now, actorName(caller, venue), caller.uid);
  });
  await touchVenue(venueId, out.dates);
  for (const c of out.comps) await touchCompetition(c);
}

const swapsRef = (venueId: string) => venueRef(venueId).collection('swaps');

/** Team A offers to trade with team B, found by B's booking ref (B shared it, e.g. on WhatsApp). */
export async function offerSwap(token: string, caller: Caller | null, code: string) {
  const { venueId, bookingId } = parseToken(token);
  await getBookingForCustomer(token, caller);
  await rateLimit(`swap:${bookingId}`, 8, HOUR);
  const target = await adminDb.collection(VENUE_COLLECTIONS.bookingCodes).doc(code.trim().toUpperCase()).get();
  if (!target.exists || target.data()!.venueId !== venueId) throw notFound('No booking with that ref at this venue.');
  const toId = target.data()!.bookingId as string;
  if (toId === bookingId) throw badRequest('That is this booking’s own ref.');
  const now = Date.now();
  const venue = await loadVenue(venueId);
  const [aSnap, bSnap] = await adminDb.getAll(bookingsRef(venueId).doc(bookingId), bookingsRef(venueId).doc(toId));
  const a = { ...(aSnap.data() as Booking), id: bookingId };
  const b = { ...(bSnap.data() as Booking), id: toId };
  for (const x of [a, b]) {
    if (!ACTIVE_STATUSES.includes(x.status) || x.kind !== 'booking') throw badRequest('Both bookings must still be active.');
    if (x.fixture) throw forbidden('A league match is played in one of these slots. Ask the organiser.');
  }
  customerMayChange(venue, a, now);
  customerMayChange(venue, b, now);
  const open = await swapsRef(venueId).where('fromId', '==', bookingId).where('status', '==', 'open').get();
  if (open.docs.some((d) => d.data().toId === toId)) throw conflict('You already offered this swap.');
  const offer: SwapOffer = {
    id: swapsRef(venueId).doc().id, fromId: bookingId, toId, fromName: a.customerName, toName: b.customerName,
    status: 'open', expiresAt: Math.min(a.startAt, b.startAt) - venue.cancelCutoffHours * HOUR, createdAt: now,
  };
  await swapsRef(venueId).doc(offer.id).set(offer);
  await touchVenue(venueId, [a.date, b.date]);
  return { offerId: offer.id, with: slotView(venue, b) };
}

/** Accept or decline an offer made to this booking, or withdraw one it made. */
export async function replySwap(token: string, caller: Caller | null, offerId: string, accept: boolean) {
  const { venueId, bookingId } = parseToken(token);
  await getBookingForCustomer(token, caller);
  const now = Date.now();
  const out = await adminDb.runTransaction(async (tx) => {
    const venue = await loadVenue(venueId, tx);
    const ref = swapsRef(venueId).doc(offerId);
    const snap = await tx.get(ref);
    if (!snap.exists) throw notFound('Offer not found.');
    const offer = snap.data() as SwapOffer;
    if (offer.fromId !== bookingId && offer.toId !== bookingId) throw forbidden();
    if (offer.status !== 'open') throw badRequest('This offer is closed.');
    if (offer.expiresAt <= now) { tx.update(ref, { status: 'expired' }); return { dates: [] as string[], comps: [] as string[], status: 'expired' }; }
    if (offer.fromId === bookingId || !accept) {
      tx.update(ref, { status: offer.fromId === bookingId ? 'withdrawn' : 'declined' });
      return { dates: [] as string[], comps: [] as string[], status: offer.fromId === bookingId ? 'withdrawn' : 'declined' };
    }
    const a = await loadActive(tx, venueId, offer.fromId);
    const b = await loadActive(tx, venueId, offer.toId);
    if (a.fixture || b.fixture) throw forbidden('A league match is now played in one of these slots.');
    customerMayChange(venue, a, now);
    customerMayChange(venue, b, now);
    const res = await swapIn(tx, venue, a, b, now, `${b.customerName} (accepted ${a.customerName}’s offer)`, caller?.uid ?? null);
    tx.update(ref, { status: 'accepted' });
    return { ...res, status: 'accepted' };
  });
  if (out.dates.length) await touchVenue(venueId, out.dates);
  for (const c of out.comps) await touchCompetition(c);
  return { status: out.status };
}

function slotView(venue: Venue, b: Booking) {
  return {
    id: b.id, name: b.customerName, date: b.date, startMin: b.startMin, endMin: b.endMin, price: b.price,
    court: venue.courts.find((c) => c.id === b.courtId)?.name ?? 'Court',
  };
}

async function swapOffersFor(venue: Venue, bookingId: string) {
  const now = Date.now();
  const [inc, out] = await Promise.all([
    swapsRef(venue.id).where('toId', '==', bookingId).where('status', '==', 'open').limit(10).get(),
    swapsRef(venue.id).where('fromId', '==', bookingId).where('status', '==', 'open').limit(10).get(),
  ]);
  const offers = [...inc.docs, ...out.docs].map((d) => d.data() as SwapOffer).filter((o) => o.expiresAt > now);
  const otherIds = [...new Set(offers.map((o) => (o.toId === bookingId ? o.fromId : o.toId)))];
  const snaps = otherIds.length ? await adminDb.getAll(...otherIds.map((id) => bookingsRef(venue.id).doc(id))) : [];
  const other = new Map(snaps.filter((x) => x.exists).map((x) => [x.id, { ...(x.data() as Booking), id: x.id }]));
  const view = (o: SwapOffer, id: string) => {
    const b = other.get(id);
    return b && ACTIVE_STATUSES.includes(b.status) ? { offerId: o.id, ...slotView(venue, b) } : null;
  };
  return {
    incoming: offers.filter((o) => o.toId === bookingId).map((o) => view(o, o.fromId)).filter(Boolean),
    outgoing: offers.filter((o) => o.fromId === bookingId).map((o) => view(o, o.toId)).filter(Boolean),
  };
}

/* ------------------------------------------------------------------ */
/* Blocks (maintenance, private events, power cuts)                    */
/* ------------------------------------------------------------------ */

const BLOCK_LABEL = { maintenance: 'Maintenance', private_event: 'Private event', power_cut: 'Power cut', other: 'Blocked' } as const;

export async function createBlock(caller: Caller, venueId: string, input: z.output<typeof blockSchema>) {
  const now = Date.now();
  const venue = await loadVenue(venueId);
  await requireCap(venue, caller, 'desk');
  // Blocks may cover a whole day (power cuts, events), so no booking-length cap.
  for (const courtId of input.courtIds) asSlotError(() => validateSlot(venue, { ...input, courtId }, now, { staff: true, maxMinutes: 48 * 60 }));
  const label = input.note ? `${BLOCK_LABEL[input.reason]}: ${input.note}` : BLOCK_LABEL[input.reason];

  const affected = await adminDb.runTransaction(async (tx) => {
    const day = await readDay(tx, venueId, input.date);
    const hits: Interval[] = [];
    for (const courtId of input.courtIds) {
      for (const i of day.busy[courtId] ?? []) {
        if (i.k !== 'fixture' && i.s < input.endMin && input.startMin < i.e && (i.k !== 'hold' || (i.until ?? Infinity) > now)) hits.push(i);
      }
    }
    const bookingSnaps = await Promise.all(hits.filter((h) => h.k !== 'block').map((h) => tx.get(bookingsRef(venueId).doc(h.ref))));
    const people = bookingSnaps.filter((s) => s.exists).map((s) => ({ ...(s.data() as Booking), id: s.id }));
    if (hits.some((h) => h.k === 'block')) throw conflict('Part of that time is already blocked.');
    if (people.length && !input.cancelAffected) {
      return { blocked: false, people };
    }
    for (const b of people) {
      b.status = 'cancelled';
      b.cancelReason = BLOCK_LABEL[input.reason];
      b.holdExpiresAt = null;
      b.history = withHistory(b, entry(caller, venue, 'cancelled', label));
      day.busy[b.courtId] = removeRef(day.busy[b.courtId], b.id);
      tx.set(bookingsRef(venueId).doc(b.id), bookingDoc(b), { merge: true });
    }
    input.courtIds.forEach((courtId) => {
      const id = `${input.requestId}-${courtId}`.slice(0, 40);
      const startAt = localToUtc(input.date, input.startMin, venue.timezone);
      const block: Booking = {
        id, code: '', kind: 'block', courtId, date: input.date, startMin: input.startMin, endMin: input.endMin,
        startAt, endAt: localToUtc(input.date, input.endMin, venue.timezone), status: 'confirmed', source: 'walk_in',
        customerName: label, customerPhone: null, customerUid: null, price: 0, priceLines: [], priceOverride: null,
        depositDue: 0, paid: 0, payments: [], holdExpiresAt: null, seriesId: null, note: input.note, checkedInAt: null,
        cancelReason: null, history: [entry(caller, venue, 'blocked', label)], createdBy: caller.uid, createdAt: now, updatedAt: now,
      };
      day.busy[courtId] = upsert(day.busy[courtId], intervalFor(block));
      tx.set(bookingsRef(venueId).doc(id), bookingDoc(block));
    });
    writeDay(tx, venueId, day);
    return { blocked: true, people };
  });
  if (affected.blocked) await touchVenue(venueId, [input.date]);
  return {
    blocked: affected.blocked,
    affected: affected.people.map((b) => ({
      id: b.id, code: b.code, courtId: b.courtId, date: b.date, startMin: b.startMin, endMin: b.endMin,
      customerName: b.customerName, customerPhone: b.customerPhone, price: b.price, paid: b.paid, depositDue: b.depositDue,
    })),
  };
}

/* ------------------------------------------------------------------ */
/* Weekly series                                                       */
/* ------------------------------------------------------------------ */

async function bookSessions(caller: Caller, venueId: string, sid: string, s: Pick<Series, 'courtId' | 'startMin' | 'endMin' | 'customerName' | 'customerPhone' | 'note'>, dates: string[]) {
  const booked: string[] = [];
  const conflicts: { date: string; reason: string }[] = [];
  for (const date of dates) {
    try {
      await createBooking(caller, venueId, {
        requestId: `${sid}-${date.replace(/-/g, '')}`,
        courtId: s.courtId, date, startMin: s.startMin, endMin: s.endMin,
        customerName: s.customerName, customerPhone: s.customerPhone ?? null, source: 'phone', note: s.note || 'Regular booking',
      }, { source: 'series', seriesId: sid, internal: true, quiet: true });
      booked.push(date);
    } catch (err) {
      conflicts.push({ date, reason: err instanceof HttpError ? err.message : 'Could not book' });
    }
  }
  return { booked, conflicts };
}

/** A regular booking (team night, company staff games): same court and time on chosen weekdays, up to 26 weeks. */
export async function createSeries(caller: Caller, venueId: string, input: z.output<typeof seriesSchema>) {
  const venue = await loadVenue(venueId);
  await requireCap(venue, caller, 'desk');
  const { dates, skipped } = expandWeekly(venue, input);
  const sid = seriesRef(venueId).doc().id;
  const series: Omit<Series, 'id'> = {
    courtId: input.courtId, weekdays: input.weekdays, startMin: input.startMin, endMin: input.endMin, from: input.from,
    until: input.until, weeks: input.weeks, customerName: input.customerName, customerPhone: input.customerPhone ? normalizePhone(input.customerPhone) : null,
    note: input.note, team: null, active: true, materialisedTo: dates[dates.length - 1] ?? input.from, createdBy: caller.uid, createdAt: Date.now(),
  };
  const res = await bookSessions(caller, venueId, sid, series, dates);
  await seriesRef(venueId).doc(sid).set(series);
  await touchVenue(venueId, res.booked);
  return { seriesId: sid, booked: res.booked, conflicts: [...skipped, ...res.conflicts].sort((a, b) => a.date.localeCompare(b.date)) };
}

async function loadSeries(venueId: string, sid: string): Promise<Series> {
  const snap = await seriesRef(venueId).doc(sid).get();
  if (!snap.exists) throw notFound('Regular booking not found.');
  const d = snap.data() as Series & { weekday?: number };
  return { ...d, id: sid, weekdays: d.weekdays ?? (d.weekday != null ? [d.weekday] : []), team: d.team ?? null, note: d.note ?? '' };
}

async function sessionsOf(venueId: string, sid: string) {
  const snap = await bookingsRef(venueId).where('seriesId', '==', sid).get();
  return snap.docs.map((d) => ({ ...(d.data() as Booking), id: d.id })).sort((a, b) => a.startAt - b.startAt);
}

function seriesTotals(sessions: Booking[], now: number) {
  const live = sessions.filter((b) => ACTIVE_STATUSES.includes(b.status) || b.status === 'completed');
  const upcoming = live.filter((b) => ACTIVE_STATUSES.includes(b.status) && b.endAt > now);
  return {
    sessions: live.length,
    upcoming: upcoming.length,
    next: upcoming[0] ? { date: upcoming[0].date, startMin: upcoming[0].startMin } : null,
    last: live[live.length - 1]?.date ?? null,
    total: live.reduce((a, b) => a + b.price, 0),
    paid: live.reduce((a, b) => a + b.paid, 0),
    owed: live.reduce((a, b) => a + Math.max(0, b.price - b.paid), 0),
    hosting: live.filter((b) => b.fixture).length,
  };
}

export async function listSeries(caller: Caller, venueId: string) {
  const venue = await loadVenue(venueId);
  await requireCap(venue, caller, 'desk');
  const snap = await seriesRef(venueId).where('active', '==', true).limit(60).get();
  const now = Date.now();
  const rows = await Promise.all(snap.docs.map(async (d) => {
    const s = await loadSeries(venueId, d.id);
    return { ...s, totals: seriesTotals(await sessionsOf(venueId, d.id), now) };
  }));
  return { series: rows.sort((a, b) => (a.totals.next?.date ?? '9').localeCompare(b.totals.next?.date ?? '9')) };
}

/** Leagues at this venue whose teams a regular booking can belong to. */
async function leaguesAt(venueId: string) {
  const snap = await adminDb.collection('competitions').where('venueId', '==', venueId).limit(20).get();
  const comps = snap.docs.map((d) => ({ ...(d.data() as Competition), id: d.id })).filter((c) => c.status !== 'completed');
  return Promise.all(comps.map(async (c) => {
    const p = await participantsRef(c.id).get();
    return { id: c.id, name: c.name, teams: p.docs.map((x) => ({ id: x.id, name: x.data().name as string })).sort((a, b) => a.name.localeCompare(b.name)) };
  }));
}

export async function getSeries(caller: Caller, venueId: string, sid: string) {
  const venue = await loadVenue(venueId);
  const role = await requireCap(venue, caller, 'desk');
  const [series, sessions, leagues] = await Promise.all([loadSeries(venueId, sid), sessionsOf(venueId, sid), leaguesAt(venueId)]);
  // Totals stay: front desk collects what a regular owes. Payment entries follow the role, as on the desk.
  return { series, totals: seriesTotals(sessions, Date.now()), sessions: sessions.map((b) => bookingForRole(publicBooking(b), role, caller.uid)), leagues };
}

export async function seriesAction(caller: Caller, venueId: string, sid: string, input: z.output<typeof seriesActionSchema>) {
  const venue = await loadVenue(venueId);
  const role = await requireCap(venue, caller, 'desk');
  const series = await loadSeries(venueId, sid);
  const now = Date.now();
  const sessions = await sessionsOf(venueId, sid);
  const upcoming = sessions.filter((b) => ACTIVE_STATUSES.includes(b.status) && b.startAt > now);
  const ref = seriesRef(venueId).doc(sid);

  switch (input.action) {
    case 'move': {
      const days = input.weekdays ?? series.weekdays;
      if (days.length !== series.weekdays.length) throw badRequest(`Pick ${series.weekdays.length} day${series.weekdays.length > 1 ? 's' : ''}, one for each current day.`);
      const map = new Map(series.weekdays.map((d, i) => [d, days[i]]));
      const moved: string[] = [];
      const conflicts: { date: string; reason: string }[] = [];
      for (const b of upcoming.filter((x) => x.date >= input.fromDate)) {
        const date = sameWeekOn(b.date, map.get(weekday(b.date)) ?? weekday(b.date));
        try {
          await relocate(venueId, b.id, { courtId: input.courtId, date, startMin: input.startMin, endMin: input.endMin }, { caller, staff: true });
          moved.push(date);
        } catch (err) {
          conflicts.push({ date: b.date, reason: err instanceof HttpError ? err.message : 'Could not move' });
        }
      }
      await ref.update({ courtId: input.courtId, startMin: input.startMin, endMin: input.endMin, weekdays: days, updatedAt: now });
      return { moved, conflicts };
    }
    case 'end': {
      const cancelled: string[] = [];
      for (const b of upcoming.filter((x) => x.date >= input.fromDate)) {
        await cancelBooking(caller, venueId, b.id, input.reason || 'Regular booking ended');
        cancelled.push(b.date);
      }
      const left = upcoming.some((b) => b.date < input.fromDate);
      await ref.update({ active: left, until: addDays(input.fromDate, -1), updatedAt: now });
      return { cancelled };
    }
    case 'extend': {
      const from = addDays(series.materialisedTo > todayIn(venue.timezone) ? series.materialisedTo : todayIn(venue.timezone), 1);
      const { dates, skipped } = expandWeekly(venue, { ...series, from, until: null, weeks: input.weeks });
      const res = await bookSessions(caller, venueId, sid, series, dates);
      await ref.update({ weeks: series.weeks + input.weeks, until: null, active: true, materialisedTo: dates[dates.length - 1] ?? series.materialisedTo, updatedAt: now });
      await touchVenue(venueId, res.booked);
      return { booked: res.booked, conflicts: [...skipped, ...res.conflicts] };
    }
    case 'pay': {
      const owing = sessions.filter((b) => (ACTIVE_STATUSES.includes(b.status) || b.status === 'completed') && b.price > b.paid);
      const owed = owing.reduce((a, b) => a + b.price - b.paid, 0);
      if (input.amount > owed) throw badRequest(`That is more than the ${owed ? `K${owed}` : 'nothing'} still owed on this booking.`);
      let left = input.amount;
      const covered: string[] = [];
      for (const b of owing) {
        if (left <= 0) break;
        const part = Math.min(left, b.price - b.paid);
        await recordPayment(caller, venueId, b.id, { amount: part, method: input.method, ref: input.ref ? `Block ${input.ref}`.slice(0, 40) : 'Block payment' });
        left -= part;
        covered.push(b.date);
      }
      return { covered };
    }
    case 'team': {
      assertCan(role, 'settings');
      if (!input.competitionId || !input.participantId) {
        await ref.update({ team: null, updatedAt: now });
        return {};
      }
      const league = (await leaguesAt(venueId)).find((l) => l.id === input.competitionId);
      const team = league?.teams.find((t) => t.id === input.participantId);
      if (!league || !team) throw badRequest('Link the league to this venue first, then pick its team.');
      await ref.update({ team: { competitionId: league.id, participantId: team.id, competitionName: league.name, teamName: team.name }, updatedAt: now });
      return {};
    }
    case 'rename': {
      const phone = input.customerPhone ? normalizePhone(input.customerPhone) : null;
      await ref.update({ customerName: input.customerName, customerPhone: phone, updatedAt: now });
      const batch = adminDb.batch();
      upcoming.forEach((b) => batch.update(bookingsRef(venueId).doc(b.id), { customerName: input.customerName, customerPhone: phone, updatedAt: now }));
      await batch.commit();
      await touchVenue(venueId, upcoming.map((b) => b.date));
      return {};
    }
    default:
      throw badRequest('Unknown action.');
  }
}

/** Upcoming free sessions of the league's teams at this venue, for the scheduler. */
async function teamSlotsFor(venue: Venue, competitionId: string, from: string, to: string): Promise<{ slots: TeamSlot[]; names: Map<string, string> }> {
  const snap = await seriesRef(venue.id).where('team.competitionId', '==', competitionId).where('active', '==', true).get();
  const now = Date.now();
  const slots: TeamSlot[] = [];
  const names = new Map<string, string>();
  for (const d of snap.docs) {
    const s = d.data() as Series;
    if (!s.team) continue;
    names.set(s.team.participantId, s.team.teamName);
    for (const b of await sessionsOf(venue.id, d.id)) {
      if (!ACTIVE_STATUSES.includes(b.status) || b.fixture || b.startAt <= now || b.date < from || b.date > to) continue;
      slots.push({ bookingId: b.id, teamId: s.team.participantId, courtId: b.courtId, date: b.date, startMin: b.startMin, endMin: b.endMin, startAt: b.startAt });
    }
  }
  return { slots, names };
}

/* ------------------------------------------------------------------ */
/* Team                                                                */
/* ------------------------------------------------------------------ */

/** The venue's team for the People tab. Anyone on the team can see it; only managers and owners change it. */
export async function getVenueTeam(caller: Caller, venueId: string) {
  const v = await loadVenue(venueId);
  const role = await requireCap(v, caller, 'desk');
  return { role, members: await venueTeam(v) };
}

export async function createVenueInvite(caller: Caller, venueId: string, role: TeamRole) {
  const v = await loadVenue(venueId);
  await requireCap(v, caller, role === 'manager' ? 'inviteManagers' : 'inviteStaff');
  const token = secretToken();
  await adminDb.collection(VENUE_COLLECTIONS.venueInvites).doc(sha256(token)).set({
    venueId, role, createdBy: caller.uid, createdAt: Date.now(), expiresAt: Date.now() + 7 * 24 * HOUR, used: false,
  });
  return { path: `/venues/invite/${token}` };
}

export async function acceptVenueInvite(caller: Caller, token: string) {
  const ref = adminDb.collection(VENUE_COLLECTIONS.venueInvites).doc(sha256(token));
  const venue = await adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw notFound('This invite link is not valid.');
    const inv = snap.data() as { venueId: string; role: TeamRole; used: boolean; expiresAt: number };
    if (inv.used || inv.expiresAt < Date.now()) throw forbidden('This invite has been used or has expired.');
    const v = await loadVenue(inv.venueId, tx);
    const now = Date.now();
    const had = await venueRole(v, caller.uid, tx);
    const grant = had ? null : await prepareGrant(tx, v.orgId ?? null, caller, inv.role, v.id, caller.uid, now);
    tx.update(ref, { used: true, usedBy: caller.uid });
    if (grant) {
      // A venue the migration hasn't reached yet has only its old role lists; the migration moves them over.
      if (!v.orgId) tx.update(venueRef(v.id), { [inv.role === 'manager' ? 'managerIds' : 'staffIds']: FieldValue.arrayUnion(caller.uid), updatedAt: now });
      grant();
    }
    return v;
  });
  await touchVenue(venue.id);
  return { slug: venue.slug };
}

export async function removeVenueMember(caller: Caller, venueId: string, uid: string) {
  const v = await loadVenue(venueId);
  if (caller.uid !== uid) await requireCap(v, caller, (await venueRole(v, uid)) === 'manager' ? 'inviteManagers' : 'inviteStaff');
  await adminDb.runTransaction(async (tx) => {
    const fresh = await loadVenue(venueId, tx);
    const revoke = fresh.orgId ? await prepareRevoke(tx, fresh.orgId, uid, venueId) : null;
    revoke?.();
    const legacy = fresh.managerIds || fresh.staffIds
      ? { managerIds: FieldValue.arrayRemove(uid), staffIds: FieldValue.arrayRemove(uid) }
      : {};
    tx.update(venueRef(venueId), { ...legacy, updatedAt: Date.now() });
  });
  await touchVenue(venueId);
}

/* ------------------------------------------------------------------ */
/* Reads for staff and customers                                        */
/* ------------------------------------------------------------------ */

function publicBooking(b: Booking) {
  const { createdBy: _c, customerUid: _u, ...rest } = b as Booking & { manageTokenHash?: string };
  delete (rest as { manageTokenHash?: string }).manageTokenHash;
  return rest;
}

export async function getDesk(caller: Caller, venueId: string, date: string) {
  const venue = await loadVenue(venueId);
  const role = await requireCap(venue, caller, 'desk');
  const [daySnap, bookings, requests] = await Promise.all([
    dayRef(venueId, date).get(),
    bookingsRef(venueId).where('date', '==', date).get(),
    bookingsRef(venueId).where('status', 'in', ['pending', 'awaiting_payment']).limit(50).get(),
  ]);
  const now = Date.now();
  // Front desk staff get only the payments they took: hiding totals in the UI alone would still send them.
  const view = (d: QueryDocumentSnapshot) => bookingForRole(publicBooking({ ...(d.data() as Booking), id: d.id }), role, caller.uid);
  const list = bookings.docs.map(view);
  const open = requests.docs
    .map(view)
    .filter((b) => (b.holdExpiresAt ?? Infinity) > now)
    .sort((a, b) => a.startAt - b.startAt);
  return {
    role,
    day: daySnap.exists ? (daySnap.data() as DayDoc) : { date, busy: {}, updatedAt: 0 },
    bookings: list,
    requests: open,
    summary: deskSummary(list, role, caller.uid),
  };
}

function parseToken(token: string) {
  const [venueId, bookingId, secret] = decodeURIComponent(token).split('.');
  if (!venueId || !bookingId) throw notFound('Booking not found.');
  return { venueId, bookingId, secret: secret ?? null };
}

/** A customer may open a booking with its manage link, or by being signed in as the booker. Staff always may. */
export async function getBookingForCustomer(token: string, caller: Caller | null) {
  const { venueId, bookingId, secret } = parseToken(token);
  const [venue, snap] = await Promise.all([loadVenue(venueId), bookingsRef(venueId).doc(bookingId).get()]);
  if (!snap.exists) throw notFound('Booking not found.');
  const raw = snap.data() as Booking & { manageTokenHash?: string };
  const byToken = secret != null && raw.manageTokenHash === sha256(secret);
  const byUid = caller != null && raw.customerUid === caller.uid;
  const own = publicBooking({ ...raw, id: bookingId });
  // The booker sees all their payments; staff who open it as staff see what their role allows.
  let b = own;
  if (!byToken && !byUid) {
    const role = caller ? await venueRole(venue, caller.uid) : null;
    if (!role) throw forbidden('Open this booking from your booking link.');
    b = bookingForRole(own, role, caller!.uid);
  }
  return {
    venue: {
      id: venue.id, slug: venue.slug, name: venue.name, address: venue.address, area: venue.area, whatsapp: venue.whatsapp, phone: venue.phone,
      courts: venue.courts.map((c) => ({ id: c.id, name: c.name })), payTo: venue.payTo, paymentsConnected: venue.paymentsConnected,
      cancelCutoffHours: venue.cancelCutoffHours, timezone: venue.timezone,
    },
    booking: b,
    canCancel: ACTIVE_STATUSES.includes(b.status) && (b.status !== 'confirmed' || b.startAt - venue.cancelCutoffHours * HOUR > Date.now()),
    /** Reschedule or swap online: same rules as cancelling, and not while a league match is in the slot. */
    canChange: ACTIVE_STATUSES.includes(b.status) && b.kind === 'booking' && !b.fixture && b.startAt > Date.now()
      && (b.status !== 'confirmed' || b.startAt - venue.cancelCutoffHours * HOUR > Date.now()),
    swaps: ACTIVE_STATUSES.includes(b.status) ? await swapOffersFor(venue, bookingId) : { incoming: [], outgoing: [] },
    venueSlot: { slotMinutes: venue.slotMinutes, advanceDays: venue.advanceDays },
  };
}

export async function customerCancel(token: string, caller: Caller | null, reason: string) {
  const { venueId, bookingId } = parseToken(token);
  await getBookingForCustomer(token, caller); // authorises
  return cancelBooking(caller, venueId, bookingId, reason || 'Cancelled by customer', true);
}

export async function myBookings(caller: Caller) {
  const snap = await adminDb.collectionGroup('bookings').where('customerUid', '==', caller.uid).limit(50).get();
  const venueIds = [...new Set(snap.docs.map((d) => d.ref.parent.parent!.id))];
  const venues = venueIds.length ? await adminDb.getAll(...venueIds.map((id) => venueRef(id))) : [];
  const names = new Map(venues.map((v) => [v.id, v.data() as Venue | undefined]));
  return snap.docs
    .map((d) => {
      const b = d.data() as Booking;
      const venueId = d.ref.parent.parent!.id;
      const v = names.get(venueId);
      return {
        venueId, venueName: v?.name ?? 'Venue', venueSlug: v?.slug ?? '', id: d.id, code: b.code, status: b.status,
        date: b.date, startMin: b.startMin, endMin: b.endMin, startAt: b.startAt, court: v?.courts.find((c) => c.id === b.courtId)?.name ?? 'Court',
        price: b.price, paid: b.paid, depositDue: b.depositDue,
      };
    })
    .sort((a, b) => b.startAt - a.startAt);
}

export async function myVenues(caller: Caller) {
  const col = adminDb.collection(VENUE_COLLECTIONS.venues);
  // Old role lists first, then organisation memberships; a venue found both ways keeps the higher role.
  const [o, m, s, grants] = await Promise.all([
    col.where('ownerId', '==', caller.uid).limit(20).get(),
    col.where('managerIds', 'array-contains', caller.uid).limit(20).get(),
    col.where('staffIds', 'array-contains', caller.uid).limit(20).get(),
    myGrants(caller.uid),
  ]);
  const byOrg = await Promise.all(grants.map((g) => col.where('orgId', '==', g.orgId).limit(50).get()));
  const seen = new Map<string, { id: string; slug: string; name: string; role: Role; area: string; courts: { id: string; name: string; active: boolean }[] }>();
  const add = (d: QueryDocumentSnapshot, role: Role | null) => {
    const prev = seen.get(d.id);
    if (!role || (prev && atLeast(prev.role, role))) return;
    const v = d.data() as Venue;
    seen.set(d.id, { id: d.id, slug: v.slug, name: v.name, area: v.area, role, courts: v.courts.map((c) => ({ id: c.id, name: c.name, active: c.active })) });
  };
  o.docs.forEach((d) => add(d, 'owner'));
  m.docs.forEach((d) => add(d, 'manager'));
  s.docs.forEach((d) => add(d, 'staff'));
  byOrg.forEach((q, i) => q.docs.forEach((d) => add(d, roleAtVenue(grants[i].grant, d.id))));
  return [...seen.values()];
}

/* ------------------------------------------------------------------ */
/* Mobile-money deposits                                               */
/* ------------------------------------------------------------------ */

type SecretDoc = { provider: 'pawapay' | 'fake'; creds: string };

/**
 * Connects MoMo for a venue. With an organisation, the keys go into one of its
 * payment accounts, which its other venues can then use without re-entering them.
 */
export async function connectPayments(caller: Caller, venueId: string, input: z.output<typeof connectPaymentsSchema>) {
  const v = await loadVenue(venueId);
  await requireCap(v, caller, 'ownerOnly');
  const provider = providerFor(input.provider);
  if (!provider) throw badRequest('That payment provider is not available.');
  const creds = { apiKey: input.apiKey, webhookSecret: input.webhookSecret, accountId: input.accountId };
  try {
    await provider.testCredentials(creds);
  } catch (err) {
    throw badRequest(err instanceof Error ? `Could not connect: ${err.message}` : 'Could not connect.');
  }
  const secret: SecretDoc & { updatedAt: number } = { provider: input.provider, creds: encryptCreds(creds), updatedAt: Date.now() };
  if (v.orgId) {
    const ref = paymentAccountsRef(v.orgId).doc();
    await ref.set({ ...secret, label: input.label || `${v.name} MoMo`, createdAt: Date.now(), createdBy: caller.uid });
    await adminDb.collection(VENUE_COLLECTIONS.venueSecrets).doc(venueId).delete();
    await venueRef(venueId).update({ paymentsConnected: true, paymentProvider: input.provider, paymentAccountId: ref.id, updatedAt: Date.now() });
  } else {
    await adminDb.collection(VENUE_COLLECTIONS.venueSecrets).doc(venueId).set(secret);
    await venueRef(venueId).update({ paymentsConnected: true, paymentProvider: input.provider, updatedAt: Date.now() });
  }
  await touchVenue(venueId);
}

/** The organisation's MoMo accounts (no keys), and which venues collect into each. */
export async function listPaymentAccounts(caller: Caller, venueId: string) {
  const v = await loadVenue(venueId);
  await requireCap(v, caller, 'ownerOnly');
  if (!v.orgId) return { current: v.paymentsConnected ? 'own' : null, accounts: [] };
  const [accounts, venues] = await Promise.all([
    paymentAccountsRef(v.orgId).get(),
    adminDb.collection(VENUE_COLLECTIONS.venues).where('orgId', '==', v.orgId).limit(50).get(),
  ]);
  const using = (id: string) => venues.docs.filter((d) => (d.data() as Venue).paymentAccountId === id).map((d) => (d.data() as Venue).name);
  return {
    current: v.paymentAccountId ?? (v.paymentsConnected ? 'own' : null),
    accounts: accounts.docs.map((d) => ({ id: d.id, label: d.data().label as string, provider: d.data().provider as string, venues: using(d.id) })),
  };
}

/** Collect into an account the organisation already has. */
export async function usePaymentAccount(caller: Caller, venueId: string, accountId: string) {
  const v = await loadVenue(venueId);
  await requireCap(v, caller, 'ownerOnly');
  const snap = v.orgId ? await paymentAccountsRef(v.orgId).doc(accountId).get() : null;
  if (!snap?.exists) throw notFound('That payment account is not in your organisation.');
  await venueRef(venueId).update({ paymentsConnected: true, paymentProvider: (snap.data() as SecretDoc).provider, paymentAccountId: accountId, updatedAt: Date.now() });
  await adminDb.collection(VENUE_COLLECTIONS.venueSecrets).doc(venueId).delete();
  await touchVenue(venueId);
}

export async function disconnectPayments(caller: Caller, venueId: string) {
  const v = await loadVenue(venueId);
  await requireCap(v, caller, 'ownerOnly');
  await adminDb.collection(VENUE_COLLECTIONS.venueSecrets).doc(venueId).delete();
  await venueRef(venueId).update({ paymentsConnected: false, paymentProvider: null, paymentAccountId: null, updatedAt: Date.now() });
  await touchVenue(venueId);
}

/**
 * The keys a venue collects with: its organisation's account, or (older venues) its own. A payment passes the
 * account it was started on, so switching accounts mid-payment still checks it with the right keys:
 * an id is an organisation account, null the venue's own keys, undefined (payments from before) whatever is current.
 */
export async function venueCreds(venueId: string, account?: string | null) {
  const v = await loadVenue(venueId);
  const accountId = account === undefined ? (v.orgId ? v.paymentAccountId ?? null : null) : account;
  const snap = v.orgId && accountId
    ? await paymentAccountsRef(v.orgId).doc(accountId).get()
    : await adminDb.collection(VENUE_COLLECTIONS.venueSecrets).doc(venueId).get();
  if (!snap.exists) throw badRequest('This venue has not connected mobile-money payments.');
  const data = snap.data() as SecretDoc;
  const provider = providerFor(data.provider);
  if (!provider) throw badRequest('This venue’s payment provider is not available.');
  return { provider, creds: decryptCreds(data.creds), accountId };
}

/**
 * Sends a MoMo payment prompt to the customer's phone. Staff may request any
 * amount up to what's owed; customers pay the outstanding deposit (or balance).
 */
export async function collectPayment(
  caller: Caller | null,
  venueId: string,
  bookingId: string,
  input: z.output<typeof collectSchema>,
  opts: { asCustomer: boolean; origin: string },
) {
  const venue = await loadVenue(venueId);
  const staff = caller ? await venueRole(venue, caller.uid) : null;
  if (!opts.asCustomer && !staff) throw forbidden('Only venue staff can do that.');
  const snap = await bookingsRef(venueId).doc(bookingId).get();
  if (!snap.exists) throw notFound('Booking not found.');
  const b = { ...(snap.data() as Booking), id: bookingId };
  if (!ACTIVE_STATUSES.includes(b.status) || b.status === 'pending') throw badRequest('This booking can’t be paid right now.');
  const outstanding = Math.max(0, (b.status === 'awaiting_payment' ? b.depositDue : b.price) - b.paid);
  const amount = staff && input.amount ? Math.min(input.amount, Math.max(0, b.price - b.paid)) : outstanding;
  if (amount <= 0) throw badRequest('Nothing to pay.');
  const phone = normalizePhone(input.phone);
  if (!phone) throw badRequest('That phone number doesn’t look right.');
  await rateLimit(`collect:${venueId}:${bookingId}`, 6, HOUR);

  const paymentId = await startCollection(venue, {
    target: { bookingId }, amount, phone, network: input.network, description: `${venue.name} ${b.code}`, origin: opts.origin, requestedBy: caller?.uid ?? null,
  });
  if (b.status === 'awaiting_payment') {
    // Give the customer time to approve the prompt.
    await mutateBooking(venueId, bookingId, (bk, v, _d, n) => {
      if (bk.status === 'awaiting_payment') bk.holdExpiresAt = Math.max(bk.holdExpiresAt ?? 0, holdUntil(v, bk.startAt, n, 15 * MIN));
    });
  }
  return { paymentId, amount };
}

/** What a MoMo payment pays for: a booking, or a member's plan. */
export type PaymentTarget = { bookingId: string } | { memberId: string };

/** Writes the payment record and sends the PIN prompt to the payer's phone. Returns the payment id to poll. */
export async function startCollection(venue: Venue, req: { target: PaymentTarget; amount: number; phone: string; network: Network; description: string; origin: string; requestedBy: string | null }) {
  const { provider, creds, accountId } = await venueCreds(venue.id);
  const paymentId = randomUUID();
  const now = Date.now();
  await paymentsRef(venue.id).doc(paymentId).set({
    ...req.target, amount: req.amount, phone: req.phone, network: req.network, provider: provider.id, providerRef: null, status: 'pending', accountId,
    createdAt: now, settledAt: null, requestedBy: req.requestedBy,
  });
  await adminDb.collection('paymentRefs').doc(paymentId).set({ venueId: venue.id, createdAt: now });
  try {
    const res = await provider.requestCollection(creds, {
      reference: paymentId,
      amount: req.amount,
      phone: req.phone,
      network: req.network,
      description: req.description,
      callbackUrl: `${req.origin}/api/payments/webhook/${provider.id}?v=${venue.id}`,
    });
    await paymentsRef(venue.id).doc(paymentId).update({ providerRef: res.providerRef, status: res.status });
  } catch (err) {
    await paymentsRef(venue.id).doc(paymentId).update({ status: 'failed' });
    throw badRequest(err instanceof PaymentError ? err.message : 'Could not start the payment. Try again.');
  }
  return paymentId;
}

/** Idempotently applies a provider outcome to the payment and its booking. */
export async function settlePayment(venueId: string, paymentId: string, status: 'pending' | 'successful' | 'failed') {
  if (status === 'pending') return { status };
  const ref = paymentsRef(venueId).doc(paymentId);
  let changed = false;
  let date: string | null = null;
  await adminDb.runTransaction(async (tx) => {
    const venue = await loadVenue(venueId, tx);
    const pSnap = await tx.get(ref);
    if (!pSnap.exists) throw notFound('Payment not found.');
    const p = pSnap.data() as { bookingId?: string; memberId?: string; amount: number; network: string; status: string; providerRef: string | null };
    if (p.status === 'successful' || p.status === 'failed') return;
    const momo: PaymentEntry = {
      id: paymentId.slice(0, 12), at: Date.now(), by: null, byName: 'Mobile money', amount: p.amount, method: 'online', ref: `${p.network.toUpperCase()} ${paymentId.slice(0, 8)}`,
    };
    if (p.memberId) {
      const mRef = membersRef(venueId).doc(p.memberId);
      const mSnap = await tx.get(mRef);
      tx.update(ref, { status, settledAt: Date.now() });
      changed = true;
      if (status !== 'successful') return;
      if (!mSnap.exists) {
        // Removed while the PIN prompt was open: the money arrived, so keep it findable for a refund.
        tx.update(ref, { needsReview: 'member removed' });
        console.error('membership payment for a removed member', { venueId, paymentId });
        return;
      }
      const member = { ...(mSnap.data() as Member), id: mSnap.id };
      const plan = planOf(venue, member.planId);
      if (!plan) {
        // Plan removed meanwhile: record the money (Money tab shows it) without moving their cover.
        tx.update(mRef, { payments: [...member.payments, momo].slice(-60), updatedAt: Date.now() });
        tx.update(ref, { needsReview: 'plan removed' });
        return;
      }
      const m = applyMemberPayment(member, plan, todayIn(venue.timezone), momo, Date.now());
      tx.update(mRef, { payments: m.payments, paidUntil: m.paidUntil, updatedAt: m.updatedAt });
      return;
    }
    const bSnap = await tx.get(bookingsRef(venueId).doc(p.bookingId!));
    const b = { ...(bSnap.data() as Booking), id: p.bookingId! };
    const day = await readDay(tx, venueId, b.date);
    tx.update(ref, { status, settledAt: Date.now() });
    changed = true;
    if (status !== 'successful') return;
    applyPayment(b, venue, momo);
    b.updatedAt = momo.at;
    if (ACTIVE_STATUSES.includes(b.status)) day.busy[b.courtId] = upsert(day.busy[b.courtId], intervalFor(b));
    writeDay(tx, venueId, day);
    tx.set(bookingsRef(venueId).doc(b.id), bookingDoc(b), { merge: true });
    date = b.date;
  });
  if (changed) await touchVenue(venueId, date ? [date] : []);
  return { status };
}

export async function paymentStatus(venueId: string, paymentId: string) {
  const snap = await paymentsRef(venueId).doc(paymentId).get();
  if (!snap.exists) throw notFound('Payment not found.');
  const p = snap.data() as { status: 'pending' | 'successful' | 'failed'; providerRef: string | null; createdAt: number; accountId?: string | null };
  if (p.status !== 'pending') return { status: p.status };
  const { provider, creds } = await venueCreds(venueId, p.accountId);
  const status = await provider.checkStatus(creds, paymentId, p.providerRef).catch(() => 'pending' as const);
  return settlePayment(venueId, paymentId, status);
}

export async function handleWebhook(providerId: string, venueHint: string | null, rawBody: string, headers: Headers) {
  const provider = providerFor(providerId as 'pawapay' | 'fake');
  if (!provider) throw notFound('Unknown provider.');
  const event = provider.parseWebhook(rawBody);
  if (!event) throw badRequest('Unrecognised webhook.');
  const refSnap = await adminDb.collection('paymentRefs').doc(event.reference).get();
  const venueId = (refSnap.data()?.venueId as string | undefined) ?? venueHint;
  if (!venueId) throw notFound('Unknown payment.');
  const payment = await paymentsRef(venueId).doc(event.reference).get();
  const { creds } = await venueCreds(venueId, payment.data()?.accountId as string | null | undefined);
  if (!provider.verifyWebhook(creds, rawBody, headers)) throw forbidden('Bad signature.');
  // The provider's own status API is the source of truth.
  const status = provider.id === 'fake' ? event.status : await provider.checkStatus(creds, event.reference, event.providerRef);
  return settlePayment(venueId, event.reference, status);
}

/* ------------------------------------------------------------------ */
/* Daily maintenance                                                   */
/* ------------------------------------------------------------------ */

export async function venueCron() {
  const now = Date.now();
  let expired = 0;
  let completed = 0;
  let reconciled = 0;
  for (const status of ['pending', 'awaiting_payment'] as const) {
    const snap = await adminDb.collectionGroup('bookings').where('status', '==', status).where('holdExpiresAt', '<=', now).limit(300).get();
    for (const d of snap.docs) {
      const venueId = d.ref.parent.parent!.id;
      await mutateBooking(venueId, d.id, (b, venue) => {
        if (!['pending', 'awaiting_payment'].includes(b.status) || (b.holdExpiresAt ?? Infinity) > now) return;
        b.status = 'expired';
        b.history = withHistory(b, entry(null, venue, 'expired'));
      }).catch((err) => console.error('expire failed', err));
      expired += 1;
    }
  }
  const done = await adminDb.collectionGroup('bookings').where('status', '==', 'confirmed').where('endAt', '<=', now).limit(500).get();
  for (const d of done.docs) {
    await d.ref.update({ status: 'completed', updatedAt: now });
    completed += 1;
  }
  const pending = await adminDb.collectionGroup('payments').where('status', '==', 'pending').where('createdAt', '<=', now - 2 * MIN).limit(100).get();
  for (const d of pending.docs) {
    await paymentStatus(d.ref.parent.parent!.id, d.id).catch(() => undefined);
    reconciled += 1;
  }
  const old = await adminDb.collectionGroup('bookings').where('endAt', '<=', now - 365 * 24 * HOUR).limit(500).get();
  for (const d of old.docs) if (d.data().customerPhone) await d.ref.update({ customerPhone: null });
  const orgs = await migrateVenuesToOrgs().catch((err) => { console.error('org migration failed', err); return null; });
  return { expired, completed, reconciled, orgs };
}

/* ------------------------------------------------------------------ */
/* Competitions at venues                                              */
/* ------------------------------------------------------------------ */

async function loadComp(id: string) {
  const snap = await compRef(id).get();
  if (!snap.exists) throw notFound('Competition not found.');
  return { ...(snap.data() as Competition), id };
}

function compOrganizer(c: Competition, uid: string) {
  return c.ownerId === uid || (c.adminIds ?? []).includes(uid);
}

export async function linkCompetitionVenue(caller: Caller, competitionId: string, venueId: string | null) {
  const c = await loadComp(competitionId);
  if (!compOrganizer(c, caller.uid)) throw forbidden();
  if (venueId) {
    const v = await loadVenue(venueId);
    await requireCap(v, caller, 'settings');
    await compRef(competitionId).update({ venueId, venueName: v.name, venueSlug: v.slug, updatedAt: Date.now() });
  } else {
    await compRef(competitionId).update({ venueId: null, venueName: null, venueSlug: null, updatedAt: Date.now() });
  }
  await touchCompetition(competitionId);
  if (venueId) await touchVenue(venueId);
}

export async function autoSchedule(caller: Caller, competitionId: string, opts: z.output<typeof autoScheduleSchema>) {
  const c = await loadComp(competitionId);
  if (!compOrganizer(c, caller.uid)) throw forbidden();
  if (c.status !== 'active') throw badRequest('Start the competition first so fixtures exist.');
  const venue = await loadVenue(opts.venueId);
  await requireCap(venue, caller, 'settings');
  if (opts.windowTo <= opts.windowFrom) throw badRequest('The time window is empty.');

  const mSnap = await matchesRef(competitionId).get();
  const matches = mSnap.docs.map((d) => ({ ...(d.data() as Match), id: d.id }))
    .sort((a, b) => a.round - b.round || a.position - b.position);
  const todo = matches.filter((m) => ['scheduled', 'pending'].includes(m.status) && !m.slotDate && m.resetOf == null && !(m.homeDead || m.awayDead));
  const fixtures: FixtureInput[] = todo.map((m) => ({
    id: m.id,
    label: m.label,
    homeId: m.homeId,
    awayId: m.awayId,
    after: [m.homeFrom?.matchId, m.awayFrom?.matchId].filter((x): x is string => Boolean(x && todo.some((t) => t.id === x))),
  }));

  const dates = scheduleDates({ from: opts.from < todayIn(venue.timezone) ? todayIn(venue.timezone) : opts.from, weekdays: opts.weekdays, maxWeeks: 12 });
  const daySnaps = dates.length ? await adminDb.getAll(...dates.map((d) => dayRef(venue.id, d))) : [];
  const days: Record<string, DayDoc | null> = Object.fromEntries(dates.map((d, i) => [d, daySnaps[i]?.exists ? (daySnaps[i].data() as DayDoc) : null]));
  const team = opts.useTeamSlots && dates.length
    ? await teamSlotsFor(venue, competitionId, dates[0], dates[dates.length - 1])
    : { slots: [] as TeamSlot[], names: new Map<string, string>() };
  if (!opts.courtIds.length && !team.slots.length) {
    throw badRequest(opts.useTeamSlots ? 'No team has a regular booking linked to this league yet. Link them on the venue desk, or pick courts.' : 'Pick at least one court.');
  }
  const plan = placeFixtures(venue, fixtures, days, { ...opts, from: dates[0] ?? opts.from, maxWeeks: 12 }, Date.now(), team.slots);
  const planHash = sha256(JSON.stringify(plan.placed)).slice(0, 32);
  // "Airtel Strikers v Stanbic FC" when both teams are known, else the round label.
  const pSnap = await participantsRef(competitionId).get();
  const names = new Map(pSnap.docs.map((d) => [d.id, d.data().name as string]));
  const labels = new Map(matches.map((m) => [m.id, m.homeId && m.awayId && names.has(m.homeId) && names.has(m.awayId)
    ? `${names.get(m.homeId)} v ${names.get(m.awayId)}` : m.label]));

  if (!opts.apply) {
    return {
      planHash,
      placed: plan.placed.map((p) => ({ ...p, label: labels.get(p.matchId) ?? '', host: p.hostTeamId ? (team.names.get(p.hostTeamId) ?? names.get(p.hostTeamId) ?? 'A team') : null, slots: p.bookingIds?.length ?? 0 })),
      unplaced: plan.unplaced.map((id) => labels.get(id) ?? id),
      total: fixtures.length,
      teamSlots: team.slots.length,
    };
  }
  if (opts.planHash !== planHash) throw conflict('Availability changed since the preview. Preview again.');

  const byDate = new Map<string, typeof plan.placed>();
  for (const p of plan.placed) byDate.set(p.date, [...(byDate.get(p.date) ?? []), p]);
  const courtName = new Map(venue.courts.map((ct) => [ct.id, ct.name]));
  for (const [date, list] of byDate) {
    await adminDb.runTransaction(async (tx) => {
      const day = await readDay(tx, venue.id, date);
      const now = Date.now();
      const hosted = list.filter((p) => p.bookingIds?.length);
      const hostSnaps = await Promise.all(hosted.flatMap((p) => p.bookingIds!.map((id) => tx.get(bookingsRef(venue.id).doc(id)))));
      for (const h of hostSnaps) {
        const b = h.data() as Booking | undefined;
        if (!b || !ACTIVE_STATUSES.includes(b.status) || b.fixture) throw conflict('A team’s booking changed meanwhile. Preview again.');
      }
      for (const p of list) {
        if (p.bookingIds?.length) {
          const label = labels.get(p.matchId) ?? '';
          for (const id of p.bookingIds) tx.set(bookingsRef(venue.id).doc(id), { fixture: { competitionId, matchId: p.matchId, label: `${c.name}: ${label}` }, updatedAt: now }, { merge: true });
          continue;
        }
        if (findConflict(day.busy[p.courtId], { s: p.startMin, e: p.endMin }, now)) throw conflict('A court was booked meanwhile. Preview again.');
        day.busy[p.courtId] = upsert(day.busy[p.courtId], {
          s: p.startMin, e: p.endMin, k: 'fixture', ref: `${competitionId}/${p.matchId}`, label: `${c.name}: ${labels.get(p.matchId) ?? ''}`,
        });
      }
      writeDay(tx, venue.id, day);
      for (const p of list) {
        tx.update(matchesRef(competitionId).doc(p.matchId), {
          scheduledAt: p.startAt, endAt: p.endAt, venueId: venue.id, courtId: p.courtId, slotDate: p.date,
          venue: `${venue.name} · ${courtName.get(p.courtId) ?? 'Court'}`,
          hostBookingIds: p.bookingIds?.length ? p.bookingIds : null,
        });
      }
    });
  }
  await compRef(competitionId).update({ venueId: venue.id, venueName: venue.name, venueSlug: venue.slug, updatedAt: Date.now() });
  await touchCompetition(competitionId);
  await touchVenue(venue.id, [...byDate.keys()]);
  return { applied: plan.placed.length, unplaced: plan.unplaced.map((id) => labels.get(id) ?? id) };
}

/** Removes a match's interval from its venue day (manual reschedule or unlink). */
export async function releaseFixture(competitionId: string, m: Pick<Match, 'id' | 'venueId' | 'courtId' | 'slotDate' | 'hostBookingIds'>) {
  if (!m.venueId || !m.slotDate || !m.courtId) return;
  const venueId = m.venueId;
  const date = m.slotDate;
  if (m.hostBookingIds?.length) {
    // Played in teams' own bookings: they keep the slot, it just stops hosting the match.
    const batch = adminDb.batch();
    for (const id of m.hostBookingIds) batch.set(bookingsRef(venueId).doc(id), { fixture: null, updatedAt: Date.now() }, { merge: true });
    await batch.commit();
    await touchVenue(venueId, [date]);
    return;
  }
  await adminDb.runTransaction(async (tx) => {
    const day = await readDay(tx, venueId, date);
    day.busy[m.courtId!] = removeRef(day.busy[m.courtId!], `${competitionId}/${m.id}`);
    writeDay(tx, venueId, day);
  });
  await touchVenue(venueId, [date]);
}

/* ------------------------------------------------------------------ */
/* Photos                                                              */
/* ------------------------------------------------------------------ */

const photoDoc = (venueId: string, pid: string, size: 'lg' | 'md' | 'th') => adminDb.collection('venuePhotos').doc(`${venueId}_${pid}_${size}`);

export async function addPhoto(
  caller: Caller,
  venueId: string,
  input: { lg: Uint8Array; md: Uint8Array; th: Uint8Array; lqip: string; color: string; w: number; h: number; alt: string },
) {
  const v = await loadVenue(venueId);
  await requireCap(v, caller, 'settings');
  const { sniffImage } = await import('@/lib/venues/photos');
  const types = { lg: sniffImage(input.lg), md: sniffImage(input.md), th: sniffImage(input.th) };
  if (!types.lg || !types.md || !types.th) throw badRequest('Photos must be WebP or JPEG.');
  for (const k of ['lg', 'md', 'th'] as const) if (input[k].byteLength > VENUE_LIMITS.photoBytes[k]) throw badRequest('That photo is too large.');
  // Rendered as an image source on public pages: strict shape and size.
  if (!/^data:image\/(webp|jpeg);base64,[A-Za-z0-9+/=]{20,2700}$/.test(input.lqip)) throw badRequest('Invalid preview.');
  if (!/^#[0-9a-f]{6}$/i.test(input.color)) throw badRequest('Invalid colour.');
  if ((v.photos ?? []).length >= VENUE_LIMITS.photos) throw badRequest(`Up to ${VENUE_LIMITS.photos} photos.`);
  await rateLimit(`photo:${venueId}`, 30, 24 * HOUR);
  const id = randomSuffix(10);
  await Promise.all((['lg', 'md', 'th'] as const).map((k) => photoDoc(venueId, id, k).set({ data: Buffer.from(input[k]), type: types[k], createdAt: Date.now() })));
  const photo = {
    id, w: Math.round(input.w), h: Math.round(input.h), color: input.color.toLowerCase(), lqip: input.lqip, alt: input.alt.slice(0, 120),
    bytes: { lg: input.lg.byteLength, md: input.md.byteLength, th: input.th.byteLength },
  };
  await adminDb.runTransaction(async (tx) => {
    const fresh = await loadVenue(venueId, tx);
    tx.update(venueRef(venueId), { photos: [...(fresh.photos ?? []), photo].slice(0, VENUE_LIMITS.photos), updatedAt: Date.now() });
  });
  await touchVenue(venueId);
  return photo;
}

export async function deletePhoto(caller: Caller, venueId: string, pid: string) {
  const v = await loadVenue(venueId);
  await requireCap(v, caller, 'settings');
  await venueRef(venueId).update({ photos: (v.photos ?? []).filter((p) => p.id !== pid), updatedAt: Date.now() });
  await Promise.all((['lg', 'md', 'th'] as const).map((k) => photoDoc(venueId, pid, k).delete()));
  await touchVenue(venueId);
}

export async function updatePhotos(caller: Caller, venueId: string, order: string[], alts: Record<string, string>) {
  const v = await loadVenue(venueId);
  await requireCap(v, caller, 'settings');
  const byId = new Map((v.photos ?? []).map((p) => [p.id, p]));
  const ordered = [...order.filter((id) => byId.has(id)), ...(v.photos ?? []).map((p) => p.id).filter((id) => !order.includes(id))]
    .map((id) => ({ ...byId.get(id)!, ...(alts[id] !== undefined ? { alt: alts[id].slice(0, 120) } : {}) }));
  await venueRef(venueId).update({ photos: ordered, updatedAt: Date.now() });
  await touchVenue(venueId);
}

export async function getPhotoBytes(venueId: string, pid: string, size: 'lg' | 'md' | 'th') {
  const snap = await photoDoc(venueId, pid, size).get();
  if (!snap.exists) throw notFound('Photo not found.');
  const d = snap.data() as { data: Buffer; type: string };
  return { data: d.data, type: d.type };
}
