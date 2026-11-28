'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Radio } from 'lucide-react';
import type { Format, HistoryEntry, Match } from '@/lib/models';
import { Button } from '@/components/ui/button';
import { Field, Input, Textarea } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { MatchStatusDot } from '@/components/ui/status';
import { Sheet } from '@/components/ui/sheet';
import { api, ApiError, QueuedError, track } from '@/lib/client/api';
import { realtimeDb } from '@/lib/client/firebase';
import { useSession } from '@/lib/client/hooks';
import { cn } from '@/lib/cn';
import { LocalTime } from './LocalTime';
import { useLive } from './live';
import { matchPosterTarget, PosterButton } from './PosterButton';
import { ScoreStepper } from './ScoreStepper';

export interface MatchSheetData {
  competition: {
    id: string;
    slug: string;
    format: Format;
    status: 'draft' | 'active' | 'completed';
    ownerId: string;
    adminIds: string[];
    reporting: 'organizer' | 'players';
    scoreLabel: string;
  };
  match: Match;
  /** Matchday or full-time poster, when the match can have one. */
  poster: { kind: 'matchday' | 'fulltime'; version: string; alt: string; name: string; venueId: string | null } | null;
  home: { id: string | null; name: string; userId: string | null };
  away: { id: string | null; name: string; userId: string | null };
}

const ACTION_TEXT: Record<HistoryEntry['action'], string> = {
  entered: 'Entered',
  edited: 'Edited',
  reported: 'Reported',
  confirmed: 'Confirmed',
  disputed: 'Disputed',
  auto_confirmed: 'Auto-confirmed after 24h',
  live: 'Went live',
};

function Provenance({ history }: { history: HistoryEntry[] }) {
  const last = history[history.length - 1];
  if (!last) return null;
  return (
    <p className="text-center text-xs text-fg-3">
      {ACTION_TEXT[last.action]} by {last.byName} · <LocalTime ms={last.at} mode="time" />
      {last.action === 'confirmed' || last.action === 'auto_confirmed' || last.action === 'entered' ? ' · Final' : ''}
    </p>
  );
}

