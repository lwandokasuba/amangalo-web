import type { Metadata } from 'next';
import { VenueInviteAccept } from '@/components/venues/VenueInviteAccept';

export const metadata: Metadata = { title: 'Venue staff invite', robots: { index: false } };

export default function VenueInvite({ params }: { params: { token: string } }) {
  return (
    <div className="mx-auto max-w-sm space-y-4 pt-6">
      <h1 className="font-display text-xl font-bold tracking-tight">You’ve been invited to help run a venue</h1>
      <p className="text-sm text-fg-2">You’ll be able to take bookings and record payments from the desk.</p>
      <VenueInviteAccept token={params.token} />
    </div>
  );
}
