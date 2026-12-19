'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, ApiError } from '@/lib/client/api';

/** Saves a patch to the venue settings and refreshes the page. */
export function useSave(venueId: string) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const save = async (patch: Record<string, unknown>) => {
    setBusy(true);
    setMsg(null);
    try {
      await api(`/api/venues/${venueId}`, { method: 'PATCH', body: patch });
      setMsg({ tone: 'success', text: 'Saved.' });
      router.refresh();
    } catch (err) {
      setMsg({ tone: 'error', text: err instanceof ApiError ? err.message : 'Could not save.' });
    } finally {
      setBusy(false);
    }
  };
  return { busy, msg, save };
}
