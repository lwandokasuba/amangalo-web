'use client';

import Link from 'next/link';
import { ButtonLink } from '@/components/ui/button';
import { PendingPayments } from '@/components/momo/PendingPayments';
import { EmptyState, Notice, SectionTitle, Skeleton } from '@/components/ui/notice';
import { BookingRows, splitBookings, type MyBooking } from '@/components/venues/MyBookings';
import { useApi } from '@/lib/client/useApi';
import { captainAction, splitMatches, type MyMatch } from '@/lib/myMatches';
import type { DashboardItem } from '@/server/service';
import { CaptainCard } from './CaptainCard';
import { CompetitionList } from './CompetitionList';
import { FollowingList } from './FollowingList';
import { MatchRows } from './MatchRows';
import { MembershipCards } from './MembershipCards';

const more = (href: string, label: string) => <Link href={href} className="text-xs text-fg-2 hover:text-fg">{label}</Link>;

/** Playing home: what needs you, your next match and booking, and the competitions you play in. */
export function PlayingHome() {
  const matches = useApi<{ items: MyMatch[] }>('/api/me/matches');
  const bookings = useApi<{ bookings: MyBooking[] }>('/api/me/bookings');
  const dash = useApi<{ items: DashboardItem[] }>('/api/me/dashboard');
  const header = <h1 className="page-title">Home</h1>;

  if (matches.loading || bookings.loading || dash.loading) {
    return <div className="space-y-4">{header}<Skeleton className="h-16" /><Skeleton className="h-12" /><Skeleton className="h-12" /></div>;
  }
  const error = matches.error ?? bookings.error ?? dash.error;
  const { upcoming } = splitMatches(matches.data?.items ?? []);
  const action = captainAction(upcoming, Date.now());
  const next = upcoming.filter((m) => m !== action?.match).slice(0, 3);
  const soon = splitBookings(bookings.data?.bookings ?? []).upcoming.slice(0, 2);
  const playing = (dash.data?.items ?? []).filter((c) => c.role === 'player' && c.status !== 'completed');
  const anonymous = matches.user?.isAnonymous;
  const nothing = !action && !next.length && !soon.length && !playing.length;

  return (
    <div className="space-y-8">
      {header}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <PendingPayments />
      {anonymous && !nothing ? (
        <Notice tone="accent" title="You’re a guest on this phone" action={<ButtonLink href="/register?next=/dashboard" size="sm">Save</ButtonLink>}>
          Add Google or an email to keep your matches if you change phones.
        </Notice>
      ) : null}
      {action ? <CaptainCard key={action.match.matchId} kind={action.kind} match={action.match} onDone={() => void matches.reload()} /> : null}
      <MembershipCards />
      {next.length ? <section><SectionTitle action={more('/matches', 'All matches')}>Next up</SectionTitle><MatchRows items={next} /></section> : null}
      {soon.length ? <section><SectionTitle action={more('/bookings', 'All bookings')}>Your bookings</SectionTitle><BookingRows items={soon} /></section> : null}
      <CompetitionList title="You play in" items={playing} />
      {nothing && !error ? (
        <EmptyState
          title="Nothing on yet"
          action={(
            <span className="flex flex-wrap gap-2">
              <ButtonLink href="/j" size="sm">Join with a code</ButtonLink>
              <ButtonLink href="/venues" size="sm" variant="secondary">Find a court</ButtonLink>
            </span>
          )}
        >
          Got a link or a code from your league? Open it and your matches show up here. Booked a court? It shows here too.
        </EmptyState>
      ) : null}
      <FollowingList />
    </div>
  );
}
