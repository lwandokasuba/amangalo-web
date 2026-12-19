'use client';

import { useCallback, useEffect, useState } from 'react';
import type { Role } from '@/lib/access';
import { api, errorMessage } from '@/lib/client/api';
import { useRequiredSession } from '@/lib/client/hooks';
import { store } from '@/lib/client/storage';
import type { MemberView, Plan } from '@/lib/venues';

export type MembersData = { role: Role; today: string; plans: Plan[]; members: MemberView[] };

const cacheKey = (venueId: string) => `ama.members.${venueId}`;

/**
 * The venue's members. Kept on this phone too, so the desk can find and check
 * people in when the connection drops; `offline` says the list is the saved copy.
 */
export function useMembers(venueId: string) {
  const { user } = useRequiredSession();
  const [data, setData] = useState<MembersData | null>(null);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      const fresh = await api<MembersData>(`/api/venues/${venueId}/members`);
      store.set(cacheKey(venueId), fresh);
      setData(fresh);
      setOffline(false);
      setError(null);
    } catch (err) {
      const saved = store.get<MembersData | null>(cacheKey(venueId), null);
      if (saved) {
        setData(saved);
        setOffline(true);
      } else setError(errorMessage(err));
    }
  }, [venueId]);

  useEffect(() => {
    if (!user) return;
    const saved = store.get<MembersData | null>(cacheKey(venueId), null);
    if (saved) setData(saved);
    void reload();
  }, [user, venueId, reload]);

  return { data, offline, error, reload };
}
