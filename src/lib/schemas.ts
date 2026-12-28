import { z } from 'zod';
import { FORMATS, LIMITS } from './models';

const name = z.string().trim().min(1, 'is required').max(LIMITS.nameMax);
const participantName = z.string().trim().min(1).max(LIMITS.participantNameMax);
const score = z.number().finite().min(0).max(1_000_000);

export const settingsSchema = z.object({
  points: z.object({ win: z.number().min(0).max(100), draw: z.number().min(0).max(100), loss: z.number().min(-100).max(100) }),
  tiebreakers: z.array(z.enum(['points', 'gd', 'gf', 'wins', 'h2h'])).max(5),
  legs: z.union([z.literal(1), z.literal(2)]),
  thirdPlace: z.boolean(),
  grandFinalReset: z.boolean(),
  sort: z.enum(['highest', 'lowest']),
  aggregate: z.enum(['best', 'total']),
  reporting: z.enum(['organizer', 'players']),
  entryFee: z.object({ amount: z.number().min(0).max(1_000_000), currency: z.literal('ZMW'), payTo: z.string().trim().max(80) }).nullable(),
  scoreLabel: z.string().trim().min(1).max(20),
}).partial();

export const createCompetitionSchema = z.object({
  name,
  description: z.string().trim().max(500).optional().default(''),
  format: z.enum(FORMATS),
  templateId: z.string().max(40).nullable().optional(),
  visibility: z.enum(['public', 'unlisted']).default('public'),
  registration: z.enum(['closed', 'open', 'approval']).default('closed'),
  participants: z.array(participantName).max(LIMITS.maxParticipants).default([]),
  settings: settingsSchema.optional(),
});
export type CreateCompetitionInput = z.input<typeof createCompetitionSchema>;

export const updateCompetitionSchema = z.object({
  name: name.optional(),
  description: z.string().trim().max(500).optional(),
  visibility: z.enum(['public', 'unlisted']).optional(),
  registration: z.enum(['closed', 'open', 'approval']).optional(),
  settings: settingsSchema.optional(),
});

export const addParticipantsSchema = z.object({ names: z.array(participantName).min(1).max(LIMITS.maxParticipants) });
export const updateParticipantSchema = z.object({ name: participantName.optional(), paid: z.boolean().optional() });
export const seedOrderSchema = z.object({ order: z.array(z.string().min(1)).max(LIMITS.maxParticipants) });

export const resultSchema = z.object({
  homeScore: score,
  awayScore: score,
  winnerId: z.string().nullable().optional(),
});
export const disputeSchema = z.object({ note: z.string().trim().max(280).default('') });
export const scheduleSchema = z.object({
  scheduledAt: z.number().int().positive().nullable(),
  venue: z.string().trim().max(80).nullable(),
});
export const scoreEntrySchema = z.object({
  participantId: z.string().min(1),
  value: z.number().finite().min(-1_000_000).max(1_000_000),
  note: z.string().trim().max(120).default(''),
});
export const joinSchema = z.object({ name: participantName });
export const claimSchema = z.object({ token: z.string().min(10).max(200) });
export const followSchema = z.object({ competitionId: z.string().min(1), follow: z.boolean() });
export const profileSchema = z.object({
  displayName: z.string().trim().min(1).max(40).optional(),
  firstName: z.string().trim().max(40).optional(),
  lastName: z.string().trim().max(40).optional(),
  phone: z.string().trim().max(20).optional(),
  city: z.string().trim().max(40).optional(),
  country: z.string().trim().max(40).optional(),
});
export const syncSchema = z.object({ anonToken: z.string().max(4096).optional() });
export const eventSchema = z.object({
  name: z.string().regex(/^[a-z_]{2,40}$/),
  props: z.record(z.union([z.string().max(100), z.number(), z.boolean()])).optional(),
});

/* ------------------------------------------------------------------ */
/* Venues                                                              */
/* ------------------------------------------------------------------ */

const minute = z.number().int().min(0).max(1800);
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'must be YYYY-MM-DD');
const phone = z.string().trim().max(20).regex(/^[+\d\s()-]*$/, 'must be a phone number');
const kwacha = z.number().finite().min(0).max(100_000);
const sport = z.enum(['football', 'futsal', 'basketball', 'netball', 'volleyball', 'tennis', 'padel', 'pool', 'gaming', 'other']);

export const courtSchema = z.object({
  id: z.string().min(1).max(20).optional(),
  name: z.string().trim().min(1).max(30),
  sport,
  surface: z.string().trim().max(30).default(''),
  lit: z.boolean().default(false),
  baseRate: kwacha,
  active: z.boolean().default(true),
});

export const priceRuleSchema = z.object({
  id: z.string().min(1).max(20).optional(),
  name: z.string().trim().min(1).max(30),
  courtIds: z.array(z.string().max(20)).max(12).nullable(),
  days: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  fromMin: minute,
  toMin: minute,
  rate: kwacha,
}).refine((r) => r.toMin > r.fromMin, { message: 'end must be after start', path: ['toMin'] });

