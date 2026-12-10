import { higher, type Role } from './roles';

/**
 * Every venue belongs to an organisation. A solo owner's organisation is created for them and never shown.
 * A member has one role; `venueIds: null` means every venue in the organisation (always true for owners).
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

export interface OrgMember {
  uid: string;
  role: Role;
  venueIds: string[] | null;
  name: string;
  addedAt: number;
  addedBy: string | null;
}

export type MemberGrant = Pick<OrgMember, 'role' | 'venueIds'>;

/** Owners always cover every venue, whatever was stored. */
export function normaliseGrant(g: MemberGrant): MemberGrant {
  if (g.role === 'owner' || g.venueIds === null) return { role: g.role, venueIds: null };
  return { role: g.role, venueIds: [...new Set(g.venueIds)].sort() };
}

export function roleAtVenue(g: MemberGrant | null | undefined, venueId: string): Role | null {
  if (!g) return null;
  const n = normaliseGrant(g);
  return n.venueIds === null || n.venueIds.includes(venueId) ? n.role : null;
}

/** Add a venue to a member. A member keeps one role: the higher of what they had and what they're given. */
export function grantVenue(existing: MemberGrant | null | undefined, role: Role, venueId: string): MemberGrant {
  if (!existing) return normaliseGrant({ role, venueIds: [venueId] });
  const next = higher(existing.role, role)!;
  const venueIds = existing.venueIds === null ? null : [...existing.venueIds, venueId];
  return normaliseGrant({ role: next, venueIds });
}

/** Take one venue away. Returns null when the member has no venues left. Owners can't lose single venues. */
export function revokeVenue(existing: MemberGrant, venueId: string, allVenueIds: string[]): MemberGrant | null {
  const n = normaliseGrant(existing);
  if (n.role === 'owner') return n;
  const from = n.venueIds ?? allVenueIds;
  const left = from.filter((id) => id !== venueId);
  return left.length ? normaliseGrant({ role: n.role, venueIds: left }) : null;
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
