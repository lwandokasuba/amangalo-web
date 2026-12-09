import 'server-only';
import { unstable_cache } from 'next/cache';
import type {
  Competition, CompetitionStatus, Format, Match, Participant, ScoreEntry,
} from '@/lib/models';
import { adminDb } from './firebaseAdmin';

/** Firestore stores what the domain types describe; secrets are stripped here. */
type ParticipantDoc = Participant & { claimTokenHash?: string | null };

export const COLLECTIONS = {
  competitions: 'competitions',
  slugs: 'slugs',
  joinCodes: 'joinCodes',
  users: 'users',
  adminInvites: 'adminInvites',
  rateLimits: 'rateLimits',
  events: 'events',
} as const;

export const compRef = (id: string) => adminDb.collection(COLLECTIONS.competitions).doc(id);
export const participantsRef = (id: string) => compRef(id).collection('participants');
export const matchesRef = (id: string) => compRef(id).collection('matches');
export const scoresRef = (id: string) => compRef(id).collection('scores');

export const compTag = (id: string) => `comp:${id}`;
export const LIST_TAG = 'competition-list';

function publicParticipant(doc: ParticipantDoc): Participant {
  const { claimTokenHash: _secret, ...rest } = doc;
  return rest;
}

export interface CompetitionData {
  competition: Competition;
  participants: Participant[];
  matches: Match[];
  scores: ScoreEntry[];
}

async function loadCompetitionData(id: string): Promise<CompetitionData | null> {
  const snap = await compRef(id).get();
  if (!snap.exists) return null;
  const competition = { ...(snap.data() as Competition), id };
  const [p, m, s] = await Promise.all([
    participantsRef(id).get(),
    matchesRef(id).get(),
    competition.format === 'leaderboard'
      ? scoresRef(id).orderBy('createdAt', 'desc').limit(200).get()
      : Promise.resolve(null),
  ]);
  const participants = p.docs.map((d) => publicParticipant({ ...(d.data() as ParticipantDoc), id: d.id }));
  const matches = m.docs
    .map((d) => ({ ...(d.data() as Match), id: d.id }))
    .sort((a, b) => a.round - b.round || a.position - b.position);
  const scores = s ? s.docs.map((d) => ({ ...(d.data() as ScoreEntry), id: d.id })) : [];
  return { competition, participants, matches, scores };
}

/** Cached per competition; every write calls revalidateTag(compTag(id)). */
export function getCompetitionData(id: string): Promise<CompetitionData | null> {
  return unstable_cache(() => loadCompetitionData(id), ['comp-data', id], {
    tags: [compTag(id)],
    revalidate: 300,
  })();
}

export const getCompetitionDataFresh = loadCompetitionData;

export async function competitionIdForSlug(slug: string): Promise<string | null> {
  return unstable_cache(async () => {
    const snap = await adminDb.collection(COLLECTIONS.slugs).doc(slug).get();
    return snap.exists ? (snap.data()!.competitionId as string) : null;
  }, ['slug', slug], { revalidate: 3600 })();
}

export async function resolveJoinCode(code: string): Promise<{ competitionId: string; slug: string } | null> {
  const normalised = code.trim().toUpperCase();
  if (!/^[A-Z0-9]{4,8}$/.test(normalised)) return null;
  const snap = await adminDb.collection(COLLECTIONS.joinCodes).doc(normalised).get();
  return snap.exists ? (snap.data() as { competitionId: string; slug: string }) : null;
}

export interface CompetitionSummary {
  id: string;
  slug: string;
  name: string;
  format: Format;
  status: CompetitionStatus;
  participantCount: number;
  followerCount: number;
  liveCount: number;
  ownerName: string;
  championName: string | null;
  updatedAt: number;
}

export function toSummary(c: Competition): CompetitionSummary {
  return {
    id: c.id,
    slug: c.slug,
    name: c.name,
    format: c.format,
    status: c.status,
    participantCount: c.participantCount,
    followerCount: c.followerCount,
    liveCount: c.liveCount ?? 0,
    ownerName: c.ownerName,
    championName: c.summary?.championName ?? null,
    updatedAt: c.updatedAt,
  };
}

export interface ListQuery {
  q?: string;
  format?: Format;
  status?: CompetitionStatus | 'live';
  cursor?: number;
  limit?: number;
}

export async function listPublicCompetitions(query: ListQuery): Promise<{ items: CompetitionSummary[]; nextCursor: number | null }> {
  const limit = Math.min(query.limit ?? 20, 50);
  const key = JSON.stringify({ ...query, limit });
  return unstable_cache(async () => {
    let ref = adminDb.collection(COLLECTIONS.competitions).where('visibility', '==', 'public');
    const q = query.q?.trim().toLowerCase();
    if (q) {
      // Keyword search can't be combined with every filter index; filter the rest in memory.
      ref = ref.where('keywords', 'array-contains', q.split(/\s+/)[0].slice(0, 12));
    } else {
      if (query.format) ref = ref.where('format', '==', query.format);
      if (query.status === 'live') ref = ref.where('liveCount', '>', 0);
      else if (query.status) ref = ref.where('status', '==', query.status);
    }
    const ordered = query.status === 'live' && !q
      ? ref.orderBy('liveCount', 'desc').orderBy('createdAt', 'desc')
      : ref.orderBy('createdAt', 'desc');
    // "Live now" and search are single pages; the default listing paginates by createdAt.
    const singlePage = Boolean(q) || query.status === 'live';
    const page = query.cursor && !singlePage ? ordered.startAfter(query.cursor) : ordered;
    const snap = await page.limit(singlePage ? 50 : limit + 1).get();
    let items = snap.docs.map((d) => toSummary({ ...(d.data() as Competition), id: d.id }));
    if (q) {
      items = items.filter((c) => (!query.format || c.format === query.format)
        && (!query.status || (query.status === 'live' ? c.liveCount > 0 : c.status === query.status)));
    }
    const hasMore = !singlePage && items.length > limit;
    const pageItems = singlePage ? items : items.slice(0, limit);
    const last = snap.docs[pageItems.length - 1];
    return {
      items: pageItems,
      nextCursor: hasMore && last ? (last.data().createdAt as number) : null,
    };
  }, ['list', key], { tags: [LIST_TAG], revalidate: 60 })();
}

export async function getSummaries(ids: string[]): Promise<CompetitionSummary[]> {
  const unique = [...new Set(ids)].slice(0, 30);
  if (!unique.length) return [];
  const snaps = await adminDb.getAll(...unique.map((id) => compRef(id)));
  return snaps.filter((s) => s.exists).map((s) => toSummary({ ...(s.data() as Competition), id: s.id }));
}
