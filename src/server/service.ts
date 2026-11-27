import 'server-only';
import { revalidateTag } from 'next/cache';
import { FieldValue, type Transaction } from 'firebase-admin/firestore';
import {
  applyResult, bySeed, championOf, computeLeaderboard, computeStandings, generateMatches, parseNames,
} from '@/lib/formats';
import {
  LIMITS, type Competition, type HistoryEntry, type LeaderRow, type Match, type Participant,
  type ScoreEntry, type Settings,
} from '@/lib/models';
import type { z } from 'zod';
import type {
  createCompetitionSchema, profileSchema, resultSchema, scheduleSchema, scoreEntrySchema, updateCompetitionSchema,
} from '@/lib/schemas';
import { settingsFor } from '@/lib/templates';
import type { Caller } from './auth';
import { verifyToken } from './auth';
import { adminAuth, adminDb, adminRtdb } from './firebaseAdmin';
import { badRequest, conflict, forbidden, HttpError, notFound } from './http';
import {
  joinCode as makeJoinCode, randomSuffix, searchKeywords, secretToken, sha256, slugify,
} from './ids';
import {
  COLLECTIONS, compRef, compTag, LIST_TAG, matchesRef, participantsRef, scoresRef,
} from './repo';

const DAY = 24 * 60 * 60 * 1000;
type ParticipantDoc = Participant & { claimTokenHash?: string | null };

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

/** Invalidates cached pages and nudges live viewers to refresh. */
async function touch(competitionId: string) {
  revalidateTag(compTag(competitionId));
  revalidateTag(LIST_TAG);
  try {
    await adminRtdb.ref(`live/${competitionId}/version`).set(Date.now());
  } catch (err) {
    console.error('RTDB version bump failed', err);
  }
}

async function syncAdmins(competitionId: string, ownerId: string, adminIds: string[]) {
  const value: Record<string, true> = { [ownerId]: true };
  for (const id of adminIds) value[id] = true;
  try {
    await adminRtdb.ref(`competitionAdmins/${competitionId}`).set(value);
  } catch (err) {
    console.error('RTDB admin sync failed', err);
  }
}

export function isOrganizer(c: Pick<Competition, 'ownerId' | 'adminIds'>, uid: string | undefined | null): boolean {
  return Boolean(uid) && (c.ownerId === uid || (c.adminIds ?? []).includes(uid!));
}

function requireOrganizer(c: Competition, caller: Caller) {
  if (!isOrganizer(c, caller.uid)) throw forbidden();
}

async function loadCompetition(id: string, tx?: Transaction): Promise<Competition> {
  const snap = tx ? await tx.get(compRef(id)) : await compRef(id).get();
  if (!snap.exists) throw notFound('Competition not found.');
  return { ...(snap.data() as Competition), id };
}

function history(caller: Caller | null, action: HistoryEntry['action'], m: Pick<Match, 'homeScore' | 'awayScore'>, note?: string): HistoryEntry {
  return {
    at: Date.now(),
    by: caller?.uid ?? null,
    byName: caller ? caller.name : 'Amangalo',
    action,
    homeScore: m.homeScore,
    awayScore: m.awayScore,
    ...(note ? { note } : {}),
  };
}

function pushHistory(m: Match, entry: HistoryEntry): HistoryEntry[] {
  return [...(m.history ?? []), entry].slice(-LIMITS.historyMax);
}

async function rateLimit(key: string, max: number, windowMs: number) {
  const ref = adminDb.collection(COLLECTIONS.rateLimits).doc(key);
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

function counts(matches: Match[]) {
  return {
    liveCount: matches.filter((m) => m.status === 'live').length,
    attentionCount: matches.filter((m) => m.status === 'reported' || m.status === 'disputed').length,
  };
}

function matchDoc(m: Match): Omit<Match, 'id'> {
  const { id: _id, ...rest } = m;
  return rest;
}

/* ------------------------------------------------------------------ */
/* Competitions                                                        */
/* ------------------------------------------------------------------ */

export async function createCompetition(caller: Caller, input: z.output<typeof createCompetitionSchema>) {
  await rateLimit(`create:${caller.uid}`, caller.isAnonymous ? 10 : 40, 60 * 60 * 1000);

  const names = parseNames(input.participants.join('\n'));
  if (input.format === 'round_robin' && names.length > LIMITS.maxRoundRobinParticipants) {
    throw badRequest(`Leagues can have up to ${LIMITS.maxRoundRobinParticipants} participants. Try a knockout for bigger groups.`);
  }
  const settings = settingsFor(input.format, input.templateId, input.settings as Partial<Settings> | undefined);
  const id = adminDb.collection(COLLECTIONS.competitions).doc().id;
  const now = Date.now();
  const base = slugify(input.name);

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const slug = `${base}-${randomSuffix()}`;
    const code = makeJoinCode();
    try {
      await adminDb.runTransaction(async (tx) => {
        const [s, c] = await Promise.all([
          tx.get(adminDb.collection(COLLECTIONS.slugs).doc(slug)),
          tx.get(adminDb.collection(COLLECTIONS.joinCodes).doc(code)),
        ]);
        if (s.exists || c.exists) throw conflict('retry');
        const competition: Omit<Competition, 'id'> & { keywords: string[] } = {
          slug,
          joinCode: code,
          name: input.name,
          description: input.description ?? '',
          templateId: input.templateId ?? null,
          format: input.format,
          status: 'draft',
          visibility: input.visibility,
          registration: input.registration,
          ownerId: caller.uid,
          ownerName: caller.isAnonymous ? 'Guest organizer' : caller.name,
          ownerIsAnonymous: caller.isAnonymous,
          adminIds: [],
          settings,
          standings: [],
          leaderboard: [],
          participantCount: names.length,
          followerCount: 0,
          liveCount: 0,
          attentionCount: 0,
          summary: { championId: null, championName: null, finishedAt: null },
          createdAt: now,
          updatedAt: now,
          keywords: searchKeywords(input.name),
        };
        tx.create(adminDb.collection(COLLECTIONS.slugs).doc(slug), { competitionId: id });
        tx.create(adminDb.collection(COLLECTIONS.joinCodes).doc(code), { competitionId: id, slug });
        tx.create(compRef(id), competition);
        names.forEach((name, i) => {
          const p: Omit<ParticipantDoc, 'id'> = {
            name, seed: i + 1, userId: null, claimedAt: null, paid: false, pending: false, createdAt: now, claimTokenHash: null,
          };
          tx.create(participantsRef(id).doc(), p);
        });
      });
      await syncAdmins(id, caller.uid, []);
      revalidateTag(LIST_TAG);
      return { id, slug, joinCode: code };
    } catch (err) {
      if (err instanceof HttpError && err.message === 'retry') continue;
      throw err;
    }
  }
  throw conflict('Could not reserve a link for this competition. Please try again.');
}

