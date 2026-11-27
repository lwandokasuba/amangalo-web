'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Settings2, Trophy } from 'lucide-react';
import { Button, ButtonLink } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { api, ApiError, track } from '@/lib/client/api';
import { useSession } from '@/lib/client/hooks';

export interface OrganizerInfo {
  id: string;
  slug: string;
  ownerId: string;
  adminIds: string[];
  status: 'draft' | 'active' | 'completed';
  championReady: boolean;
  championName: string | null;
  hasResults: boolean;
}

export function useIsOrganizer(c: Pick<OrganizerInfo, 'ownerId' | 'adminIds'>) {
  const { user } = useSession();
  return Boolean(user && (c.ownerId === user.uid || c.adminIds.includes(user.uid)));
}

export function ManageLink({ c }: { c: OrganizerInfo }) {
  const organizer = useIsOrganizer(c);
  if (!organizer) return null;
  return (
    <ButtonLink href={`/competitions/${c.slug}/manage`} variant="secondary" size="sm">
      <Settings2 size={16} strokeWidth={1.5} aria-hidden /> Manage
    </ButtonLink>
  );
}

/** Contextual prompts for organizers: save as guest, start, declare champion. */
export function OrganizerPrompts({ c }: { c: OrganizerInfo }) {
  const { user } = useSession();
  const organizer = useIsOrganizer(c);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!organizer) return null;

  const finish = async () => {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/competitions/${c.id}/finish`, { body: {} });
      track('competition_finished');
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not finish. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      {c.status === 'draft' ? (
        <Notice tone="accent" title="Not started yet" action={<ButtonLink href={`/competitions/${c.slug}/manage`} size="sm">Open setup</ButtonLink>}>
          Add players, then start to generate fixtures.
        </Notice>
      ) : null}
      {c.status === 'active' && c.championReady ? (
        <Notice
          tone="accent"
          title="All matches played"
          action={<Button size="sm" onClick={finish} loading={busy}><Trophy size={16} strokeWidth={1.5} aria-hidden /> Declare champion</Button>}
        >
          {c.championName ? `${c.championName} wins. Finish to share the champion card.` : 'Finish the competition to share the final result.'}
        </Notice>
      ) : null}
      {user?.isAnonymous && c.hasResults ? (
        <Notice
          title="Save this competition"
          action={<ButtonLink href={`/register?next=/competitions/${c.slug}`} size="sm" variant="secondary">Save</ButtonLink>}
        >
          You’re running it as a guest. Add an email or Google so you don’t lose it if you change phones.
        </Notice>
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
    </div>
  );
}

export function JoinLink({ joinCode }: { joinCode: string }) {
  return (
    <Link href={`/j/${joinCode}`} className="inline-flex h-8 items-center rounded bg-accent px-3 text-sm font-medium text-accent-fg hover:bg-accent-hover">
      Join
    </Link>
  );
}
