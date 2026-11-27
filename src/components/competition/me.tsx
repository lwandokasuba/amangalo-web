'use client';

import { useEffect, useState } from 'react';
import { getMe } from '@/lib/client/storage';
import { useSession } from '@/lib/client/hooks';

/** Which participant is "you": from a join/claim on this device, or your signed-in account. */
export function useMyParticipant(competitionId: string, participants?: Record<string, { userId: string | null }>) {
  const { user } = useSession();
  const [pid, setPid] = useState<string | null>(null);
  useEffect(() => {
    const local = getMe(competitionId);
    if (local) { setPid(local); return; }
    if (user && participants) {
      const found = Object.entries(participants).find(([, p]) => p.userId === user.uid);
      setPid(found ? found[0] : null);
    }
  }, [competitionId, participants, user]);
  return pid;
}

/** Highlights your row anywhere on the page via a tiny style rule (no table re-render). */
export function MeHighlight({ competitionId, participants }: { competitionId: string; participants: Record<string, { userId: string | null }> }) {
  const pid = useMyParticipant(competitionId, participants);
  if (!pid || !/^[A-Za-z0-9_-]+$/.test(pid)) return null;
  return (
    <style>{`[data-pid="${pid}"]{background:var(--accent-soft)}[data-pid="${pid}"]>:first-child{box-shadow:inset 2px 0 var(--accent)}[data-pid-name="${pid}"]::after{content:" (you)";color:var(--text-3);font-weight:400}`}</style>
  );
}

/** "You're 3 pts behind 4th" under the table. */
export function GapCaption({ competitionId, rows, participants, unit = 'pts' }: {
  competitionId: string;
  rows: { participantId: string; rank: number | null; value: number | null }[];
  participants: Record<string, { userId: string | null }>;
  unit?: string;
}) {
  const pid = useMyParticipant(competitionId, participants);
  if (!pid) return null;
  const idx = rows.findIndex((r) => r.participantId === pid);
  const me = rows[idx];
  if (!me || me.rank == null || me.value == null) return null;
  if (me.rank === 1) return <p className="mt-2 text-sm text-fg-2">You’re top of the table. Keep it up.</p>;
  const ahead = [...rows.slice(0, idx)].reverse().find((r) => r.rank != null && r.rank < me.rank! && r.value != null);
  if (!ahead || ahead.value == null) return null;
  const gap = Math.abs(ahead.value - me.value);
  const ord = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) || n % 10 > 3 ? 0 : n % 10]}`;
  return (
    <p className="mt-2 text-sm text-fg-2">
      You’re {gap === 0 ? 'level on' : <><span className="font-medium text-fg tnum">{Number(gap.toFixed(2))}</span> {unit} behind</>} {ord(ahead.rank!)}.
    </p>
  );
}
