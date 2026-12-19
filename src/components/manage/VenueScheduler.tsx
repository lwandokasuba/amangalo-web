'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { MapPin } from 'lucide-react';
import { Button, ButtonLink } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { EmptyState, Notice } from '@/components/ui/notice';
import { can, type Role } from '@/lib/access';
import { api, ApiError, track } from '@/lib/client/api';
import { cn } from '@/lib/cn';
import { fmtDate, fmtRange, WEEKDAYS } from '@/lib/venues/time';

interface MyVenue { id: string; slug: string; name: string; role: Role; courts: { id: string; name: string; active: boolean }[] }
interface Plan { planHash: string; placed: { matchId: string; label: string; courtId: string; date: string; startMin: number; endMin: number; host: string | null; slots: number }[]; unplaced: string[]; total: number; teamSlots: number }

const toMin = (s: string) => { const [h, m] = s.split(':').map(Number); return h * 60 + (m || 0); };

/** Link a competition to one of your venues and drop its fixtures into free court slots. */
export function VenueScheduler({ competitionId, venueId, venueName, started }: { competitionId: string; venueId: string | null; venueName: string | null; started: boolean }) {
  const router = useRouter();
  const [venues, setVenues] = useState<MyVenue[] | null>(null);
  const [vid, setVid] = useState(venueId ?? '');
  const [from, setFrom] = useState(() => new Date().toISOString().slice(0, 10));
  const [days, setDays] = useState<number[]>([5, 6]);
  const [windowFrom, setWindowFrom] = useState('09:00');
  const [windowTo, setWindowTo] = useState('17:00');
  const [courts, setCourts] = useState<string[]>([]);
  const [matchMinutes, setMatchMinutes] = useState(60);
  const [rest, setRest] = useState(60);
  const [teamSlots, setTeamSlots] = useState(false);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);

  useEffect(() => {
    api<{ venues: MyVenue[] }>('/api/me/bookings').then((r) => {
      const usable = r.venues.filter((v) => can(v.role, 'settings'));
      setVenues(usable);
      const first = usable.find((v) => v.id === venueId) ?? usable[0];
      if (first) { setVid(first.id); setCourts(first.courts.filter((c) => c.active).map((c) => c.id)); }
    }).catch(() => setVenues([]));
  }, [venueId]);

  const venue = venues?.find((v) => v.id === vid);
  const body = () => ({ venueId: vid, from, weekdays: days, windowFrom: toMin(windowFrom), windowTo: toMin(windowTo), courtIds: courts, matchMinutes, restMinutes: rest, useTeamSlots: teamSlots });

  const preview = async () => {
    setBusy('preview');
    setMsg(null);
    try {
      setPlan(await api<Plan>(`/api/competitions/${competitionId}/auto-schedule`, { body: { ...body(), apply: false } }));
    } catch (err) {
      setMsg({ tone: 'error', text: err instanceof ApiError ? err.message : 'Could not plan.' });
    } finally {
      setBusy(null);
    }
  };

  const apply = async () => {
    if (!plan) return;
    setBusy('apply');
    try {
      const res = await api<{ applied: number }>(`/api/competitions/${competitionId}/auto-schedule`, { body: { ...body(), apply: true, planHash: plan.planHash } });
      track('fixtures_scheduled', { count: res.applied });
      setMsg({ tone: 'success', text: `${res.applied} fixtures scheduled. They now block those courts on the venue desk.` });
      setPlan(null);
      router.refresh();
    } catch (err) {
      setMsg({ tone: 'error', text: err instanceof ApiError ? err.message : 'Could not apply.' });
    } finally {
      setBusy(null);
    }
  };

  if (venues === null) return <p className="text-sm text-fg-3">Loading your venues…</p>;
  if (!venues.length) {
    return (
      <EmptyState title="Play at a venue" action={<ButtonLink href="/venues/new" variant="secondary">List your venue</ButtonLink>}>
        If you run courts or a sports centre, list it on Amangalo and fixtures can be scheduled straight into your free slots.
        {venueName ? ` Currently linked to ${venueName}.` : ''}
      </EmptyState>
    );
  }
  if (!started) return <Notice>Start the competition first; then schedule its fixtures into a venue’s courts.</Notice>;

  const courtName = (id: string) => venue?.courts.find((c) => c.id === id)?.name ?? id;
  return (
    <div className="space-y-4">
      {venueName ? <p className="flex items-center gap-1.5 text-sm text-fg-2"><MapPin size={14} aria-hidden /> Played at <span className="font-medium text-fg">{venueName}</span></p> : null}
      <Field label="Venue" htmlFor="vs-v">
        <Select id="vs-v" value={vid} onChange={(e) => { setVid(e.target.value); setCourts(venues.find((v) => v.id === e.target.value)?.courts.filter((c) => c.active).map((c) => c.id) ?? []); setPlan(null); }}>
          {venues.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
        </Select>
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Starting" htmlFor="vs-from"><Input id="vs-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label="Match length (min)" htmlFor="vs-len"><Select id="vs-len" value={matchMinutes} onChange={(e) => setMatchMinutes(Number(e.target.value))}>{[30, 40, 60, 90, 120].map((m) => <option key={m} value={m}>{m}</option>)}</Select></Field>
        <Field label="Between" htmlFor="vs-wf"><input id="vs-wf" type="time" step={1800} value={windowFrom} onChange={(e) => setWindowFrom(e.target.value)} className="h-12 w-full rounded border border-border-control bg-transparent px-3 lg:h-10" /></Field>
        <Field label="and" htmlFor="vs-wt"><input id="vs-wt" type="time" step={1800} value={windowTo} onChange={(e) => setWindowTo(e.target.value)} className="h-12 w-full rounded border border-border-control bg-transparent px-3 lg:h-10" /></Field>
        <Field label="Rest between a team’s games" htmlFor="vs-rest"><Select id="vs-rest" value={rest} onChange={(e) => setRest(Number(e.target.value))}>{[0, 30, 60, 120, 1440].map((m) => <option key={m} value={m}>{m === 1440 ? '1 day' : `${m} min`}</option>)}</Select></Field>
      </div>
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">Days</legend>
        <div className="flex flex-wrap gap-1">
          {WEEKDAYS.map((d, i) => (
            <button key={d} type="button" aria-pressed={days.includes(i)} onClick={() => setDays((ds) => (ds.includes(i) ? ds.filter((x) => x !== i) : [...ds, i].sort()))}
              className={cn('h-10 w-12 rounded border text-sm', days.includes(i) ? 'border-accent bg-accent-soft' : 'border-border-strong text-fg-2')}>{d}</button>
          ))}
        </div>
      </fieldset>
      <label className="flex items-start gap-3 rounded-md border border-border p-3 text-sm">
        <input type="checkbox" className="mt-0.5 accent-[var(--accent)]" checked={teamSlots} onChange={(e) => { setTeamSlots(e.target.checked); setPlan(null); }} />
        <span>
          <span className="font-medium">Play in teams’ regular slots first</span>
          <span className="block text-fg-3">Teams that already book weekly (linked to this league on the venue desk) host their matches in their own slot, or the other team’s. Two back-to-back slots can be joined for a longer match. Leftover matches go into the free court time below{teamSlots ? '; untick every court to use team slots only' : ''}.</span>
        </span>
      </label>
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">{teamSlots ? 'Free courts for leftover matches' : 'Courts'}</legend>
        <div className="flex flex-wrap gap-1.5">
          {venue?.courts.filter((c) => c.active).map((c) => (
            <label key={c.id} className="inline-flex h-10 items-center gap-2 rounded border border-border-strong px-3 text-sm">
              <input type="checkbox" className="accent-[var(--accent)]" checked={courts.includes(c.id)} onChange={(e) => setCourts((cs) => (e.target.checked ? [...cs, c.id] : cs.filter((x) => x !== c.id)))} />
              {c.name}
            </label>
          ))}
        </div>
      </fieldset>
      {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
      <Button variant="secondary" onClick={preview} loading={busy === 'preview'} disabled={(!courts.length && !teamSlots) || !days.length}>Preview schedule</Button>
      {plan ? (
        <section className="space-y-3">
          <Notice tone={plan.unplaced.length ? 'error' : 'accent'} title={`${plan.placed.length} of ${plan.total} fixtures fit`}>
            {plan.placed.length ? `${fmtDate(plan.placed[0].date)} – ${fmtDate(plan.placed[plan.placed.length - 1].date)}.` : ''}
            {plan.unplaced.length ? ` ${plan.unplaced.length} didn’t fit: add a day, a court or widen the hours.` : ''}
            {teamSlots ? ` ${plan.placed.filter((p) => p.host).length} in teams’ own slots (${plan.teamSlots} available).` : ''}
          </Notice>
          <ul className="max-h-80 overflow-y-auto rounded-md border border-border text-sm">
            {plan.placed.map((p) => (
              <li key={p.matchId} className="flex flex-col border-b border-border px-3 py-2 last:border-0 sm:flex-row sm:items-center sm:justify-between sm:gap-2 sm:py-1.5">
                <span className="truncate font-medium">{p.label}</span>
                <span className="shrink-0 text-xs text-fg-3 tnum sm:text-sm">
                  {fmtDate(p.date)} · {fmtRange(p.startMin, p.endMin)} · {courtName(p.courtId)}
                  {p.host ? <span className="ml-1 text-accent-text">· {p.slots > 1 ? `${p.host}’s + next slot` : `${p.host}’s slot`}</span> : null}
                </span>
              </li>
            ))}
          </ul>
          {plan.placed.length ? <Button onClick={apply} loading={busy === 'apply'}>Schedule {plan.placed.length} fixtures</Button> : null}
        </section>
      ) : null}
      <p className="text-xs text-fg-3">Only matches without a venue slot are scheduled. Changing a match’s time by hand frees its court. <Link href={`/venues/${venue?.slug ?? ''}/desk`} className="underline underline-offset-4">Open venue desk</Link></p>
    </div>
  );
}
