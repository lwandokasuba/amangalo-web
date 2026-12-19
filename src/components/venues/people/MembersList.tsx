'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';
import { ChevronRight, Search, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState, Notice, SectionTitle, Skeleton } from '@/components/ui/notice';
import { Pill } from '@/components/ui/status';
import { LIST, ROW } from '@/components/home/CompetitionList';
import { MEMBER_STATUS_TEXT, searchMembers, type MemberView } from '@/lib/venues';
import { fmtDate } from '@/lib/venues/time';
import { useMembers } from './useMembers';

const AddMemberSheet = dynamic(() => import('./AddMemberSheet'), { ssr: false });
const MemberSheet = dynamic(() => import('./MemberSheet'), { ssr: false });

export function MemberStatusPill({ m }: { m: Pick<MemberView, 'status'> }) {
  const s = MEMBER_STATUS_TEXT[m.status];
  return <Pill tone={s.tone} dot>{s.label}</Pill>;
}

/** People tab: members with search, sign-up and a sheet per member (pay, claim link, plan). */
export function MembersList({ venueId, venueName, paymentsConnected }: { venueId: string; venueName: string; paymentsConnected: boolean }) {
  const { data, offline, error, reload } = useMembers(venueId);
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  if (error) return <Notice tone="error">{error}</Notice>;
  if (!data) return <Skeleton className="h-24" />;
  const shown = q.trim() ? searchMembers(data.members, q, 50) : data.members;
  const selected = data.members.find((m) => m.id === open) ?? null;
  const counts = { active: data.members.filter((m) => m.status === 'active' || m.status === 'due_soon').length, due: data.members.filter((m) => m.status === 'due_soon' || m.status === 'expired').length };

  return (
    <section className="space-y-3">
      <SectionTitle action={data.plans.some((p) => p.active) ? <Button size="sm" onClick={() => setAdding(true)}><UserPlus size={16} aria-hidden /> Add member</Button> : null}>
        Members
      </SectionTitle>
      <p className="text-sm text-fg-2 tnum">{counts.active} active · {counts.due} to renew{offline ? ' · saved copy (offline)' : ''}</p>
      {!data.plans.length ? <Notice tone="neutral">Add a plan in Settings, Classes and members, to start signing people up.</Notice> : null}
      <label className="relative block">
        <span className="sr-only">Search members</span>
        <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg-3" />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or phone"
          className="h-12 w-full rounded border border-border-control bg-transparent pl-9 pr-3 placeholder:text-fg-3 focus:border-accent focus:outline-none lg:h-10" />
      </label>
      {shown.length ? (
        <ul className={LIST}>
          {shown.map((m) => (
            <li key={m.id}>
              <button type="button" onClick={() => setOpen(m.id)} className={`${ROW} w-full text-left`}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{m.name}</span>
                  <span className="block truncate text-xs text-fg-3 tnum">
                    {data.plans.find((p) => p.id === m.planId)?.name ?? 'No plan'}{m.paidUntil ? ` · until ${fmtDate(m.paidUntil)}` : ''}{m.claimed ? '' : ' · not on their phone yet'}
                  </span>
                </span>
                <MemberStatusPill m={m} />
                <ChevronRight size={16} className="text-fg-3" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title={q ? `No member matches “${q}”` : 'No members yet'}>{q ? 'Check the spelling, or add them.' : 'Sign people up here; they pay by MoMo request or cash at the desk.'}</EmptyState>
      )}
      {adding ? <AddMemberSheet venueId={venueId} venueName={venueName} plans={data.plans.filter((p) => p.active)} onClose={() => setAdding(false)} onDone={reload} /> : null}
      {selected ? (
        <MemberSheet venueId={venueId} venueName={venueName} member={selected} plans={data.plans} role={data.role} paymentsConnected={paymentsConnected}
          onClose={() => setOpen(null)} onChanged={reload} />
      ) : null}
    </section>
  );
}
