'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { api, errorMessage } from '@/lib/client/api';
import { refreshSpaces } from '@/lib/client/spaces';

export function MemberClaim({ token }: { token: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const claim = async () => {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/member-claim/${encodeURIComponent(token)}`, { anonymous: true, body: {} });
      refreshSpaces();
      router.push('/dashboard');
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };
  return (
    <div className="space-y-3">
      <Button size="lg" className="w-full" loading={busy} onClick={claim}>Keep it on this phone</Button>
      <p className="text-xs text-fg-3">No sign-up needed. Your plan, the date it runs to and a Pay button show on your home screen.</p>
      {error ? <Notice tone="error">{error}</Notice> : null}
    </div>
  );
}
