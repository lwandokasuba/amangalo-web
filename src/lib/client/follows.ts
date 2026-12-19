'use client';

import { useEffect, useState } from 'react';
import { api, track } from './api';
import { session } from './session';
import { getFollows, setFollowLocal, type LocalFollow } from './storage';

/** Competitions followed on this phone; updates when a follow changes in any tab. */
export function useLocalFollows() {
  const [follows, setFollows] = useState<LocalFollow[]>([]);
  useEffect(() => {
    const load = () => setFollows(getFollows());
    load();
    window.addEventListener('ama:follows', load);
    window.addEventListener('storage', load);
    return () => {
      window.removeEventListener('ama:follows', load);
      window.removeEventListener('storage', load);
    };
  }, []);
  return follows;
}

/** Follow state for one competition: saved on this phone, synced when signed in. */
export function useFollow(c: { id: string; slug: string; name: string }) {
  const follows = useLocalFollows();
  const following = follows.some((f) => f.id === c.id);
  const set = (next: boolean) => {
    setFollowLocal(c, next);
    track('follow', { on: next });
    if (session.get().user) api('/api/follows', { body: { competitionId: c.id, follow: next } }).catch(() => undefined);
  };
  return { following, set, toggle: () => set(!following) };
}
