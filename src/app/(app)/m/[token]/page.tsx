import type { Metadata } from 'next';
import { MemberClaim } from '@/components/home/MemberClaim';
import { EmptyState } from '@/components/ui/notice';
import { planLine } from '@/lib/venues/members';
import { getMemberClaim } from '@/server/memberService';

export const metadata: Metadata = { title: 'Your membership', robots: { index: false } };
export const dynamic = 'force-dynamic';

/** The link a venue sends a phone-only member: keep the plan on this phone (no sign-up needed). */
export default async function MemberClaimPage({ params }: { params: { token: string } }) {
  const info = await getMemberClaim(params.token).catch(() => null);
  if (!info) return <EmptyState title="This link has been used or replaced">Ask the venue to send you a new one.</EmptyState>;
  return (
    <div className="mx-auto max-w-sm space-y-4 pt-6">
      <p className="text-sm text-fg-2">{info.venue.name}</p>
      <h1 className="font-display text-xl font-bold tracking-tight">{info.member.name}, keep your membership on this phone</h1>
      {info.plan ? <p className="text-sm text-fg-2">{info.plan.name}: {planLine(info.plan)}.</p> : null}
      <MemberClaim token={params.token} />
    </div>
  );
}
