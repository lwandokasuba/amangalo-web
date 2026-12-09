'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { Sheet } from '@/components/ui/sheet';
import { api, ApiError, QueuedError, track } from '@/lib/client/api';
import { useSession } from '@/lib/client/hooks';
import { getMe } from '@/lib/client/storage';

export function ScoreButton({ competitionId, ownerId, adminIds, selfSubmit, label, participants }: {
  competitionId: string;
  ownerId: string;
  adminIds: string[];
  selfSubmit: boolean;
  label: string;
  participants: { id: string; name: string; userId: string | null }[];
}) {
  const { user } = useSession();
  const router = useRouter();
  const organizer = Boolean(user && (user.uid === ownerId || adminIds.includes(user.uid)));
  const mine = participants.find((p) => (user && p.userId === user.uid) || p.id === (typeof window !== 'undefined' ? getMe(competitionId) : null));
  const canSelf = selfSubmit && Boolean(mine && user && mine.userId === user.uid);
  const [open, setOpen] = useState(false);
  const [pid, setPid] = useState('');
  const [value, setValue] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);

  if (!organizer && !canSelf) return null;
  const target = organizer ? pid : mine?.id ?? '';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(value.replace(',', '.'));
    if (!target) { setMsg({ tone: 'error', text: 'Pick who scored.' }); return; }
    if (!value || !Number.isFinite(num)) { setMsg({ tone: 'error', text: `Enter the ${label.toLowerCase()}.` }); return; }
    setBusy(true);
    setMsg(null);
    try {
      await api(`/api/competitions/${competitionId}/scores`, { body: { participantId: target, value: num, note }, queueOffline: true });
      track('result_entered', { by: organizer ? 'organizer' : 'player', kind: 'score' });
      setMsg({ tone: 'success', text: 'Score added.' });
      setValue('');
      setNote('');
      router.refresh();
    } catch (err) {
      setMsg({ tone: err instanceof QueuedError ? 'success' : 'error', text: err instanceof ApiError || err instanceof QueuedError ? err.message : 'Could not add score.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <Plus size={16} strokeWidth={1.5} aria-hidden /> Add {label.toLowerCase()}
      </Button>
      <Sheet open={open} onOpenChange={setOpen} title={`Add ${label.toLowerCase()}`}>
        <form onSubmit={submit} className="space-y-4">
          {organizer ? (
            <Field label="Who" htmlFor="score-who">
              <Select id="score-who" value={pid} onChange={(e) => setPid(e.target.value)}>
                <option value="">Choose…</option>
                {participants.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </Select>
            </Field>
          ) : (
            <p className="text-sm text-fg-2">Adding for <span className="font-medium text-fg">{mine?.name}</span></p>
          )}
          <Field label={label} htmlFor="score-value">
            <Input id="score-value" inputMode="decimal" autoComplete="off" value={value} onChange={(e) => setValue(e.target.value)} placeholder="0" className="text-lg tnum" />
          </Field>
          <Field label="Note (optional)" htmlFor="score-note">
            <Input id="score-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} placeholder="100m sprint" />
          </Field>
          {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
          <Button type="submit" size="lg" className="w-full" loading={busy}>Add</Button>
        </form>
      </Sheet>
    </>
  );
}