export async function updateCompetition(caller: Caller, id: string, patch: z.output<typeof updateCompetitionSchema>) {
  const c = await loadCompetition(id);
  requireOrganizer(c, caller);
  const update: Record<string, unknown> = { updatedAt: Date.now() };
  if (patch.name) {
    update.name = patch.name;
    update.keywords = searchKeywords(patch.name);
  }
  if (patch.description !== undefined) update.description = patch.description;
  if (patch.visibility) update.visibility = patch.visibility;
  if (patch.registration) update.registration = patch.registration;
  if (patch.settings) {
    const structural: (keyof Settings)[] = ['legs', 'thirdPlace', 'grandFinalReset'];
    if (c.status !== 'draft' && structural.some((k) => patch.settings![k] !== undefined && patch.settings![k] !== c.settings[k])) {
      throw badRequest('Bracket and fixture settings are locked once the competition has started.');
    }
    const settings = { ...c.settings, ...patch.settings } as Settings;
    update.settings = settings;
    if (c.status !== 'draft' && c.format === 'round_robin') {
      const [p, m] = await Promise.all([participantsRef(id).get(), matchesRef(id).get()]);
      update.standings = computeStandings(
        p.docs.map((d) => ({ id: d.id, name: d.data().name as string })),
        m.docs.map((d) => ({ ...(d.data() as Match), id: d.id })),
        settings,
      );
    }
  }
  await compRef(id).update(update);
  await touch(id);
}

export async function deleteCompetition(caller: Caller, id: string) {
  const c = await loadCompetition(id);
  if (c.ownerId !== caller.uid) throw forbidden('Only the owner can delete this competition.');
  await adminDb.recursiveDelete(compRef(id));
  await Promise.all([
    adminDb.collection(COLLECTIONS.slugs).doc(c.slug).delete(),
    adminDb.collection(COLLECTIONS.joinCodes).doc(c.joinCode).delete(),
    adminRtdb.ref(`live/${id}`).remove().catch(() => undefined),
    adminRtdb.ref(`competitionAdmins/${id}`).remove().catch(() => undefined),
    adminRtdb.ref(`presence/${id}`).remove().catch(() => undefined),
  ]);
  revalidateTag(compTag(id));
  revalidateTag(LIST_TAG);
}

/* ------------------------------------------------------------------ */
/* Participants                                                        */
/* ------------------------------------------------------------------ */

function canAddParticipants(c: Competition) {
  return c.status === 'draft' || (c.format === 'leaderboard' && c.status === 'active');
}

async function insertParticipants(tx: Transaction, c: Competition, names: string[], extra: Partial<ParticipantDoc> = {}) {
  const existing = await tx.get(participantsRef(c.id));
  const taken = new Set(existing.docs.map((d) => (d.data().name as string).toLocaleLowerCase()));
  const fresh = names.filter((n) => !taken.has(n.toLocaleLowerCase()));
  if (!fresh.length) throw conflict('Those names are already in this competition.');
  const total = existing.size + fresh.length;
  const max = c.format === 'round_robin' ? LIMITS.maxRoundRobinParticipants : LIMITS.maxParticipants;
  if (total > max) throw badRequest(`This format allows up to ${max} participants.`);
  const now = Date.now();
  const maxSeed = existing.docs.reduce((acc, d) => Math.max(acc, d.data().seed as number), 0);
  const ids: string[] = [];
  fresh.forEach((name, i) => {
    const ref = participantsRef(c.id).doc();
    ids.push(ref.id);
    tx.create(ref, {
      name, seed: maxSeed + i + 1, userId: null, claimedAt: null, paid: false, pending: false,
      createdAt: now, claimTokenHash: null, ...extra,
    });
  });
  const leaderboard = c.format === 'leaderboard'
    ? [...c.leaderboard, ...fresh.map((name, i): LeaderRow => ({ participantId: ids[i], name, rank: null, value: null, attempts: 0 }))]
    : c.leaderboard;
  tx.update(compRef(c.id), {
    participantCount: existing.docs.filter((d) => !d.data().pending).length + (extra.pending ? 0 : fresh.length),
    leaderboard,
    updatedAt: now,
  });
  return ids;
}

