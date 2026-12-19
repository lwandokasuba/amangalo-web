'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { Sheet, SHEET_STICKY_FOOTER } from '@/components/ui/sheet';
import { api, errorMessage, track } from '@/lib/client/api';
import { store } from '@/lib/client/storage';
import { formatKwacha } from '@/lib/venues/pricing';
import { fmtDate, fmtRange } from '@/lib/venues/time';
import type { PublicClass } from './ClassesList';

const CONTACT = 'ama.contact';

/** Name and phone, then you're on the list. Pay at the venue; members pay their rate. */
export default function TakeSpotSheet({ venueId, venueName, cls, onClose, onTaken }: { venueId: string; venueName: string; cls: PublicClass; onClose: () => void; onTaken: () => void }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [price, setPrice] = useState<number | null>(null);
  useEffect(() => {
    const saved = store.get<{ name?: string; phone?: string }>(CONTACT, {});
    setName(saved.name ?? '');
    setPhone(saved.phone ?? '');
  }, []);

  const take = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ price: number }>(`/api/venues/${venueId}/classes/${cls.id}/spots`, { anonymous: true, body: { name: name.trim(), phone: phone.trim() } });
      store.set(CONTACT, { ...store.get<object>(CONTACT, {}), name: name.trim(), phone: phone.trim() });
      track('class_spot_taken');
      setPrice(res.price);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open onOpenChange={(o) => !o && (price != null ? onTaken() : onClose())} title={cls.name} description={`${venueName} · ${fmtDate(cls.date)} · ${fmtRange(cls.startMin, cls.endMin)}`}>
      {price != null ? (
        <div className="space-y-3">
          <Notice tone="success" title="You’re in">Pay {formatKwacha(price)} at the venue{price < cls.price ? ' (your member rate)' : ''}. Arrive a few minutes early.</Notice>
          <Button className="w-full" onClick={onTaken}>Done</Button>
        </div>
      ) : (
        <form onSubmit={take} className="space-y-3">
          <Field label="Your name" htmlFor="ts-name"><Input id="ts-name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={40} autoComplete="name" /></Field>
          <Field label="Phone" htmlFor="ts-phone" hint="So the venue can reach you if the class changes."><Input id="ts-phone" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required autoComplete="tel" /></Field>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <div className={SHEET_STICKY_FOOTER}><Button type="submit" className="w-full" loading={busy}>Take a spot · {formatKwacha(cls.price)}</Button></div>
        </form>
      )}
    </Sheet>
  );
}
