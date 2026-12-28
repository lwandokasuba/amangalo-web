'use client';

import { ButtonLink } from '@/components/ui/button';
import { PendingPayments } from '@/components/momo/PendingPayments';
import { EmptyState, Notice, SectionTitle, Skeleton } from '@/components/ui/notice';
import { useApi } from '@/lib/client/useApi';
import { BookingRows, splitBookings, type MyBooking } from './MyBookings';

export function MyBookingsPage() {
  const { data, error, loading } = useApi<{ bookings: MyBooking[] }>('/api/me/bookings');
  const header = (
    <div className="flex items-center justify-between gap-2">
      <h1 className="page-title">Bookings</h1>
      <ButtonLink href="/venues" size="sm">Find a court</ButtonLink>
    </div>
  );
  if (loading) return <div className="space-y-4">{header}<Skeleton className="h-12" /><Skeleton className="h-12" /></div>;
  const { upcoming, past } = splitBookings(data?.bookings ?? []);
  return (
    <div className="space-y-8">
      {header}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <PendingPayments />
      {upcoming.length ? <section><SectionTitle>Coming up</SectionTitle><BookingRows items={upcoming} /></section> : null}
      {past.length ? <section><SectionTitle>Earlier</SectionTitle><BookingRows items={past.slice(0, 20)} /></section> : null}
      {!upcoming.length && !past.length && !error ? (
        <EmptyState title="No bookings yet">Find a court, pick a free slot and the venue confirms it. Your bookings show up here.</EmptyState>
      ) : null}
    </div>
  );
}