export async function addParticipants(caller: Caller, id: string, names: string[]) {
  const clean = parseNames(names.join('\n'));
  await adminDb.runTransaction(async (tx) => {
    const c = await loadCompetition(id, tx);
    requireOrganizer(c, caller);
    if (!canAddParticipants(c)) throw badRequest('Participants are locked once the competition has started.');
    await insertParticipants(tx, c, clean);
  });
  await touch(id);
}

export async function updateParticipant(caller: Caller, id: string, pid: string, patch: { name?: string; paid?: boolean; pending?: boolean }) {
  await adminDb.runTransaction(async (tx) => {
    const c = await loadCompetition(id, tx);
    requireOrganizer(c, caller);
    const ref = participantsRef(id).doc(pid);
    const snap = await tx.get(ref);
    if (!snap.exists) throw notFound('Participant not found.');
    const update: Record<string, unknown> = {};
    const compUpdate: Record<string, unknown> = { updatedAt: Date.now() };
    if (patch.paid !== undefined) update.paid = patch.paid;
    if (patch.pending === false && snap.data()!.pending) {
      update.pending = false;
      compUpdate.participantCount = FieldValue.increment(1);
    }
    if (patch.name && patch.name !== snap.data()!.name) {
      update.name = patch.name;
      compUpdate.standings = c.standings.map((r) => (r.participantId === pid ? { ...r, name: patch.name! } : r));
      compUpdate.leaderboard = c.leaderboard.map((r) => (r.participantId === pid ? { ...r, name: patch.name! } : r));
      if (c.summary?.championId === pid) compUpdate['summary.championName'] = patch.name;
    }
    tx.update(ref, update);
    tx.update(compRef(id), compUpdate);
  });
  await touch(id);
}

export async function removeParticipant(caller: Caller, id: string, pid: string) {
  await adminDb.runTransaction(async (tx) => {
    const c = await loadCompetition(id, tx);
    requireOrganizer(c, caller);
    const ref = participantsRef(id).doc(pid);
    const snap = await tx.get(ref);
    if (!snap.exists) throw notFound('Participant not found.');
    if (c.status !== 'draft') {
      if (c.format !== 'leaderboard') throw badRequest('Participants are locked once the competition has started.');
      const row = c.leaderboard.find((r) => r.participantId === pid);
      if (row && row.attempts > 0) throw badRequest('Delete this participant’s scores first.');
    }
    tx.delete(ref);
    tx.update(compRef(id), {
      participantCount: FieldValue.increment(snap.data()!.pending ? 0 : -1),
      leaderboard: c.leaderboard.filter((r) => r.participantId !== pid),
      updatedAt: Date.now(),
    });
  });
  await touch(id);
}

export async function reorderSeeds(caller: Caller, id: string, order: string[]) {
  await adminDb.runTransaction(async (tx) => {
    const c = await loadCompetition(id, tx);
    requireOrganizer(c, caller);
    if (c.status !== 'draft') throw badRequest('Seeding is locked once the competition has started.');
    const snap = await tx.get(participantsRef(id));
    const known = new Set(snap.docs.map((d) => d.id));
    const ordered = order.filter((pid) => known.has(pid));
    const rest = snap.docs.map((d) => d.id).filter((pid) => !ordered.includes(pid));
    [...ordered, ...rest].forEach((pid, i) => tx.update(participantsRef(id).doc(pid), { seed: i + 1 }));
  });
  await touch(id);
}

export async function createClaimLink(caller: Caller, id: string, pid: string) {
  const c = await loadCompetition(id);
  requireOrganizer(c, caller);
  const ref = participantsRef(id).doc(pid);
  const snap = await ref.get();
  if (!snap.exists) throw notFound('Participant not found.');
  if (snap.data()!.userId) throw conflict('This spot has already been claimed.');
  const token = secretToken();
  await ref.update({ claimTokenHash: sha256(token) });
  return { path: `/c/${c.joinCode}/claim/${pid}.${token}` };
}

export async function claimSpot(caller: Caller, code: string, rawToken: string) {
  const [pid, token] = rawToken.split('.');
  if (!pid || !token) throw badRequest('This claim link is not valid.');
  const codeSnap = await adminDb.collection(COLLECTIONS.joinCodes).doc(code.toUpperCase()).get();
  if (!codeSnap.exists) throw notFound('Competition not found.');
  const { competitionId: id, slug } = codeSnap.data() as { competitionId: string; slug: string };
  const name = await adminDb.runTransaction(async (tx) => {
    const ref = participantsRef(id).doc(pid);
    const [snap, mine] = await Promise.all([
      tx.get(ref),
      tx.get(participantsRef(id).where('userId', '==', caller.uid).limit(1)),
    ]);
    if (!snap.exists) throw notFound('This spot no longer exists.');
    const p = snap.data() as ParticipantDoc;
    if (p.userId === caller.uid) return p.name;
    if (p.userId) throw conflict('Someone has already claimed this spot.');
    if (!mine.empty) throw conflict('You already have a spot in this competition.');
    if (!p.claimTokenHash || p.claimTokenHash !== sha256(token)) throw forbidden('This claim link has expired. Ask the organizer for a new one.');
    tx.update(ref, { userId: caller.uid, claimedAt: Date.now(), claimTokenHash: null });
    return p.name;
  });
  await touch(id);
  return { competitionId: id, slug, participantId: pid, name };
}