const hoursSchema = z.array(z.object({ open: minute, close: minute }).refine((h) => h.close > h.open, 'close must be after open').nullable()).length(7);

const depositRule = z.union([
  z.object({ kind: z.literal('percent'), value: z.number().min(1).max(100) }),
  z.object({ kind: z.literal('fixed'), value: kwacha }),
]);

export const createVenueSchema = z.object({
  name: z.string().trim().min(2).max(60),
  area: z.string().trim().max(60).default(''),
  city: z.string().trim().max(40).default('Lusaka'),
  sports: z.array(sport).min(1).max(6),
  courtCount: z.number().int().min(1).max(12),
  courtSport: sport,
  rate: kwacha,
  hours: hoursSchema,
  phone: phone.default(''),
  deposit: depositRule.nullable().default(null),
});

const planSchema = z.object({
  id: z.string().max(20).optional(),
  name: z.string().trim().min(1).max(40),
  price: kwacha.min(1),
  period: z.enum(['week', 'month', 'year']),
  perks: z.object({ memberRatePct: z.number().int().min(0).max(50), noDeposit: z.boolean() }),
  active: z.boolean().default(true),
});

export const updateVenueSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  area: z.string().trim().max(60).optional(),
  city: z.string().trim().max(40).optional(),
  address: z.string().trim().max(120).optional(),
  description: z.string().trim().max(500).optional(),
  sports: z.array(sport).min(1).max(6).optional(),
  phone: phone.optional(),
  whatsapp: phone.optional(),
  slotMinutes: z.union([z.literal(30), z.literal(60)]).optional(),
  hours: hoursSchema.optional(),
  closures: z.array(z.object({ from: dateStr, to: dateStr, note: z.string().trim().max(60) })).max(20).optional(),
  courts: z.array(courtSchema).min(1).max(12).optional(),
  priceRules: z.array(priceRuleSchema).max(20).optional(),
  bookingMode: z.enum(['request', 'instant']).optional(),
  holdMinutes: z.number().int().min(15).max(24 * 60).optional(),
  advanceDays: z.number().int().min(1).max(90).optional(),
  cancelCutoffHours: z.number().int().min(0).max(168).optional(),
  deposit: depositRule.nullable().optional(),
  payTo: z.string().trim().max(80).optional(),
  visibility: z.enum(['public', 'unlisted']).optional(),
  status: z.enum(['active', 'paused']).optional(),
  features: z.object({ classes: z.boolean(), memberships: z.boolean(), checkIn: z.boolean() }).optional(),
  plans: z.array(planSchema).max(8).optional(),
});

export const createBookingSchema = z.object({
  requestId: z.string().regex(/^[A-Za-z0-9_-]{12,40}$/),
  courtId: z.string().min(1).max(20),
  date: dateStr,
  startMin: minute,
  endMin: minute,
  customerName: z.string().trim().min(1).max(40),
  customerPhone: phone.optional().nullable(),
  source: z.enum(['walk_in', 'phone', 'whatsapp', 'online']).default('online'),
  note: z.string().trim().max(200).default(''),
  payment: z.object({ amount: kwacha, method: z.enum(['cash', 'mtn', 'airtel', 'zamtel', 'bank', 'other']), ref: z.string().trim().max(40).default('') }).optional(),
  priceOverride: z.object({ amount: kwacha, reason: z.string().trim().min(1).max(80) }).optional(),
});

export const blockSchema = z.object({
  requestId: z.string().regex(/^[A-Za-z0-9_-]{12,40}$/),
  courtIds: z.array(z.string().max(20)).min(1).max(12),
  date: dateStr,
  startMin: minute,
  endMin: minute,
  reason: z.enum(['maintenance', 'private_event', 'power_cut', 'other']),
  note: z.string().trim().max(80).default(''),
  cancelAffected: z.boolean().default(false),
});

export const recordPaymentSchema = z.object({
  amount: z.number().finite().min(-100_000).max(100_000).refine((n) => n !== 0, 'cannot be zero'),
  method: z.enum(['cash', 'mtn', 'airtel', 'zamtel', 'bank', 'other']),
  ref: z.string().trim().max(40).default(''),
});
export const voidPaymentSchema = z.object({ paymentId: z.string().min(1).max(40), reason: z.string().trim().min(1).max(80) });
export const cancelBookingSchema = z.object({ reason: z.string().trim().max(80).default('') });
export const moveBookingSchema = z.object({ courtId: z.string().min(1).max(20), date: dateStr, startMin: minute, endMin: minute });
export const collectSchema = z.object({ phone: phone.min(9), network: z.enum(['mtn', 'airtel', 'zamtel']), amount: kwacha.optional() });
export const seriesSchema = z.object({
  courtId: z.string().min(1).max(20),
  /** Legacy single day; `weekdays` wins when both are sent. */
  weekday: z.number().int().min(0).max(6).optional(),
  weekdays: z.array(z.number().int().min(0).max(6)).min(1).max(7).optional(),
  startMin: minute,
  endMin: minute,
  from: dateStr,
  until: dateStr.nullable().default(null),
  customerName: z.string().trim().min(1).max(40),
  customerPhone: phone.optional().nullable(),
  note: z.string().trim().max(80).default(''),
  weeks: z.number().int().min(1).max(26).default(8),
}).transform(({ weekday, weekdays, ...rest }) => ({ ...rest, weekdays: [...new Set(weekdays ?? (weekday != null ? [weekday] : []))].sort() }))
  .refine((v) => v.weekdays.length > 0, { message: 'Pick at least one day', path: ['weekdays'] });
