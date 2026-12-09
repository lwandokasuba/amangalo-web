'use client';

import { useCallback, useEffect, useState } from 'react';
import { ChevronRight, Trophy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { EmptyState, Notice, Skeleton } from '@/components/ui/notice';
import { Pill } from '@/components/ui/status';
import { Sheet } from '@/components/ui/sheet';
import { api, ApiError, track } from '@/lib/client/api';
import { cn } from '@/lib/cn';
import { hoursFor } from '@/lib/venues/availability';
import { formatKwacha } from '@/lib/venues/pricing';
import { fmtDate, fmtMinutes, fmtRange, WEEKDAYS } from '@/lib/venues/time';
import type { Series, Venue } from '@/lib/venues/types';
import { STATUS_TEXT } from '../BookingPage';
import { METHOD_LABEL } from './shared';
import type { DeskBooking } from './types';

interface Totals { sessions: number; upcoming: number; next: { date: string; startMin: number } | null; last: string | null; total: number; paid: number; owed: number; hosting: number }
type Row = Series & { totals: Totals };
interface Detail { series: Series; totals: Totals; sessions: DeskBooking[]; leagues: { id: string; name: string; teams: { id: string; name: string }[] }[] }

const ACTIVE = ['pending', 'awaiting_payment', 'confirmed'];
const daysLabel = (s: Pick<Series, 'weekdays'>) => s.weekdays.map((d) => WEEKDAYS[d]).join(' & ');

/** Every regular booking at the venue, or one of them in detail when `seriesId` is set. */
export default function RegularsSheet({ venue, seriesId, onClose, onChanged, onOpenSession, onNew }: {
  venue: Venue;
  seriesId: string | null;
  onClose: () => void;
  onChanged: () => void;
  onOpenSession: (date: string, bookingId: string) => void;
  onNew: () => void;
}) {
  const [sid, setSid] = useState(seriesId);
  return sid
    ? <SeriesDetail venue={venue} sid={sid} onBack={seriesId ? null : () => setSid(null)} onClose={onClose} onChanged={onChanged} onOpenSession={onOpenSession} />
    : <SeriesList venue={venue} onPick={setSid} onClose={onClose} onNew={onNew} />;
}

function SeriesList({ venue, onPick, onClose, onNew }: { venue: Venue; onPick: (id: string) => void; onClose: () => void; onNew: () => void }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<{ series: Row[] }>(`/api/venues/${venue.id}/series`).then((r) => setRows(r.series)).catch((err) => setError(err instanceof ApiError ? err.message : 'Could not load.'));
  }, [venue.id]);
  const court = (id: string) => venue.courts.find((c) => c.id === id)?.name ?? 'Court';
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()} title="Regular bookings" description="Teams and companies that book every week">
      <div className="space-y-3">
        {error ? <Notice tone="error">{error}</Notice> : null}
        {!rows && !error ? <><Skeleton className="h-14" /><Skeleton className="h-14" /></> : null}
        {rows && !rows.length ? <EmptyState title="No regular bookings yet.">Book a team’s weekly night, or a company’s staff games for up to six months, in one go.</EmptyState> : null}
        {rows?.length ? (
          <ul className="divide-y divide-border rounded-md border border-border">
            {rows.map((r) => (
              <li key={r.id}>
                <button type="button" onClick={() => onPick(r.id)} className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left hover:bg-hover">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{r.customerName}</span>
                    <span className="block text-xs text-fg-3 tnum">{daysLabel(r)} · {fmtRange(r.startMin, r.endMin)} · {court(r.courtId)}</span>
                    <span className="block text-xs text-fg-3">
                      {r.totals.upcoming} to come{r.totals.next ? `, next ${fmtDate(r.totals.next.date)}` : ''}
                      {r.totals.owed > 0 ? <> · <span className="text-warning">{formatKwacha(r.totals.owed)} owed</span></> : ' · paid up'}
                      {r.team ? ` · ${r.team.competitionName}` : ''}
                    </span>
                  </span>
                  <ChevronRight size={16} className="shrink-0 text-fg-3" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <Button variant="secondary" className="w-full" onClick={onNew}>New regular booking</Button>
      </div>
    </Sheet>
  );
}

type Panel = 'pay' | 'move' | 'extend' | 'end' | 'team' | null;

function SeriesDetail({ venue, sid, onBack, onClose, onChanged, onOpenSession }: {
  venue: Venue; sid: string; onBack: (() => void) | null; onClose: () => void; onChanged: () => void; onOpenSession: (date: string, id: string) => void;
}) {
  const [d, setD] = useState<Detail | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const load = useCallback(async () => {
    try { setD(await api<Detail>(`/api/venues/${venue.id}/series/${sid}`)); } catch (err) { setMsg({ tone: 'error', text: err instanceof ApiError ? err.message : 'Could not load.' }); }
  }, [venue.id, sid]);
  useEffect(() => { void load(); }, [load]);

  const act = async (body: Record<string, unknown>, done: (r: Record<string, unknown>) => string) => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await api<Record<string, unknown>>(`/api/venues/${venue.id}/series/${sid}`, { body });
      track('series_action', { action: String(body.action) });
      setMsg({ tone: 'success', text: done(r) });
      setPanel(null);
      await load();
      onChanged();
    } catch (err) {
      setMsg({ tone: 'error', text: err instanceof ApiError ? err.message : 'That didn’t go through. Check your connection and try again.' });
    } finally {
      setBusy(false);
    }
  };

  if (!d) {
    return (
      <Sheet open onOpenChange={(o) => !o && onClose()} title="Regular booking">
        {msg ? <Notice tone="error">{msg.text}</Notice> : <div className="space-y-2"><Skeleton className="h-16" /><Skeleton className="h-40" /></div>}
      </Sheet>
    );
  }
  const { series: s, totals: t } = d;
  const court = (id: string) => venue.courts.find((c) => c.id === id)?.name ?? 'Court';
  const upcoming = d.sessions.filter((b) => ACTIVE.includes(b.status) && b.startAt > Date.now());
  const toggle = (p: Panel) => { setPanel(panel === p ? null : p); setMsg(null); };

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()} title={s.customerName} description={`${daysLabel(s)} · ${fmtRange(s.startMin, s.endMin)} · ${court(s.courtId)}`}>
      <div className="space-y-4">
        {onBack ? <button type="button" onClick={onBack} className="text-sm text-fg-3 underline underline-offset-4">← All regular bookings</button> : null}
        <dl className="grid grid-cols-3 divide-x divide-border rounded-md border border-border text-center">
          <div className="px-2 py-2"><dt className="text-2xs uppercase text-fg-3">To come</dt><dd className="font-semibold tnum">{t.upcoming}<span className="text-xs font-normal text-fg-3">/{t.sessions}</span></dd></div>
          <div className="px-2 py-2"><dt className="text-2xs uppercase text-fg-3">Paid</dt><dd className="font-semibold tnum">{formatKwacha(t.paid)}</dd></div>
          <div className="px-2 py-2"><dt className="text-2xs uppercase text-fg-3">Owed</dt><dd className={cn('font-semibold tnum', t.owed > 0 && 'text-warning')}>{formatKwacha(t.owed)}</dd></div>
        </dl>
        {s.team ? (
          <p className="flex items-center gap-2 text-sm text-fg-2"><Trophy size={14} aria-hidden className="text-accent" /> {s.team.teamName} in {s.team.competitionName}: league matches can be played in these slots{t.hosting ? ` (${t.hosting} so far)` : ''}.</p>
        ) : null}
        {s.note ? <p className="text-sm text-fg-3">{s.note}</p> : null}

        <div className="grid grid-cols-2 gap-2">
          {t.owed > 0 ? <Button variant={panel === 'pay' ? 'primary' : 'secondary'} onClick={() => toggle('pay')}>Record payment</Button> : null}
          {upcoming.length ? <Button variant={panel === 'move' ? 'primary' : 'secondary'} onClick={() => toggle('move')}>Change time</Button> : null}
          <Button variant={panel === 'extend' ? 'primary' : 'secondary'} onClick={() => toggle('extend')}>Extend</Button>
          <Button variant={panel === 'team' ? 'primary' : 'secondary'} onClick={() => toggle('team')}>League team</Button>
        </div>

        {panel === 'pay' ? <PayPanel owed={t.owed} busy={busy} onSubmit={(p) => act({ action: 'pay', ...p }, (r) => `Recorded across ${(r.covered as string[]).length} sessions, oldest first.`)} /> : null}
        {panel === 'move' ? <MovePanel venue={venue} series={s} upcoming={upcoming} busy={busy} onSubmit={(p) => act({ action: 'move', ...p }, (r) => {
          const c = r.conflicts as { date: string; reason: string }[];
          return `${(r.moved as string[]).length} sessions moved.${c.length ? ` ${c.length} stayed where they were: ${c.map((x) => `${fmtDate(x.date)} (${x.reason})`).join(', ')}.` : ''}`;
        })} /> : null}
        {panel === 'extend' ? <ExtendPanel busy={busy} onSubmit={(weeks) => act({ action: 'extend', weeks }, (r) => {
          const c = r.conflicts as { date: string }[];
          return `${(r.booked as string[]).length} more sessions booked.${c.length ? ` ${c.length} skipped (taken or closed).` : ''}`;
        })} /> : null}
        {panel === 'team' ? <TeamPanel detail={d} busy={busy} onSubmit={(competitionId, participantId) => act({ action: 'team', competitionId, participantId }, () => (participantId ? 'Linked. Use “Play in teams’ regular slots” when scheduling the league.' : 'Unlinked from the league.'))} /> : null}

        {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}

        <section>
          <h3 className="mb-1 text-2xs font-medium uppercase text-fg-3">Sessions</h3>
          <ul className="max-h-80 divide-y divide-border overflow-y-auto rounded-md border border-border text-sm">
            {d.sessions.filter((b) => ACTIVE.includes(b.status) || b.status === 'completed' || b.status === 'no_show').map((b) => {
              const st = STATUS_TEXT[b.status];
              const owed = Math.max(0, b.price - b.paid);
              return (
                <li key={b.id}>
                  <button type="button" onClick={() => onOpenSession(b.date, b.id)} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-hover">
                    <span className="min-w-0">
                      <span className="block tnum">{fmtDate(b.date)} · {fmtRange(b.startMin, b.endMin)}{b.courtId !== s.courtId ? ` · ${court(b.courtId)}` : ''}</span>
                      {b.fixture ? <span className="block truncate text-xs text-accent-text">{b.fixture.label}</span> : null}
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      {ACTIVE.includes(b.status) || b.status === 'completed' ? <span className={cn('text-xs tnum', owed ? 'text-warning' : 'text-fg-3')}>{owed ? `${formatKwacha(owed)} owed` : 'Paid'}</span> : null}
                      {b.status !== 'confirmed' ? <Pill tone={st.tone}>{st.label}</Pill> : null}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {d.sessions.some((b) => ['cancelled', 'declined', 'expired'].includes(b.status))
            ? <p className="mt-1 text-xs text-fg-3">{d.sessions.filter((b) => ['cancelled', 'declined', 'expired'].includes(b.status)).length} cancelled sessions not shown.</p> : null}
        </section>

        {upcoming.length ? (
          panel === 'end'
            ? <EndPanel upcoming={upcoming} busy={busy} onSubmit={(fromDate, reason) => act({ action: 'end', fromDate, reason }, (r) => `${(r.cancelled as string[]).length} sessions cancelled.`)} />
            : <Button variant="ghost" className="w-full" onClick={() => toggle('end')}>End this regular booking…</Button>
        ) : null}
      </div>
    </Sheet>
  );
}

function PayPanel({ owed, busy, onSubmit }: { owed: number; busy: boolean; onSubmit: (p: { amount: number; method: string; ref: string }) => void }) {
  const [amount, setAmount] = useState(String(owed));
  const [method, setMethod] = useState('bank');
  const [ref, setRef] = useState('');
  return (
    <form className="space-y-3 rounded-md border border-border p-3" onSubmit={(e) => { e.preventDefault(); onSubmit({ amount: Number(amount), method, ref: ref.trim() }); }}>
      <p className="text-sm text-fg-2">One payment for the block, e.g. a company’s monthly transfer. It pays off sessions oldest first.</p>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Amount (K)" htmlFor="sp-amt"><Input id="sp-amt" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))} /></Field>
        <Field label="Method" htmlFor="sp-m">
          <Select id="sp-m" value={method} onChange={(e) => setMethod(e.target.value)}>
            {(['bank', 'cash', 'mtn', 'airtel', 'zamtel', 'other'] as const).map((m) => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}
          </Select>
        </Field>
      </div>
      <Field label="Reference (optional)" htmlFor="sp-ref"><Input id="sp-ref" value={ref} onChange={(e) => setRef(e.target.value)} maxLength={30} placeholder="e.g. INV-0412" /></Field>
      <Button type="submit" className="w-full" loading={busy} disabled={!Number(amount)}>Record {formatKwacha(Number(amount) || 0)}</Button>
    </form>
  );
}

function MovePanel({ venue, series: s, upcoming, busy, onSubmit }: {
  venue: Venue; series: Series; upcoming: DeskBooking[]; busy: boolean;
  onSubmit: (p: { fromDate: string; courtId: string; startMin: number; endMin: number; weekdays: number[] }) => void;
}) {
  const [fromDate, setFromDate] = useState(upcoming[0]?.date ?? '');
  const [courtId, setCourtId] = useState(s.courtId);
  const [start, setStart] = useState(s.startMin);
  const [len, setLen] = useState(s.endMin - s.startMin);
  const [days, setDays] = useState(s.weekdays);
  const hours = hoursFor(venue, fromDate) ?? { open: 360, close: 1320 };
  const times = Array.from({ length: (hours.close - hours.open) / venue.slotMinutes }, (_, i) => hours.open + i * venue.slotMinutes);
  return (
    <form className="space-y-3 rounded-md border border-border p-3" onSubmit={(e) => { e.preventDefault(); onSubmit({ fromDate, courtId, startMin: start, endMin: start + len, weekdays: days }); }}>
      <Field label="From session" htmlFor="sm-from">
        <Select id="sm-from" value={fromDate} onChange={(e) => setFromDate(e.target.value)}>{[...new Set(upcoming.map((b) => b.date))].map((x) => <option key={x} value={x}>{fmtDate(x)}</option>)}</Select>
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Court" htmlFor="sm-court"><Select id="sm-court" value={courtId} onChange={(e) => setCourtId(e.target.value)}>{venue.courts.filter((c) => c.active).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
        <Field label="Start" htmlFor="sm-start"><Select id="sm-start" value={start} onChange={(e) => setStart(Number(e.target.value))}>{times.map((x) => <option key={x} value={x}>{fmtMinutes(x)}</option>)}</Select></Field>
        <Field label="Length" htmlFor="sm-len"><Select id="sm-len" value={len} onChange={(e) => setLen(Number(e.target.value))}>{[...new Set([s.endMin - s.startMin, venue.slotMinutes, 60, 90, 120])].filter((m) => m % venue.slotMinutes === 0).sort((a, b) => a - b).map((m) => <option key={m} value={m}>{m} min</option>)}</Select></Field>
      </div>
      {s.weekdays.map((orig, i) => (
        <Field key={orig} label={s.weekdays.length > 1 ? `${WEEKDAYS[orig]} sessions move to` : 'Day'} htmlFor={`sm-day-${i}`}>
          <Select id={`sm-day-${i}`} value={days[i]} onChange={(e) => setDays((ds) => ds.map((x, j) => (j === i ? Number(e.target.value) : x)))}>{WEEKDAYS.map((w, j) => <option key={w} value={j}>{w}</option>)}</Select>
        </Field>
      ))}
      <p className="text-xs text-fg-3">Sessions that clash with someone else stay where they are, and you’ll see which.</p>
      <Button type="submit" className="w-full" loading={busy}>Move sessions from {fromDate ? fmtDate(fromDate) : '…'}</Button>
    </form>
  );
}

function ExtendPanel({ busy, onSubmit }: { busy: boolean; onSubmit: (weeks: number) => void }) {
  const [weeks, setWeeks] = useState(8);
  return (
    <form className="flex items-end gap-2 rounded-md border border-border p-3" onSubmit={(e) => { e.preventDefault(); onSubmit(weeks); }}>
      <Field label="Add" htmlFor="sx-w" className="flex-1"><Select id="sx-w" value={weeks} onChange={(e) => setWeeks(Number(e.target.value))}>{[4, 8, 12, 26].map((w) => <option key={w} value={w}>{w} weeks</option>)}</Select></Field>
      <Button type="submit" loading={busy}>Extend</Button>
    </form>
  );
}

function TeamPanel({ detail, busy, onSubmit }: { detail: Detail; busy: boolean; onSubmit: (competitionId: string | null, participantId: string | null) => void }) {
  const [cid, setCid] = useState(detail.series.team?.competitionId ?? detail.leagues[0]?.id ?? '');
  const league = detail.leagues.find((l) => l.id === cid);
  const guess = league?.teams.find((t) => t.name.toLowerCase() === detail.series.customerName.toLowerCase())?.id;
  const [pid, setPid] = useState(detail.series.team?.participantId ?? guess ?? '');
  if (!detail.leagues.length) {
    return <Notice>No league is linked to this venue yet. The organiser links it from the competition’s Venue tab, then you can pick the team here.</Notice>;
  }
  return (
    <form className="space-y-3 rounded-md border border-border p-3" onSubmit={(e) => { e.preventDefault(); onSubmit(cid || null, pid || null); }}>
      <p className="text-sm text-fg-2">Lend these slots to a league: its matches can be played here, against any team, and the other team’s slot can be used too.</p>
      <Field label="League" htmlFor="st-l"><Select id="st-l" value={cid} onChange={(e) => { setCid(e.target.value); setPid(''); }}>{detail.leagues.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</Select></Field>
      <Field label="Team" htmlFor="st-t">
        <Select id="st-t" value={pid} onChange={(e) => setPid(e.target.value)}>
          <option value="">Not in this league</option>
          {league?.teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </Select>
      </Field>
      <Button type="submit" className="w-full" loading={busy}>{pid ? 'Link to league' : 'Save'}</Button>
    </form>
  );
}

function EndPanel({ upcoming, busy, onSubmit }: { upcoming: DeskBooking[]; busy: boolean; onSubmit: (fromDate: string, reason: string) => void }) {
  const [fromDate, setFromDate] = useState(upcoming[0].date);
  const n = upcoming.filter((b) => b.date >= fromDate).length;
  return (
    <form className="space-y-3 rounded-md border border-live/40 p-3" onSubmit={(e) => { e.preventDefault(); if (window.confirm(`Cancel ${n} sessions?`)) onSubmit(fromDate, ''); }}>
      <Field label="Cancel every session from" htmlFor="se-end"><Select id="se-end" value={fromDate} onChange={(e) => setFromDate(e.target.value)}>{[...new Set(upcoming.map((b) => b.date))].map((x) => <option key={x} value={x}>{fmtDate(x)}</option>)}</Select></Field>
      <Button type="submit" variant="danger" className="w-full" loading={busy}>Cancel {n} sessions</Button>
    </form>
  );
}