export async function joinCompetition(caller: Caller, code: string, name: string) {
  const codeSnap = await adminDb.collection(COLLECTIONS.joinCodes).doc(code.toUpperCase()).get();
  if (!codeSnap.exists) throw notFound('No competition with that code.');
  const { competitionId: id, slug } = codeSnap.data() as { competitionId: string; slug: string };
  await rateLimit(`join:${caller.uid}`, 30, 60 * 60 * 1000);
  const result = await adminDb.runTransaction(async (tx) => {
    const c = await loadCompetition(id, tx);
    if (c.registration === 'closed') throw forbidden('Registration is closed. Ask the organizer to add you.');
    if (!canAddParticipants(c)) throw badRequest('This competition has already started.');
    const mine = await tx.get(participantsRef(id).where('userId', '==', caller.uid).limit(1));
    if (!mine.empty) return { participantId: mine.docs[0].id, pending: Boolean(mine.docs[0].data().pending) };
    const pending = c.registration === 'approval';
    const [pid] = await insertParticipants(tx, c, parseNames(name), {
      userId: caller.uid, claimedAt: Date.now(), pending,
    });
    return { participantId: pid, pending };
  });
  await touch(id);
  return { competitionId: id, slug, ...result };
}

/* ------------------------------------------------------------------ */
/* Lifecycle                                                           */
/* ------------------------------------------------------------------ */

export async function startCompetition(caller: Caller, id: string) {
  // Claim the transition first so two taps can't generate fixtures twice.
  const { c, participants } = await adminDb.runTransaction(async (tx) => {
    const comp = await loadCompetition(id, tx);
    requireOrganizer(comp, caller);
    if (comp.status !== 'draft') throw conflict('This competition has already started.');
    const snap = await tx.get(participantsRef(id));
    const list = snap.docs
      .map((d) => ({ ...(d.data() as Participant), id: d.id }))
      .filter((p) => !p.pending);
    const min = comp.format === 'leaderboard' ? 1 : LIMITS.minParticipants;
    if (list.length < min) throw badRequest(`Add at least ${min} participants first.`);
    tx.update(compRef(id), { status: 'active', updatedAt: Date.now() });
    return { c: comp, participants: list };
  });

  try {
    const matches = generateMatches(c.format, participants, c.settings);
    for (let i = 0; i < matches.length; i += 450) {
      const batch = adminDb.batch();
      for (const m of matches.slice(i, i + 450)) batch.set(matchesRef(id).doc(m.id), matchDoc(m));
      await batch.commit();
    }
    const seeded = bySeed(participants);
    await compRef(id).update({
      standings: c.format === 'round_robin' ? computeStandings(seeded, matches, c.settings) : [],
      leaderboard: c.format === 'leaderboard' ? computeLeaderboard(seeded, [], c.settings) : [],
      participantCount: participants.length,
      ...counts(matches),
      updatedAt: Date.now(),
    });
  } catch (err) {
    await compRef(id).update({ status: 'draft' });
    throw err;
  }
  await touch(id);
}

export async function finishCompetition(caller: Caller, id: string) {
  await adminDb.runTransaction(async (tx) => {
    const c = await loadCompetition(id, tx);
    requireOrganizer(c, caller);
    if (c.status !== 'active') throw badRequest('Only a running competition can be finished.');
    let championId: string | null = null;
    if (c.format === 'leaderboard') {
      const top = c.leaderboard.filter((r) => r.rank === 1);
      championId = top.length === 1 ? top[0].participantId : null;
    } else {
      const [m, p] = await Promise.all([tx.get(matchesRef(id)), tx.get(participantsRef(id))]);
      championId = championOf(
        c.format,
        m.docs.map((d) => ({ ...(d.data() as Match), id: d.id })),
        p.docs.map((d) => ({ id: d.id, name: d.data().name as string })),
        c.settings,
      );
      if (!championId && c.format !== 'round_robin') throw badRequest('Finish the final first.');
    }
    const name = championId
      ? (c.standings.find((r) => r.participantId === championId)?.name
        ?? c.leaderboard.find((r) => r.participantId === championId)?.name
        ?? ((await tx.get(participantsRef(id).doc(championId))).data()?.name as string | undefined)
        ?? null)
      : null;
    tx.update(compRef(id), {
      status: 'completed',
      summary: { championId, championName: name, finishedAt: Date.now() },
      liveCount: 0,
      updatedAt: Date.now(),
    });
  });
  await adminRtdb.ref(`live/${id}/matches`).remove().catch(() => undefined);
  await touch(id);
}

/* ------------------------------------------------------------------ */
/* Matches                                                             */
/* ------------------------------------------------------------------ */

interface Loaded {
  c: Competition;
  matches: Match[];
  participants: Participant[];
  match: Match;
}

async function loadForMatch(tx: Transaction, id: string, mid: string): Promise<Loaded> {
  const c = await loadCompetition(id, tx);
  const [m, p] = await Promise.all([tx.get(matchesRef(id)), tx.get(participantsRef(id))]);
  const matches = m.docs.map((d) => ({ ...(d.data() as Match), id: d.id }));
  const participants = p.docs.map((d) => ({ ...(d.data() as Participant), id: d.id }));
  const match = matches.find((x) => x.id === mid);
  if (!match) throw notFound('Match not found.');
  return { c, matches, participants, match };
}

/** Players appear in match history under their participant name, organizers under their own. */
function asActor(caller: Caller, c: Competition, participants: Participant[]): Caller {
  if (isOrganizer(c, caller.uid) && !caller.isAnonymous) return caller;
  const spot = participants.find((p) => p.userId === caller.uid);
  if (spot) return { ...caller, name: spot.name };
  return isOrganizer(c, caller.uid) ? { ...caller, name: c.ownerId === caller.uid ? c.ownerName : 'Co-organizer' } : caller;
}

