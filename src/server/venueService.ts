import 'server-only';
import { randomUUID } from 'node:crypto';
import { FieldValue, type Transaction } from 'firebase-admin/firestore';
import type { z } from 'zod';
import type { Competition, Match } from '@/lib/models';
import type {
  autoScheduleSchema, blockSchema, collectSchema, connectPaymentsSchema, createBookingSchema, createVenueSchema,
  moveBookingSchema, recordPaymentSchema, seriesSchema, updateVenueSchema,
} from '@/lib/schemas';
import {
  ACTIVE_STATUSES, depositFor, expandWeekly, findConflict, localToUtc, normalizePhone, placeFixtures, priceBooking,
  removeRef, scheduleDates, SlotError, todayIn, upsert, validateSlot, VENUE_LIMITS,
  type Booking, type BookingStatus, type DayDoc, type FixtureInput, type Interval, type PaymentEntry, type Venue,
} from '@/lib/venues';
import type { Caller } from './auth';
import { adminDb } from './firebaseAdmin';
import { badRequest, conflict, forbidden, HttpError, notFound } from './http';
import { joinCode, randomSuffix, searchKeywords, secretToken, sha256, slugify } from './ids';
import { PaymentError, providerFor, type Network } from './payments';
import { decryptCreds, encryptCreds } from './payments/secrets';
import { compRef, matchesRef, participantsRef } from './repo';
import { rateLimit, touchCompetition } from './shared';
import {
  bookingsRef, dayRef, paymentsRef, seriesRef, touchVenue, VENUE_COLLECTIONS, venueRef,
} from './venueRepo';

const MIN = 60 * 1000;
const HOUR = 60 * MIN;

/* ------------------------------------------------------------------ */
/* Roles                                                               */
/* ------------------------------------------------------------------ */

export type VenueRole = 'owner' | 'manager' | 'staff';
const RANK: Record<VenueRole, number> = { staff: 1, manager: 2, owner: 3 };

export function roleOf(v: Pick<Venue, 'ownerId' | 'managerIds' | 'staffIds'>, uid: string | null | undefined): VenueRole | null {
  if (!uid) return null;
  if (v.ownerId === uid) return 'owner';
  if ((v.managerIds ?? []).includes(uid)) return 'manager';
  if ((v.staffIds ?? []).includes(uid)) return 'staff';
  return null;
}

function requireRole(v: Venue, caller: Caller, min: VenueRole): VenueRole {
  const role = roleOf(v, caller.uid);
  if (!role || RANK[role] < RANK[min]) {
    throw forbidden(min === 'staff' ? 'Only venue staff can do that.' : `Only a venue ${min} can do that.`);
  }
  return role;
}

async function loadVenue(id: string, tx?: Transaction): Promise<Venue> {
  const snap = tx ? await tx.get(venueRef(id)) : await venueRef(id).get();
  if (!snap.exists) throw notFound('Venue not found.');
  return { ...(snap.data() as Venue), id };
}

function actorName(caller: Caller | null, v: Venue) {
  if (!caller) return 'Amangalo';
  if (caller.uid === v.ownerId) return v.ownerName || caller.name;
  return caller.isAnonymous ? 'Staff' : caller.name;
}

