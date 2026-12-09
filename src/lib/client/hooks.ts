'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { hasPreviousSession, session, startSession } from './session';

const serverState = { status: 'unknown' as const, user: null };

/**
 * Current Firebase user. Auth only loads eagerly on devices that signed in
 * before; everyone else loads it on their first action (create, join, follow).
 */
export function useSession() {
  const state = useSyncExternalStore(session.subscribe, session.get, () => serverState);
  useEffect(() => {
    if (state.status !== 'unknown' || !hasPreviousSession()) return;
    const idle = (window as Window & { requestIdleCallback?: (cb: () => void) => number }).requestIdleCallback;
    const start = () => void startSession();
    if (idle) idle(start);
    else setTimeout(start, 300);
  }, [state.status]);
  return state;
}

/** True for a member signed in with an account (not a guest). */
export function useSignedIn() {
  const { user } = useSession();
  return !!user && !user.isAnonymous;
}

/** Forces auth to load (for pages that need to know who you are). */
export function useRequiredSession() {
  const state = useSession();
  useEffect(() => {
    void startSession();
  }, []);
  return state;
}

export function useMounted() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted;
}

export function useOnline() {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  return online;
}

/** Whether a CSS media query matches; null during server render and hydration. */
export function useMediaQuery(query: string): boolean | null {
  return useSyncExternalStore(
    (onChange) => {
      const mq = window.matchMedia(query);
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    },
    () => window.matchMedia(query).matches,
    () => null,
  );
}
