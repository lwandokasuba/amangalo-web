'use client';

import { useEffect, useSyncExternalStore } from 'react';
import type { Role } from '@/lib/access/roles';
import { GUEST_SPACES, spacesFor, type ServerSignals, type Space, type SpacesInfo } from '@/lib/spaces';
import { api } from './api';
import { useLocalFollows } from './follows';
import { useSession } from './hooks';
import { store } from './storage';

const CACHE = 'ama.spaces';
const LAST = 'ama.space';

type Entry = { uid: string; signals: ServerSignals };

/* One shared copy for every menu on the page, so the shell asks the server once per page load. */
let entry: Entry | null = null;
let asked: string | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function load(uid: string, force = false) {
  if (asked === uid && !force) return;
  asked = uid;
  if (entry?.uid !== uid) {
    const cached = store.get<Entry | null>(CACHE, null);
    entry = cached?.uid === uid ? cached : null;
    emit();
  }
  api<ServerSignals>('/api/me/spaces')
    .then((signals) => {
      if (asked !== uid) return;
      entry = { uid, signals };
      store.set(CACHE, entry);
      emit();
    })
    .catch(() => undefined);
}

/** Call after anything that can add a space (a new competition, venue or accepted invite). */
export function refreshSpaces() {
  if (asked) load(asked, true);
}

export function rememberSpace(space: Space) {
  store.set(LAST, space);
}

export function lastSpace(): Space | null {
  return store.get<Space | null>(LAST, null);
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const getEntry = () => entry;
const getServerEntry = () => null;

/**
 * The caller's spaces. Draws from the last answer on this phone straight away
 * (so the menu doesn't jump), then asks the server in the background.
 */
export function useSpaces(): { info: SpacesInfo; ready: boolean } {
  const { status, user } = useSession();
  const follows = useLocalFollows();
  const current = useSyncExternalStore(subscribe, getEntry, getServerEntry);

  useEffect(() => {
    if (user) load(user.uid);
  }, [user]);

  const signals = user && current?.uid === user.uid ? current.signals : null;
  if (!signals) return { info: GUEST_SPACES, ready: status === 'ready' && !user };
  return {
    info: { spaces: spacesFor({ ...signals, follows: follows.length > 0 }), venues: signals.venues, toCheck: signals.toCheck },
    ready: true,
  };
}

/** The caller's role at a venue: undefined while unknown, null for none. The server checks again on every call. */
export function useVenueRole(venueId: string): Role | null | undefined {
  const { status, user } = useSession();
  const { info, ready } = useSpaces();
  if (status === 'ready' && !user) return null;
  if (!ready || !user) return undefined;
  return info.venues.find((v) => v.id === venueId)?.role ?? null;
}