function participantUser(participants: Participant[], pid: string | null): string | null {
  return participants.find((p) => p.id === pid)?.userId ?? null;
}

/** Applies a final result inside a transaction and writes every affected match. */
function commitResult(
  tx: Transaction,
  { c, matches, participants, match }: Loaded,
  input: z.output<typeof resultSchema>,
  actor: Caller | null,
  action: HistoryEntry['action'],
) {
  const wasConfirmed = match.status === 'confirmed';
  const result = applyResult(c.format, matches, match.id, input);
  const updated = new Map(result.matches.map((m) => [m.id, m]));
  for (const changedId of result.changed) {
    const m = updated.get(changedId)!;
    if (changedId === match.id) {
      const entry = history(actor, wasConfirmed && action === 'entered' ? 'edited' : action, m);
      Object.assign(m, {
        history: pushHistory(match, entry),
        reportedBy: action === 'entered' ? null : match.reportedBy,
        confirmDeadline: null,
        disputeNote: null,
        reportedWinnerId: null,
        pendingFor: [],
      });
    }
    tx.set(matchesRef(c.id).doc(changedId), matchDoc(m));
  }
  const all = [...updated.values()];
  tx.update(compRef(c.id), {
    ...(c.format === 'round_robin' ? { standings: computeStandings(participants, all, c.settings) } : {}),
    ...counts(all),
    updatedAt: Date.now(),
  });
}

export async function submitResult(caller: Caller, id: string, mid: string, input: z.output<typeof resultSchema>) {
  const outcome = await adminDb.runTransaction(async (tx) => {
    const loaded = await loadForMatch(tx, id, mid);
    const { c, participants, match } = loaded;
    if (c.status !== 'active') throw badRequest('This competition is not running.');
    if (isOrganizer(c, caller.uid)) {
      commitResult(tx, loaded, input, asActor(caller, c, participants), 'entered');
      return 'confirmed' as const;
    }
    const homeUser = participantUser(participants, match.homeId);
    const awayUser = participantUser(participants, match.awayId);
    const isPlayer = caller.uid === homeUser || caller.uid === awayUser;
    if (c.settings.reporting !== 'players' || !isPlayer) throw forbidden('Only organizers can enter this result.');
    if (match.status === 'disputed') throw badRequest('This result is disputed. An organizer will settle it.');
    if (!['scheduled', 'live', 'reported'].includes(match.status)) {
      throw badRequest('This result is final. Ask an organizer to change it.');
    }
    const opponent = caller.uid === homeUser ? awayUser : homeUser;
    const next: Match = {
      ...match,
      homeScore: input.homeScore,
      awayScore: input.awayScore,
      reportedWinnerId: input.winnerId ?? null,
      status: 'reported',
      reportedBy: caller.uid,
      reportedAt: Date.now(),
      confirmDeadline: Date.now() + DAY,
      disputeNote: null,
      pendingFor: opponent ? [opponent] : [],
    };
    next.history = pushHistory(match, history(asActor(caller, c, participants), 'reported', next));
    tx.set(matchesRef(id).doc(mid), matchDoc(next));
    const all = loaded.matches.map((m) => (m.id === mid ? next : m));
    tx.update(compRef(id), { ...counts(all), updatedAt: Date.now() });
    return 'reported' as const;
  });
  if (outcome === 'confirmed') await adminRtdb.ref(`live/${id}/matches/${mid}`).remove().catch(() => undefined);
  await touch(id);
  return { status: outcome };
}

function reportedInput(m: Match) {
  if (m.homeScore == null || m.awayScore == null) throw badRequest('No result has been reported.');
  return { homeScore: m.homeScore, awayScore: m.awayScore, winnerId: m.reportedWinnerId };
}

export async function confirmResult(caller: Caller, id: string, mid: string) {
  await adminDb.runTransaction(async (tx) => {
    const loaded = await loadForMatch(tx, id, mid);
    const { c, participants, match } = loaded;
    if (match.status !== 'reported' && match.status !== 'disputed') throw badRequest('There is nothing to confirm.');
    const reporter = match.reportedBy;
    const players = [participantUser(participants, match.homeId), participantUser(participants, match.awayId)];
    const isOpponent = players.includes(caller.uid) && caller.uid !== reporter;
    if (!isOrganizer(c, caller.uid) && !isOpponent) throw forbidden('Only the opponent or an organizer can confirm.');
    if (match.status === 'disputed' && !isOrganizer(c, caller.uid)) throw forbidden('An organizer needs to settle this dispute.');
    commitResult(tx, loaded, reportedInput(match), asActor(caller, c, participants), 'confirmed');
  });
  await adminRtdb.ref(`live/${id}/matches/${mid}`).remove().catch(() => undefined);
  await touch(id);
}

export async function disputeResult(caller: Caller, id: string, mid: string, note: string) {
  await adminDb.runTransaction(async (tx) => {
    const loaded = await loadForMatch(tx, id, mid);
    const { c, participants, match } = loaded;
    if (match.status !== 'reported') throw badRequest('Only a reported result can be disputed.');
    const players = [participantUser(participants, match.homeId), participantUser(participants, match.awayId)];
    if (!(players.includes(caller.uid) && caller.uid !== match.reportedBy) && !isOrganizer(c, caller.uid)) {
      throw forbidden('Only the opponent can dispute this result.');
    }
    const next: Match = {
      ...match, status: 'disputed', disputeNote: note || null, confirmDeadline: null, pendingFor: [],
    };
    next.history = pushHistory(match, history(asActor(caller, c, participants), 'disputed', match, note));
    tx.set(matchesRef(id).doc(mid), matchDoc(next));
    const all = loaded.matches.map((m) => (m.id === mid ? next : m));
    tx.update(compRef(id), { ...counts(all), updatedAt: Date.now() });
  });
  await touch(id);
}

