import type { ClassInfo, Plan, VenueFeatures } from './members';

/** Venue and booking domain types. Times: UTC ms for instants, venue-local minutes for slots. */

export const SPORTS = ['football', 'futsal', 'basketball', 'netball', 'volleyball', 'tennis', 'padel', 'pool', 'gaming', 'other'] as const;
export type Sport = (typeof SPORTS)[number];

export const SPORT_LABEL: Record<Sport, string> = {
  football: 'Football', futsal: 'Futsal', basketball: 'Basketball', netball: 'Netball', volleyball: 'Volleyball',
  tennis: 'Tennis', padel: 'Padel', pool: 'Pool', gaming: 'Gaming', other: 'Other',
};

/** A venue photo. Bytes live server-side; this metadata is public and tiny. */
export interface VenuePhoto {
  id: string;
  /** Intrinsic size of the large rendition. */
  w: number;
  h: number;
  /** Average colour, e.g. "#3a5a40", for instant backgrounds and borders. */
  color: string;
  /** ~24px WebP/JPEG data URL (≈1 KB): enough for a blurred backdrop on its own. */
  lqip: string;
  alt: string;
  /** Byte sizes, for "Show photo · 62 KB" in Lite mode. */
  bytes?: { lg: number; md: number; th: number };
}

export const PHOTO_SIZES = { lg: 1600, md: 800, th: 160 } as const;
export type PhotoSize = keyof typeof PHOTO_SIZES;

export interface Court {
  id: string;
  name: string;
  sport: Sport;
  surface: string;
  lit: boolean;
  /** Kwacha per hour when no price rule matches. */
  baseRate: number;
  active: boolean;
  order: number;
}

export interface PriceRule {
  id: string;
  name: string;
  /** null = all courts. */
  courtIds: string[] | null;
  /** 0 = Monday … 6 = Sunday. */
  days: number[];
  fromMin: number;
  toMin: number;
  /** Kwacha per hour. */
  rate: number;
}

/** Opening hours per weekday (0 = Monday). close may exceed 1440 to run past midnight; null = closed. */
export type OpeningHours = ({ open: number; close: number } | null)[];

export type DepositRule = { kind: 'percent'; value: number } | { kind: 'fixed'; value: number };

export interface Venue {
  id: string;
  slug: string;
  code: string;
  name: string;
  area: string;
  city: string;
  address: string;
  description: string;
  sports: Sport[];
  phone: string;
  whatsapp: string;
  timezone: string;
  slotMinutes: 30 | 60;
  hours: OpeningHours;
  closures: { from: string; to: string; note: string }[];
  courts: Court[];
  priceRules: PriceRule[];
  photos?: VenuePhoto[];
  bookingMode: 'request' | 'instant';
  holdMinutes: number;
  advanceDays: number;
  cancelCutoffHours: number;
  deposit: DepositRule | null;
  /** Manual payment instructions shown when online collection isn't connected. */
  payTo: string;
  paymentsConnected: boolean;
  paymentProvider: 'pawapay' | 'fake' | null;
  /** The organisation's MoMo account this venue collects into. Older venues keep their own keys until reconnected. */
  paymentAccountId?: string | null;
  /** Optional features: classes, memberships, check-in. Courts are always on. */
  features?: Partial<VenueFeatures>;
  /** Membership plans, when memberships are on. */
  plans?: Plan[];
  /** The organisation that runs this venue. Missing on venues created before organisations, until migrated. */
  orgId?: string;
  ownerId: string;
  ownerName: string;
  ownerIsAnonymous: boolean;
  /**
   * Role lists from before organisations. The venue doc is public, so these uids are removed by the
   * migration once the venue's organisation holds the same roles; nothing writes them on migrated venues.
   */
  managerIds?: string[];
  staffIds?: string[];
  visibility: 'public' | 'unlisted';
  status: 'active' | 'paused';
  createdAt: number;
  updatedAt: number;
}

export type IntervalKind = 'booking' | 'hold' | 'block' | 'fixture';

export interface Interval {
  /** Venue-local minutes since the day's midnight; e may exceed 1440. */
  s: number;
  e: number;
  k: IntervalKind;
  /** bookingId, or competitionId/matchId for fixtures. */
  ref: string;
  /** Holds: UTC ms after which the interval no longer blocks. */
  until?: number;
  label?: string;
}

export interface DayDoc {
  date: string;
  busy: Record<string, Interval[]>;
  updatedAt: number;
}

