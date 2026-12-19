'use client';

import { useCallback, useEffect, useState } from 'react';
import type { Role } from '@/lib/access';
import { api, ApiError, errorMessage } from '@/lib/client/api';
import { useRequiredSession } from '@/lib/client/hooks';
import { KEYS, store } from '@/lib/client/storage';
import type { MemberView, Plan } from '@/lib/venues';

export type MembersData = { role: Role; today: string; plans: Plan[]; members: MemberView[] };

const cacheKey = (venueId: string) => `${KEYS.members}${venueId}`;
/** The offline copy keeps what the desk needs to find and check people in, not their payment history. */
const forCache = (d: MembersData): MembersData => ({ ...d, members: d.members.map((m) => ({ ...m, payments: [] })) });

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
      store.set(cacheKey(venueId), forCache(fresh));
      setData(fresh);
      setOffline(false);
      setError(null);
    } catch (err) {
      // No longer on the team: drop the copy instead of showing it.
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        store.remove(cacheKey(venueId));
        setData(null);
        setError(errorMessage(err));
        return;
      }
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
