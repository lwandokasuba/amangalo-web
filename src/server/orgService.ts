import 'server-only';
import { FieldValue, type Transaction } from 'firebase-admin/firestore';
import {
  byRank, grantsFromLegacy, grantVenue, legacyRole, needsMigration, revokeVenue, roleAtVenue, type LegacyVenueState, type MemberGrant, type Org, type OrgMember, type Role,
} from '@/lib/access';
import type { Venue } from '@/lib/venues';
import { adminDb } from './firebaseAdmin';
import { memberRef, membersRef, newOrgId, orgIdsOf, orgRef, paymentAccountDoc, paymentAccountsRef, userAccessRef } from './orgRepo';
import { COLLECTIONS } from './repo';
import { VENUE_COLLECTIONS, venueRef } from './venueRepo';

type VenueAccess = Pick<Venue, 'id' | 'orgId' | 'ownerId' | 'managerIds' | 'staffIds'>;

async function readMember(orgId: string, uid: string, tx?: Transaction): Promise<OrgMember | null> {
  const snap = tx ? await tx.get(memberRef(orgId, uid)) : await memberRef(orgId, uid).get();
  return snap.exists ? (snap.data() as OrgMember) : null;
}

/**
 * A user's role at a venue: their organisation membership, falling back to the venue's old role lists
 * until every venue is migrated. The venue owner is always owner.
 */
export async function venueRole(v: VenueAccess, uid: string | null | undefined, tx?: Transaction): Promise<Role | null> {
  if (!uid) return null;
  if (v.ownerId === uid) return 'owner';
  if (v.orgId) {
    const role = roleAtVenue(await readMember(v.orgId, uid, tx), v.id);
    if (role) return role;
  }
  return legacyRole(v, uid);
}

/** The organisation a user owns, if any. They may also be a member of other people's organisations. */
export async function ownedOrgId(tx: Transaction, uid: string): Promise<string | null> {
  return ((await tx.get(userAccessRef(uid))).data()?.ownedOrgId as string | undefined) ?? null;
}

/** Writes a new organisation with its owner. Call after every read in the transaction. */
export function createOrg(tx: Transaction, owner: { uid: string; name: string }, orgName: string, solo: boolean, now: number, id = newOrgId()): string {
  const org: Omit<Org, 'id'> = { name: orgName, ownerId: owner.uid, solo, createdAt: now, updatedAt: now };
  const member: OrgMember = { uid: owner.uid, owner: true, venueRoles: {}, name: owner.name, addedAt: now, addedBy: null };
  tx.create(orgRef(id), org);
  tx.create(memberRef(id, owner.uid), member);
  tx.set(userAccessRef(owner.uid), { orgIds: FieldValue.arrayUnion(id), ownedOrgId: id }, { merge: true });
  return id;
}

/**
 * Reads for a grant first, so callers can do every read before any write; the returned function writes.
 * A venue not yet in an organisation (orgId null) has nothing to write here.
 */
export async function prepareGrant(tx: Transaction, orgId: string | null, user: { uid: string; name: string }, role: Role, venueId: string, by: string | null, now: number) {
  if (!orgId) return () => {};
  const existing = await readMember(orgId, user.uid, tx);
  const grant = grantVenue(existing, role, venueId);
  return () => {
    const member: OrgMember = existing ? { ...existing, ...grant } : { uid: user.uid, name: user.name, addedAt: now, addedBy: by, ...grant };
    tx.set(memberRef(orgId, user.uid), member);
    tx.set(userAccessRef(user.uid), { orgIds: FieldValue.arrayUnion(orgId) }, { merge: true });
    tx.set(orgRef(orgId), { solo: false, updatedAt: now }, { merge: true });
  };
}

/** Reads a member for removal from one venue; the returned function writes. Owners keep every venue. */
export async function prepareRevoke(tx: Transaction, orgId: string, uid: string, venueId: string) {
  const existing = await readMember(orgId, uid, tx);
  return () => {
    if (!existing) return;
    const next = revokeVenue(existing, venueId);
    if (next) {
      tx.set(memberRef(orgId, uid), { ...existing, ...next } satisfies OrgMember);
      return;
    }
    tx.delete(memberRef(orgId, uid));
    tx.set(userAccessRef(uid), { orgIds: FieldValue.arrayRemove(orgId) }, { merge: true });
  };
}

/** Organisations a user belongs to and their grant in each. */
export async function myGrants(uid: string): Promise<{ orgId: string; grant: MemberGrant }[]> {
  const orgIds = orgIdsOf(await userAccessRef(uid).get());
  const members = await Promise.all(orgIds.map((id) => readMember(id, uid)));
  return orgIds.flatMap((orgId, i) => (members[i] ? [{ orgId, grant: members[i]! }] : []));
}

/** After a venue is deleted: drop it from members, and drop a solo organisation that has no venues left. */
export async function forgetVenue(orgId: string, venueId: string) {
  const [org, members, left] = await Promise.all([
    orgRef(orgId).get(),
    membersRef(orgId).where(`venueRoles.${venueId}`, 'in', ['manager', 'staff']).get(),
    adminDb.collection(VENUE_COLLECTIONS.venues).where('orgId', '==', orgId).limit(1).get(),
  ]);
  const batch = adminDb.batch();
  for (const m of members.docs) batch.update(m.ref, { [`venueRoles.${venueId}`]: FieldValue.delete() });
  const drop = left.empty && org.data()?.solo;
  if (drop) {
    const all = await membersRef(orgId).get();
    for (const m of all.docs) batch.set(userAccessRef(m.id), { orgIds: FieldValue.arrayRemove(orgId) }, { merge: true });
    // Without this the owner's next venue would join the organisation deleted below.
    batch.set(userAccessRef(org.data()!.ownerId as string), { ownedOrgId: FieldValue.delete() }, { merge: true });
  }
  await batch.commit();
  // Takes the team and the payment accounts (encrypted MoMo keys) with it; Firestore keeps subcollections otherwise.
  if (drop) await adminDb.recursiveDelete(orgRef(orgId));
}

