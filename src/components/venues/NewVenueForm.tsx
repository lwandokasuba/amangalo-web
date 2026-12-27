'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { RouteForm } from '@/components/ui/route-form';
import { SHEET_STICKY_FOOTER } from '@/components/ui/sheet';
import { Chips } from '@/components/venues/desk/shared';
import { api, ApiError, track } from '@/lib/client/api';
import { cn } from '@/lib/cn';
import { SPORT_LABEL, type Sport } from '@/lib/venues/types';
import { refreshSpaces } from '@/lib/client/spaces';

const PRESETS = {
  day: { label: '06:00–22:00 every day', hours: () => Array.from({ length: 7 }, () => ({ open: 360, close: 1320 })) },
  evenings: { label: 'Weekdays 16:00–22:00, weekends 08:00–22:00', hours: () => Array.from({ length: 7 }, (_, i) => (i < 5 ? { open: 960, close: 1320 } : { open: 480, close: 1320 })) },
  late: { label: '08:00–midnight every day', hours: () => Array.from({ length: 7 }, () => ({ open: 480, close: 1440 })) },
} as const;

const DEPOSITS: { value: number; label: string }[] = [
  { value: 50, label: '50% of the price' },
  { value: 30, label: '30% of the price' },
  { value: 0, label: 'No deposit' },
];

const SPORT_CHOICES: Sport[] = ['futsal', 'football', 'basketball', 'netball', 'volleyball', 'tennis', 'padel', 'pool', 'gaming'];

const TITLE = 'List your venue';
const LEDE = 'Show your free slots, take requests and stop double bookings. Free.';

/** Opened from inside the app: a page on desktop, a sheet over the page you were on elsewhere. */
export function NewVenueRouteForm() {
  return <RouteForm id="venue" title={TITLE} description={LEDE}>{(mode) => <NewVenueForm inSheet={mode === 'sheet'} />}</RouteForm>;
}

/**
 * One screen, sensible defaults: a venue in under a minute. Everything else lives in Manage.
 * `inSheet`: inside a sheet, which shows the title and keeps the button in reach.
 */
export function NewVenueForm({ inSheet = false }: { inSheet?: boolean }) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [area, setArea] = useState('');
  const [sports, setSports] = useState<Sport[]>(['futsal']);
  const [courts, setCourts] = useState(2);
  const [rate, setRate] = useState('300');
  const [phone, setPhone] = useState('');
  const [deposit, setDeposit] = useState(DEPOSITS[0].value);
  const [preset, setPreset] = useState<keyof typeof PRESETS>('day');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = (s: Sport) => setSports((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s].slice(0, 6)));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) { setError('Give your venue a name.'); return; }
    if (!sports.length) { setError('Pick at least one sport.'); return; }
    if (deposit && phone.replace(/\D/g, '').length < 9) { setError('Add the number players send deposits to, or pick no deposit.'); return; }
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ slug: string }>('/api/venues', {
        anonymous: true,
        body: {
          name: name.trim(), area: area.trim(), city: 'Lusaka', sports, courtCount: courts, courtSport: sports[0],
          rate: Number(rate) || 0, hours: PRESETS[preset].hours(), phone: phone.trim(), deposit: deposit ? { kind: 'percent', value: deposit } : null,
        },
      });
      track('venue_created', { courts, sport: sports[0] });
      refreshSpaces();
      router.push(`/venues/${res.slug}/desk?welcome=1`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create the venue. Try again.');
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className={cn('space-y-5', !inSheet && 'mx-auto max-w-[560px]')}>
      {inSheet ? null : (
        <div>
          <h1 className="font-display text-xl font-bold tracking-tight">{TITLE}</h1>
          <p className="mt-1 text-sm text-fg-2">{LEDE}</p>
        </div>
      )}
      <Field label="Venue name" htmlFor="vn"><Input id="vn" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="East Park Futsal" autoFocus /></Field>
      <Field label="Area" htmlFor="va"><Input id="va" value={area} onChange={(e) => setArea(e.target.value)} maxLength={60} placeholder="East Park Mall, Lusaka" /></Field>
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">What do people play?</legend>
        <div className="flex flex-wrap gap-1.5">
          {SPORT_CHOICES.map((s) => (
            <button key={s} type="button" onClick={() => toggle(s)} aria-pressed={sports.includes(s)}
              className={cn('h-10 rounded-full border px-3 text-sm', sports.includes(s) ? 'border-accent bg-accent-soft text-fg' : 'border-border-strong text-fg-2')}>
              {SPORT_LABEL[s]}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <span className="mb-1.5 block text-sm font-medium" id="courts-label">Courts</span>
          <div className="flex h-12 items-center justify-between rounded border border-border-control px-1 lg:h-10" role="group" aria-labelledby="courts-label">
            <button type="button" aria-label="Fewer courts" onClick={() => setCourts((c) => Math.max(1, c - 1))} className="inline-flex h-10 w-10 items-center justify-center rounded hover:bg-hover lg:h-8 lg:w-8"><Minus size={16} /></button>
            <span className="text-md font-semibold tnum" aria-live="polite">{courts}</span>
            <button type="button" aria-label="More courts" onClick={() => setCourts((c) => Math.min(12, c + 1))} className="inline-flex h-10 w-10 items-center justify-center rounded hover:bg-hover lg:h-8 lg:w-8"><Plus size={16} /></button>
          </div>
        </div>
        <Field label="Price per hour (K)" htmlFor="vr"><Input id="vr" inputMode="numeric" value={rate} onChange={(e) => setRate(e.target.value.replace(/\D/g, ''))} /></Field>
      </div>
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">Opening hours</legend>
        <div className="space-y-1.5">
          {(Object.keys(PRESETS) as (keyof typeof PRESETS)[]).map((k) => (
            <label key={k} className={cn('flex h-12 cursor-pointer items-center gap-3 rounded border px-3 text-sm lg:h-10', preset === k ? 'border-accent bg-accent-soft' : 'border-border')}>
              <input type="radio" name="preset" checked={preset === k} onChange={() => setPreset(k)} className="accent-[var(--accent)]" />
              {PRESETS[k].label}
            </label>
          ))}
        </div>
      </fieldset>
      <Chips label="Deposit to confirm a booking" value={deposit} onChange={setDeposit} options={DEPOSITS} />
      <Field label="WhatsApp number for bookings" htmlFor="vp" hint="Players message you here, and send deposits to it. You can change both later."><Input id="vp" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="097…" /></Field>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {/* In the phone sheet the button stays in reach while the form scrolls. */}
      <div className={cn('space-y-2', inSheet && SHEET_STICKY_FOOTER)}>
        <Button type="submit" size="lg" className="w-full" loading={busy}>Create venue</Button>
        <p className="text-xs text-fg-3">Peak prices, automatic mobile-money payments and staff can be set up next.</p>
      </div>
    </form>
  );
}
