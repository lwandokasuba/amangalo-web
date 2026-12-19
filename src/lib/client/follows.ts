'use client';

import { useEffect, useState } from 'react';
import { getFollows, type LocalFollow } from './storage';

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
