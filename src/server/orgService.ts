import 'server-only';
import { FieldValue, type Transaction } from 'firebase-admin/firestore';
import {
  grantsFromLegacy, grantVenue, legacyRole, normaliseGrant, revokeVenue, roleAtVenue, type MemberGrant, type Org, type OrgMember, type Role,
} from '@/lib/access';
import type { Venue } from '@/lib/venues';
import { adminDb } from './firebaseAdmin';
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

/** Writes for a new solo organisation around a new venue. Call inside the transaction that creates the venue. */
export function createSoloOrg(tx: Transaction, owner: { uid: string; name: string }, orgName: string, now: number): string {
  const id = newOrgId();
  const org: Omit<Org, 'id'> = { name: orgName, ownerId: owner.uid, solo: true, createdAt: now, updatedAt: now };
  const member: OrgMember = { uid: owner.uid, role: 'owner', venueIds: null, name: owner.name, addedAt: now, addedBy: null };
  tx.create(orgRef(id), org);
  tx.create(memberRef(id, owner.uid), member);
  tx.set(userAccessRef(owner.uid), { orgIds: FieldValue.arrayUnion(id) }, { merge: true });
  return id;
}

/**
 * Give a user a role at one venue of an organisation. Reads first, so it is safe to call before any
 * other write in a transaction; returns a function that performs the writes.
 */
export async function prepareGrant(tx: Transaction, orgId: string, user: { uid: string; name: string }, role: Role, venueId: string, by: string, now: number) {
  const existing = await readMember(orgId, user.uid, tx);
  const grant = grantVenue(existing, role, venueId);
  return () => {
    const member: OrgMember = existing
      ? { ...existing, ...grant }
      : { uid: user.uid, name: user.name, addedAt: now, addedBy: by, ...grant };
    tx.set(memberRef(orgId, user.uid), member);
    tx.set(userAccessRef(user.uid), { orgIds: FieldValue.arrayUnion(orgId) }, { merge: true });
    tx.update(orgRef(orgId), { solo: false, updatedAt: now });
  };
}

/** Remove a user from one venue. Owners keep every venue. */
export async function revokeFromVenue(orgId: string, uid: string, venueId: string, orgVenueIds: string[]) {
  const existing = await readMember(orgId, uid);
  if (!existing) return;
  const next = revokeVenue(existing, venueId, orgVenueIds);
  if (next) {
    await memberRef(orgId, uid).set({ ...existing, ...next } satisfies MemberGrant & OrgMember);
    return;
  }
  await memberRef(orgId, uid).delete();
  await userAccessRef(uid).set({ orgIds: FieldValue.arrayRemove(orgId) }, { merge: true });
}

/** Organisations a user belongs to and their grant in each. */
export async function myGrants(uid: string): Promise<{ orgId: string; grant: MemberGrant }[]> {
  const access = await userAccessRef(uid).get();
  const orgIds = (access.data()?.orgIds as string[] | undefined) ?? [];
  const members = await Promise.all(orgIds.map((id) => readMember(id, uid)));
  return orgIds.flatMap((orgId, i) => (members[i] ? [{ orgId, grant: normaliseGrant(members[i]!) }] : []));
}

/**
 * Give every venue created before organisations an organisation: the owner's existing one if they have one,
 * else a new one, with the venue's managers and staff as members of that venue. Safe to run again; each venue
 * moves in its own transaction. Runs from the venue cron until no venue is left.
 */
export async function migrateVenuesToOrgs(limit = 100): Promise<{ migrated: number; left: number }> {
  const all = await adminDb.collection(VENUE_COLLECTIONS.venues).select('orgId').get();
  const todo = all.docs.filter((d) => !d.get('orgId')).map((d) => d.id);
  let migrated = 0;
  for (const id of todo.slice(0, limit)) {
    const done = await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(venueRef(id));
      const v = snap.data() as Venue | undefined;
      if (!v || v.orgId) return false;
      const venue = { ...v, id };
      const access = await tx.get(userAccessRef(v.ownerId));
      const owned = ((access.data()?.orgIds as string[] | undefined) ?? [])[0] ?? null;
      const ownerOrg = owned ? await tx.get(orgRef(owned)) : null;
      const orgId = ownerOrg?.exists && ownerOrg.data()?.ownerId === v.ownerId ? owned! : null;
      const grants = grantsFromLegacy(venue);
      const now = Date.now();
      const target = orgId ?? newOrgId();
      const existing = orgId ? await Promise.all(grants.map((g) => readMember(target, g.uid, tx))) : grants.map(() => null);
      if (!orgId) {
        const org: Omit<Org, 'id'> = { name: v.name, ownerId: v.ownerId, solo: grants.length === 1, createdAt: now, updatedAt: now };
        tx.create(orgRef(target), org);
      } else if (grants.length > 1) {
        tx.update(orgRef(target), { solo: false, updatedAt: now });
      }
      grants.forEach((g, i) => {
        const prev = existing[i];
        const grant = grantVenue(prev, g.role, id);
        const name = g.uid === v.ownerId ? v.ownerName : '';
        tx.set(memberRef(target, g.uid), prev ? { ...prev, ...grant } : { uid: g.uid, name, addedAt: now, addedBy: null, ...grant });
        tx.set(userAccessRef(g.uid), { orgIds: FieldValue.arrayUnion(target) }, { merge: true });
      });
      tx.update(snap.ref, { orgId: target });
      return true;
    });
    if (done) migrated += 1;
  }
  return { migrated, left: todo.length - migrated };
}
