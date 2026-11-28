'use client';

import * as Tabs from '@radix-ui/react-tabs';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, Check, Copy, Link2, Play, Trash2, UserPlus } from 'lucide-react';
import { ShareButton, type ShareInfo } from '@/components/competition/ShareSheet';
import { VenueScheduler } from './VenueScheduler';
import { Button } from '@/components/ui/button';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { EmptyState, Notice } from '@/components/ui/notice';
import { Sheet } from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { api, ApiError, track } from '@/lib/client/api';
import { useRequiredSession } from '@/lib/client/hooks';
import { cn } from '@/lib/cn';
import { kitFor, PALETTE } from '@/lib/poster/palette';
import { parseNames } from '@/lib/formats';
import { FORMAT_LABEL, type Competition, type Participant } from '@/lib/models';

type Comp = Pick<Competition, 'id' | 'slug' | 'name' | 'description' | 'format' | 'status' | 'visibility' | 'registration' | 'ownerId' | 'adminIds' | 'settings' | 'joinCode' | 'venueId' | 'venueName'>;

function useAction() {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    setError(null);
    try {
      const r = await fn();
      router.refresh();
      return r;
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong. Try again.');
      return undefined;
    } finally {
      setBusy(null);
    }
  };
  return { busy, error, run, setError };
}

export function ManageClient({ competition: c, participants, counts, share, openShare, attention }: {
  competition: Comp;
  participants: Participant[];
  counts: { disputed: number; reported: number; live: number; total: number; done: number };
  share: ShareInfo;
  openShare: boolean;
  attention: ReactNode;
}) {
  const { status, user } = useRequiredSession();
  const [shareOpen, setShareOpen] = useState(openShare);
  const organizer = Boolean(user && (c.ownerId === user.uid || c.adminIds.includes(user.uid)));
  const owner = Boolean(user && c.ownerId === user.uid);

  if (status === 'unknown') return <p className="py-8 text-sm text-fg-3">Checking your access…</p>;
  if (!organizer) {
    return (
      <EmptyState title="Only organizers can manage this competition." action={<Link href={`/login?next=/competitions/${c.slug}/manage`} className="text-sm underline underline-offset-4">Sign in as the organizer</Link>}>
        If you created it on another phone, sign in with the same account.
      </EmptyState>
    );
  }

  const tab = 'shrink-0 whitespace-nowrap text-base lg:text-sm relative inline-flex h-12 lg:h-10 items-center px-3 text-fg-2 data-[state=active]:font-medium data-[state=active]:text-fg data-[state=active]:after:absolute data-[state=active]:after:inset-x-3 data-[state=active]:after:bottom-[-1px] data-[state=active]:after:h-0.5 data-[state=active]:after:bg-accent';
  const attentionCount = counts.disputed + counts.reported;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Manage</h1>
          <p className="text-sm text-fg-2">{FORMAT_LABEL[c.format]} · {participants.filter((p) => !p.pending).length} players{c.status !== 'draft' ? ` · ${counts.done}/${counts.total} matches played` : ''}</p>
        </div>
        <ShareButton info={share} open={shareOpen} onOpenChange={setShareOpen} />
      </div>

      {c.status === 'draft' ? <StartPanel c={c} participants={participants} /> : null}

      <Tabs.Root defaultValue={c.status === 'draft' || c.format === 'leaderboard' ? 'participants' : 'attention'}>
        <Tabs.List aria-label="Manage sections" className="scrollbar-none -mx-4 flex overflow-x-auto border-b border-border px-4 lg:mx-0 lg:px-0">
          {c.status !== 'draft' && c.format !== 'leaderboard' ? (
            <Tabs.Trigger value="attention" className={tab}>
              Needs attention{attentionCount ? <span className="ml-1.5 rounded-full bg-warning/15 px-1.5 text-2xs text-warning">{attentionCount}</span> : null}
            </Tabs.Trigger>
          ) : null}
          <Tabs.Trigger value="participants" className={tab}>Participants</Tabs.Trigger>
          {c.format !== 'leaderboard' ? <Tabs.Trigger value="venue" className={tab}>Venue</Tabs.Trigger> : null}
          <Tabs.Trigger value="settings" className={tab}>Settings</Tabs.Trigger>
          <Tabs.Trigger value="admins" className={tab}>Organizers</Tabs.Trigger>
        </Tabs.List>

        <Tabs.Content value="attention" className="pt-4 outline-none">
          {attention ?? <EmptyState title="All clear.">No disputes or results waiting. Upcoming matches show here.</EmptyState>}
          <p className="mt-3 text-xs text-fg-3">Tap a match to enter or confirm its result. Press E on a selected row on desktop.</p>
        </Tabs.Content>
        <Tabs.Content value="participants" className="pt-4 outline-none">
          <ParticipantsPanel c={c} participants={participants} />
        </Tabs.Content>
        <Tabs.Content value="venue" className="pt-4 outline-none">
          <VenueScheduler competitionId={c.id} venueId={c.venueId ?? null} venueName={c.venueName ?? null} started={c.status === 'active'} />
        </Tabs.Content>
        <Tabs.Content value="settings" className="pt-4 outline-none">
          <SettingsPanel c={c} owner={owner} />
        </Tabs.Content>
        <Tabs.Content value="admins" className="pt-4 outline-none">
          <AdminsPanel c={c} owner={owner} myUid={user!.uid} />
        </Tabs.Content>
      </Tabs.Root>
    </div>
  );
}

