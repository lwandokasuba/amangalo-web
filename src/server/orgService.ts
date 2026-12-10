import 'server-only';
import { FieldValue, type Transaction } from 'firebase-admin/firestore';
import {
  grantsFromLegacy, grantVenue, legacyRole, revokeVenue, roleAtVenue, type MemberGrant, type Org, type OrgMember, type Role,
} from '@/lib/access';
import type { Venue } from '@/lib/venues';
import { adminAuth, adminDb } from './firebaseAdmin';
import { memberRef, newOrgId, orgRef, userAccessRef } from './orgRepo';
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
  const access = await tx.get(userAccessRef(uid));
  const ids = (access.data()?.orgIds as string[] | undefined) ?? [];
  const orgs = await Promise.all(ids.map((id) => tx.get(orgRef(id))));
  return orgs.find((o) => o.exists && o.data()?.ownerId === uid)?.id ?? null;
}

/** Writes a new organisation with its owner. Call after every read in the transaction. */
export function createOrg(tx: Transaction, owner: { uid: string; name: string }, orgName: string, solo: boolean, now: number): string {
  const id = newOrgId();
  const org: Omit<Org, 'id'> = { name: orgName, ownerId: owner.uid, solo, createdAt: now, updatedAt: now };
  const member: OrgMember = { uid: owner.uid, owner: true, venueRoles: {}, name: owner.name, addedAt: now, addedBy: null };
  tx.create(orgRef(id), org);
  tx.create(memberRef(id, owner.uid), member);
  tx.set(userAccessRef(owner.uid), { orgIds: FieldValue.arrayUnion(id) }, { merge: true });
  return id;
}

/** Reads for a grant first, so callers can do every read before any write; the returned function writes. */
export async function prepareGrant(tx: Transaction, orgId: string, user: { uid: string; name: string }, role: Role, venueId: string, by: string | null, now: number) {
  const existing = await readMember(orgId, user.uid, tx);
  const grant = grantVenue(existing, role, venueId);
  return (markTeam = true) => {
    const member: OrgMember = existing ? { ...existing, ...grant } : { uid: user.uid, name: user.name, addedAt: now, addedBy: by, ...grant };
    tx.set(memberRef(orgId, user.uid), member);
    tx.set(userAccessRef(user.uid), { orgIds: FieldValue.arrayUnion(orgId) }, { merge: true });
    if (markTeam) tx.update(orgRef(orgId), { solo: false, updatedAt: now });
  };
}

/** Reads a member for removal from one venue; the returned function writes. Owners keep every venue. */
export async function prepareRevoke(tx: Transaction, orgId: string, uid: string, venueId: string) {
  const existing = await readMember(orgId, uid, tx);
  return () => {
    if (!existing) return;
    const next = revokeVenue(existing, venueId);
    if (next) {
      tx.set(memberRef(orgId, uid), { ...existing, ...next } satisfies MemberGrant & OrgMember);
      return;
    }
    tx.delete(memberRef(orgId, uid));
    tx.set(userAccessRef(uid), { orgIds: FieldValue.arrayRemove(orgId) }, { merge: true });
  };
}

/** Organisations a user belongs to and their grant in each. */
export async function myGrants(uid: string): Promise<{ orgId: string; grant: MemberGrant }[]> {
  const access = await userAccessRef(uid).get();
  const orgIds = (access.data()?.orgIds as string[] | undefined) ?? [];
  const members = await Promise.all(orgIds.map((id) => readMember(id, uid)));
  return orgIds.flatMap((orgId, i) => (members[i] ? [{ orgId, grant: members[i]! }] : []));
}

/** After a venue is deleted: drop it from members, and drop a solo organisation that has no venues left. */
export async function forgetVenue(orgId: string, venueId: string) {
  const [org, members, left] = await Promise.all([
    orgRef(orgId).get(),
    orgRef(orgId).collection('members').where(`venueRoles.${venueId}`, 'in', ['manager', 'staff']).get(),
    adminDb.collection(VENUE_COLLECTIONS.venues).where('orgId', '==', orgId).limit(1).get(),
  ]);
  const batch = adminDb.batch();
  for (const m of members.docs) batch.update(m.ref, { [`venueRoles.${venueId}`]: FieldValue.delete() });
  if (left.empty && org.data()?.solo) {
    const all = await orgRef(orgId).collection('members').get();
    for (const m of all.docs) {
      batch.delete(m.ref);
      batch.set(userAccessRef(m.id), { orgIds: FieldValue.arrayRemove(orgId) }, { merge: true });
    }
    batch.delete(orgRef(orgId));
  }
  await batch.commit();
}

const MIGRATION_DONE = () => adminDb.collection('meta').doc('orgMigration');

/**
 * Give every venue created before organisations an organisation: the one its owner owns, else a new one,
 * with the venue's managers and staff as members of that venue. Safe to run again; each venue moves in its
 * own transaction. Runs from the venue cron and stops reading once every venue has moved.
 */
export async function migrateVenuesToOrgs(limit = 100): Promise<{ migrated: number; left: number } | null> {
  if ((await MIGRATION_DONE().get()).data()?.done) return null;
  const all = await adminDb.collection(VENUE_COLLECTIONS.venues).select('orgId').get();
  const todo = all.docs.filter((d) => !d.get('orgId')).map((d) => d.id);
  let migrated = 0;
  for (const id of todo.slice(0, limit)) {
    if (await migrateVenue(id)) migrated += 1;
  }
  const left = Math.max(0, todo.length - migrated);
  if (left === 0) await MIGRATION_DONE().set({ done: true, at: Date.now() });
  return { migrated, left };
}

async function displayNames(uids: string[]): Promise<Map<string, string>> {
  const res = await adminAuth.getUsers(uids.map((uid) => ({ uid }))).catch(() => null);
  return new Map((res?.users ?? []).map((u) => [u.uid, u.displayName ?? u.email?.split('@')[0] ?? '']));
}

async function migrateVenue(id: string): Promise<boolean> {
  const peek = (await venueRef(id).get()).data() as Venue | undefined;
  if (!peek || peek.orgId) return false;
  const names = await displayNames(grantsFromLegacy({ ...peek, id }).map((g) => g.uid));
  return adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(venueRef(id));
    const v = snap.data() as Venue | undefined;
    if (!v || v.orgId) return false;
    const grants = grantsFromLegacy({ ...v, id });
    const owned = await ownedOrgId(tx, v.ownerId);
    const now = Date.now();
    const team = grants.filter((g) => g.uid !== v.ownerId);
    const orgId = owned ?? newOrgId();
    const writes = await Promise.all(team.map((g) => prepareGrant(tx, orgId, { uid: g.uid, name: names.get(g.uid) ?? '' }, g.role, id, null, now)));
    if (!owned) {
      const org: Omit<Org, 'id'> = { name: v.name, ownerId: v.ownerId, solo: team.length === 0, createdAt: now, updatedAt: now };
      tx.create(orgRef(orgId), org);
      tx.create(memberRef(orgId, v.ownerId), { uid: v.ownerId, owner: true, venueRoles: {}, name: v.ownerName, addedAt: now, addedBy: null } satisfies OrgMember);
      tx.set(userAccessRef(v.ownerId), { orgIds: FieldValue.arrayUnion(orgId) }, { merge: true });
    }
    // A new organisation is written with its final solo flag above; an existing one is marked as a team.
    writes.forEach((w) => w(Boolean(owned)));
    tx.update(snap.ref, { orgId });
    return true;
  });
}