/** Accepts reported results whose 24h confirmation window has passed. */
export async function autoAcceptOverdue(id: string): Promise<number> {
  const snap = await matchesRef(id).where('status', '==', 'reported').get();
  const overdue = snap.docs.filter((d) => (d.data().confirmDeadline as number | null) != null && d.data().confirmDeadline <= Date.now());
  let accepted = 0;
  for (const d of overdue) {
    try {
      await adminDb.runTransaction(async (tx) => {
        const loaded = await loadForMatch(tx, id, d.id);
        if (loaded.match.status !== 'reported' || (loaded.match.confirmDeadline ?? Infinity) > Date.now()) return;
        commitResult(tx, loaded, reportedInput(loaded.match), null, 'auto_confirmed');
      });
      accepted += 1;
    } catch (err) {
      console.error('auto-accept failed', id, d.id, err);
    }
  }
  if (accepted) await touch(id);
  return accepted;
}

export async function autoAcceptAll(): Promise<number> {
  const snap = await adminDb.collectionGroup('matches')
    .where('status', '==', 'reported')
    .where('confirmDeadline', '<=', Date.now())
    .limit(200)
    .get();
  const ids = [...new Set(snap.docs.map((d) => d.ref.parent.parent!.id))];
  let total = 0;
  for (const id of ids) total += await autoAcceptOverdue(id);
  return total;
}

export async function setLive(caller: Caller, id: string, mid: string) {
  await adminDb.runTransaction(async (tx) => {
    const loaded = await loadForMatch(tx, id, mid);
    const { c, match } = loaded;
    requireOrganizer(c, caller);
    if (c.status !== 'active') throw badRequest('This competition is not running.');
    if (match.status !== 'scheduled') throw badRequest('Only a scheduled match can go live.');
    const next: Match = { ...match, status: 'live', homeScore: 0, awayScore: 0 };
    next.history = pushHistory(match, history(asActor(caller, c, loaded.participants), 'live', next));
    tx.set(matchesRef(id).doc(mid), matchDoc(next));
    const all = loaded.matches.map((m) => (m.id === mid ? next : m));
    tx.update(compRef(id), { ...counts(all), updatedAt: Date.now() });
  });
  await adminRtdb.ref(`live/${id}/matches/${mid}`).set({ homeScore: 0, awayScore: 0, updatedAt: Date.now(), updatedBy: caller.uid });
  await touch(id);
}

export async function scheduleMatch(caller: Caller, id: string, mid: string, input: z.output<typeof scheduleSchema>) {
  const c = await loadCompetition(id);
  requireOrganizer(c, caller);
  const ref = matchesRef(id).doc(mid);
  if (!(await ref.get()).exists) throw notFound('Match not found.');
  await ref.update({ scheduledAt: input.scheduledAt, venue: input.venue || null });
  await touch(id);
}

/* ------------------------------------------------------------------ */
/* Leaderboard scores                                                  */
/* ------------------------------------------------------------------ */

async function refreshTicker(id: string) {
  try {
    const snap = await scoresRef(id).orderBy('createdAt', 'desc').limit(5).get();
    const parts = await participantsRef(id).get();
    const names = new Map(parts.docs.map((d) => [d.id, d.data().name as string]));
    await adminRtdb.ref(`live/${id}/ticker`).set(snap.docs.map((d) => {
      const s = d.data() as ScoreEntry;
      return { name: names.get(s.participantId) ?? '—', value: s.value, at: s.createdAt };
    }));
  } catch (err) {
    console.error('ticker update failed', err);
  }
}

function rerank(c: Competition, rows: LeaderRow[]): LeaderRow[] {
  const ranked = computeLeaderboard(
    rows.map((r) => ({ id: r.participantId, name: r.name })),
    rows.filter((r) => r.value != null).map((r) => ({ participantId: r.participantId, value: r.value! })),
    { sort: c.settings.sort, aggregate: 'best' },
  );
  const attempts = new Map(rows.map((r) => [r.participantId, r.attempts]));
  return ranked.map((r) => ({ ...r, attempts: attempts.get(r.participantId) ?? 0 }));
}

export async function addScore(caller: Caller, id: string, input: z.output<typeof scoreEntrySchema>) {
  await adminDb.runTransaction(async (tx) => {
    const c = await loadCompetition(id, tx);
    if (c.format !== 'leaderboard') throw badRequest('Scores are only for leaderboards.');
    if (c.status !== 'active') throw badRequest('Start the leaderboard first.');
    const pSnap = await tx.get(participantsRef(id).doc(input.participantId));
    if (!pSnap.exists) throw notFound('Participant not found.');
    const p = pSnap.data() as Participant;
    const self = c.settings.reporting === 'players' && p.userId === caller.uid;
    if (!isOrganizer(c, caller.uid) && !self) throw forbidden('Only organizers can add scores for others.');
    const ref = scoresRef(id).doc();
    tx.create(ref, { ...input, submittedBy: caller.uid, createdAt: Date.now() });
    const rows = c.leaderboard.map((r) => {
      if (r.participantId !== input.participantId) return r;
      let value: number;
      if (r.value == null) value = input.value;
      else if (c.settings.aggregate === 'total') value = r.value + input.value;
      else value = c.settings.sort === 'highest' ? Math.max(r.value, input.value) : Math.min(r.value, input.value);
      return { ...r, value, attempts: r.attempts + 1 };
    });
    tx.update(compRef(id), { leaderboard: rerank(c, rows), updatedAt: Date.now() });
  });
  await refreshTicker(id);
  await touch(id);
}