export type BookingStatus =
  | 'pending' // requested, held, waiting for the venue
  | 'awaiting_payment' // accepted, held, waiting for a deposit
  | 'confirmed'
  | 'completed'
  | 'cancelled'
  | 'no_show'
  | 'expired'
  | 'declined';

export const ACTIVE_STATUSES: BookingStatus[] = ['pending', 'awaiting_payment', 'confirmed'];
/** Bookings the venue is owed for: accepted, whether played yet or not. */
export const DUE_STATUSES: BookingStatus[] = ['awaiting_payment', 'confirmed', 'completed', 'no_show'];
/** Bookings that gave their slot back. */
export const FREED_STATUSES: BookingStatus[] = ['cancelled', 'expired', 'declined'];

export type PaymentMethod = 'cash' | 'mtn' | 'airtel' | 'zamtel' | 'bank' | 'online' | 'other';

export interface PaymentEntry {
  id: string;
  at: number;
  by: string | null;
  byName: string;
  amount: number;
  method: PaymentMethod;
  ref: string;
  voided?: boolean;
  voidReason?: string;
}

export interface PriceLine { fromMin: number; toMin: number; rate: number; rule: string | null }

export interface Booking {
  id: string;
  code: string;
  /** A class is a court booking with spots that people take one by one. */
  kind: 'booking' | 'block' | 'class';
  courtId: string;
  date: string;
  startMin: number;
  endMin: number;
  startAt: number;
  endAt: number;
  status: BookingStatus;
  source: 'walk_in' | 'phone' | 'whatsapp' | 'online' | 'series';
  customerName: string;
  customerPhone: string | null;
  customerUid: string | null;
  price: number;
  priceLines: PriceLine[];
  priceOverride: { amount: number; reason: string } | null;
  depositDue: number;
  paid: number;
  payments: PaymentEntry[];
  holdExpiresAt: number | null;
  seriesId: string | null;
  /** Set on classes: the name, spots and who took them. */
  class?: ClassInfo | null;
  /** A league match played in this slot (the team lent its booking to the league). */
  fixture?: { competitionId: string; matchId: string; label: string } | null;
  note: string;
  checkedInAt: number | null;
  cancelReason: string | null;
  history: { at: number; by: string | null; byName: string; action: string; note?: string }[];
  createdBy: string | null;
  createdAt: number;
  updatedAt: number;
}

/** A long-term booking: same court and time on one or more weekdays, e.g. a company's staff games. */
export interface Series {
  id: string;
  courtId: string;
  weekdays: number[];
  startMin: number;
  endMin: number;
  from: string;
  until: string | null;
  weeks: number;
  customerName: string;
  customerPhone: string | null;
  note: string;
  /** League team this series belongs to: its slots can host that team's fixtures. */
  team: { competitionId: string; participantId: string; competitionName: string; teamName: string } | null;
  active: boolean;
  materialisedTo: string;
  createdBy: string;
  createdAt: number;
  updatedAt?: number;
}

/** One team offers to trade slots with another; the other team accepts from its own booking link. */
export interface SwapOffer {
  id: string;
  fromId: string;
  toId: string;
  fromName: string;
  toName: string;
  status: 'open' | 'accepted' | 'declined' | 'withdrawn' | 'expired';
  expiresAt: number;
  createdAt: number;
}

export type SlotState = 'free' | 'held' | 'busy' | 'closed' | 'past';

/** base = the court's normal rate; peak = a price rule above it; off = a rule below it. */
export type PriceTier = 'base' | 'peak' | 'off';

export interface SlotCell { start: number; end: number; state: SlotState; price: number; tier: PriceTier }

export const VENUE_LIMITS = {
  courts: 12,
  priceRules: 20,
  closures: 20,
  maxDurationMin: 6 * 60,
  maxAdvanceDays: 90,
  /** Long-term bookings: up to six months of weeks. */
  seriesWeeks: 26,
  historyMax: 20,
  openRequestsPerSession: 2,
  photos: 6,
  photoBytes: { lg: 450_000, md: 160_000, th: 24_000 },
};

/** Shown on the browse page, in the sitemap and in structured data: public, taking bookings, with a named owner. */
export const isListedVenue = (v: Pick<Venue, 'visibility' | 'status' | 'ownerIsAnonymous'>) =>
  v.visibility === 'public' && v.status === 'active' && !v.ownerIsAnonymous;