function toLocalInput(ms: number | null) {
  if (!ms) return '';
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function MatchPanel({ data, onDone }: { data: MatchSheetData; onDone: () => void }) {
  const { competition: c, match: m, home, away } = data;
  const { user } = useSession();
  const { scores } = useLive();
  const router = useRouter();
  const live = scores[m.id];

  const organizer = Boolean(user && (c.ownerId === user.uid || c.adminIds.includes(user.uid)));
  const myUid = user?.uid;
  const isHomePlayer = Boolean(myUid && home.userId === myUid);
  const isAwayPlayer = Boolean(myUid && away.userId === myUid);
  const isPlayer = isHomePlayer || isAwayPlayer;
  const playersReport = c.reporting === 'players';
  const knockout = c.format === 'single_elim' || c.format === 'double_elim';
  const running = c.status === 'active';
  const playable = Boolean(home.id && away.id) && !['bye', 'void', 'pending'].includes(m.status);

  const [h, setH] = useState(live?.homeScore ?? m.homeScore ?? 0);
  const [a, setA] = useState(live?.awayScore ?? m.awayScore ?? 0);
  const [winner, setWinner] = useState<string | null>(m.reportedWinnerId ?? m.winnerId ?? null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [note, setNote] = useState('');
  const [editing, setEditing] = useState(m.status !== 'confirmed');
  const [when, setWhen] = useState(toLocalInput(m.scheduledAt));
  const [venue, setVenue] = useState(m.venue ?? '');
  // After an organizer saves or anyone confirms, keep the sheet open to offer the full-time poster.
  const [justFinal, setJustFinal] = useState(false);

  // Follow live score updates made from another organizer's phone.
  useEffect(() => {
    if (live && m.status === 'live') {
      setH(live.homeScore);
      setA(live.awayScore);
    }
  }, [live, m.status]);

  // Organizers push each tap to the Realtime Database (spectators see it instantly).
  const pushTimer = useRef<ReturnType<typeof setTimeout>>();
  const pushLive = (nh: number, na: number) => {
    if (!organizer || m.status !== 'live' || !myUid) return;
    clearTimeout(pushTimer.current);
    pushTimer.current = setTimeout(async () => {
      try {
        const db = await realtimeDb();
        const { ref, set } = await import('firebase/database');
        await set(ref(db, `live/${c.id}/matches/${m.id}`), { homeScore: nh, awayScore: na, updatedAt: Date.now(), updatedBy: myUid });
      } catch {
        /* the final Save still records the result */
      }
    }, 200);
  };
  const changeH = (v: number) => { setH(v); pushLive(v, a); };
  const changeA = (v: number) => { setA(v); pushLive(h, v); };

  const needsWinner = knockout && h === a;
  const canEnter = running && playable && (organizer || (playersReport && isPlayer && ['scheduled', 'live'].includes(m.status)));
  const reportedByMe = m.status === 'reported' && m.reportedBy === myUid;
  const canConfirm = running && (m.status === 'reported' && (organizer || (isPlayer && !reportedByMe)) || (m.status === 'disputed' && organizer));
  const canDispute = running && m.status === 'reported' && isPlayer && !reportedByMe;

  const run = async (key: string, fn: () => Promise<unknown>, success: string, close = true) => {
    setBusy(key);
    setError(null);
    setInfo(null);
    try {
      await fn();
      setInfo(success);
      router.refresh();
      if (close) setTimeout(onDone, 500);
    } catch (err) {
      if (err instanceof QueuedError) {
        setInfo(err.message);
        if (close) setTimeout(onDone, 1200);
      } else {
        setError(err instanceof ApiError ? err.message : 'Something went wrong. Try again.');
      }
    } finally {
      setBusy(null);
    }
  };

  const save = () => {
    if (needsWinner && !winner) {
      setError('Scores are level. Pick who went through.');
      return;
    }
    const body = { homeScore: h, awayScore: a, winnerId: needsWinner ? winner : null };
    void run('save', async () => {
      const res = await api<{ status: string }>(`/api/competitions/${c.id}/matches/${m.id}/result`, { body, queueOffline: true });
      track('result_entered', { by: organizer ? 'organizer' : 'player', status: res.status });
      if (res.status === 'confirmed') { setJustFinal(true); setEditing(false); }
    }, organizer ? 'Result saved.' : 'Sent. Waiting for your opponent to confirm.', !organizer);
  };

  const title = useMemo(() => `${home.name} v ${away.name}`, [home.name, away.name]);
  const posterTarget = data.poster ? matchPosterTarget({
    slug: c.slug, matchId: m.id, kind: data.poster.kind, version: data.poster.version, alt: data.poster.alt, name: data.poster.name,
    venueId: data.poster.venueId, home: home.name, away: away.name, score: m.homeScore != null ? `${m.homeScore}–${m.awayScore}` : undefined,
  }) : null;
  const [lite, setLite] = useState(false);
  useEffect(() => setLite(document.documentElement.dataset.lite === '1'), []);
  const showSteppers = canEnter && editing;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-center gap-2 text-xs text-fg-3">
        <MatchStatusDot status={m.status} />
        <span>{m.label}</span>
        {m.scheduledAt ? <>· <LocalTime ms={m.scheduledAt} /></> : null}
        {m.venue ? <>· {m.venue}</> : null}
      </div>

      {showSteppers ? (
        <div className="space-y-2">
          <ScoreStepper label={home.name} value={h} onChange={changeH} />
          <ScoreStepper label={away.name} value={a} onChange={changeA} />
        </div>
      ) : (
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 text-center">
          <span className={cn('truncate text-md font-medium', m.winnerId && m.winnerId !== home.id && 'text-fg-3')}>{home.name}</span>
          <span className={cn('text-2xl font-semibold tnum', m.status === 'live' && 'text-live')} aria-live="polite">
            {m.status === 'live' && live ? `${live.homeScore}–${live.awayScore}` : m.homeScore != null && m.awayScore != null ? `${m.homeScore}–${m.awayScore}` : 'v'}
          </span>
          <span className={cn('truncate text-md font-medium', m.winnerId && m.winnerId !== away.id && 'text-fg-3')}>{away.name}</span>
        </div>
      )}

      {showSteppers && needsWinner ? (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Level. Who went through?</legend>
          <div className="grid grid-cols-2 gap-2">
            {[home, away].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setWinner(p.id)}
                aria-pressed={winner === p.id}
                className={cn('h-12 truncate rounded border px-3 text-sm', winner === p.id ? 'border-accent bg-accent-soft font-medium' : 'border-border-strong text-fg-2')}
              >
                {p.name}
              </button>
            ))}
          </div>
        </fieldset>
      ) : null}

      <Provenance history={m.history ?? []} />

      {m.status === 'reported' ? (
        <Notice tone="accent" title={reportedByMe ? 'Waiting for your opponent' : 'Result reported'}>
          {reportedByMe
            ? 'Your opponent can confirm or dispute. It’s accepted automatically after 24 hours.'
            : <>Accepted automatically {m.confirmDeadline ? <LocalTime ms={m.confirmDeadline} mode="relative" /> : 'in 24 hours'} unless disputed.</>}
        </Notice>
      ) : null}
      {m.status === 'disputed' ? (
        <Notice tone="error" title="Disputed">
          {m.disputeNote ? <>“{m.disputeNote}”<br /></> : 'The opponent disputed this score. '}
          {organizer ? 'Enter the correct result to settle it.' : 'An organizer will settle it.'}
        </Notice>
      ) : null}
      {m.status === 'pending' ? <Notice>Waiting for earlier matches to finish.</Notice> : null}
      {!running && c.status === 'draft' ? <Notice>This competition hasn’t started yet.</Notice> : null}

      {error ? <Notice tone="error">{error}</Notice> : null}
      {info && !(justFinal && posterTarget?.title.startsWith('Full')) ? <Notice tone="success">{info}</Notice> : null}

      {justFinal && data.poster?.kind === 'fulltime' && posterTarget ? (
        <section aria-label="Share the result" className="flex items-center gap-3 rounded-md border border-accent/60 bg-accent-soft p-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {!lite ? <img src={posterTarget.url({ style: 'split', size: 'feed', v: data.poster.version })} alt="" className="h-20 w-16 shrink-0 rounded object-cover" /> : null}
          <div className="min-w-0 flex-1 space-y-2">
            <p className="text-sm font-medium">Result saved. Share the full-time graphic?</p>
            <div className="flex flex-wrap gap-2">
              <PosterButton target={posterTarget} label="Share full-time graphic" variant="primary" size="sm" />
              <Button size="sm" variant="ghost" onClick={onDone}>Done</Button>
            </div>
          </div>
        </section>
      ) : justFinal ? (
        <Button variant="secondary" className="w-full" onClick={onDone}>Done</Button>
      ) : null}

      <div className="flex flex-col gap-2">
        {organizer && running && m.status === 'scheduled' ? (
          <Button variant="secondary" onClick={() => run('live', () => api(`/api/competitions/${c.id}/matches/${m.id}/live`, { body: {} }), 'Live. Every tap updates the score for everyone watching.', false)} loading={busy === 'live'}>
            <Radio size={16} strokeWidth={1.5} aria-hidden /> Start live scoring
          </Button>
        ) : null}
        {canEnter && !editing ? (
          <Button variant="secondary" onClick={() => setEditing(true)}>Edit result</Button>
        ) : null}
        {showSteppers ? (
          <Button size="lg" onClick={save} loading={busy === 'save'}>
            {organizer ? (m.status === 'confirmed' ? 'Save correction' : 'Save result') : 'Report result'}
          </Button>
        ) : null}
        {canConfirm ? (
          <Button size="lg" onClick={() => run('confirm', async () => { await api(`/api/competitions/${c.id}/matches/${m.id}/confirm`, { body: {} }); track('result_confirmed'); setJustFinal(true); }, 'Confirmed.', false)} loading={busy === 'confirm'}>
            Confirm {m.homeScore}–{m.awayScore}
          </Button>
        ) : null}
        {canDispute && !disputeOpen ? (
          <Button variant="danger" onClick={() => setDisputeOpen(true)}>Dispute</Button>
        ) : null}
        {disputeOpen ? (
          <div className="space-y-2">
            <Field label="What’s wrong? (optional)" htmlFor="dispute-note">
              <Textarea id="dispute-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={280} className="min-h-[80px]" placeholder="It was 2–2, we won on penalties" />
            </Field>
            <Button variant="danger" onClick={() => run('dispute', async () => { await api(`/api/competitions/${c.id}/matches/${m.id}/dispute`, { body: { note } }); track('dispute'); setDisputeOpen(false); }, 'Disputed. The organizer will settle it.', false)} loading={busy === 'dispute'}>
              Send dispute
            </Button>
          </div>
        ) : null}
      </div>

      {posterTarget && !justFinal ? (
        <PosterButton target={posterTarget} label={data.poster!.kind === 'fulltime' ? 'Full-time poster' : 'Matchday poster'} variant="secondary" className="w-full" />
      ) : null}

      {organizer && running && !['bye', 'void'].includes(m.status) ? (
        <details className="rounded-md border border-border">
          <summary className="flex h-11 cursor-pointer items-center px-3 text-sm text-fg-2">Date, time and venue</summary>
          <div className="space-y-3 border-t border-border p-3">
            <Field label="Kick-off" htmlFor="when">
              <Input id="when" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
            </Field>
            <Field label="Venue" htmlFor="venue">
              <Input id="venue" value={venue} onChange={(e) => setVenue(e.target.value)} maxLength={80} placeholder="Showgrounds pitch 2" />
            </Field>
            <Button variant="secondary" onClick={() => run('schedule', () => api(`/api/competitions/${c.id}/matches/${m.id}/schedule`, { body: { scheduledAt: when ? new Date(when).getTime() : null, venue: venue || null } }), 'Schedule saved.', false)} loading={busy === 'schedule'}>
              Save schedule
            </Button>
          </div>
        </details>
      ) : null}

      {(m.history ?? []).length > 1 ? (
        <details className="rounded-md border border-border">
          <summary className="flex h-11 cursor-pointer items-center px-3 text-sm text-fg-2">History</summary>
          <ol className="border-t border-border">
            {[...(m.history ?? [])].reverse().map((e) => (
              <li key={`${e.at}-${e.action}`} className="flex items-center justify-between gap-2 border-b border-border px-3 py-2 text-xs last:border-0">
                <span className="text-fg-2">{ACTION_TEXT[e.action]} by {e.byName}{e.note ? ` · “${e.note}”` : ''}</span>
                <span className="shrink-0 text-fg-3 tnum">{e.homeScore != null ? `${e.homeScore}–${e.awayScore} · ` : ''}<LocalTime ms={e.at} mode="time" /></span>
              </li>
            ))}
          </ol>
        </details>
      ) : null}
      <span className="sr-only">{title}</span>
    </div>
  );
}

/** Intercepted route: the match opens as a sheet over the competition page. */
export function MatchModal({ data }: { data: MatchSheetData }) {
  const router = useRouter();
  const [open, setOpen] = useState(true);
  const close = () => {
    setOpen(false);
    router.back();
  };
  return (
    <Sheet open={open} onOpenChange={(v) => (v ? setOpen(true) : close())} title={`${data.home.name} v ${data.away.name}`}>
      <MatchPanel data={data} onDone={close} />
    </Sheet>
  );
}

export function MatchPage({ data }: { data: MatchSheetData }) {
  const router = useRouter();
  return <MatchPanel data={data} onDone={() => router.push(`/competitions/${data.competition.slug}`)} />;
}
