import { higher, type Role } from './roles';

/**
 * Every venue belongs to an organisation. A solo owner's organisation is created for them and never shown.
 * Owners run every venue. Everyone else has a role per venue, so a person can be a manager at one venue
 * and front desk at another.
 */
export interface Org {
  id: string;
  name: string;
  ownerId: string;
  /** Created behind the scenes for a single owner; the UI shows no organisation until there is a team. */
  solo: boolean;
  createdAt: number;
  updatedAt: number;
}

/** A role someone can be invited to; owners are not invited. */
export type TeamRole = Exclude<Role, 'owner'>;

export type VenueRoles = Record<string, TeamRole>;

export interface MemberGrant {
  owner: boolean;
  venueRoles: VenueRoles;
}

export interface OrgMember extends MemberGrant {
  uid: string;
  name: string;
  addedAt: number;
  addedBy: string | null;
}

export function roleAtVenue(g: MemberGrant | null | undefined, venueId: string): Role | null {
  if (!g) return null;
  return g.owner ? 'owner' : (g.venueRoles[venueId] ?? null);
}

/** Give a member a role at one venue. Never lowers a role they already have there. */
export function grantVenue(existing: MemberGrant | null | undefined, role: Role, venueId: string): MemberGrant {
  const base: MemberGrant = existing ?? { owner: false, venueRoles: {} };
  if (role === 'owner') return { owner: true, venueRoles: { ...base.venueRoles } };
  const next = higher(base.venueRoles[venueId] ?? null, role) as TeamRole;
  return { owner: base.owner, venueRoles: { ...base.venueRoles, [venueId]: next } };
}

/** Take one venue away. Returns null when the member has nothing left. Owners keep every venue. */
export function revokeVenue(existing: MemberGrant, venueId: string): MemberGrant | null {
  if (existing.owner) return existing;
  const { [venueId]: _gone, ...rest } = existing.venueRoles;
  return Object.keys(rest).length ? { owner: false, venueRoles: rest } : null;
}

/** The role lists stored on venues before organisations. Read as a fallback for one release. */
export interface LegacyVenueRoles {
  ownerId: string;
  managerIds?: string[];
  staffIds?: string[];
}

export function legacyRole(v: LegacyVenueRoles, uid: string | null | undefined): Role | null {
  if (!uid) return null;
  if (v.ownerId === uid) return 'owner';
  if ((v.managerIds ?? []).includes(uid)) return 'manager';
  if ((v.staffIds ?? []).includes(uid)) return 'staff';
  return null;
}

/** Members an organisation needs so that a venue's legacy lists keep working. Pure: the migration and tests share it. */
export function grantsFromLegacy(v: LegacyVenueRoles & { id: string }): { uid: string; role: Role; venueId: string }[] {
  const out = new Map<string, Role>();
  for (const uid of v.staffIds ?? []) out.set(uid, 'staff');
  for (const uid of v.managerIds ?? []) out.set(uid, 'manager');
  out.set(v.ownerId, 'owner');
  return [...out].map(([uid, role]) => ({ uid, role, venueId: v.id }));
}

/** What the org migration looks at on a venue doc. */
export interface LegacyVenueState {
  orgId?: string;
  managerIds?: string[];
  staffIds?: string[];
  paymentsConnected?: boolean;
  paymentAccountId?: string | null;
}

/** Whether a venue still has something from before organisations: no organisation, public role lists, or its own MoMo keys. */
export function needsMigration(v: LegacyVenueState): boolean {
  return !v.orgId || v.managerIds !== undefined || v.staffIds !== undefined || Boolean(v.paymentsConnected && !v.paymentAccountId);
}
