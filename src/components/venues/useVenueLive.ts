'use client';

import { useEffect, useRef } from 'react';
import { realtimeDb } from '@/lib/client/firebase';
import { isLite } from '@/lib/client/storage';
import { dayKey } from '@/lib/venues/time';

/** Calls `onChange` when the server bumps venueLive/{venue}/{day}. One small RTDB listener. */
export function useVenueLive(venueId: string, date: string, onChange: () => void) {
  const cb = useRef(onChange);
  cb.current = onChange;
  useEffect(() => {
    if (isLite()) return;
    let unsub: (() => void) | null = null;
    let cancelled = false;
    let first = true;
    (async () => {
      const db = await realtimeDb();
      const { ref, onValue } = await import('firebase/database');
      if (cancelled) return;
      unsub = onValue(ref(db, `venueLive/${venueId}/${dayKey(date)}`), () => {
        if (first) { first = false; return; }
        cb.current();
      });
    })().catch(() => undefined);
    return () => {
      cancelled = true;
      unsub?.();
    };
  }, [venueId, date]);
}

export function newRequestId(): string {
  const c = globalThis.crypto;
  return c && 'randomUUID' in c ? c.randomUUID().replace(/-/g, '') : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 14)}`;
}
