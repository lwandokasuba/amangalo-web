'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Textarea } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { ScoreStepper } from '@/components/competition/ScoreStepper';
import { api, errorMessage, QueuedError, track } from '@/lib/client/api';
import { needsWinnerPick, type MyMatch } from '@/lib/myMatches';

const matchPath = (m: MyMatch) => `/api/competitions/${m.competitionId}/matches/${m.matchId}`;

/** On Playing home: confirm the other side's score, or report your own, without leaving the page. */
export function CaptainCard({ kind, match: m, onDone }: { kind: 'confirm' | 'report'; match: MyMatch; onDone: () => void }) {
  return (
    <section aria-label={kind === 'confirm' ? 'Confirm a score' : 'Report a score'} className="space-y-3 rounded-md border border-accent/50 bg-accent-soft p-4">
      <div>
        <p className="text-xs font-medium text-fg-2">{m.competitionName} · {m.label}</p>
        <p className="font-semibold">{kind === 'confirm' ? 'Is this score right?' : 'How did it go?'}</p>
      </div>
      {kind === 'confirm' ? <Confirm m={m} onDone={onDone} /> : <Report m={m} onDone={onDone} />}
    </section>
  );
}

function Confirm({ m, onDone }: { m: MyMatch; onDone: () => void }) {
  const [busy, setBusy] = useState<'confirm' | 'dispute' | null>(null);
  const [wrong, setWrong] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const run = async (action: 'confirm' | 'dispute') => {
    setBusy(action);
    setError(null);
    try {
      await api(`${matchPath(m)}/${action}`, { body: action === 'dispute' ? { note } : {} });
      track(action === 'confirm' ? 'result_confirmed' : 'result_disputed', { from: 'home' });
      onDone();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(null);
    }
  };
  return (
    <>
      <p className="text-lg tnum">
        <span className={m.side === 'home' ? 'font-semibold' : undefined}>{m.homeName}</span>
        <span className="px-2 font-semibold">{m.homeScore}–{m.awayScore}</span>
        <span className={m.side === 'away' ? 'font-semibold' : undefined}>{m.awayName}</span>
      </p>
      {wrong ? (
        <div className="space-y-2">
          <Field label="What happened?" htmlFor={`note-${m.matchId}`} hint="The organiser sees this and settles it.">
            <Textarea id={`note-${m.matchId}`} value={note} onChange={(e) => setNote(e.target.value)} maxLength={280} className="min-h-[72px]" placeholder="e.g. It finished 2–2" />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" loading={busy === 'dispute'} onClick={() => run('dispute')}>Send to the organiser</Button>
            <Button variant="ghost" onClick={() => setWrong(false)}>Back</Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button loading={busy === 'confirm'} onClick={() => run('confirm')}>Yes, confirm</Button>
          <Button variant="secondary" onClick={() => setWrong(true)}>That’s wrong</Button>
        </div>
      )}
      {error ? <Notice tone="error">{error}</Notice> : null}
    </>
  );
}

function Report({ m, onDone }: { m: MyMatch; onDone: () => void }) {
  const [home, setHome] = useState(0);
  const [away, setAway] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tie = needsWinnerPick(m, home, away);
  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      await api(`${matchPath(m)}/result`, { body: { homeScore: home, awayScore: away }, queueOffline: true });
      track('result_reported', { from: 'home' });
      onDone();
    } catch (err) {
      setError(err instanceof QueuedError ? err.message : errorMessage(err));
      setBusy(err instanceof QueuedError);
    }
  };
  return (
    <>
      <div className="space-y-2">
        <ScoreStepper label={m.homeName} value={home} onChange={setHome} disabled={busy} />
        <ScoreStepper label={m.awayName} value={away} onChange={setAway} disabled={busy} />
      </div>
      {tie ? (
        <Notice tone="neutral">A knockout can’t end level. <Link href={`/competitions/${m.slug}/matches/${m.matchId}`} className="underline underline-offset-4">Open the match</Link> to say who went through.</Notice>
      ) : (
        <Button className="w-full" loading={busy} onClick={send}>Send {home}–{away}</Button>
      )}
      <p className="text-xs text-fg-3">The other side confirms it. If they don’t answer in a day, it counts.</p>
      {error ? <Notice tone="error">{error}</Notice> : null}
    </>
  );
}