function entry(caller: Caller | null, v: Venue, action: string, note?: string) {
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
        const venue: Omit<Venue, 'id'> & { keywords: string[] } = {
          slug, code, name: input.name, area: input.area, city: input.city, address: '', description: '',
          sports: input.sports, phone: input.phone, whatsapp: input.phone, timezone: 'Africa/Lusaka', slotMinutes: 60,
          hours: input.hours ?? defaultHours(), closures: [], courts, priceRules: [],
          bookingMode: 'request', holdMinutes: 60, advanceDays: 30, cancelCutoffHours: 6, deposit: null, payTo: input.phone,
          paymentsConnected: false, paymentProvider: null,
          ownerId: caller.uid, ownerName: caller.isAnonymous ? 'Venue owner' : caller.name, ownerIsAnonymous: caller.isAnonymous,
          managerIds: [], staffIds: [], visibility: 'public', status: 'active', createdAt: now, updatedAt: now,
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
  const role = requireRole(v, caller, 'manager');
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
  requireRole(v, caller, 'owner');
  await adminDb.recursiveDelete(venueRef(id));
  await Promise.all([
    adminDb.collection(VENUE_COLLECTIONS.venueSlugs).doc(v.slug).delete(),
    adminDb.collection(VENUE_COLLECTIONS.venueCodes).doc(v.code).delete(),
    adminDb.collection(VENUE_COLLECTIONS.venueSecrets).doc(id).delete(),
    ...(v.photos ?? []).flatMap((p) => (['lg', 'md', 'th'] as const).map((k) => photoDoc(id, p.id, k).delete())),
  ]);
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
    label: b.kind === 'block' ? b.customerName : undefined,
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
}

export async function createBooking(caller: Caller, venueId: string, input: z.output<typeof createBookingSchema>, opts: CreateOpts = {}) {
  const now = Date.now();
  const venue = await loadVenue(venueId);
  const role = roleOf(venue, caller.uid);
  const staff = Boolean(role);
  if (!staff) {
    if (venue.status !== 'active') throw badRequest('This venue is not taking bookings right now.');
    if (input.source !== 'online' || input.payment || input.priceOverride) throw forbidden('Only venue staff can do that.');
    if (!input.customerPhone || !normalizePhone(input.customerPhone)) throw badRequest('Add a phone number so the venue can reach you.');
    await rateLimit(`book:${caller.uid}`, 10, HOUR);
  }
  const { court, startAt, endAt } = asSlotError(() => validateSlot(venue, input, now, { staff }));
  const priced = priceBooking(venue, court, input.date, input.startMin, input.endMin);
  const price = input.priceOverride ? input.priceOverride.amount : priced.total;
  const depositDue = opts.kind === 'block' ? 0 : depositFor(venue, price);

  let status: BookingStatus;
  if (staff || opts.kind === 'block') status = 'confirmed';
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
      priceLines: priced.lines,
      priceOverride: input.priceOverride ?? null,
      depositDue,
      paid: payments.reduce((a, p) => a + p.amount, 0),
      payments,
      holdExpiresAt: status === 'pending' || status === 'awaiting_payment' ? holdUntil(venue, startAt, now) : null,
      seriesId: opts.seriesId ?? null,
      note: input.note,
      checkedInAt: null,
      cancelReason: null,
      history: [entry(caller, venue, staff ? (opts.kind === 'block' ? 'blocked' : 'booked') : 'requested')],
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

  if (result.created) await touchVenue(venueId, [input.date]);
  return { id: result.booking.id, code: result.booking.code, status: result.booking.status, token: result.token, price: result.booking.price, depositDue: result.booking.depositDue };
}

type Mutator = (b: Booking, venue: Venue, day: DayDoc, now: number) => void | Promise<void>;

/** Loads booking + day in a transaction, applies `mutate`, writes both back. */
async function mutateBooking(venueId: string, bookingId: string, mutate: Mutator, extraDates: string[] = []) {
  const now = Date.now();
  const touched = new Set<string>(extraDates);
  const out = await adminDb.runTransaction(async (tx) => {
    const venue = await loadVenue(venueId, tx);
    const snap = await tx.get(bookingsRef(venueId).doc(bookingId));
    if (!snap.exists) throw notFound('Booking not found.');
    const b = { ...(snap.data() as Booking), id: bookingId };
    const day = await readDay(tx, venueId, b.date);
    await mutate(b, venue, day, now);
    b.updatedAt = now;
    if (ACTIVE_STATUSES.includes(b.status)) day.busy[b.courtId] = upsert(day.busy[b.courtId], intervalFor(b));
    else if (b.status === 'completed' || b.status === 'no_show') { /* keep history in the past day */ }
    else day.busy[b.courtId] = removeRef(day.busy[b.courtId], b.id);
    writeDay(tx, venueId, day);
    tx.set(bookingsRef(venueId).doc(bookingId), bookingDoc(b), { merge: true });
    touched.add(b.date);
    return b;
  });
  await touchVenue(venueId, [...touched]);
  return out;
}

export async function acceptBooking(caller: Caller, venueId: string, bookingId: string) {
  return mutateBooking(venueId, bookingId, (b, venue, day, now) => {
    requireRole(venue, caller, 'staff');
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
  return mutateBooking(venueId, bookingId, (b, venue) => {
    requireRole(venue, caller, 'staff');
    if (b.status !== 'pending' && b.status !== 'awaiting_payment') throw badRequest('Only open requests can be declined.');
    b.status = 'declined';
    b.cancelReason = reason || null;
    b.holdExpiresAt = null;
    b.history = withHistory(b, entry(caller, venue, 'declined', reason));
  });
}

/** Staff can always cancel; a customer only before the venue's cutoff. */
export async function cancelBooking(caller: Caller | null, venueId: string, bookingId: string, reason: string, asCustomer = false) {
  return mutateBooking(venueId, bookingId, (b, venue, _day, now) => {
    const staff = caller ? roleOf(venue, caller.uid) : null;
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
  return mutateBooking(venueId, bookingId, (b, venue, _day, now) => {
    requireRole(venue, caller, 'staff');
    if (b.status !== 'confirmed') throw badRequest('Only confirmed bookings can be marked no-show.');
    if (now < b.startAt + 10 * MIN) throw badRequest('You can mark a no-show 10 minutes after the start.');
    b.status = 'no_show';
    b.history = withHistory(b, entry(caller, venue, 'no_show'));
  });
}

export async function checkIn(caller: Caller, venueId: string, bookingId: string) {
  return mutateBooking(venueId, bookingId, (b, venue, _day, now) => {
    requireRole(venue, caller, 'staff');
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
  return mutateBooking(venueId, bookingId, (b, venue, _day, now) => {
    requireRole(venue, caller, input.amount < 0 ? 'manager' : 'staff');
    if (b.kind === 'block') throw badRequest('Blocks have no payments.');
    applyPayment(b, venue, { id: randomSuffix(8), at: now, by: caller.uid, byName: actorName(caller, venue), amount: input.amount, method: input.method, ref: input.ref });
  });
}

export async function voidPayment(caller: Caller, venueId: string, bookingId: string, paymentId: string, reason: string) {
  return mutateBooking(venueId, bookingId, (b, venue) => {
    requireRole(venue, caller, 'manager');
    const p = b.payments.find((x) => x.id === paymentId);
    if (!p || p.voided) throw notFound('Payment not found.');
    p.voided = true;
    p.voidReason = reason;
    b.paid = b.payments.filter((x) => !x.voided).reduce((a, x) => a + x.amount, 0);
    b.history = withHistory(b, entry(caller, venue, 'payment_voided', `K${p.amount}: ${reason}`));
  });
}

export async function moveBooking(caller: Caller, venueId: string, bookingId: string, to: z.output<typeof moveBookingSchema>) {
  const now = Date.now();
  const out = await adminDb.runTransaction(async (tx) => {
    const venue = await loadVenue(venueId, tx);
    requireRole(venue, caller, 'staff');
    const snap = await tx.get(bookingsRef(venueId).doc(bookingId));
    if (!snap.exists) throw notFound('Booking not found.');
    const b = { ...(snap.data() as Booking), id: bookingId };
    if (!ACTIVE_STATUSES.includes(b.status)) throw badRequest('This booking is no longer active.');
    const { court, startAt, endAt } = asSlotError(() => validateSlot(venue, to, now, { staff: true }));
    const fromDay = await readDay(tx, venueId, b.date);
    const toDay = to.date === b.date ? fromDay : await readDay(tx, venueId, to.date);
    if (findConflict(toDay.busy[to.courtId], { s: to.startMin, e: to.endMin }, now, b.id)) throw conflict('That slot is taken.');
    const oldDate = b.date;
    fromDay.busy[b.courtId] = removeRef(fromDay.busy[b.courtId], b.id);
    const priced = priceBooking(venue, court, to.date, to.startMin, to.endMin);
    Object.assign(b, {
      courtId: to.courtId, date: to.date, startMin: to.startMin, endMin: to.endMin, startAt, endAt,
      price: b.priceOverride ? b.priceOverride.amount : priced.total,
      priceLines: priced.lines,
      updatedAt: now,
    });
    b.history = withHistory(b, entry(caller, venue, 'moved'));
    toDay.busy[to.courtId] = upsert(toDay.busy[to.courtId], intervalFor(b));
    writeDay(tx, venueId, fromDay);
    if (toDay !== fromDay) writeDay(tx, venueId, toDay);
    tx.set(bookingsRef(venueId).doc(bookingId), bookingDoc(b), { merge: true });
    return { b, oldDate };
  });
  await touchVenue(venueId, [out.oldDate, out.b.date]);
  return out.b;
}

/* ------------------------------------------------------------------ */
/* Blocks (maintenance, private events, power cuts)                    */
/* ------------------------------------------------------------------ */

const BLOCK_LABEL = { maintenance: 'Maintenance', private_event: 'Private event', power_cut: 'Power cut', other: 'Blocked' } as const;

export async function createBlock(caller: Caller, venueId: string, input: z.output<typeof blockSchema>) {
  const now = Date.now();
  const venue = await loadVenue(venueId);
  requireRole(venue, caller, 'staff');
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

export async function createSeries(caller: Caller, venueId: string, input: z.output<typeof seriesSchema>) {
  const venue = await loadVenue(venueId);
  requireRole(venue, caller, 'staff');
  const { dates, skipped } = expandWeekly(venue, { ...input, until: input.until, weeks: input.weeks });
  const sid = seriesRef(venueId).doc().id;
  const booked: string[] = [];
  const conflicts: { date: string; reason: string }[] = [...skipped];
  for (const date of dates) {
    try {
      await createBooking(caller, venueId, {
        requestId: `${sid}-${date.replace(/-/g, '')}`,
        courtId: input.courtId, date, startMin: input.startMin, endMin: input.endMin,
        customerName: input.customerName, customerPhone: input.customerPhone ?? null, source: 'phone', note: 'Weekly booking',
      }, { source: 'series', seriesId: sid, internal: true });
      booked.push(date);
    } catch (err) {
      conflicts.push({ date, reason: err instanceof HttpError ? err.message : 'Could not book' });
    }
  }
  await seriesRef(venueId).doc(sid).set({
    ...input, createdBy: caller.uid, createdAt: Date.now(), active: true, materialisedTo: dates[dates.length - 1] ?? input.from,
  });
  return { seriesId: sid, booked, conflicts };
}

/* ------------------------------------------------------------------ */
/* Team                                                                */
/* ------------------------------------------------------------------ */

export async function createVenueInvite(caller: Caller, venueId: string, role: 'manager' | 'staff') {
  const v = await loadVenue(venueId);
  requireRole(v, caller, role === 'manager' ? 'owner' : 'manager');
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
    const inv = snap.data() as { venueId: string; role: 'manager' | 'staff'; used: boolean; expiresAt: number };
    if (inv.used || inv.expiresAt < Date.now()) throw forbidden('This invite has been used or has expired.');
    const v = await loadVenue(inv.venueId, tx);
    tx.update(ref, { used: true, usedBy: caller.uid });
    if (!roleOf(v, caller.uid)) {
      tx.update(venueRef(v.id), { [inv.role === 'manager' ? 'managerIds' : 'staffIds']: FieldValue.arrayUnion(caller.uid), updatedAt: Date.now() });
    }
    return v;
  });
  await touchVenue(venue.id);
  return { slug: venue.slug };
}

export async function removeVenueMember(caller: Caller, venueId: string, uid: string) {
  const v = await loadVenue(venueId);
  if (caller.uid !== uid) requireRole(v, caller, (v.managerIds ?? []).includes(uid) ? 'owner' : 'manager');
  await venueRef(venueId).update({
    managerIds: (v.managerIds ?? []).filter((x) => x !== uid),
    staffIds: (v.staffIds ?? []).filter((x) => x !== uid),
    updatedAt: Date.now(),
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
  const role = requireRole(venue, caller, 'staff');
  const [daySnap, bookings, requests] = await Promise.all([
    dayRef(venueId, date).get(),
    bookingsRef(venueId).where('date', '==', date).get(),
    bookingsRef(venueId).where('status', 'in', ['pending', 'awaiting_payment']).limit(50).get(),
  ]);
  const now = Date.now();
  const list = bookings.docs.map((d) => publicBooking({ ...(d.data() as Booking), id: d.id }));
  const open = requests.docs
    .map((d) => publicBooking({ ...(d.data() as Booking), id: d.id }))
    .filter((b) => (b.holdExpiresAt ?? Infinity) > now)
    .sort((a, b) => a.startAt - b.startAt);
  return { role, day: daySnap.exists ? (daySnap.data() as DayDoc) : { date, busy: {}, updatedAt: 0 }, bookings: list, requests: open };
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
  const staff = caller != null && roleOf(venue, caller.uid) != null;
  if (!byToken && !byUid && !staff) throw forbidden('Open this booking from your booking link.');
  const b = publicBooking({ ...raw, id: bookingId });
  return {
    venue: {
      id: venue.id, slug: venue.slug, name: venue.name, address: venue.address, area: venue.area, whatsapp: venue.whatsapp, phone: venue.phone,
      courts: venue.courts.map((c) => ({ id: c.id, name: c.name })), payTo: venue.payTo, paymentsConnected: venue.paymentsConnected,
      cancelCutoffHours: venue.cancelCutoffHours, timezone: venue.timezone,
    },
    booking: b,
    canCancel: ACTIVE_STATUSES.includes(b.status) && (b.status !== 'confirmed' || b.startAt - venue.cancelCutoffHours * HOUR > Date.now()),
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
  const [o, m, s] = await Promise.all([
    col.where('ownerId', '==', caller.uid).limit(20).get(),
    col.where('managerIds', 'array-contains', caller.uid).limit(20).get(),
    col.where('staffIds', 'array-contains', caller.uid).limit(20).get(),
  ]);
  const seen = new Map<string, { id: string; slug: string; name: string; role: VenueRole; area: string; courts: { id: string; name: string; active: boolean }[] }>();
  for (const [docs, role] of [[o.docs, 'owner'], [m.docs, 'manager'], [s.docs, 'staff']] as const) {
    for (const d of docs) {
      const v = d.data() as Venue;
      if (!seen.has(d.id)) seen.set(d.id, { id: d.id, slug: v.slug, name: v.name, area: v.area, role, courts: v.courts.map((c) => ({ id: c.id, name: c.name, active: c.active })) });
    }
  }
  return [...seen.values()];
}

/* ------------------------------------------------------------------ */
/* Mobile-money deposits                                               */
/* ------------------------------------------------------------------ */

export async function connectPayments(caller: Caller, venueId: string, input: z.output<typeof connectPaymentsSchema>) {
  const v = await loadVenue(venueId);
  requireRole(v, caller, 'owner');
  const provider = providerFor(input.provider);
  if (!provider) throw badRequest('That payment provider is not available.');
  const creds = { apiKey: input.apiKey, webhookSecret: input.webhookSecret, accountId: input.accountId };
  try {
    await provider.testCredentials(creds);
  } catch (err) {
    throw badRequest(err instanceof Error ? `Could not connect: ${err.message}` : 'Could not connect.');
  }
  await adminDb.collection(VENUE_COLLECTIONS.venueSecrets).doc(venueId).set({ provider: input.provider, creds: encryptCreds(creds), updatedAt: Date.now() });
  await venueRef(venueId).update({ paymentsConnected: true, paymentProvider: input.provider, updatedAt: Date.now() });
  await touchVenue(venueId);
}

export async function disconnectPayments(caller: Caller, venueId: string) {
  const v = await loadVenue(venueId);
  requireRole(v, caller, 'owner');
  await adminDb.collection(VENUE_COLLECTIONS.venueSecrets).doc(venueId).delete();
  await venueRef(venueId).update({ paymentsConnected: false, paymentProvider: null, updatedAt: Date.now() });
  await touchVenue(venueId);
}

async function venueCreds(venueId: string) {
  const snap = await adminDb.collection(VENUE_COLLECTIONS.venueSecrets).doc(venueId).get();
  if (!snap.exists) throw badRequest('This venue has not connected mobile-money payments.');
  const data = snap.data() as { provider: 'pawapay' | 'fake'; creds: string };
  const provider = providerFor(data.provider);
  if (!provider) throw badRequest('This venue’s payment provider is not available.');
  return { provider, creds: decryptCreds(data.creds) };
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
  const staff = caller ? roleOf(venue, caller.uid) : null;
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

  const { provider, creds } = await venueCreds(venueId);
  const paymentId = randomUUID();
  const now = Date.now();
  await paymentsRef(venueId).doc(paymentId).set({
    bookingId, amount, phone, network: input.network, provider: provider.id, providerRef: null, status: 'pending', createdAt: now, settledAt: null,
    requestedBy: caller?.uid ?? null,
  });
  await adminDb.collection('paymentRefs').doc(paymentId).set({ venueId, createdAt: now });
  try {
    const res = await provider.requestCollection(creds, {
      reference: paymentId,
      amount,
      phone,
      network: input.network as Network,
      description: `${venue.name} ${b.code}`,
      callbackUrl: `${opts.origin}/api/payments/webhook/${provider.id}?v=${venueId}`,
    });
    await paymentsRef(venueId).doc(paymentId).update({ providerRef: res.providerRef, status: res.status });
    if (b.status === 'awaiting_payment') {
      // Give the customer time to approve the prompt.
      await mutateBooking(venueId, bookingId, (bk, v, _d, n) => {
        if (bk.status === 'awaiting_payment') bk.holdExpiresAt = Math.max(bk.holdExpiresAt ?? 0, holdUntil(v, bk.startAt, n, 15 * MIN));
      });
    }
  } catch (err) {
    await paymentsRef(venueId).doc(paymentId).update({ status: 'failed' });
    throw badRequest(err instanceof PaymentError ? err.message : 'Could not start the payment. Try again.');
  }
  return { paymentId, amount };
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
    const p = pSnap.data() as { bookingId: string; amount: number; network: string; status: string; providerRef: string | null };
    if (p.status === 'successful' || p.status === 'failed') return;
    const bSnap = await tx.get(bookingsRef(venueId).doc(p.bookingId));
    const b = { ...(bSnap.data() as Booking), id: p.bookingId };
    const day = await readDay(tx, venueId, b.date);
    tx.update(ref, { status, settledAt: Date.now() });
    changed = true;
    if (status !== 'successful') return;
    applyPayment(b, venue, {
      id: paymentId.slice(0, 12), at: Date.now(), by: null, byName: 'Mobile money', amount: p.amount, method: 'online', ref: `${p.network.toUpperCase()} ${paymentId.slice(0, 8)}`,
    });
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
  const p = snap.data() as { status: 'pending' | 'successful' | 'failed'; providerRef: string | null; createdAt: number };
  if (p.status !== 'pending') return { status: p.status };
  const { provider, creds } = await venueCreds(venueId);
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
  const { creds } = await venueCreds(venueId);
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
  return { expired, completed, reconciled };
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
    requireRole(v, caller, 'manager');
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
  requireRole(venue, caller, 'manager');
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
  const plan = placeFixtures(venue, fixtures, days, { ...opts, from: dates[0] ?? opts.from, maxWeeks: 12 }, Date.now());
  const planHash = sha256(JSON.stringify(plan.placed)).slice(0, 32);
  // "Airtel Strikers v Stanbic FC" when both teams are known, else the round label.
  const pSnap = await participantsRef(competitionId).get();
  const names = new Map(pSnap.docs.map((d) => [d.id, d.data().name as string]));
  const labels = new Map(matches.map((m) => [m.id, m.homeId && m.awayId && names.has(m.homeId) && names.has(m.awayId)
    ? `${names.get(m.homeId)} v ${names.get(m.awayId)}` : m.label]));

  if (!opts.apply) {
    return { planHash, placed: plan.placed.map((p) => ({ ...p, label: labels.get(p.matchId) ?? '' })), unplaced: plan.unplaced.map((id) => labels.get(id) ?? id), total: fixtures.length };
  }
  if (opts.planHash !== planHash) throw conflict('Availability changed since the preview. Preview again.');

  const byDate = new Map<string, typeof plan.placed>();
  for (const p of plan.placed) byDate.set(p.date, [...(byDate.get(p.date) ?? []), p]);
  const courtName = new Map(venue.courts.map((ct) => [ct.id, ct.name]));
  for (const [date, list] of byDate) {
    await adminDb.runTransaction(async (tx) => {
      const day = await readDay(tx, venue.id, date);
      const now = Date.now();
      for (const p of list) {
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
export async function releaseFixture(competitionId: string, m: Pick<Match, 'id' | 'venueId' | 'courtId' | 'slotDate'>) {
  if (!m.venueId || !m.slotDate || !m.courtId) return;
  const venueId = m.venueId;
  const date = m.slotDate;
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
  requireRole(v, caller, 'manager');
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
  requireRole(v, caller, 'manager');
  await venueRef(venueId).update({ photos: (v.photos ?? []).filter((p) => p.id !== pid), updatedAt: Date.now() });
  await Promise.all((['lg', 'md', 'th'] as const).map((k) => photoDoc(venueId, pid, k).delete()));
  await touchVenue(venueId);
}

export async function updatePhotos(caller: Caller, venueId: string, order: string[], alts: Record<string, string>) {
  const v = await loadVenue(venueId);
  requireRole(v, caller, 'manager');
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