export async function deleteScore(caller: Caller, id: string, scoreId: string) {
  await adminDb.runTransaction(async (tx) => {
    const c = await loadCompetition(id, tx);
    requireOrganizer(c, caller);
    const ref = scoresRef(id).doc(scoreId);
    const snap = await tx.get(ref);
    if (!snap.exists) throw notFound('Score not found.');
    const pid = snap.data()!.participantId as string;
    const others = (await tx.get(scoresRef(id).where('participantId', '==', pid)))
      .docs.filter((d) => d.id !== scoreId).map((d) => d.data() as ScoreEntry);
    const agg = computeLeaderboard([{ id: pid, name: '' }], others, c.settings)[0];
    const rows = c.leaderboard.map((r) => (r.participantId === pid ? { ...r, value: agg.value, attempts: agg.attempts } : r));
    tx.delete(ref);
    tx.update(compRef(id), { leaderboard: rerank(c, rows), updatedAt: Date.now() });
  });
  await refreshTicker(id);
  await touch(id);
}

/* ------------------------------------------------------------------ */
/* Co-organizers                                                       */
/* ------------------------------------------------------------------ */

export async function createAdminInvite(caller: Caller, id: string) {
  const c = await loadCompetition(id);
  requireOrganizer(c, caller);
  const token = secretToken();
  await adminDb.collection(COLLECTIONS.adminInvites).doc(sha256(token)).set({
    competitionId: id, createdBy: caller.uid, createdAt: Date.now(), expiresAt: Date.now() + 7 * DAY, used: false,
  });
  return { path: `/invite/${token}` };
}

export async function acceptAdminInvite(caller: Caller, token: string) {
  const ref = adminDb.collection(COLLECTIONS.adminInvites).doc(sha256(token));
  const c = await adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw notFound('This invite link is not valid.');
    const invite = snap.data() as { competitionId: string; used: boolean; expiresAt: number };
    if (invite.used || invite.expiresAt < Date.now()) throw forbidden('This invite has been used or has expired.');
    const comp = await loadCompetition(invite.competitionId, tx);
    tx.update(ref, { used: true, usedBy: caller.uid });
    if (!isOrganizer(comp, caller.uid)) {
      tx.update(compRef(comp.id), { adminIds: FieldValue.arrayUnion(caller.uid), updatedAt: Date.now() });
      comp.adminIds = [...comp.adminIds, caller.uid];
    }
    return comp;
  });
  await syncAdmins(c.id, c.ownerId, c.adminIds);
  await touch(c.id);
  return { slug: c.slug };
}

export async function removeAdmin(caller: Caller, id: string, uid: string) {
  const c = await loadCompetition(id);
  if (c.ownerId !== caller.uid && caller.uid !== uid) throw forbidden('Only the owner can remove co-organizers.');
  const adminIds = c.adminIds.filter((a) => a !== uid);
  await compRef(id).update({ adminIds, updatedAt: Date.now() });
  await syncAdmins(id, c.ownerId, adminIds);
  await touch(id);
}

/* ------------------------------------------------------------------ */
/* People                                                              */
/* ------------------------------------------------------------------ */

export async function setFollow(caller: Caller, id: string, follow: boolean) {
  const followRef = adminDb.collection(COLLECTIONS.users).doc(caller.uid).collection('follows').doc(id);
  await adminDb.runTransaction(async (tx) => {
    const [c, existing] = await Promise.all([loadCompetition(id, tx), tx.get(followRef)]);
    if (follow && !existing.exists) {
      tx.set(followRef, { at: Date.now(), slug: c.slug, name: c.name });
      tx.update(compRef(id), { followerCount: FieldValue.increment(1) });
    } else if (!follow && existing.exists) {
      tx.delete(followRef);
      tx.update(compRef(id), { followerCount: FieldValue.increment(-1) });
    }
  });
  revalidateTag(compTag(id));
}

/** Upserts the user, upgrades anonymous ownership after linking, and merges an old anonymous account. */
export async function syncUser(caller: Caller, anonToken?: string) {
  const userRef = adminDb.collection(COLLECTIONS.users).doc(caller.uid);
  const now = Date.now();
  const existing = await userRef.get();
  await userRef.set({
    displayName: existing.data()?.displayName ?? caller.name,
    email: caller.email,
    isAnonymous: caller.isAnonymous,
    updatedAt: now,
    ...(existing.exists ? {} : { createdAt: now }),
  }, { merge: true });

  const touched = new Set<string>();
  if (!caller.isAnonymous) {
    const owned = await adminDb.collection(COLLECTIONS.competitions)
      .where('ownerId', '==', caller.uid).where('ownerIsAnonymous', '==', true).get();
    const displayName = (existing.data()?.displayName as string | undefined) ?? caller.name;
    for (const d of owned.docs) {
      await d.ref.update({ ownerIsAnonymous: false, ownerName: displayName });
      touched.add(d.id);
    }
  }

  if (anonToken) {
    const anon = await verifyToken(anonToken).catch(() => null);
    if (anon && anon.isAnonymous && anon.uid !== caller.uid) {
      const owned = await adminDb.collection(COLLECTIONS.competitions).where('ownerId', '==', anon.uid).get();
      for (const d of owned.docs) {
        await d.ref.update({ ownerId: caller.uid, ownerIsAnonymous: caller.isAnonymous, ownerName: caller.name });
        const c = d.data() as Competition;
        await syncAdmins(d.id, caller.uid, c.adminIds);
        touched.add(d.id);
      }
      const co = await adminDb.collection(COLLECTIONS.competitions).where('adminIds', 'array-contains', anon.uid).get();
      for (const d of co.docs) {
        const c = d.data() as Competition;
        const adminIds = [...new Set(c.adminIds.map((a) => (a === anon.uid ? caller.uid : a)))];
        await d.ref.update({ adminIds });
        await syncAdmins(d.id, c.ownerId, adminIds);
        touched.add(d.id);
      }
      const spots = await adminDb.collectionGroup('participants').where('userId', '==', anon.uid).get();
      for (const d of spots.docs) {
        await d.ref.update({ userId: caller.uid });
        touched.add(d.ref.parent.parent!.id);
      }
      const follows = await adminDb.collection(COLLECTIONS.users).doc(anon.uid).collection('follows').get();
      for (const f of follows.docs) {
        await userRef.collection('follows').doc(f.id).set(f.data(), { merge: true });
        await f.ref.delete();
      }
      await adminDb.collection(COLLECTIONS.users).doc(anon.uid).delete();
      await adminAuth.deleteUser(anon.uid).catch(() => undefined);
    }
  }

  for (const id of touched) await touch(id);
  return { merged: touched.size };
}

