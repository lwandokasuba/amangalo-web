'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Ban, Check, Dumbbell, ExternalLink, Repeat, Trophy, X } from 'lucide-react';
import { can } from '@/lib/access';
import { Button, ButtonLink } from '@/components/ui/button';
import { EmptyState, Notice, Skeleton } from '@/components/ui/notice';
import { api, ApiError } from '@/lib/client/api';
import { useRequiredSession } from '@/lib/client/hooks';
import { cn } from '@/lib/cn';
import { liveIntervals } from '@/lib/venues/intervals';
import { formatKwacha, rateAt } from '@/lib/venues/pricing';
import { fmtDate, fmtMinutes, fmtRange, localToUtc } from '@/lib/venues/time';
import { hoursFor } from '@/lib/venues/availability';
import { FREED_STATUSES, type Interval } from '@/lib/venues/types';
import { featuresOf } from '@/lib/venues/members';
import { DateStrip } from '../DateStrip';
import { VenueThumb } from '../VenueHero';
import { useVenueLive } from '../useVenueLive';
import type { DeskBooking, DeskData, DeskVenue } from './types';

const WalkInSheet = dynamic(() => import('./WalkInSheet'), { ssr: false });
const BookingSheet = dynamic(() => import('./BookingSheet'), { ssr: false });
const BlockSheet = dynamic(() => import('./BlockSheet'), { ssr: false });
const SeriesSheet = dynamic(() => import('./SeriesSheet'), { ssr: false });
const RegularsSheet = dynamic(() => import('./RegularsSheet'), { ssr: false });
const CheckIn = dynamic(() => import('./CheckIn'), { ssr: false });
const ClassSheet = dynamic(() => import('./ClassSheet'), { ssr: false });
const NewClassSheet = dynamic(() => import('./NewClassSheet'), { ssr: false });

type Open =
  | { kind: 'walkin'; courtId: string; start: number }
  | { kind: 'booking'; id: string }
  | { kind: 'block' }
  | { kind: 'series' }
  | { kind: 'class' }
  | { kind: 'regulars'; seriesId: string | null }
  | null;

