'use client';

import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import type { MatchStatus } from '@/lib/models';
import { MatchStatusDot } from '@/components/ui/status';
import { LocalTime } from './LocalTime';
import { useMyParticipant } from './me';

interface Card {
  id: string;
  label: string;
  homeId: string | null;
  awayId: string | null;
  home: string;
  away: string;
  status: MatchStatus;
  scheduledAt: number | null;
  href: string;
}

/** Pinned "Your next match" for players who joined or claimed a spot. */
export function NextMatchCard({ competitionId, participants, matches }: {
  competitionId: string;
  participants: Record<string, { userId: string | null }>;
  matches: Card[];
}) {
  const pid = useMyParticipant(competitionId, participants);
  if (!pid) return null;
  const mine = matches.find((m) => m.homeId === pid || m.awayId === pid);
  if (!mine) return null;
  return (
    <Link href={mine.href} scroll={false} className="flex items-center gap-3 rounded-md border border-accent/50 bg-accent-soft px-3 py-3 hover:border-accent">
      <MatchStatusDot status={mine.status} />
      <div className="min-w-0 flex-1">
        <p className="text-2xs font-medium uppercase text-fg-3">
          {mine.status === 'reported' ? 'Needs confirmation' : mine.status === 'live' ? 'Live now' : 'Your next match'} · {mine.label}
        </p>
        <p className="truncate font-medium">{mine.home} v {mine.away}</p>
        {mine.scheduledAt ? <LocalTime ms={mine.scheduledAt} className="text-xs text-fg-2" /> : null}
      </div>
      <ChevronRight size={16} strokeWidth={1.5} className="text-fg-3" aria-hidden />
    </Link>
  );
}