export async function getProfile(caller: Caller) {
  const snap = await adminDb.collection(COLLECTIONS.users).doc(caller.uid).get();
  const data = snap.data() ?? {};
  return {
    uid: caller.uid,
    isAnonymous: caller.isAnonymous,
    email: caller.email,
    displayName: (data.displayName as string | undefined) ?? caller.name,
    firstName: (data.firstName as string | undefined) ?? '',
    lastName: (data.lastName as string | undefined) ?? '',
    phone: (data.phone as string | undefined) ?? '',
    city: (data.city as string | undefined) ?? '',
    country: (data.country as string | undefined) ?? '',
  };
}

export async function updateProfile(caller: Caller, patch: z.output<typeof profileSchema>) {
  await adminDb.collection(COLLECTIONS.users).doc(caller.uid).set({ ...patch, updatedAt: Date.now() }, { merge: true });
  if (patch.displayName) {
    const owned = await adminDb.collection(COLLECTIONS.competitions).where('ownerId', '==', caller.uid).get();
    for (const d of owned.docs) {
      await d.ref.update({ ownerName: patch.displayName });
      revalidateTag(compTag(d.id));
    }
  }
}

export async function deleteAccount(caller: Caller) {
  const userRef = adminDb.collection(COLLECTIONS.users).doc(caller.uid);
  await adminDb.recursiveDelete(userRef);
  const spots = await adminDb.collectionGroup('participants').where('userId', '==', caller.uid).get();
  for (const d of spots.docs) {
    await d.ref.update({ userId: null, claimedAt: null });
    revalidateTag(compTag(d.ref.parent.parent!.id));
  }
  await adminAuth.deleteUser(caller.uid);
}

export interface DashboardItem {
  id: string;
  slug: string;
  name: string;
  format: Competition['format'];
  status: Competition['status'];
  role: 'owner' | 'admin' | 'player';
  attentionCount: number;
  liveCount: number;
  participantCount: number;
  updatedAt: number;
}

export async function getDashboard(caller: Caller) {
  const comps = adminDb.collection(COLLECTIONS.competitions);
  const [owned, admin, spots, needsMe] = await Promise.all([
    comps.where('ownerId', '==', caller.uid).limit(100).get(),
    comps.where('adminIds', 'array-contains', caller.uid).limit(100).get(),
    adminDb.collectionGroup('participants').where('userId', '==', caller.uid).limit(100).get(),
    adminDb.collectionGroup('matches').where('pendingFor', 'array-contains', caller.uid).limit(50).get(),
  ]);
  const items = new Map<string, DashboardItem>();
  const add = (id: string, c: Competition, role: DashboardItem['role']) => {
    if (items.has(id)) return;
    items.set(id, {
      id,
      slug: c.slug,
      name: c.name,
      format: c.format,
      status: c.status,
      role,
      attentionCount: role === 'player' ? 0 : c.attentionCount ?? 0,
      liveCount: c.liveCount ?? 0,
      participantCount: c.participantCount,
      updatedAt: c.updatedAt,
    });
  };
  owned.docs.forEach((d) => add(d.id, d.data() as Competition, 'owner'));
  admin.docs.forEach((d) => add(d.id, d.data() as Competition, 'admin'));
  const playerIds = [...new Set(spots.docs.map((d) => d.ref.parent.parent!.id))].filter((id) => !items.has(id));
  if (playerIds.length) {
    const snaps = await adminDb.getAll(...playerIds.map((id) => compRef(id)));
    snaps.filter((s) => s.exists).forEach((s) => add(s.id, s.data() as Competition, 'player'));
  }
  const confirmations = needsMe.docs.map((d) => {
    const id = d.ref.parent.parent!.id;
    const m = d.data() as Match;
    return { competitionId: id, slug: items.get(id)?.slug ?? '', competitionName: items.get(id)?.name ?? '', matchId: d.id, label: m.label, homeScore: m.homeScore, awayScore: m.awayScore };
  }).filter((x) => x.slug);
  return {
    items: [...items.values()].sort((a, b) => b.updatedAt - a.updatedAt),
    confirmations,
  };
}

export async function recordEvent(name: string, props: Record<string, string | number | boolean> | undefined, uid: string | null) {
  await adminDb.collection(COLLECTIONS.events).add({ name, props: props ?? {}, uid, at: Date.now() });
}