/** The staff view of a venue. `today` mode is the Today tab (requests and takings); `calendar` mode pages through days. */
export function Desk({ venue, today, dates, welcome = false, mode }: { venue: DeskVenue; today: string; dates: string[]; welcome?: boolean; mode: 'today' | 'calendar' }) {
  const { status, user } = useRequiredSession();
  const [date, setDate] = useState(today);
  const [data, setData] = useState<DeskData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [denied, setDenied] = useState(false);
  const [court, setCourt] = useState(venue.courts.find((c) => c.active)?.id ?? '');
  const [open, setOpen] = useState<Open>(null);
  const [now, setNow] = useState(Date.now());

  const load = useCallback(async () => {
    try {
      setData(await api<DeskData>(`/api/venues/${venue.id}/desk?date=${date}`));
      setError(null);
    } catch (err) {
      // The server decides who is staff (owner, organisation member or an old staff list).
      if (err instanceof ApiError && (err.status === 403 || err.status === 401)) setDenied(true);
      else setError(err instanceof ApiError ? err.message : 'Couldn’t load the calendar. Check your connection.');
    }
  }, [venue.id, date]);

  useEffect(() => {
    if (!user) return;
    setData(null);
    void load();
  }, [user, load]);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);
  useVenueLive(venue.id, date, () => void load());

  const courts = venue.courts.filter((c) => c.active).sort((a, b) => a.order - b.order);
  const features = featuresOf(venue);
  const byId = useMemo(() => new Map((data?.bookings ?? []).map((b) => [b.id, b])), [data]);

  if (status === 'unknown') return <Skeleton className="h-40" />;
  if (!user || denied) {
    return (
      <EmptyState title="Only venue staff can open the desk." action={<Link href={`/login?next=/venues/${venue.slug}/desk`} className="text-sm underline underline-offset-4">Sign in as staff</Link>}>
        Ask the owner for a staff invite link.
      </EmptyState>
    );
  }

  const active = (data?.bookings ?? []).filter((b) => b.kind === 'booking' && ['pending', 'awaiting_payment', 'confirmed', 'completed', 'no_show'].includes(b.status));
  const hours = hoursFor(venue, date);
  const totalSlots = hours ? courts.length * Math.floor((hours.close - hours.open) / venue.slotMinutes) : 0;
  const bookedSlots = active.filter((b) => b.status !== 'pending').reduce((a, b) => a + (b.endMin - b.startMin) / venue.slotMinutes, 0);
  const selected = open?.kind === 'booking' ? (byId.get(open.id) ?? data?.requests.find((r) => r.id === open.id) ?? null) : null;
  const done = () => { setOpen(null); void load(); };

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {venue.photos?.[0] ? <VenueThumb venueId={venue.id} photo={venue.photos[0]} fallback={null} size={40} /> : null}
          <div className="min-w-0">
            <p className="text-xs font-medium text-fg-3">{venue.name}</p>
            <h1 className="page-title">{mode === 'today' ? 'Today' : 'Calendar'}</h1>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => setOpen({ kind: 'block' })}><Ban size={16} strokeWidth={1.5} aria-hidden /> Block time</Button>
          {features.classes && data && can(data.role, 'settings') ? <Button size="sm" variant="secondary" onClick={() => setOpen({ kind: 'class' })}><Dumbbell size={16} strokeWidth={1.5} aria-hidden /> Add class</Button> : null}
          <Button size="sm" variant="secondary" onClick={() => setOpen({ kind: 'regulars', seriesId: null })}><Repeat size={16} strokeWidth={1.5} aria-hidden /> Regulars</Button>
          <ButtonLink href={`/venues/${venue.slug}`} size="sm" variant="ghost"><ExternalLink size={16} strokeWidth={1.5} aria-hidden /> Public page</ButtonLink>
        </div>
      </header>

      {welcome ? (
        <Notice tone="accent" title="Your venue is ready">
          Tap a free slot to add a walk-in or phone booking. Players can request slots at <Link href={`/v/${venue.code}`} className="font-mono underline underline-offset-4">/v/{venue.code}</Link>.
          {user.isAnonymous ? <> <Link href={`/register?next=/venues/${venue.slug}/desk`} className="underline underline-offset-4">Add your account</Link> to keep it and list it publicly.</> : null}
        </Notice>
      ) : null}

      {mode === 'today' && features.checkIn ? <CheckIn venueId={venue.id} /> : null}

      {mode === 'today' && data?.requests.length ? (
        <section aria-label="Requests" className="rounded-md border border-accent/50">
          <h2 className="flex h-9 items-center justify-between border-b border-border bg-accent-soft px-3 text-sm">
            <span className="font-semibold">Requests ({data.requests.length})</span><span className="text-xs text-fg-2">Accept before the hold runs out</span>
          </h2>
          <ul>
            {data.requests.map((r) => <RequestRow key={r.id} r={r} venue={venue} now={now} onOpen={() => setOpen({ kind: 'booking', id: r.id })} onDone={load} />)}
          </ul>
        </section>
      ) : null}

      {mode === 'calendar' ? <DateStrip dates={dates.includes(date) ? dates : [...dates, date].sort()} value={date} onChange={setDate} today={today} /> : null}

      {mode === 'today' ? <div className="grid grid-cols-3 divide-x divide-border rounded-md border border-border text-center">
        <Stat label="Booked" value={`${bookedSlots}/${totalSlots}`} />
        {!data ? (
          <div className="col-span-2" aria-hidden />
        ) : data.summary.kind === 'cash' ? (
          <div className="col-span-2"><Stat label="Cash you took" value={formatKwacha(data.summary.cashTaken)} /></div>
        ) : (
          <>
            <Stat label="Due today" value={formatKwacha(data.summary.expected)} />
            <Stat label="Paid so far" value={formatKwacha(data.summary.collected)} />
          </>
        )}
      </div> : null}

      {error ? <Notice tone="error" action={<Button size="sm" variant="secondary" onClick={() => void load()}>Try again</Button>}>{error}</Notice> : null}

      {!hours ? (
        <EmptyState title={`Closed on ${fmtDate(date, { weekday: 'long' })}.`}>Change opening hours in Manage.</EmptyState>
      ) : !data ? (
        <div className="space-y-2">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-12" />)}</div>
      ) : (
        <>
          {!data.requests.length && data.bookings.every((b) => FREED_STATUSES.includes(b.status)) ? (
            date < today ? (
              <EmptyState title={`Nothing was booked on ${fmtDate(date, { weekday: 'long' })}`}>Pick another day above to see its bookings.</EmptyState>
            ) : (
              <EmptyState title={`Nothing booked ${date === today ? 'today' : `on ${fmtDate(date, { weekday: 'long' })}`} yet`}>
                Tap a free slot below to add a walk-in or phone booking. Players can ask for a slot at{' '}
                <Link href={`/v/${venue.code}`} className="font-mono underline underline-offset-4">/v/{venue.code}</Link>.
              </EmptyState>
            )
          ) : null}
          {courts.length > 1 ? (
            <div className="scrollbar-none -mx-4 flex gap-1.5 overflow-x-auto px-4 md:hidden" role="tablist" aria-label="Court">
              {courts.map((c) => (
                <button key={c.id} type="button" role="tab" aria-selected={court === c.id} onClick={() => setCourt(c.id)}
                  className={cn('inline-flex h-10 shrink-0 items-center rounded-full border px-3 text-sm', court === c.id ? 'border-accent bg-accent-soft text-fg' : 'border-border-strong text-fg-2')}>
                  {c.name}
                </button>
              ))}
            </div>
          ) : null}
          <div className="grid gap-3 md:grid-cols-[repeat(auto-fit,minmax(180px,1fr))]">
            {courts.map((c) => (
              <section key={c.id} aria-label={c.name} className={cn(c.id !== court && 'hidden md:block')}>
                <h3 className="mb-2 hidden text-sm font-semibold md:block">{c.name}</h3>
                <Timeline
                  key={`${c.id}-${date}`}
                  venue={venue}
                  date={date}
                  courtId={c.id}
                  intervals={liveIntervals(data.day.busy[c.id], now)}
                  bookings={byId}
                  now={now}
                  onFree={(start) => setOpen({ kind: 'walkin', courtId: c.id, start })}
                  onBooking={(id) => setOpen({ kind: 'booking', id })}
                />
              </section>
            ))}
          </div>
        </>
      )}

      {open?.kind === 'walkin' && data ? (
        <WalkInSheet venue={venue} date={date} courtId={open.courtId} start={open.start} intervals={liveIntervals(data.day.busy[open.courtId], now)} onClose={() => setOpen(null)} onDone={done} />
      ) : null}
      {open?.kind === 'booking' && selected?.kind === 'class' ? (
        <ClassSheet venue={venue} booking={selected} role={data!.role} onClose={() => setOpen(null)} onChanged={() => void load()} onDone={done} />
      ) : open?.kind === 'booking' && selected ? (
        <BookingSheet venue={venue} booking={selected} role={data!.role} dayBookings={data?.bookings ?? []} onClose={() => setOpen(null)} onDone={done}
          onOpenSeries={(seriesId) => setOpen({ kind: 'regulars', seriesId })} />
      ) : null}
      {open?.kind === 'regulars' ? (
        <RegularsSheet venue={venue} seriesId={open.seriesId} onClose={() => setOpen(null)} onChanged={() => void load()} onNew={() => setOpen({ kind: 'series' })}
          onOpenSession={(d, id) => { setDate(d); setOpen({ kind: 'booking', id }); }} />
      ) : null}
      {open?.kind === 'class' ? <NewClassSheet venue={venue} date={date} onClose={() => setOpen(null)} onDone={done} /> : null}
      {open?.kind === 'block' ? <BlockSheet venue={venue} date={date} onClose={() => setOpen(null)} onDone={done} /> : null}
      {open?.kind === 'series' ? <SeriesSheet venue={venue} date={date} onClose={() => setOpen(null)} onDone={done} /> : null}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="px-2 py-2">
      <p className="text-xs text-fg-3">{label}</p>
      <p className="text-md font-semibold tnum">{value}</p>
    </div>
  );
}

