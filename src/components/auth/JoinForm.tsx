'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { api, ApiError, track } from '@/lib/client/api';
import { setFollowLocal, setMe } from '@/lib/client/storage';

/** One field, one tap. Signs in anonymously behind the scenes. */
export function JoinForm({ code, slug, competitionId, competitionName, approval }: { code: string; slug: string; competitionId: string; competitionName: string; approval: boolean }) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setError('Enter your name or team name.'); return; }
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ participantId: string; pending: boolean; slug: string }>(`/api/join/${code}`, { anonymous: true, body: { name: name.trim() } });
      setMe(competitionId, res.participantId);
      setFollowLocal({ id: competitionId, slug, name: competitionName }, true);
      track('join', { pending: res.pending });
      if (res.pending) setPending(true);
      else router.push(`/competitions/${slug}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not join. Try again.');
    } finally {
      setBusy(false);
    }
  };

  if (pending) {
    return <Notice tone="accent" title="Request sent">The organizer will approve you. We’ll show your matches here once you’re in.</Notice>;
  }
  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="Your name or team" htmlFor="join-name" error={error}>
        <Input id="join-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoComplete="name" autoFocus />
      </Field>
      <Button type="submit" size="lg" className="w-full" loading={busy}>{approval ? 'Ask to join' : 'Join'}</Button>
      <p className="text-xs text-fg-3">No account needed. You can add an email later to keep your spot on a new phone.</p>
    </form>
  );
}
