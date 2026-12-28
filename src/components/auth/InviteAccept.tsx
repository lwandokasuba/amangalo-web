'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { api, ApiError } from '@/lib/client/api';
import { refreshSpaces } from '@/lib/client/spaces';

export function InviteAccept({ token }: { token: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const accept = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ slug: string }>('/api/admin-invite/accept', { anonymous: true, body: { token } });
      refreshSpaces();
      router.push(`/competitions/${res.slug}/manage`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not accept the invite.');
      setBusy(false);
    }
  };
  return (
    <div className="space-y-3">
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button size="lg" className="w-full" onClick={accept} loading={busy}>Accept invite</Button>
    </div>
  );
}