function RequestRow({ r, venue, now, onOpen, onDone }: { r: DeskBooking; venue: DeskVenue; now: number; onOpen: () => void; onDone: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const court = venue.courts.find((c) => c.id === r.courtId)?.name ?? 'Court';
  const mins = r.holdExpiresAt ? Math.max(0, Math.round((r.holdExpiresAt - now) / 60000)) : null;
  const act = async (action: 'accept' | 'decline') => {
    setBusy(action);
    setErr(null);
    try {
      await api(`/api/venues/${venue.id}/bookings/${r.id}/${action}`, { body: action === 'decline' ? { reason: 'Not available' } : {} });
      onDone();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'Failed. Try again.');
    } finally {
      setBusy(null);
    }
  };
  return (
    <li className="border-b border-border px-3 py-2 last:border-0">
      <div className="flex items-center gap-2">
        <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left">
          <span className="block truncate font-medium">{r.customerName}</span>
          <span className="block truncate text-xs text-fg-3">{fmtDate(r.date)} · {fmtRange(r.startMin, r.endMin)} · {court} · {formatKwacha(r.price)}{r.status === 'awaiting_payment' ? ' · awaiting deposit' : ''}{mins != null ? ` · held ${mins}m` : ''}</span>
        </button>
        {r.status === 'pending' ? (
          <>
            <Button size="sm" variant="ghost" aria-label={`Decline ${r.customerName}`} loading={busy === 'decline'} onClick={() => act('decline')}><X size={16} /></Button>
            <Button size="sm" loading={busy === 'accept'} onClick={() => act('accept')}><Check size={16} aria-hidden /> Accept</Button>
          </>
        ) : null}
      </div>
      {err ? <p className="mt-1 text-xs text-live">{err}</p> : null}
    </li>
  );
}