const payment = z.object({
  amount: z.number().finite().min(1).max(1_000_000),
  method: z.enum(['cash', 'mtn', 'airtel', 'zamtel', 'bank', 'other']),
  ref: z.string().trim().max(40).default(''),
});
export const seriesActionSchema = z.discriminatedUnion('action', [
  /** Every session from `fromDate` moves to a new court, time and/or weekday. */
  z.object({ action: z.literal('move'), fromDate: dateStr, courtId: z.string().min(1).max(20), startMin: minute, endMin: minute, weekdays: z.array(z.number().int().min(0).max(6)).min(1).max(7).optional() }),
  /** Cancel every session from `fromDate` on. */
  z.object({ action: z.literal('end'), fromDate: dateStr, reason: z.string().trim().max(80).default('') }),
  z.object({ action: z.literal('extend'), weeks: z.number().int().min(1).max(26) }),
  /** One payment for the whole block, spread over unpaid sessions oldest first. */
  z.object({ action: z.literal('pay'), ...payment.shape }),
  z.object({ action: z.literal('team'), competitionId: z.string().max(40).nullable(), participantId: z.string().max(40).nullable() }),
  z.object({ action: z.literal('rename'), customerName: z.string().trim().min(1).max(40), customerPhone: phone.optional().nullable() }),
]);
export const swapSchema = z.object({ withBookingId: z.string().min(1).max(40).optional(), code: z.string().trim().min(4).max(8).optional() })
  .refine((v) => v.withBookingId || v.code, { message: 'Pick a booking or enter its ref' });
export const swapOfferSchema = z.object({ code: z.string().trim().min(4).max(8) });
export const swapReplySchema = z.object({ offerId: z.string().min(1).max(40), accept: z.boolean() });
export const venueInviteSchema = z.object({ role: z.enum(['manager', 'staff']) });
export const connectPaymentsSchema = z.object({
  provider: z.enum(['pawapay', 'fake']),
  apiKey: z.string().trim().min(8).max(400),
  webhookSecret: z.string().trim().min(8).max(400),
  accountId: z.string().trim().max(100).default(''),
  label: z.string().trim().max(40).default(''),
});
export const usePaymentAccountSchema = z.object({ accountId: z.string().min(1).max(40) });
export const autoScheduleSchema = z.object({
  venueId: z.string().min(1).max(40),
  from: dateStr,
  weekdays: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  windowFrom: minute,
  windowTo: minute,
  courtIds: z.array(z.string().max(20)).max(12),
  matchMinutes: z.number().int().min(15).max(240),
  restMinutes: z.number().int().min(0).max(24 * 60),
  /** Play matches in teams' own weekly slots (series linked to the league) before free court time. */
  useTeamSlots: z.boolean().default(false),
  apply: z.boolean().default(false),
  planHash: z.string().max(80).optional(),
});

/* Memberships, check-in and classes */
export const addMemberSchema = z.object({
  requestId: z.string().regex(/^[A-Za-z0-9_-]{12,40}$/),
  name: z.string().trim().min(1).max(60),
  phone: phone.optional().nullable(),
  planId: z.string().min(1).max(20),
});
export const updateMemberSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  phone: phone.optional().nullable(),
  planId: z.string().min(1).max(20).optional(),
});
export const memberCashSchema = z.object({
  requestId: z.string().regex(/^[A-Za-z0-9_-]{8,40}$/),
  amount: kwacha.min(1),
  method: z.enum(['cash', 'mtn', 'airtel', 'zamtel', 'bank', 'other']),
  ref: z.string().trim().max(40).default(''),
});
export const memberMomoSchema = z.object({ phone: phone.min(9).optional(), network: z.enum(['mtn', 'airtel', 'zamtel']) });
export const checkInSchema = z.object({ requestId: z.string().regex(/^[A-Za-z0-9_-]{8,40}$/), memberId: z.string().min(1).max(40), at: z.number().int().positive().optional() });
export const createClassSchema = z.object({
  requestId: z.string().regex(/^[A-Za-z0-9_-]{12,40}$/),
  courtId: z.string().min(1).max(20),
  date: dateStr,
  startMin: minute,
  endMin: minute,
  name: z.string().trim().min(1).max(40),
  spots: z.number().int().min(1).max(200),
  price: kwacha,
  weeks: z.number().int().min(1).max(12).default(1),
});
export const takeSpotSchema = z.object({ name: z.string().trim().min(1).max(40), phone: phone.min(9) });
export const attendeeActionSchema = z.object({ action: z.enum(['check_in', 'paid', 'remove']) });
