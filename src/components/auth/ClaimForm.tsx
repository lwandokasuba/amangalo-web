'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button, ButtonLink } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { api, ApiError, track } from '@/lib/client/api';
import { setMe } from '@/lib/client/storage';

export function ClaimForm({ code, token, slug, competitionId, claimed }: { code: string; token: string; slug: string; competitionId: string; claimed: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const claim = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ participantId: string }>('/api/claim', { anonymous: true, body: { code, token } });
      setMe(competitionId, res.participantId);
      track('claim');
      router.push(`/competitions/${slug}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not claim this spot.');
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      {claimed ? <Notice>Someone has already claimed this spot. If that was you on another phone, sign in with the same account.</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button size="lg" className="w-full" onClick={claim} loading={busy} disabled={claimed}>This is me</Button>
      <ButtonLink href={`/competitions/${slug}`} variant="ghost" className="w-full">Just view the competition</ButtonLink>
    </div>
  );
}