/** One court's day: free slots as rows, bookings/holds/blocks/fixtures as spanning blocks. */
function Timeline({ venue, date, courtId, intervals, bookings, now, onFree, onBooking }: {
  venue: DeskVenue;
  date: string;
  courtId: string;
  intervals: Interval[];
  bookings: Map<string, DeskBooking>;
  now: number;
  onFree: (start: number) => void;
  onBooking: (id: string) => void;
}) {
  const hours = hoursFor(venue, date)!;
  const court = venue.courts.find((c) => c.id === courtId)!;
  const rows: React.ReactNode[] = [];
  const step = venue.slotMinutes;
  let foldedPast = 0;
  let freeTotal = 0;
  let bookedCount = 0;
  const [open, setOpen] = useState<Set<number>>(new Set());
  const toggle = (start: number) => setOpen((cur) => {
    const next = new Set(cur);
    if (next.has(start)) next.delete(start);
    else next.add(start);
    return next;
  });
  const nowLocal = (now - localToUtc(date, 0, venue.timezone)) / 60000;
  let nowDrawn = !(nowLocal > hours.open && nowLocal < hours.close);
  for (let t = hours.open; t < hours.close;) {
    if (!nowDrawn && t + step > nowLocal) {
      nowDrawn = true;
      if (foldedPast) rows.push(<p key="folded" className="px-1 text-xs text-fg-3">Earlier · {foldedPast} empty {foldedPast === 1 ? 'slot' : 'slots'}</p>);
      rows.push(
        <div key="now" data-now className="flex items-center gap-2 py-0.5" aria-label={`Now, ${fmtMinutes(Math.floor(nowLocal))}`}>
          <span className="text-[10px] font-medium text-live tnum">{fmtMinutes(Math.floor(nowLocal))}</span>
          <span className="h-px flex-1 bg-live" />
        </div>,
      );
    }
    const hit = intervals.find((i) => i.s <= t && t < i.e);
    if (hit) {
      const end = Math.min(hit.e, hours.close);
      const span = Math.max(1, Math.ceil((end - Math.max(hit.s, t)) / step));
      const b = bookings.get(hit.ref);
      if (hit.k !== 'block') bookedCount += 1;
      const owed = b ? Math.max(0, b.price - b.paid) : 0;
      // Shape as well as colour: filled = paid, half = part paid, hollow = unpaid.
      const paidDot = b ? (b.paid >= b.price && b.price > 0 ? 'bg-success' : b.paid > 0 ? 'border border-warning bg-[linear-gradient(90deg,var(--warning)_50%,transparent_50%)]' : 'border border-fg-3') : '';
      rows.push(
        <button
          key={`${hit.ref}-${t}`}
          type="button"
          data-row
          onClick={() => (hit.k === 'fixture' ? undefined : onBooking(hit.ref))}
          style={{ minHeight: span * 48 - 4 }}
          className={cn(
            'flex w-full flex-col items-start justify-center rounded border px-3 py-1.5 text-left text-sm',
            // Same key as the venue pitch: booked is solid, free is dashed, waiting on a deposit is hatched.
            b?.kind === 'class' ? 'border-accent/60 bg-accent-soft' : hit.k === 'booking' && (b?.status === 'awaiting_payment'
              ? 'border-border-strong bg-[repeating-linear-gradient(135deg,var(--surface)_0_6px,var(--hover)_6px_12px)]'
              : 'border-border-strong bg-surface'),
            hit.k === 'hold' && 'border-dashed border-accent/70 bg-[repeating-linear-gradient(135deg,transparent_0_6px,var(--accent-soft)_6px_12px)]',
            hit.k === 'block' && 'border-border bg-hover text-fg-2',
            hit.k === 'fixture' && 'cursor-default border-info/50 bg-info/10',
          )}
        >
          <span className="flex w-full items-center gap-2">
            <span className="text-xs text-fg-3 tnum">{fmtRange(hit.s, hit.e)}</span>
            {b && b.kind === 'booking' ? <span aria-label={b.paid >= b.price ? 'Paid' : b.paid > 0 ? 'Part paid' : 'Not paid'} className={cn('ml-auto h-2 w-2 rounded-full', paidDot)} /> : null}
          </span>
          <span className="flex w-full items-center gap-1.5 truncate font-medium">
            {b?.seriesId ? <Repeat size={12} strokeWidth={2} aria-label="Regular booking" className="shrink-0 text-fg-3" /> : null}
            <span className="truncate">{hit.k === 'fixture' ? hit.label : b?.class ? `${b.class.name} · ${b.class.attendees.length}/${b.class.spots}` : b ? b.customerName : hit.label ?? 'Booked'}</span>
          </span>
          {b?.fixture ? <span className="flex w-full items-center gap-1 truncate text-xs text-accent-text"><Trophy size={12} aria-hidden className="shrink-0" /> {b.fixture.label}</span> : null}
          {b && b.kind === 'booking' ? (
            <span className="text-xs text-fg-3">
              {b.status === 'pending' ? `Request · held ${Math.max(0, Math.round(((b.holdExpiresAt ?? now) - now) / 60000))}m` : b.status === 'awaiting_payment' ? 'Awaiting deposit' : owed > 0 ? `${formatKwacha(owed)} to collect` : 'Paid'}
              {b.checkedInAt ? ' · checked in' : ''}
            </span>
          ) : null}
        </button>,
      );
      t = Math.max(t + step, Math.ceil((end - hours.open) / step) * step + hours.open);
    } else {
      const start = t; // capture: t keeps advancing after this row is built
      const past = localToUtc(date, start + step, venue.timezone) <= now;
      if (past) {
        foldedPast += 1;
        t += step;
        continue;
      }
      // Collect the run of consecutive free slots from here.
      const run: { start: number; price: number; peak: boolean }[] = [];
      for (let u = start; u < hours.close && !intervals.some((i) => i.s <= u && u < i.e); u += step) {
        const { rate, rule } = rateAt(venue, court, date, u);
        run.push({ start: u, price: rate, peak: Boolean(rule) && rate > court.baseRate });
      }
      freeTotal += run.length;
      const freeRow = (r: (typeof run)[number]) => (
        <button
          key={`free-${r.start}`}
          type="button"
          data-row
          onClick={() => onFree(r.start)}
          aria-label={`Add booking at ${fmtMinutes(r.start)}`}
          className="flex h-11 w-full items-center justify-between rounded border border-dashed border-border px-3 text-sm text-fg-3 hover:border-accent hover:text-fg"
        >
          <span className="tnum">{fmtMinutes(r.start)}</span>
          <span className="tnum">+ {formatKwacha(r.price)}{r.peak ? <span className="ml-1 text-[10px] font-medium text-accent-text">Peak</span> : null}</span>
        </button>
      );
      if (run.length === 1 || open.has(start)) {
        rows.push(...run.map(freeRow));
        if (run.length > 1) {
          rows.push(
            <button key={`fold-${start}`} type="button" onClick={() => toggle(start)} className="w-full px-1 text-left text-xs text-fg-3 hover:text-fg-2">
              Show less
            </button>,
          );
        }
      } else {
        const lo = Math.min(...run.map((r) => r.price));
        const hi = Math.max(...run.map((r) => r.price));
        const firstPeak = run.find((r) => r.peak);
        const end = run[run.length - 1].start + step;
        rows.push(
          <button
            key={`run-${start}`}
            type="button"
            data-row
            onClick={() => toggle(start)}
            aria-expanded={false}
            aria-label={`${run.length} free slots from ${fmtMinutes(start)} to ${fmtMinutes(end)}. Show them to add a booking.`}
            className="flex min-h-11 w-full items-center justify-between gap-2 rounded border border-dashed border-border px-3 py-2 text-left text-sm text-fg-3 hover:border-accent hover:text-fg"
          >
            <span className="min-w-0">
              <span className="block tnum text-fg-2">{fmtRange(start, end)}</span>
              <span className="block text-xs">
                {run.length} free · {lo === hi ? formatKwacha(lo) : `${formatKwacha(lo)}–${formatKwacha(hi)}`}/h
                {firstPeak && firstPeak.start !== start ? ` · peak from ${fmtMinutes(firstPeak.start)}` : firstPeak ? ' · peak' : ''}
              </span>
            </span>
            <span className="shrink-0 text-xs font-medium text-fg-2">+ Add</span>
          </button>,
        );
      }
      t = run[run.length - 1].start + step;
    }
  }
  if (foldedPast && !rows.some((r) => (r as { key?: string }).key === 'folded')) rows.unshift(<p key="folded" className="px-1 text-xs text-fg-3">Earlier · {foldedPast} empty {foldedPast === 1 ? 'slot' : 'slots'}</p>);
  rows.unshift(
    <p key="summary" className="flex items-center justify-between px-1 pb-1 text-xs text-fg-2">
      <span><span className="font-medium text-fg tnum">{bookedCount}</span> {bookedCount === 1 ? 'booking' : 'bookings'}</span>
      <span className="tnum">{freeTotal} free {freeTotal === 1 ? 'slot' : 'slots'} left</span>
    </p>,
  );
  return <div className="space-y-1">{rows}</div>;
}
