/** Who can do what at a venue. Pure and client-safe: the server enforces it, the UI uses it to hide what a role can't open. */

export const ROLES = ['owner', 'manager', 'staff'] as const;
export type Role = (typeof ROLES)[number];

/** `staff` is shown to people as "Front desk". */
export const ROLE_LABEL: Record<Role, string> = { owner: 'Owner', manager: 'Manager', staff: 'Front desk' };

const RANK: Record<Role, number> = { staff: 1, manager: 2, owner: 3 };

export const atLeast = (role: Role | null | undefined, min: Role): boolean => role != null && RANK[role] >= RANK[min];

/** Sort comparator: owners first, then managers, then front desk. */
export const byRank = (a: Role, b: Role): number => RANK[b] - RANK[a];

/** The higher of two roles; null counts as no role. */
export const higher = (a: Role | null, b: Role | null): Role | null => (!a ? b : !b ? a : RANK[a] >= RANK[b] ? a : b);

export type Capability =
  /** Bookings, walk-ins, blocks, check-in, recording cash. */
  | 'desk'
  /** Totals, every payment on a booking, refunds and voids. */
  | 'money'
  /** Prices, hours, courts, photos, plans. */
  | 'settings'
  | 'inviteStaff'
  | 'inviteManagers'
  /** MoMo account, deleting the venue, adding venues. */
  | 'ownerOnly';

const MIN_ROLE: Record<Capability, Role> = {
  desk: 'staff',
  money: 'manager',
  settings: 'manager',
  inviteStaff: 'manager',
  inviteManagers: 'owner',
  ownerOnly: 'owner',
};

export const can = (role: Role | null | undefined, cap: Capability): boolean => atLeast(role, MIN_ROLE[cap]);

/** Lowest role that has a capability, for error messages. */
export const minRoleFor = (cap: Capability): Role => MIN_ROLE[cap];
