'use client';

import * as Tabs from '@radix-ui/react-tabs';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ChevronLeft, Copy, Plus, Printer, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { EmptyState, Notice } from '@/components/ui/notice';
import { Switch } from '@/components/ui/switch';
import { api, ApiError } from '@/lib/client/api';
import { useRequiredSession } from '@/lib/client/hooks';
import { cn } from '@/lib/cn';
import { formatKwacha } from '@/lib/venues/pricing';
import { fmtMinutes, WEEKDAYS } from '@/lib/venues/time';
import { SPORT_LABEL, SPORTS, type Court, type PriceRule, type Venue } from '@/lib/venues/types';
import { PhotosTab } from './PhotosTab';

const tab = 'shrink-0 whitespace-nowrap relative inline-flex h-12 items-center px-3 text-base text-fg-2 lg:h-10 lg:text-sm data-[state=active]:font-medium data-[state=active]:text-fg data-[state=active]:after:absolute data-[state=active]:after:inset-x-3 data-[state=active]:after:bottom-[-1px] data-[state=active]:after:h-0.5 data-[state=active]:after:bg-accent';
const toMin = (s: string) => { const [h, m] = s.split(':').map(Number); return h * 60 + (m || 0); };
const toTime = (m: number) => fmtMinutes(m === 1440 ? 1439 : m);

function useSave(venueId: string) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const save = async (patch: Record<string, unknown>) => {
    setBusy(true);
    setMsg(null);
    try {
      await api(`/api/venues/${venueId}`, { method: 'PATCH', body: patch });
      setMsg({ tone: 'success', text: 'Saved.' });
      router.refresh();
    } catch (err) {
      setMsg({ tone: 'error', text: err instanceof ApiError ? err.message : 'Could not save.' });
    } finally {
      setBusy(false);
    }
  };
  return { busy, msg, save };
}

export function ManageVenue({ venue }: { venue: Venue }) {
  const { status, user } = useRequiredSession();
  const role = !user ? null : user.uid === venue.ownerId ? 'owner' : venue.managerIds.includes(user.uid) ? 'manager' : null;
  if (status === 'unknown') return <p className="py-8 text-sm text-fg-3">Checking your access…</p>;
  if (!role) return <EmptyState title="Only the owner or a manager can change venue settings." action={<Link href={`/venues/${venue.slug}/desk`} className="text-sm underline underline-offset-4">Go to the desk</Link>} />;

  return (
    <div>
      <Link href={`/venues/${venue.slug}/desk`} className="mb-2 inline-flex h-10 items-center gap-1 text-sm text-fg-2 hover:text-fg"><ChevronLeft size={16} strokeWidth={1.5} aria-hidden /> Desk</Link>
      <h1 className="mb-4 text-xl font-semibold">{venue.name}</h1>
      <Tabs.Root defaultValue={(venue.photos ?? []).length ? 'courts' : 'photos'}>
        <Tabs.List aria-label="Venue settings" className="scrollbar-none -mx-4 flex overflow-x-auto border-b border-border px-4 lg:mx-0 lg:px-0">
          {['photos', 'courts', 'hours', 'prices', 'rules', 'payments', 'team', 'share', 'details'].map((t) => (
            <Tabs.Trigger key={t} value={t} className={tab}>{{ photos: 'Photos', courts: 'Courts', hours: 'Hours', prices: 'Prices', rules: 'Booking rules', payments: 'Payments', team: 'Team', share: 'Share', details: 'Details' }[t]}</Tabs.Trigger>
          ))}
        </Tabs.List>
        <div className="pt-4">
          <Tabs.Content value="photos"><PhotosTab venue={venue} /></Tabs.Content>
          <Tabs.Content value="courts"><CourtsTab venue={venue} /></Tabs.Content>
          <Tabs.Content value="hours"><HoursTab venue={venue} /></Tabs.Content>
          <Tabs.Content value="prices"><PricesTab venue={venue} /></Tabs.Content>
          <Tabs.Content value="rules"><RulesTab venue={venue} /></Tabs.Content>
          <Tabs.Content value="payments"><PaymentsTab venue={venue} owner={role === 'owner'} /></Tabs.Content>
          <Tabs.Content value="team"><TeamTab venue={venue} owner={role === 'owner'} myUid={user!.uid} /></Tabs.Content>
          <Tabs.Content value="share"><ShareTab venue={venue} /></Tabs.Content>
          <Tabs.Content value="details"><DetailsTab venue={venue} owner={role === 'owner'} anonymous={Boolean(user?.isAnonymous)} /></Tabs.Content>
        </div>
      </Tabs.Root>
    </div>
  );
}

