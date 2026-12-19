import type { Metadata } from 'next';
import { InviteAccept } from '@/components/auth/InviteAccept';

export const metadata: Metadata = { title: 'Co-organizer invite', robots: { index: false } };

export default function InvitePage({ params }: { params: { token: string } }) {
  return (
    <div className="mx-auto max-w-sm space-y-4 pt-6">
      <h1 className="font-display text-xl font-bold tracking-tight">You’ve been invited to help organize</h1>
      <p className="text-sm text-fg-2">Co-organizers can enter results and manage players.</p>
      <InviteAccept token={params.token} />
    </div>
  );
}
