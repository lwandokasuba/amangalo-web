import type { Metadata } from 'next';
import { MembersList } from '@/components/venues/people/MembersList';
import { TeamList } from '@/components/venues/people/TeamList';
import { featuresOf } from '@/lib/venues';
import { venueForPage } from '@/server/venuePage';

export const metadata: Metadata = { title: 'People', robots: { index: false } };
export const dynamic = 'force-dynamic';

export default async function PeoplePage({ params }: { params: { slug: string } }) {
  const venue = await venueForPage(params.slug);
  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-medium text-fg-3">{venue.name}</p>
        <h1 className="page-title">People</h1>
      </header>
      {featuresOf(venue).memberships ? <MembersList venueId={venue.id} venueName={venue.name} paymentsConnected={venue.paymentsConnected} /> : null}
      <TeamList venueId={venue.id} />
    </div>
  );
}
