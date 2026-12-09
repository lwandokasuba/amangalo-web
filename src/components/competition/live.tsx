'use client';

import { useRouter } from 'next/navigation';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { realtimeDb } from '@/lib/client/firebase';
import { isLite } from '@/lib/client/storage';
import { session } from '@/lib/client/session';
import { cn } from '@/lib/cn';

interface LiveScore { homeScore: number; awayScore: number; updatedAt: number }
interface TickerItem { name: string; value: number; at: number }
interface LiveState { scores: Record<string, LiveScore>; ticker: TickerItem[]; watching: number; connected: boolean }

const LiveContext = createContext<LiveState>({ scores: {}, ticker: [], watching: 0, connected: false });
export const useLive = () => useContext(LiveContext);

/**
 * One Realtime Database listener per page, attached only while the competition
 * is running, the tab is visible and Lite mode is off. A version bump from the
 * server triggers a lightweight RSC refresh so tables and brackets update.
 */
export function LiveProvider({ competitionId, active, children }: { competitionId: string; active: boolean; children: ReactNode }) {
  const router = useRouter();
  const [state, setState] = useState<LiveState>({ scores: {}, ticker: [], watching: 0, connected: false });
  const baseline = useRef<number | null>(null);

  useEffect(() => {
    if (!active || isLite()) return;
    let unsubs: (() => void)[] = [];
    let cancelled = false;
    let presenceCleanup: (() => void) | null = null;

    const attach = async () => {
      const db = await realtimeDb();
      const mod = await import('firebase/database');
      if (cancelled) return;
      const liveRef = mod.ref(db, `live/${competitionId}`);
      unsubs.push(mod.onValue(liveRef, (snap) => {
        const v = (snap.val() ?? {}) as { version?: number; matches?: Record<string, LiveScore>; ticker?: TickerItem[] };
        const version = v.version ?? 0;
        if (baseline.current == null) baseline.current = version;
        else if (version !== baseline.current) {
          baseline.current = version;
          router.refresh();
        }
        setState((s) => ({ ...s, scores: v.matches ?? {}, ticker: v.ticker ?? [], connected: true }));
      }));
      unsubs.push(mod.onValue(mod.ref(db, `presence/${competitionId}`), (snap) => {
        setState((s) => ({ ...s, watching: snap.size }));
      }));
      const uid = session.get().user?.uid;
      if (uid) {
        const me = mod.ref(db, `presence/${competitionId}/${uid}`);
        await mod.set(me, Date.now()).catch(() => undefined);
        mod.onDisconnect(me).remove().catch(() => undefined);
        presenceCleanup = () => void mod.remove(me).catch(() => undefined);
      }
    };

    const detach = () => {
      unsubs.forEach((u) => u());
      unsubs = [];
      presenceCleanup?.();
      presenceCleanup = null;
      setState((s) => ({ ...s, connected: false }));
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        if (!unsubs.length) void attach();
      } else {
        detach();
      }
    };

    if (document.visibilityState === 'visible') void attach();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
      detach();
    };
  }, [active, competitionId, router]);

  return <LiveContext.Provider value={state}>{children}</LiveContext.Provider>;
}

/** Live score for a match: falls back to the server value, flashes on change. */
export function LiveScoreText({ matchId, home, away, className }: { matchId: string; home: number | null; away: number | null; className?: string }) {
  const { scores } = useLive();
  const live = scores[matchId];
  const h = live?.homeScore ?? home;
  const a = live?.awayScore ?? away;
  return (
    <span key={`${h}-${a}`} aria-live="polite" className={cn('rounded px-1 tnum', live && 'animate-flash', className)}>
      {h ?? 0}–{a ?? 0}
    </span>
  );
}

export function LiveSideValue({ matchId, side, fallback }: { matchId: string; side: 'home' | 'away'; fallback: number | null }) {
  const { scores } = useLive();
  const live = scores[matchId];
  const value = live ? (side === 'home' ? live.homeScore : live.awayScore) : fallback;
  return <span key={String(value)} className="animate-flash rounded text-live tnum">{value ?? 0}</span>;
}

export function WatchingCount() {
  const { watching, connected } = useLive();
  if (!connected || watching < 2) return null;
  return <span className="text-xs text-fg-3">{watching} watching</span>;
}

export function Ticker() {
  const { ticker } = useLive();
  if (!ticker.length) return null;
  const latest = ticker[0];
  return (
    <p className="truncate text-xs text-fg-2" aria-live="polite">
      <span className="mr-2 text-2xs font-medium uppercase text-live">Latest</span>
      {latest.name} posted <span className="font-medium text-fg tnum">{latest.value}</span>
    </p>
  );
}