function CourtsTab({ venue }: { venue: Venue }) {
  const [courts, setCourts] = useState<Court[]>(venue.courts);
  const { busy, msg, save } = useSave(venue.id);
  const set = (i: number, patch: Partial<Court>) => setCourts((cs) => cs.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  return (
    <div className="space-y-3">
      {courts.map((c, i) => (
        <div key={c.id} className="space-y-3 rounded-md border border-border p-3">
          <div className="grid grid-cols-2 gap-2">
            <Field label="Name" htmlFor={`cn-${i}`}><Input id={`cn-${i}`} value={c.name} onChange={(e) => set(i, { name: e.target.value })} maxLength={30} /></Field>
            <Field label="Sport" htmlFor={`cs-${i}`}><Select id={`cs-${i}`} value={c.sport} onChange={(e) => set(i, { sport: e.target.value as Court['sport'] })}>{SPORTS.map((s) => <option key={s} value={s}>{SPORT_LABEL[s]}</option>)}</Select></Field>
            <Field label="Base price / hour (K)" htmlFor={`cr-${i}`}><Input id={`cr-${i}`} inputMode="numeric" value={String(c.baseRate)} onChange={(e) => set(i, { baseRate: Number(e.target.value.replace(/\D/g, '')) || 0 })} /></Field>
            <Field label="Surface" htmlFor={`cf-${i}`}><Input id={`cf-${i}`} value={c.surface} onChange={(e) => set(i, { surface: e.target.value })} maxLength={30} placeholder="Artificial turf" /></Field>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Switch id={`cl-${i}`} checked={c.lit} onCheckedChange={(v) => set(i, { lit: v })} label="Floodlights" />
            <Switch id={`ca-${i}`} checked={c.active} onCheckedChange={(v) => set(i, { active: v })} label="Bookable" />
            {courts.length > 1 ? <Button variant="ghost" size="sm" onClick={() => setCourts((cs) => cs.filter((_, j) => j !== i))}><Trash2 size={14} aria-hidden /> Remove</Button> : null}
          </div>
        </div>
      ))}
      {courts.length < 12 ? (
        <Button variant="secondary" onClick={() => setCourts((cs) => [...cs, { id: '', name: `Court ${cs.length + 1}`, sport: cs[0]?.sport ?? 'futsal', surface: '', lit: true, baseRate: cs[0]?.baseRate ?? 300, active: true, order: cs.length }])}>
          <Plus size={16} aria-hidden /> Add court
        </Button>
      ) : null}
      {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
      <Button loading={busy} onClick={() => save({ courts: courts.map(({ order: _o, ...c }) => ({ ...c, id: c.id || undefined })) })}>Save courts</Button>
    </div>
  );
}

function HoursTab({ venue }: { venue: Venue }) {
  const [hours, setHours] = useState(venue.hours);
  const [slot, setSlot] = useState<30 | 60>(venue.slotMinutes);
  const [closures, setClosures] = useState(venue.closures);
  const { busy, msg, save } = useSave(venue.id);
  return (
    <div className="space-y-4">
      <ul className="divide-y divide-border rounded-md border border-border">
        {hours.map((h, i) => (
          <li key={WEEKDAYS[i]} className="flex flex-wrap items-center gap-3 px-3 py-2">
            <span className="w-10 font-medium">{WEEKDAYS[i]}</span>
            <label className="inline-flex items-center gap-2 text-sm">
              <input type="checkbox" className="accent-[var(--accent)]" checked={h != null} onChange={(e) => setHours((hs) => hs.map((x, j) => (j === i ? (e.target.checked ? { open: 360, close: 1320 } : null) : x)))} />
              Open
            </label>
            {h ? (
              <span className="flex items-center gap-2">
                <input aria-label={`${WEEKDAYS[i]} opens`} type="time" step={1800} value={toTime(h.open)} onChange={(e) => setHours((hs) => hs.map((x, j) => (j === i && x ? { ...x, open: toMin(e.target.value) } : x)))} className="h-10 rounded border border-border-control bg-transparent px-2 tnum" />
                –
                <input aria-label={`${WEEKDAYS[i]} closes`} type="time" step={1800} value={toTime(h.close)} onChange={(e) => setHours((hs) => hs.map((x, j) => { if (j !== i || !x) return x; const c = toMin(e.target.value); return { ...x, close: c <= x.open ? c + 1440 : c }; }))} className="h-10 rounded border border-border-control bg-transparent px-2 tnum" />
                {h.close > 1440 ? <span className="text-xs text-fg-3">(after midnight)</span> : null}
              </span>
            ) : <span className="text-sm text-fg-3">Closed</span>}
          </li>
        ))}
      </ul>
      <Field label="Booking steps" htmlFor="slot"><Select id="slot" value={slot} onChange={(e) => setSlot(Number(e.target.value) as 30 | 60)}><option value={60}>1 hour</option><option value={30}>30 minutes</option></Select></Field>
      <section className="space-y-2">
        <h2 className="text-sm font-medium">Closed dates (holidays, events)</h2>
        {closures.map((c, i) => (
          <div key={`${c.from}-${i}`} className="flex flex-wrap items-end gap-2">
            <Field label="From" htmlFor={`cf-${i}`}><Input id={`cf-${i}`} type="date" value={c.from} onChange={(e) => setClosures((cs) => cs.map((x, j) => (j === i ? { ...x, from: e.target.value, to: x.to < e.target.value ? e.target.value : x.to } : x)))} /></Field>
            <Field label="To" htmlFor={`ct-${i}`}><Input id={`ct-${i}`} type="date" value={c.to} onChange={(e) => setClosures((cs) => cs.map((x, j) => (j === i ? { ...x, to: e.target.value } : x)))} /></Field>
            <Field label="Note" htmlFor={`cnote-${i}`} className="flex-1"><Input id={`cnote-${i}`} value={c.note} onChange={(e) => setClosures((cs) => cs.map((x, j) => (j === i ? { ...x, note: e.target.value } : x)))} /></Field>
            <Button variant="ghost" size="sm" aria-label="Remove closure" onClick={() => setClosures((cs) => cs.filter((_, j) => j !== i))}><Trash2 size={14} /></Button>
          </div>
        ))}
        <Button variant="secondary" size="sm" onClick={() => { const d = new Date().toISOString().slice(0, 10); setClosures((cs) => [...cs, { from: d, to: d, note: '' }]); }}><Plus size={14} aria-hidden /> Add closed dates</Button>
      </section>
      {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
      <Button loading={busy} onClick={() => save({ hours, slotMinutes: slot, closures })}>Save hours</Button>
    </div>
  );
}

function PricesTab({ venue }: { venue: Venue }) {
  const [rules, setRules] = useState<PriceRule[]>(venue.priceRules);
  const { busy, msg, save } = useSave(venue.id);
  const set = (i: number, patch: Partial<PriceRule>) => setRules((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  return (
    <div className="space-y-3">
      <p className="text-sm text-fg-2">Base prices are set per court. Add peak prices for busy times; the last matching rule wins, and a court-specific rule beats an all-courts rule.</p>
      {!rules.length ? <EmptyState title="One price all day.">Add a peak price for evenings and weekends.</EmptyState> : null}
      {rules.map((r, i) => (
        <div key={r.id || i} className="space-y-3 rounded-md border border-border p-3">
          <div className="grid grid-cols-2 gap-2">
            <Field label="Name" htmlFor={`pn-${i}`}><Input id={`pn-${i}`} value={r.name} onChange={(e) => set(i, { name: e.target.value })} maxLength={30} /></Field>
            <Field label="Price / hour (K)" htmlFor={`pr-${i}`}><Input id={`pr-${i}`} inputMode="numeric" value={String(r.rate)} onChange={(e) => set(i, { rate: Number(e.target.value.replace(/\D/g, '')) || 0 })} /></Field>
            <Field label="From" htmlFor={`pf-${i}`}><input id={`pf-${i}`} type="time" step={1800} value={toTime(r.fromMin)} onChange={(e) => set(i, { fromMin: toMin(e.target.value) })} className="h-12 w-full rounded border border-border-control bg-transparent px-3 lg:h-10" /></Field>
            <Field label="Until" htmlFor={`pt-${i}`}><input id={`pt-${i}`} type="time" step={1800} value={toTime(r.toMin)} onChange={(e) => set(i, { toMin: toMin(e.target.value) || 1440 })} className="h-12 w-full rounded border border-border-control bg-transparent px-3 lg:h-10" /></Field>
          </div>
          <div className="flex flex-wrap gap-1">
            {WEEKDAYS.map((d, di) => (
              <button key={d} type="button" aria-pressed={r.days.includes(di)} onClick={() => set(i, { days: r.days.includes(di) ? r.days.filter((x) => x !== di) : [...r.days, di].sort() })}
                className={cn('h-9 w-11 rounded border text-xs', r.days.includes(di) ? 'border-accent bg-accent-soft' : 'border-border-strong text-fg-2')}>{d}</button>
            ))}
          </div>
          <Field label="Applies to" htmlFor={`pc-${i}`}>
            <Select id={`pc-${i}`} value={r.courtIds?.[0] ?? ''} onChange={(e) => set(i, { courtIds: e.target.value ? [e.target.value] : null })}>
              <option value="">All courts</option>
              {venue.courts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
          <Button variant="ghost" size="sm" onClick={() => setRules((rs) => rs.filter((_, j) => j !== i))}><Trash2 size={14} aria-hidden /> Remove</Button>
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => setRules((rs) => [...rs, { id: '', name: 'Evenings', courtIds: null, days: [0, 1, 2, 3, 4], fromMin: 1020, toMin: 1320, rate: Math.round((venue.courts[0]?.baseRate ?? 300) * 1.5) }])}><Plus size={16} aria-hidden /> Add peak price</Button>
        <Button variant="secondary" onClick={() => setRules((rs) => [...rs, { id: '', name: 'Weekend', courtIds: null, days: [5, 6], fromMin: 0, toMin: 1440, rate: Math.round((venue.courts[0]?.baseRate ?? 300) * 1.3) }])}><Plus size={16} aria-hidden /> Add weekend price</Button>
      </div>
      {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
      <Button loading={busy} onClick={() => save({ priceRules: rules.map((r) => ({ ...r, id: r.id || undefined })) })}>Save prices</Button>
    </div>
  );
}

function RulesTab({ venue }: { venue: Venue }) {
  const [mode, setMode] = useState(venue.bookingMode);
  const [hold, setHold] = useState(venue.holdMinutes);
  const [advance, setAdvance] = useState(venue.advanceDays);
  const [cutoff, setCutoff] = useState(venue.cancelCutoffHours);
  const [depKind, setDepKind] = useState<'none' | 'percent' | 'fixed'>(venue.deposit?.kind ?? 'none');
  const [depValue, setDepValue] = useState(String(venue.deposit?.value ?? 50));
  const [payTo, setPayTo] = useState(venue.payTo);
  const [paused, setPaused] = useState(venue.status === 'paused');
  const { busy, msg, save } = useSave(venue.id);
  return (
    <div className="space-y-4">
      <Field label="When a player picks a slot" htmlFor="mode">
        <Select id="mode" value={mode} onChange={(e) => setMode(e.target.value as Venue['bookingMode'])}>
          <option value="request">They request it; staff accept</option>
          <option value="instant">It’s booked straight away</option>
        </Select>
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Hold requests for" htmlFor="hold"><Select id="hold" value={hold} onChange={(e) => setHold(Number(e.target.value))}>{[30, 60, 120, 240].map((m) => <option key={m} value={m}>{m < 60 ? `${m} min` : `${m / 60} h`}</option>)}</Select></Field>
        <Field label="Bookable ahead" htmlFor="adv"><Select id="adv" value={advance} onChange={(e) => setAdvance(Number(e.target.value))}>{[7, 14, 30, 60, 90].map((d) => <option key={d} value={d}>{d} days</option>)}</Select></Field>
        <Field label="Free cancellation until" htmlFor="cut"><Select id="cut" value={cutoff} onChange={(e) => setCutoff(Number(e.target.value))}>{[0, 2, 6, 12, 24, 48].map((h) => <option key={h} value={h}>{h ? `${h} h before` : 'any time'}</option>)}</Select></Field>
      </div>
      <fieldset className="space-y-2 rounded-md border border-border p-3">
        <legend className="px-1 text-sm font-medium">Deposit</legend>
        <Select aria-label="Deposit type" value={depKind} onChange={(e) => setDepKind(e.target.value as typeof depKind)}>
          <option value="none">No deposit</option><option value="percent">Percent of price</option><option value="fixed">Fixed amount</option>
        </Select>
        {depKind !== 'none' ? <Field label={depKind === 'percent' ? 'Percent' : 'Amount (K)'} htmlFor="dep"><Input id="dep" inputMode="numeric" value={depValue} onChange={(e) => setDepValue(e.target.value.replace(/\D/g, ''))} /></Field> : null}
        <Field label="Manual payment instructions" htmlFor="payto" hint="Shown when online mobile money isn’t connected, e.g. “MTN 096… (East Park Ltd)”."><Input id="payto" value={payTo} onChange={(e) => setPayTo(e.target.value)} maxLength={80} /></Field>
      </fieldset>
      <Switch id="paused" checked={paused} onCheckedChange={setPaused} label="Pause online bookings" hint="Players see a message to contact you instead." />
      {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
      <Button loading={busy} onClick={() => save({
        bookingMode: mode, holdMinutes: hold, advanceDays: advance, cancelCutoffHours: cutoff, payTo,
        deposit: depKind === 'none' ? null : { kind: depKind, value: Number(depValue) || 0 },
        status: paused ? 'paused' : 'active',
      })}>Save rules</Button>
    </div>
  );
}

function PaymentsTab({ venue, owner }: { venue: Venue; owner: boolean }) {
  const router = useRouter();
  const [providers, setProviders] = useState<string[]>(['pawapay']);
  const [provider, setProvider] = useState<'pawapay' | 'fake'>('pawapay');
  const [apiKey, setApiKey] = useState('');
  const [secret, setSecret] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  useEffect(() => { api<{ providers: string[] }>(`/api/venues/${venue.id}/payments/connect`).then((r) => setProviders(r.providers)).catch(() => undefined); }, [venue.id]);

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    setMsg(null);
    try { await fn(); setMsg({ tone: 'success', text: ok }); router.refresh(); } catch (err) { setMsg({ tone: 'error', text: err instanceof ApiError ? err.message : 'Failed.' }); } finally { setBusy(false); }
  };

  if (!owner) return <Notice>Only the owner can connect payments.</Notice>;
  return (
    <div className="space-y-4">
      <Notice tone="accent" title="Deposits go straight to you">
        Players pay by MTN, Airtel or Zamtel mobile money into <strong>your own</strong> pawaPay merchant account. Amangalo never holds your money and takes no commission.
      </Notice>
      {venue.paymentsConnected ? (
        <div className="flex items-center justify-between rounded-md border border-success/50 p-3">
          <span>Connected: <strong>{venue.paymentProvider === 'fake' ? 'Test payments' : 'pawaPay'}</strong></span>
          <Button variant="danger" size="sm" loading={busy} onClick={() => run(() => api(`/api/venues/${venue.id}/payments/connect`, { method: 'DELETE' }), 'Disconnected.')}>Disconnect</Button>
        </div>
      ) : (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void run(() => api(`/api/venues/${venue.id}/payments/connect`, { body: { provider, apiKey: apiKey.trim(), webhookSecret: secret.trim() || apiKey.trim(), accountId: '' } }), 'Connected. Players can now pay deposits.'); }}>
          {providers.length > 1 ? (
            <Field label="Provider" htmlFor="prov"><Select id="prov" value={provider} onChange={(e) => setProvider(e.target.value as typeof provider)}>{providers.map((p) => <option key={p} value={p}>{p === 'fake' ? 'Test payments (no real money)' : 'pawaPay'}</option>)}</Select></Field>
          ) : null}
          <Field label="API token" htmlFor="key" hint={provider === 'pawapay' ? 'From your pawaPay dashboard. Prefix with “sandbox:” to use the sandbox.' : 'Any value starting with test_'}><Input id="key" value={apiKey} onChange={(e) => setApiKey(e.target.value)} autoComplete="off" /></Field>
          {provider === 'fake' ? <Field label="Webhook secret" htmlFor="sec"><Input id="sec" value={secret} onChange={(e) => setSecret(e.target.value)} autoComplete="off" /></Field> : null}
          {provider === 'pawapay' ? (
            <p className="text-xs text-fg-3">
              In pawaPay, set the deposit callback URL to <span className="break-all font-mono text-fg-2">{typeof window !== 'undefined' ? window.location.origin : ''}/api/payments/webhook/pawapay?v={venue.id}</span>.
            </p>
          ) : null}
          {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
          <Button type="submit" loading={busy} disabled={apiKey.trim().length < 8}>Test and connect</Button>
        </form>
      )}
      {venue.paymentsConnected && msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
    </div>
  );
}

function TeamTab({ venue, owner, myUid }: { venue: Venue; owner: boolean; myUid: string }) {
  const router = useRouter();
  const [link, setLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const invite = async (role: 'manager' | 'staff') => {
    setError(null);
    try {
      const res = await api<{ path: string }>(`/api/venues/${venue.id}/staff`, { body: { role } });
      const url = `${window.location.origin}${res.path}`;
      setLink(url);
      await navigator.clipboard.writeText(url).catch(() => undefined);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create an invite.');
    }
  };
  const remove = async (uid: string) => {
    try { await api(`/api/venues/${venue.id}/staff/${uid}`, { method: 'DELETE' }); router.refresh(); } catch (err) { setError(err instanceof ApiError ? err.message : 'Failed.'); }
  };
  const row = 'flex min-h-12 items-center justify-between border-b border-border px-3 last:border-0';
  return (
    <div className="space-y-4">
      <p className="text-sm text-fg-2"><strong>Staff</strong> take bookings and record payments. <strong>Managers</strong> also change prices and hours and can void payments. Everything is logged with who did it.</p>
      <ul className="rounded-md border border-border">
        <li className={row}><span>{venue.ownerId === myUid ? 'You' : 'Owner'}</span><span className="text-xs text-fg-3">Owner</span></li>
        {venue.managerIds.map((id, i) => <li key={id} className={row}><span>{id === myUid ? 'You' : `Manager ${i + 1}`}</span>{owner || id === myUid ? <Button size="sm" variant="ghost" onClick={() => remove(id)}>Remove</Button> : <span className="text-xs text-fg-3">Manager</span>}</li>)}
        {venue.staffIds.map((id, i) => <li key={id} className={row}><span>{id === myUid ? 'You' : `Staff ${i + 1}`}</span><Button size="sm" variant="ghost" onClick={() => remove(id)}>Remove</Button></li>)}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => invite('staff')}><Copy size={16} strokeWidth={1.5} aria-hidden /> Invite staff</Button>
        {owner ? <Button variant="secondary" onClick={() => invite('manager')}><Copy size={16} strokeWidth={1.5} aria-hidden /> Invite manager</Button> : null}
      </div>
      {link ? <Notice tone="success" title="Invite link copied">Send it on WhatsApp. It works once and expires in 7 days.<p className="mt-1 break-all font-mono text-xs">{link}</p></Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
    </div>
  );
}

function ShareTab({ venue }: { venue: Venue }) {
  const [qr, setQr] = useState<string | null>(null);
  const [origin, setOrigin] = useState('');
  useEffect(() => {
    setOrigin(window.location.origin);
    import('qrcode').then((Q) => Q.toDataURL(`${window.location.origin}/v/${venue.code}`, { margin: 1, width: 480, color: { dark: '#0b0b0c', light: '#ffffff' } })).then(setQr).catch(() => undefined);
  }, [venue.code]);
  return (
    <div className="space-y-4">
      <p className="text-sm text-fg-2">Print this and stick it at the gate and the front desk. Players scan to see free slots and request one.</p>
      <div id="poster" className="mx-auto max-w-xs rounded-lg border border-border-strong bg-white p-6 text-center text-black">
        <p className="text-lg font-semibold">{venue.name}</p>
        <p className="mb-3 text-sm">Scan to see free slots and book</p>
        {qr ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={qr} alt={`QR code for ${venue.name}`} className="mx-auto h-56 w-56" />
        ) : <div className="mx-auto h-56 w-56 animate-pulse bg-neutral-200" />}
        <p className="mt-3 font-mono text-sm">{origin.replace(/^https?:\/\//, '')}/v/{venue.code}</p>
      </div>
      <div className="flex justify-center gap-2">
        <Button variant="secondary" onClick={() => window.print()}><Printer size={16} strokeWidth={1.5} aria-hidden /> Print poster</Button>
        <Button variant="secondary" onClick={() => navigator.clipboard.writeText(`${origin}/v/${venue.code}`)}><Copy size={16} strokeWidth={1.5} aria-hidden /> Copy link</Button>
      </div>
      <p className="text-center text-sm text-fg-2">Running a league or cup here? <Link href={`/competitions/new?venue=${venue.id}`} className="underline underline-offset-4">Create a competition</Link> and schedule it into your courts.</p>
    </div>
  );
}

function DetailsTab({ venue, owner, anonymous }: { venue: Venue; owner: boolean; anonymous: boolean }) {
  const router = useRouter();
  const [name, setName] = useState(venue.name);
  const [area, setArea] = useState(venue.area);
  const [address, setAddress] = useState(venue.address);
  const [description, setDescription] = useState(venue.description);
  const [whatsapp, setWhatsapp] = useState(venue.whatsapp);
  const [listed, setListed] = useState(venue.visibility === 'public');
  const { busy, msg, save } = useSave(venue.id);
  return (
    <div className="space-y-4">
      <Field label="Name" htmlFor="dn"><Input id="dn" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} /></Field>
      <Field label="Area" htmlFor="da"><Input id="da" value={area} onChange={(e) => setArea(e.target.value)} maxLength={60} /></Field>
      <Field label="Address / directions" htmlFor="dad"><Input id="dad" value={address} onChange={(e) => setAddress(e.target.value)} maxLength={120} /></Field>
      <Field label="About" htmlFor="dd"><Textarea id="dd" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} className="min-h-[80px]" /></Field>
      <Field label="WhatsApp" htmlFor="dw"><Input id="dw" type="tel" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} /></Field>
      <Switch id="listed" checked={listed} onCheckedChange={setListed} label="Listed in venue search" hint={anonymous ? 'Add your account first to list publicly.' : 'Unlisted venues still work by link and QR.'} />
      {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
      <Button loading={busy} onClick={() => save({ name, area, address, description, whatsapp, visibility: listed ? 'public' : 'unlisted' })}>Save details</Button>
      {owner ? (
        <section className="rounded-md border border-live/40 p-4">
          <h2 className="font-medium">Delete venue</h2>
          <p className="mt-1 text-sm text-fg-2">Removes all courts, bookings and history. This can’t be undone. Base prices: {formatKwacha(venue.courts[0]?.baseRate ?? 0)}/h.</p>
          <Button variant="danger" className="mt-3" onClick={async () => {
            if (window.prompt(`Type “${venue.name}” to delete`) !== venue.name) return;
            await api(`/api/venues/${venue.id}`, { method: 'DELETE' });
            router.push('/dashboard');
          }}>Delete venue</Button>
        </section>
      ) : null}
    </div>
  );
}
