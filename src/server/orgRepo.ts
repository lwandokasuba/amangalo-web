import 'server-only';
import type { DocumentSnapshot } from 'firebase-admin/firestore';
import { adminDb } from './firebaseAdmin';

/**
 * Organisations, their members and each user's organisations. All server-only (see firestore.rules).
 * Members live in `team`, not `members`, so collection-group queries on venue members never match them.
 */
const ORG_COLLECTIONS = { orgs: 'orgs', members: 'team', userAccess: 'userAccess', paymentAccounts: 'paymentAccounts' } as const;

export const orgRef = (id: string) => adminDb.collection(ORG_COLLECTIONS.orgs).doc(id);
export const membersRef = (orgId: string) => orgRef(orgId).collection(ORG_COLLECTIONS.members);
export const memberRef = (orgId: string, uid: string) => membersRef(orgId).doc(uid);
/** MoMo collection accounts (encrypted provider keys), shared by the organisation's venues. */
export const paymentAccountsRef = (orgId: string) => orgRef(orgId).collection(ORG_COLLECTIONS.paymentAccounts);
/** A payment account doc: the encrypted keys plus a name people recognise ("Northside MoMo"). */
export const paymentAccountDoc = (keys: { provider: string; creds: string }, label: string, createdBy: string | null, now: number) =>
  ({ provider: keys.provider, creds: keys.creds, label, createdAt: now, updatedAt: now, createdBy });
/**
 * `{ orgIds: string[]; ownedOrgId?: string }`: the organisations a user belongs to and the one they own,
 * so "my venues" and "which organisation does a new venue join" need no query.
 */
export const userAccessRef = (uid: string) => adminDb.collection(ORG_COLLECTIONS.userAccess).doc(uid);
export const newOrgId = () => adminDb.collection(ORG_COLLECTIONS.orgs).doc().id;

export const orgIdsOf = (access: DocumentSnapshot): string[] => (access.data()?.orgIds as string[] | undefined) ?? [];
