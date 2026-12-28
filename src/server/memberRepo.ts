import 'server-only';
import { isActiveMember, type Member, type Plan, type PlanPerks, type Venue } from '@/lib/venues';
import { membersRef } from './venueRepo';

/** The caller's membership at a venue, if their phone's account is attached to one. */
export async function memberByUid(venueId: string, uid: string): Promise<Member | null> {
  const snap = await membersRef(venueId).where('uid', '==', uid).limit(1).get();
  return snap.empty ? null : { ...(snap.docs[0].data() as Member), id: snap.docs[0].id };
}

export const planOf = (v: Pick<Venue, 'plans'>, planId: string): Plan | null => (v.plans ?? []).find((p) => p.id === planId) ?? null;

/** Perks that apply today: only for a paid-up member on a plan that still exists. */
export function activePerks(v: Pick<Venue, 'plans'>, m: Member | null, today: string): PlanPerks | null {
  if (!m || !isActiveMember(m, today)) return null;
  return planOf(v, m.planId)?.perks ?? null;
}