const MIGRATION_DONE = () => adminDb.collection('meta').doc('orgMigration');
/** 1: venues moved into organisations. 2: their public role lists dropped and their own MoMo keys moved into an organisation account. */
const MIGRATION_VERSION = 2;

/**
 * Bring venues from before organisations up to date: give each one an organisation (the one its owner owns,
 * else a new one) with its managers and staff as members, drop the uids from the public venue doc, and move
 * its own MoMo keys into an organisation account. Safe to run again; each venue moves in its own transaction.
 * Runs from the venue cron and stops reading once a run has handled every venue left.
 */
export async function migrateVenuesToOrgs(limit = 100): Promise<{ migrated: number; left: number } | null> {
  if (((await MIGRATION_DONE().get()).data()?.version ?? 0) >= MIGRATION_VERSION) return null;
  const all = await adminDb.collection(VENUE_COLLECTIONS.venues)
    .select('orgId', 'managerIds', 'staffIds', 'paymentsConnected', 'paymentAccountId').get();
  const todo = all.docs.filter((d) => needsMigration(d.data() as LegacyVenueState)).map((d) => d.id);
  const batch = todo.slice(0, limit);
  for (const id of batch) await migrateVenue(id);
  const left = todo.length - batch.length;
  if (left === 0) await MIGRATION_DONE().set({ version: MIGRATION_VERSION, at: Date.now() });
  return { migrated: batch.length, left };
}

/** Profile names (users/{uid}.displayName), the same names the rest of the app shows. */
async function displayNames(uids: string[]): Promise<Map<string, string>> {
  if (!uids.length) return new Map();
  const snaps = await adminDb.getAll(...uids.map((uid) => adminDb.collection(COLLECTIONS.users).doc(uid)));
  return new Map(snaps.map((d) => [d.id, (d.data()?.displayName as string | undefined) ?? '']));
}

async function migrateVenue(id: string): Promise<void> {
  const peek = (await venueRef(id).get()).data() as Venue | undefined;
  if (!peek) return;
  const names = await displayNames(grantsFromLegacy({ ...peek, id }).map((g) => g.uid));
  await adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(venueRef(id));
    const v = snap.data() as Venue | undefined;
    if (!v || !needsMigration(v)) return;
    const secretRef = adminDb.collection(VENUE_COLLECTIONS.venueSecrets).doc(id);
    const owned = v.orgId ? null : await ownedOrgId(tx, v.ownerId);
    const secret = v.paymentsConnected && !v.paymentAccountId ? await tx.get(secretRef) : null;
    const now = Date.now();
    const orgId = v.orgId ?? owned ?? newOrgId();
    // grantVenue never lowers a role, so members already moved keep any later promotion.
    const team = grantsFromLegacy({ ...v, id }).filter((g) => g.uid !== v.ownerId);
    const writes = await Promise.all(team.map((g) => prepareGrant(tx, orgId, { uid: g.uid, name: names.get(g.uid) ?? '' }, g.role, id, null, now)));
    if (!v.orgId && !owned) createOrg(tx, { uid: v.ownerId, name: v.ownerName }, v.name, team.length === 0, now, orgId);
    writes.forEach((w) => w());
    const patch: Record<string, unknown> = { orgId, managerIds: FieldValue.delete(), staffIds: FieldValue.delete() };
    if (secret?.exists) {
      const account = paymentAccountsRef(orgId).doc();
      tx.create(account, paymentAccountDoc(secret.data() as { provider: string; creds: string }, `${v.name} MoMo`, null, now));
      tx.delete(secretRef);
      patch.paymentAccountId = account.id;
    } else if (secret) {
      // Says connected but has no keys (a disconnect that half-failed): it can't collect, so say so.
      Object.assign(patch, { paymentsConnected: false, paymentProvider: null });
    }
    tx.update(snap.ref, patch);
  });
}

export interface TeamMember { uid: string; name: string; role: Role }

/** Everyone with a role at a venue, with names: organisation members first, then anyone only on the old lists. */
export async function venueTeam(v: VenueAccess): Promise<TeamMember[]> {
  const out = new Map<string, TeamMember>();
  if (v.orgId) {
    const [owners, team] = await Promise.all([
      membersRef(v.orgId).where('owner', '==', true).get(),
      membersRef(v.orgId).where(`venueRoles.${v.id}`, 'in', ['manager', 'staff']).get(),
    ]);
    for (const d of [...owners.docs, ...team.docs]) {
      const m = d.data() as OrgMember;
      const role = roleAtVenue(m, v.id);
      if (role) out.set(m.uid, { uid: m.uid, name: m.name, role });
    }
  }
  const legacy = grantsFromLegacy(v).filter((g) => !out.has(g.uid));
  if (legacy.length) {
    const names = await displayNames(legacy.map((g) => g.uid));
    legacy.forEach((g) => out.set(g.uid, { uid: g.uid, name: names.get(g.uid) ?? '', role: g.role }));
  }
  return [...out.values()].sort((a, b) => byRank(a.role, b.role) || a.name.localeCompare(b.name));
}
