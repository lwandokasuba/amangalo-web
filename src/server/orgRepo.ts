import 'server-only';
import { adminDb } from './firebaseAdmin';

/** Organisations, their members and each user's organisations. All server-only (see firestore.rules). */
export const ORG_COLLECTIONS = { orgs: 'orgs', members: 'members', userAccess: 'userAccess' } as const;

export const orgRef = (id: string) => adminDb.collection(ORG_COLLECTIONS.orgs).doc(id);
export const memberRef = (orgId: string, uid: string) => orgRef(orgId).collection(ORG_COLLECTIONS.members).doc(uid);
/** `{ orgIds: string[] }`: which organisations a user belongs to, so "my venues" needs no collection-group query. */
export const userAccessRef = (uid: string) => adminDb.collection(ORG_COLLECTIONS.userAccess).doc(uid);
export const newOrgId = () => adminDb.collection(ORG_COLLECTIONS.orgs).doc().id;
