import 'server-only';
import { revalidateTag } from 'next/cache';
import { adminDb, adminRtdb } from './firebaseAdmin';
import { HttpError } from './http';
import { COLLECTIONS, compTag, LIST_TAG } from './repo';

/** Invalidates a competition's cached pages and nudges live viewers to refresh. */
export async function touchCompetition(competitionId: string) {
  revalidateTag(compTag(competitionId));
  revalidateTag(LIST_TAG);
  try {
    await adminRtdb.ref(`live/${competitionId}/version`).set(Date.now());
  } catch (err) {
    console.error('RTDB version bump failed', err);
  }
}

/** Fixed-window rate limit stored in Firestore (TTL on expiresAt). */
export async function rateLimit(key: string, max: number, windowMs: number) {
  const ref = adminDb.collection(COLLECTIONS.rateLimits).doc(key.replace(/\//g, '_'));
  await adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const now = Date.now();
    const data = snap.data() as { count: number; start: number } | undefined;
    if (!data || now - data.start > windowMs) {
      tx.set(ref, { count: 1, start: now, expiresAt: new Date(now + windowMs) });
      return;
    }
    if (data.count >= max) throw new HttpError(429, 'Too many requests. Please wait a little and try again.');
    tx.update(ref, { count: data.count + 1 });
  });
}