function StartPanel({ c, participants }: { c: Comp; participants: Participant[] }) {
  const { busy, error, run } = useAction();
  const active = participants.filter((p) => !p.pending);
  const min = c.format === 'leaderboard' ? 1 : 2;
  return (
    <div className="mb-4 space-y-2">
      <Notice
        tone="accent"
        title={active.length >= min ? `Ready to start with ${active.length} players?` : `Add at least ${min} players to start`}
        action={(
          <Button size="sm" disabled={active.length < min} loading={busy === 'start'} onClick={() => run('start', async () => { await api(`/api/competitions/${c.id}/start`, { body: {} }); track('competition_started', { players: active.length }); })}>
            <Play size={14} strokeWidth={1.5} aria-hidden /> Start
          </Button>
        )}
      >
        {c.format === 'leaderboard' ? 'Starting opens score entry.' : 'Starting generates the fixtures and locks seeding.'}
        {c.registration !== 'closed' ? ` People can join with code ${c.joinCode} until you start.` : ''}
      </Notice>
      {error ? <Notice tone="error">{error}</Notice> : null}
    </div>
  );
}

function ParticipantsPanel({ c, participants }: { c: Comp; participants: Participant[] }) {
  const { busy, error, run } = useAction();
  const [names, setNames] = useState('');
  const [rename, setRename] = useState<Participant | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [kitValue, setKitValue] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const editable = c.status === 'draft' || c.format === 'leaderboard';
  const pending = participants.filter((p) => p.pending);
  const active = participants.filter((p) => !p.pending);
  const parsed = parseNames(names);

  const move = (idx: number, dir: -1 | 1) => {
    const order = active.map((p) => p.id);
    const j = idx + dir;
    if (j < 0 || j >= order.length) return;
    [order[idx], order[j]] = [order[j], order[idx]];
    void run(`seed-${idx}`, () => api(`/api/competitions/${c.id}/seeds`, { body: { order } }));
  };

  const claimLink = (p: Participant) => run(`claim-${p.id}`, async () => {
    const res = await api<{ path: string }>(`/api/competitions/${c.id}/participants/${p.id}/claim-link`, { body: {} });
    const url = `${window.location.origin}${res.path}`;
    await navigator.clipboard.writeText(url).catch(() => undefined);
    setCopied(p.id);
    setTimeout(() => setCopied(null), 2000);
  });

  return (
    <div className="space-y-4">
      {error ? <Notice tone="error">{error}</Notice> : null}

      {pending.length ? (
        <section>
          <h2 className="mb-2 text-2xs font-medium uppercase text-fg-3">Waiting for approval</h2>
          <ul className="-mx-4 border-y border-border lg:mx-0 lg:rounded-md lg:border">
            {pending.map((p) => (
              <li key={p.id} className="flex min-h-12 items-center gap-2 border-b border-border px-4 last:border-0 lg:px-3">
                <span className="min-w-0 flex-1 truncate">{p.name}</span>
                <Button size="sm" variant="secondary" loading={busy === `ok-${p.id}`} onClick={() => run(`ok-${p.id}`, () => api(`/api/competitions/${c.id}/participants/${p.id}`, { method: 'PATCH', body: { pending: false } }))}>Approve</Button>
                <Button size="sm" variant="ghost" aria-label={`Remove ${p.name}`} onClick={() => run(`rm-${p.id}`, () => api(`/api/competitions/${c.id}/participants/${p.id}`, { method: 'DELETE' }))}><Trash2 size={14} strokeWidth={1.5} /></Button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section>
        <h2 className="mb-2 text-2xs font-medium uppercase text-fg-3">{c.status === 'draft' && c.format !== 'leaderboard' ? 'Seeding: top seeds get byes and meet late' : 'Participants'}</h2>
        {active.length ? (
          <ul className="-mx-4 border-y border-border lg:mx-0 lg:rounded-md lg:border">
            {active.map((p, i) => (
              <li key={p.id} className="flex min-h-12 items-center gap-1 border-b border-border px-4 last:border-0 lg:min-h-10 lg:px-3">
                <span className="w-6 text-right text-xs text-fg-3 tnum">{p.seed}</span>
                <span aria-hidden className="ml-2 h-3 w-3 shrink-0 rounded-full border border-black/20" style={{ background: kitFor(p).kit.bg }} />
                <button type="button" onClick={() => { setRename(p); setRenameValue(p.name); setKitValue(p.kit ?? null); }} className="ml-1 min-w-0 flex-1 truncate text-left hover:underline">{p.name}</button>
                {p.userId ? <span className="mr-1 hidden text-2xs text-fg-3 sm:inline">Claimed</span> : null}
                {c.settings.entryFee ? (
                  <label className="mr-1 inline-flex h-10 items-center gap-1.5 px-1 text-xs text-fg-2">
                    <input type="checkbox" checked={p.paid} onChange={(e) => run(`paid-${p.id}`, () => api(`/api/competitions/${c.id}/participants/${p.id}`, { method: 'PATCH', body: { paid: e.target.checked } }))} className="h-4 w-4 accent-[var(--accent)]" />
                    Paid
                  </label>
                ) : null}
                {!p.userId ? (
                  <Button size="sm" variant="ghost" aria-label={`Copy claim link for ${p.name}`} title="Copy a link this player can use to claim their spot" loading={busy === `claim-${p.id}`} onClick={() => claimLink(p)}>
                    {copied === p.id ? <Check size={14} aria-hidden /> : <Link2 size={14} strokeWidth={1.5} aria-hidden />}
                    <span className="hidden sm:inline">{copied === p.id ? 'Copied' : 'Claim link'}</span>
                  </Button>
                ) : null}
                {c.status === 'draft' ? (
                  <>
                    <Button size="sm" variant="ghost" aria-label={`Move ${p.name} up`} disabled={i === 0 || Boolean(busy)} onClick={() => move(i, -1)}><ArrowUp size={14} strokeWidth={1.5} /></Button>
                    <Button size="sm" variant="ghost" aria-label={`Move ${p.name} down`} disabled={i === active.length - 1 || Boolean(busy)} onClick={() => move(i, 1)}><ArrowDown size={14} strokeWidth={1.5} /></Button>
                  </>
                ) : null}
                {editable ? (
                  <Button size="sm" variant="ghost" aria-label={`Remove ${p.name}`} loading={busy === `rm-${p.id}`} onClick={() => run(`rm-${p.id}`, () => api(`/api/competitions/${c.id}/participants/${p.id}`, { method: 'DELETE' }))}><Trash2 size={14} strokeWidth={1.5} /></Button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="No players yet.">Paste names below, or share the join code {c.joinCode}.</EmptyState>
        )}
      </section>

      {editable ? (
        <form
          className="space-y-2"
          onSubmit={(e) => { e.preventDefault(); if (parsed.length) void run('add', async () => { await api(`/api/competitions/${c.id}/participants`, { body: { names: parsed } }); setNames(''); }); }}
        >
          <Field label="Add players" htmlFor="add-names" hint={parsed.length ? `${parsed.length} to add` : 'One per line, or separated by commas'}>
            <Textarea id="add-names" value={names} onChange={(e) => setNames(e.target.value)} className="min-h-[96px]" />
          </Field>
          <Button type="submit" variant="secondary" disabled={!parsed.length} loading={busy === 'add'}><UserPlus size={16} strokeWidth={1.5} aria-hidden /> Add</Button>
        </form>
      ) : (
        <p className="text-xs text-fg-3">Players are locked once a {FORMAT_LABEL[c.format].toLowerCase()} starts. You can still rename them and copy claim links.</p>
      )}

      <Sheet open={Boolean(rename)} onOpenChange={(v) => !v && setRename(null)} title="Team" side="center">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (rename && renameValue.trim()) void run('rename', async () => { await api(`/api/competitions/${c.id}/participants/${rename.id}`, { method: 'PATCH', body: { name: renameValue.trim(), kit: kitValue } }); setRename(null); }); }}>
          <Field label="Name" htmlFor="rename"><Input id="rename" value={renameValue} onChange={(e) => setRenameValue(e.target.value)} maxLength={40} autoFocus /></Field>
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">Poster colour</legend>
            <div role="radiogroup" aria-label="Poster colour" className="flex flex-wrap gap-1.5">
              <button type="button" role="radio" aria-checked={kitValue === null} onClick={() => setKitValue(null)}
                className={cn('h-10 rounded-full border px-3 text-xs', kitValue === null ? 'border-accent bg-accent-soft font-medium' : 'border-border-strong text-fg-2')}>Auto</button>
              {PALETTE.map((k) => (
                <button key={k.key} type="button" role="radio" aria-checked={kitValue === k.key} aria-label={k.name} title={k.name} onClick={() => setKitValue(k.key)}
                  className={cn('h-10 w-10 rounded-full border-2', kitValue === k.key ? 'border-accent ring-2 ring-accent/40' : 'border-black/15')} style={{ background: k.bg }} />
              ))}
            </div>
            <p className="mt-1.5 text-xs text-fg-3">Used on matchday and full-time posters. If both teams pick the same colour, the away team switches.</p>
          </fieldset>
          <Button type="submit" className="w-full" loading={busy === 'rename'}>Save</Button>
        </form>
      </Sheet>
    </div>
  );
}

function SettingsPanel({ c, owner }: { c: Comp; owner: boolean }) {
  const router = useRouter();
  const { busy, error, run } = useAction();
  const [name, setName] = useState(c.name);
  const [description, setDescription] = useState(c.description);
  const [visibility, setVisibility] = useState(c.visibility);
  const [registration, setRegistration] = useState(c.registration);
  const [reporting, setReporting] = useState(c.settings.reporting);
  const [scoreLabel, setScoreLabel] = useState(c.settings.scoreLabel);
  const [saved, setSaved] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    void run('save', async () => {
      await api(`/api/competitions/${c.id}`, { method: 'PATCH', body: { name: name.trim(), description, visibility, registration, settings: { reporting, scoreLabel: scoreLabel.trim() || 'Score' } } });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    });
  };

  return (
    <div className="space-y-6">
      <form onSubmit={save} className="space-y-4">
        <Field label="Name" htmlFor="s-name"><Input id="s-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} /></Field>
        <Field label="Description" htmlFor="s-desc"><Textarea id="s-desc" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} className="min-h-[80px]" /></Field>
        <Field label="Joining" htmlFor="s-reg" hint="Players join with the code or link before you start.">
          <Select id="s-reg" value={registration} onChange={(e) => setRegistration(e.target.value as Comp['registration'])}>
            <option value="closed">Closed: only you add players</option>
            <option value="open">Open: anyone with the code joins</option>
            <option value="approval">Approval: you approve each player</option>
          </Select>
        </Field>
        <Field label="Scores are counted in" htmlFor="s-label"><Input id="s-label" value={scoreLabel} onChange={(e) => setScoreLabel(e.target.value.slice(0, 20))} /></Field>
        <Switch id="s-reporting" checked={reporting === 'players'} onCheckedChange={(v) => setReporting(v ? 'players' : 'organizer')} label="Players report their own results" hint="Opponent confirms; auto-accepted after 24h" />
        <Switch id="s-unlisted" checked={visibility === 'unlisted'} onCheckedChange={(v) => setVisibility(v ? 'unlisted' : 'public')} label="Unlisted" hint="Hidden from Browse; anyone with the link can still view" />
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button type="submit" loading={busy === 'save'}>{saved ? 'Saved' : 'Save settings'}</Button>
      </form>

      {owner ? (
        <section className="rounded-md border border-live/40 p-4">
          <h2 className="font-medium">Delete competition</h2>
          <p className="mt-1 text-sm text-fg-2">Removes all fixtures, results and the public page. This can’t be undone.</p>
          <Button variant="danger" className="mt-3" onClick={() => setDeleteOpen(true)}><Trash2 size={16} strokeWidth={1.5} aria-hidden /> Delete</Button>
          <Sheet open={deleteOpen} onOpenChange={setDeleteOpen} title="Delete competition" side="center">
            <div className="space-y-3">
              <Field label={`Type “${c.name}” to confirm`} htmlFor="del-confirm">
                <Input id="del-confirm" value={confirmDelete} onChange={(e) => setConfirmDelete(e.target.value)} autoComplete="off" />
              </Field>
              <Button
                variant="danger"
                className="w-full"
                disabled={confirmDelete.trim() !== c.name.trim()}
                loading={busy === 'delete'}
                onClick={() => run('delete', async () => { await api(`/api/competitions/${c.id}`, { method: 'DELETE' }); router.push('/dashboard'); })}
              >
                Delete forever
              </Button>
            </div>
          </Sheet>
        </section>
      ) : null}
    </div>
  );
}

function AdminsPanel({ c, owner, myUid }: { c: Comp; owner: boolean; myUid: string }) {
  const { busy, error, run } = useAction();
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const invite = () => run('invite', async () => {
    const res = await api<{ path: string }>(`/api/competitions/${c.id}/admins`, { body: {} });
    const url = `${window.location.origin}${res.path}`;
    setLink(url);
    await navigator.clipboard.writeText(url).then(() => setCopied(true)).catch(() => undefined);
  });

  return (
    <div className="space-y-4">
      <p className="text-sm text-fg-2">Co-organizers can enter results, manage players and settings. Only the owner can delete the competition.</p>
      <ul className="-mx-4 border-y border-border lg:mx-0 lg:rounded-md lg:border">
        <li className="flex min-h-12 items-center border-b border-border px-4 lg:px-3">
          <span className="flex-1">{c.ownerId === myUid ? 'You' : 'Owner'}</span><span className="text-xs text-fg-3">Owner</span>
        </li>
        {c.adminIds.map((id, i) => (
          <li key={id} className="flex min-h-12 items-center gap-2 border-b border-border px-4 last:border-0 lg:px-3">
            <span className="flex-1">{id === myUid ? 'You' : `Co-organizer ${i + 1}`}</span>
            {owner || id === myUid ? (
              <Button size="sm" variant="ghost" loading={busy === `rm-${id}`} onClick={() => run(`rm-${id}`, () => api(`/api/competitions/${c.id}/admins/${id}`, { method: 'DELETE' }))}>
                {id === myUid ? 'Leave' : 'Remove'}
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
      {link ? (
        <div className="space-y-2 rounded-md border border-border p-3">
          <p className="text-sm">{copied ? 'Invite link copied. Send it to your co-organizer.' : 'Send this link to your co-organizer:'}</p>
          <p className={cn('break-all rounded bg-surface p-2 font-mono text-xs')}>{link}</p>
          <p className="text-xs text-fg-3">Works once, expires in 7 days.</p>
        </div>
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button variant="secondary" onClick={invite} loading={busy === 'invite'}><Copy size={16} strokeWidth={1.5} aria-hidden /> Create invite link</Button>
    </div>
  );
}
