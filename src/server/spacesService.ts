import 'server-only';
import type { Competition, Match } from '@/lib/models';
import type { MyMatch } from '@/lib/myMatches';
import type { ServerSignals } from '@/lib/spaces';
import type { Caller } from './auth';
import { adminDb } from './firebaseAdmin';
import { COLLECTIONS, compRef, matchesRef, participantsRef } from './repo';
import { myVenues } from './venueService';

/** What the shell needs to draw a person's spaces: one cheap read per signal. */
export async function getSpaceSignals(caller: Caller): Promise<ServerSignals> {
  const comps = adminDb.collection(COLLECTIONS.competitions);
  const [owned, admin, spot, booking, member, venues] = await Promise.all([
    comps.where('ownerId', '==', caller.uid).limit(50).get(),
    comps.where('adminIds', 'array-contains', caller.uid).limit(50).get(),
    adminDb.collectionGroup('participants').where('userId', '==', caller.uid).limit(1).get(),
    adminDb.collectionGroup('bookings').where('customerUid', '==', caller.uid).limit(1).get(),
    adminDb.collectionGroup('members').where('uid', '==', caller.uid).limit(1).get(),
    myVenues(caller),
  ]);
  const run = new Map([...owned.docs, ...admin.docs].map((d) => [d.id, d.data() as Competition]));
  const toCheck = [...run.values()].reduce((n, c) => n + (c.attentionCount ?? 0), 0);
  return {
    organises: run.size > 0,
    plays: !spot.empty || !booking.empty || !member.empty,
    venues: venues.map(({ id, slug, name, role }) => ({ id, slug, name, role })),
    toCheck,
  };
}

/** Matches the caller plays in, across every competition they have a spot in. */
export async function getMyMatches(caller: Caller): Promise<MyMatch[]> {
  const spots = await adminDb.collectionGroup('participants').where('userId', '==', caller.uid).limit(20).get();
  const byComp = new Map<string, string>();
  spots.docs.forEach((d) => byComp.set(d.ref.parent.parent!.id, d.id));
  if (!byComp.size) return [];
  const ids = [...byComp.keys()];
  const [compSnaps, matchSets] = await Promise.all([
    adminDb.getAll(...ids.map((id) => compRef(id))),
    Promise.all(ids.map(async (id) => {
      const pid = byComp.get(id)!;
      const [h, a] = await Promise.all([
        matchesRef(id).where('homeId', '==', pid).limit(30).get(),
        matchesRef(id).where('awayId', '==', pid).limit(30).get(),
      ]);
      return [...h.docs, ...a.docs].map((d) => ({ ...(d.data() as Match), id: d.id }));
    })),
  ]);
  const names = await Promise.all(ids.map(async (id, i) => {
    const pids = new Set(matchSets[i].flatMap((m) => [m.homeId, m.awayId]).filter((x): x is string => !!x));
    if (!pids.size) return new Map<string, string>();
    const snaps = await adminDb.getAll(...[...pids].map((p) => participantsRef(id).doc(p)));
    return new Map(snaps.map((s) => [s.id, (s.data()?.name as string | undefined) ?? 'TBC']));
  }));
  return ids.flatMap((id, i) => {
    const c = compSnaps[i].data() as Competition | undefined;
    if (!c) return [];
    const pid = byComp.get(id)!;
    return matchSets[i].map((m): MyMatch => ({
      competitionId: id,
      competitionName: c.name,
      slug: c.slug,
      matchId: m.id,
      label: m.label,
      side: m.homeId === pid ? 'home' : 'away',
      homeName: m.homeId ? names[i].get(m.homeId) ?? 'TBC' : 'TBC',
      awayName: m.awayId ? names[i].get(m.awayId) ?? 'TBC' : 'TBC',
      homeScore: m.homeScore,
      awayScore: m.awayScore,
      status: m.status,
      scheduledAt: m.scheduledAt,
      venue: m.venue,
      needsMe: (m.pendingFor ?? []).includes(caller.uid),
      canReport: c.settings.reporting === 'players' && (m.status === 'scheduled' || m.status === 'live') && !!m.homeId && !!m.awayId,
      reportedByMe: m.status === 'reported' && m.reportedBy === caller.uid,
      knockout: c.format === 'single_elim' || c.format === 'double_elim',
    }));
  });
}
