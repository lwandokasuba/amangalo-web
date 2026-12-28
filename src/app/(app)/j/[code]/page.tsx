import type { Metadata } from 'next';
import Link from 'next/link';
import { JoinForm } from '@/components/auth/JoinForm';
import { EmptyState } from '@/components/ui/notice';
import { FORMAT_LABEL } from '@/lib/models';
import { getCompetitionData, resolveJoinCode } from '@/server/repo';

export const metadata: Metadata = { title: 'Join', robots: { index: false } };

export default async function JoinPage({ params }: { params: { code: string } }) {
  const ref = await resolveJoinCode(params.code);
  const data = ref ? await getCompetitionData(ref.competitionId) : null;
  if (!data) {
    return (
      <div className="mx-auto max-w-sm pt-6">
        <EmptyState title="No competition with that code." action={<Link href="/j" className="text-sm underline underline-offset-4">Try another code</Link>}>
          Check the letters with the organizer. Codes don’t use 0, O, 1, I or L.
        </EmptyState>
      </div>
    );
  }
  const c = data.competition;
  const open = c.registration !== 'closed' && (c.status === 'draft' || (c.format === 'leaderboard' && c.status === 'active'));
  return (
    <div className="mx-auto max-w-sm space-y-5 pt-6">
      <div>
        <p className="text-xs font-medium text-fg-3">{FORMAT_LABEL[c.format]} · {c.participantCount} players · by {c.ownerName}</p>
        <h1 className="mt-1 font-display text-xl font-bold tracking-tight">{c.name}</h1>
        {c.settings.entryFee ? <p className="mt-1 text-sm text-fg-2">Entry fee K{c.settings.entryFee.amount}{c.settings.entryFee.payTo ? `, pay ${c.settings.entryFee.payTo}` : ''}</p> : null}
      </div>
      {open ? (
        <JoinForm code={c.joinCode} slug={c.slug} competitionId={c.id} competitionName={c.name} approval={c.registration === 'approval'} />
      ) : (
        <EmptyState title={c.status === 'draft' ? `Registration is closed. Ask ${c.ownerName} to add you.` : 'This competition has already started.'} action={<Link href={`/competitions/${c.slug}`} className="text-sm underline underline-offset-4">View the competition</Link>}>
          You can still follow along without joining.
        </EmptyState>
      )}
    </div>
  );
}
