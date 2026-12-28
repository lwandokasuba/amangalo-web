import 'server-only';
import { revalidateTag, unstable_cache } from 'next/cache';
import type { Competition } from '@/lib/models';
import { dayKey, priceRange, type DayDoc, type Venue } from '@/lib/venues';
import { adminDb, adminRtdb } from './firebaseAdmin';

export const VENUE_COLLECTIONS = {
  venues: 'venues',
  venueSlugs: 'venueSlugs',
  venueCodes: 'venueCodes',
  bookingCodes: 'bookingCodes',
  venueInvites: 'venueInvites',
  venueSecrets: 'venueSecrets',
} as const;

export const venueRef = (id: string) => adminDb.collection(VENUE_COLLECTIONS.venues).doc(id);
export const dayRef = (id: string, date: string) => venueRef(id).collection('days').doc(dayKey(date));
export const bookingsRef = (id: string) => venueRef(id).collection('bookings');
export const seriesRef = (id: string) => venueRef(id).collection('series');
export const paymentsRef = (id: string) => venueRef(id).collection('payments');
export const membersRef = (id: string) => venueRef(id).collection('members');
export const checkinsRef = (id: string) => venueRef(id).collection('checkins');

export const venueTag = (id: string) => `venue:${id}`;
export const venueDayTag = (id: string, date: string) => `venue:${id}:${date}`;
export const VENUE_LIST_TAG = 'venue-list';

/** Invalidate caches and nudge open desks/venue pages (RTDB venueLive version). */
export async function touchVenue(id: string, dates: string[] = []) {
  revalidateTag(venueTag(id));
  revalidateTag(VENUE_LIST_TAG);
  for (const d of new Set(dates)) revalidateTag(venueDayTag(id, d));
  try {
    const now = Date.now();
    const update: Record<string, number> = { any: now };
    for (const d of dates) update[dayKey(d)] = now;
    await adminRtdb.ref(`venueLive/${id}`).update(update);
  } catch (err) {
    console.error('RTDB venue bump failed', err);
  }
}

export function getVenue(id: string): Promise<Venue | null> {
  return unstable_cache(async () => {
    const snap = await venueRef(id).get();
    return snap.exists ? ({ ...(snap.data() as Venue), id }) : null;
  }, ['venue', id], { tags: [venueTag(id)], revalidate: 300 })();
}

export async function venueIdForSlug(slug: string): Promise<string | null> {
  return unstable_cache(async () => {
    const snap = await adminDb.collection(VENUE_COLLECTIONS.venueSlugs).doc(slug).get();
    return snap.exists ? (snap.data()!.venueId as string) : null;
  }, ['venue-slug', slug], { revalidate: 3600 })();
}

export async function resolveVenueCode(code: string): Promise<{ venueId: string; slug: string } | null> {
  const c = code.trim().toUpperCase();
  if (!/^[A-Z0-9]{4,8}$/.test(c)) return null;
  const snap = await adminDb.collection(VENUE_COLLECTIONS.venueCodes).doc(c).get();
  return snap.exists ? (snap.data() as { venueId: string; slug: string }) : null;
}

export function getDay(id: string, date: string): Promise<DayDoc | null> {
  return unstable_cache(async () => {
    const snap = await dayRef(id, date).get();
    return snap.exists ? (snap.data() as DayDoc) : null;
  }, ['venue-day', id, date], { tags: [venueDayTag(id, date), venueTag(id)], revalidate: 30 })();
}

export interface VenueSummary {
  id: string;
  slug: string;
  name: string;
  area: string;
  city: string;
  sports: Venue['sports'];
  courtCount: number;
  priceLabel: string;
  status: Venue['status'];
  cover: { id: string; color: string } | null;
}

export function toVenueSummary(v: Venue): VenueSummary {
  return {
    id: v.id,
    slug: v.slug,
    name: v.name,
    area: v.area,
    city: v.city,
    sports: v.sports,
    courtCount: v.courts.filter((c) => c.active).length,
    priceLabel: priceRange(v),
    status: v.status,
    cover: v.photos?.[0] ? { id: v.photos[0].id, color: v.photos[0].color } : null,
  };
}

export async function listPublicVenues(q?: string, sport?: string): Promise<VenueSummary[]> {
  const key = JSON.stringify({ q, sport });
  return unstable_cache(async () => {
    let ref = adminDb.collection(VENUE_COLLECTIONS.venues).where('visibility', '==', 'public').where('status', '==', 'active');
    const term = q?.trim().toLowerCase();
    if (term) ref = ref.where('keywords', 'array-contains', term.split(/\s+/)[0].slice(0, 12));
    else if (sport) ref = ref.where('sports', 'array-contains', sport);
    const snap = await ref.orderBy('createdAt', 'desc').limit(50).get();
    return snap.docs
      .map((d) => ({ ...(d.data() as Venue), id: d.id }))
      .filter((v) => !v.ownerIsAnonymous && (!sport || v.sports.includes(sport as Venue['sports'][number])))
      .map(toVenueSummary);
  }, ['venue-list', key], { tags: [VENUE_LIST_TAG], revalidate: 60 })();
}

/** Competitions linked to a venue (public only), newest first. */
export async function competitionsAtVenue(venueId: string) {
  return unstable_cache(async () => {
    const snap = await adminDb.collection('competitions').where('venueId', '==', venueId).limit(20).get();
    return snap.docs
      .map((d) => ({ ...(d.data() as Competition), id: d.id }))
      .filter((c) => c.visibility === 'public')
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((c) => ({ id: c.id, slug: c.slug, name: c.name, format: c.format, status: c.status }));
  }, ['venue-comps', venueId], { tags: [venueTag(venueId)], revalidate: 300 })();
}
