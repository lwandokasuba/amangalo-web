import type { Metadata } from 'next';
import { ClaimForm } from '@/components/auth/ClaimForm';
import { EmptyState } from '@/components/ui/notice';
import { getCompetitionData, resolveJoinCode } from '@/server/repo';

export const metadata: Metadata = { title: 'Claim your spot', robots: { index: false } };

export default async function ClaimPage({ params }: { params: { code: string; token: string } }) {
  const ref = await resolveJoinCode(params.code);
  const data = ref ? await getCompetitionData(ref.competitionId) : null;
  const pid = decodeURIComponent(params.token).split('.')[0];
  const participant = data?.participants.find((p) => p.id === pid);
  if (!data || !participant) {
    return <div className="mx-auto max-w-sm pt-6"><EmptyState title="This claim link isn’t valid.">Ask the organizer for a new one.</EmptyState></div>;
  }
  return (
    <div className="mx-auto max-w-sm space-y-4 pt-6">
      <p className="text-xs font-medium text-fg-3">{data.competition.name}</p>
      <h1 className="font-display text-xl font-bold tracking-tight">Are you {participant.name}?</h1>
      <p className="text-sm text-fg-2">Claim this spot to see your next match first and report your own results.</p>
      <ClaimForm code={params.code} token={decodeURIComponent(params.token)} slug={data.competition.slug} competitionId={data.competition.id} claimed={Boolean(participant.userId)} />
    </div>
  );
}
