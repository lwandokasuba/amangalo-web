'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { api, ApiError } from '@/lib/client/api';
import { refreshSpaces } from '@/lib/client/spaces';

export function VenueInviteAccept({ token }: { token: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-3">
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button size="lg" className="w-full" loading={busy} onClick={async () => {
        setBusy(true);
        setError(null);
        try {
          const res = await api<{ slug: string }>('/api/venue-invite/accept', { anonymous: true, body: { token } });
          refreshSpaces();
      router.push(`/venues/${res.slug}/desk`);
        } catch (err) {
          setError(err instanceof ApiError ? err.message : 'Could not accept.');
          setBusy(false);
        }
      }}>Accept invite</Button>
    </div>
  );
}
