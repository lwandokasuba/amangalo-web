'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { FormatIcon, TemplateIcon } from '@/components/ui/icons';
import { Notice } from '@/components/ui/notice';
import { RouteForm } from '@/components/ui/route-form';
import { SHEET_STICKY_FOOTER } from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { api, ApiError, track } from '@/lib/client/api';
import { KEYS, store } from '@/lib/client/storage';
import { cn } from '@/lib/cn';
import { byeCount, parseNames } from '@/lib/formats';
import { FORMAT_DESCRIPTION, FORMAT_LABEL, FORMATS, LIMITS, type Format, type Settings } from '@/lib/models';
import { settingsFor, templateById, TEMPLATES } from '@/lib/templates';
import { refreshSpaces } from '@/lib/client/spaces';

interface Draft {
  step: 1 | 2 | 3;
  templateId: string | null;
  format: Format | null;
  name: string;
  description: string;
  visibility: 'public' | 'unlisted';
  openJoin: boolean;
  names: string;
  settings: Partial<Settings>;
}

const EMPTY: Draft = {
  step: 1, templateId: null, format: null, name: '', description: '', visibility: 'public', openJoin: false, names: '', settings: {},
};

/** `inSheet`: inside the phone sheet, whose scroll box ends at the sheet's edge, not above the tab bar. */
export function CreateFlow({ initialFormat, initialTemplate, venueId, inSheet = false }: { initialFormat?: Format; initialTemplate?: string; venueId?: string; inSheet?: boolean }) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(Date.now());
  const nameRef = useRef<HTMLInputElement>(null);
  const namesRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const saved = store.get<Draft | null>(KEYS.draft, null);
    if (initialTemplate) {
      const t = templateById(initialTemplate)!;
      setDraft({ ...EMPTY, step: 2, templateId: t.id, format: t.format });
    } else if (initialFormat) {
      setDraft({ ...EMPTY, step: 2, format: initialFormat });
    } else if (saved && (saved.name || saved.names)) {
      setDraft({ ...EMPTY, ...saved });
    }
    track('competition_create_start');
  }, [initialFormat, initialTemplate]);

  useEffect(() => {
    store.set(KEYS.draft, draft);
  }, [draft]);

  useEffect(() => {
    if (draft.step === 2) nameRef.current?.focus();
    if (draft.step === 3) namesRef.current?.focus();
  }, [draft.step]);

  const update = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const setSetting = <K extends keyof Settings>(key: K, value: Settings[K]) => setDraft((d) => ({ ...d, settings: { ...d.settings, [key]: value } }));
  const template = templateById(draft.templateId);
  const format = draft.format ?? 'round_robin';
  const settings = useMemo(() => settingsFor(format, draft.templateId, draft.settings), [format, draft.templateId, draft.settings]);
  const names = useMemo(() => parseNames(draft.names), [draft.names]);
  const max = format === 'round_robin' ? LIMITS.maxRoundRobinParticipants : LIMITS.maxParticipants;
  const min = format === 'leaderboard' ? 1 : 2;
  const byes = byeCount(format, names.length);

  const pick = (templateId: string | null, f: Format) => update({ templateId, format: f, step: 2, settings: {} });

  const create = async () => {
    setError(null);
    if (!draft.name.trim()) { update({ step: 2 }); setError('Give your competition a name.'); return; }
    if (names.length > max) { setError(`This format allows up to ${max} participants.`); return; }
    if (!draft.openJoin && names.length < min) { setError(`Add at least ${min} ${min === 1 ? 'name' : 'names'}, or let people join by link.`); return; }
    setBusy(true);
    try {
      const res = await api<{ id: string; slug: string }>('/api/competitions', {
        anonymous: true,
        body: {
          name: draft.name.trim(),
          description: draft.description.trim(),
          format,
          templateId: draft.templateId,
          visibility: draft.visibility,
          registration: draft.openJoin ? 'open' : 'closed',
          participants: names,
          settings: draft.settings,
        },
      });
      if (!draft.openJoin && names.length >= min) {
        await api(`/api/competitions/${res.id}/start`, { body: {} });
      }
      if (venueId) await api(`/api/competitions/${res.id}/venue`, { body: { venueId } }).catch(() => undefined);
      track('competition_created', { format, ms: Date.now() - started.current, players: names.length, template: draft.templateId ?? 'none' });
      store.remove(KEYS.draft);
      refreshSpaces();
      router.push(`/competitions/${res.slug}/manage?share=1`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create the competition. Check your connection and try again.');
      setBusy(false);
    }
  };

  const stepTitle = { 1: 'What are you running?', 2: 'Name it', 3: 'Who’s playing?' }[draft.step];

  return (
    <div className="mx-auto max-w-[640px]">
      <div className="mb-4 flex items-center gap-2">
        {draft.step > 1 ? (
          <button type="button" onClick={() => update({ step: (draft.step - 1) as Draft['step'] })} className="-ml-2 inline-flex h-10 w-10 items-center justify-center rounded text-fg-2 hover:bg-hover" aria-label="Back">
            <ChevronLeft size={18} strokeWidth={1.5} />
          </button>
        ) : null}
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-fg-3">Step {draft.step} of 3</p>
          <h1 className="font-display text-xl font-bold tracking-tight">{stepTitle}</h1>
        </div>
        <ol className="flex gap-1" aria-hidden>
          {[1, 2, 3].map((s) => <li key={s} className={cn('h-1.5 w-6 rounded-full', s <= draft.step ? 'bg-accent' : 'bg-border-strong')} />)}
        </ol>
      </div>

      {draft.step === 1 ? (
        <div className="space-y-6">
          <section>
            <h2 className="section-title mb-2">Templates</h2>
            <div className="grid grid-cols-2 gap-2">
              {TEMPLATES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => pick(t.id, t.format)}
                  className={cn('flex min-h-[88px] flex-col items-start gap-1 rounded-md border p-3 text-left transition-colors hover:border-border-strong hover:bg-hover', draft.templateId === t.id ? 'border-accent bg-accent-soft' : 'border-border')}
                >
                  <span className="text-fg-3"><TemplateIcon icon={t.icon} /></span>
                  <span className="text-sm font-medium">{t.title}</span>
                  <span className="text-xs text-fg-3">{t.description}</span>
                </button>
              ))}
            </div>
          </section>
          <section>
            <h2 className="section-title mb-2">Or start from a format</h2>
            <ul className="-mx-4 border-y border-border lg:mx-0 lg:rounded-md lg:border">
              {FORMATS.map((f) => (
                <li key={f}>
                  <button type="button" onClick={() => pick(null, f)} className="flex min-h-12 w-full items-center gap-3 border-b border-border px-4 text-left hover:bg-hover lg:px-3">
                    <span className="text-fg-3"><FormatIcon format={f} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{FORMAT_LABEL[f]}</span>
                      <span className="block text-xs text-fg-3">{FORMAT_DESCRIPTION[f]}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      ) : null}

      {draft.step === 2 ? (
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (draft.name.trim()) { setError(null); update({ step: 3 }); } else setError('Give your competition a name.'); }}>
          <p className="flex items-center gap-2 text-sm text-fg-2">
            <FormatIcon format={format} /> {template ? template.title : FORMAT_LABEL[format]}
          </p>
          <Field label="Name" htmlFor="name" error={error}>
            <Input ref={nameRef} id="name" value={draft.name} onChange={(e) => update({ name: e.target.value })} maxLength={LIMITS.nameMax} placeholder={template?.namePlaceholder ?? 'Sunday League'} autoComplete="off" />
          </Field>

          <details className="rounded-md border border-border">
            <summary className="flex h-12 cursor-pointer items-center px-3 text-sm text-fg-2 lg:h-10">Advanced settings</summary>
            <div className="space-y-4 border-t border-border p-3">
              <Field label="Description (optional)" htmlFor="desc">
                <Textarea id="desc" value={draft.description} onChange={(e) => update({ description: e.target.value })} maxLength={500} className="min-h-[72px]" placeholder="Every Sunday at 14:00, Showgrounds" />
              </Field>
              {format === 'round_robin' ? (
                <>
                  <div className="grid grid-cols-3 gap-2">
                    {(['win', 'draw', 'loss'] as const).map((k) => (
                      <Field key={k} label={`Pts for ${k}`} htmlFor={`pts-${k}`}>
                        <Input id={`pts-${k}`} inputMode="decimal" value={String(settings.points[k])} onChange={(e) => { const v = Number(e.target.value.replace(',', '.')); if (Number.isFinite(v)) setSetting('points', { ...settings.points, [k]: v }); }} />
                      </Field>
                    ))}
                  </div>
                  <Switch id="legs" checked={settings.legs === 2} onCheckedChange={(v) => setSetting('legs', v ? 2 : 1)} label="Home and away" hint="Everyone plays everyone twice" />
                </>
              ) : null}
              {format === 'single_elim' ? (
                <Switch id="third" checked={settings.thirdPlace} onCheckedChange={(v) => setSetting('thirdPlace', v)} label="Third-place match" hint="Semi-final losers play for bronze" />
              ) : null}
              {format === 'double_elim' ? (
                <Switch id="reset" checked={settings.grandFinalReset} onCheckedChange={(v) => setSetting('grandFinalReset', v)} label="Grand-final reset" hint="If the losers-bracket finalist wins, play once more" />
              ) : null}
              {format === 'leaderboard' ? (
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Rank by" htmlFor="agg">
                    <Select id="agg" value={settings.aggregate} onChange={(e) => setSetting('aggregate', e.target.value as Settings['aggregate'])}>
                      <option value="best">Best entry</option>
                      <option value="total">Total of entries</option>
                    </Select>
                  </Field>
                  <Field label="Winner has" htmlFor="sort">
                    <Select id="sort" value={settings.sort} onChange={(e) => setSetting('sort', e.target.value as Settings['sort'])}>
                      <option value="highest">Highest</option>
                      <option value="lowest">Lowest (e.g. time)</option>
                    </Select>
                  </Field>
                </div>
              ) : null}
              <Field label="Scores are counted in" htmlFor="label">
                <Input id="label" value={settings.scoreLabel} onChange={(e) => setSetting('scoreLabel', e.target.value.slice(0, 20) || 'Score')} placeholder="Goals" />
              </Field>
              <Switch id="reporting" checked={settings.reporting === 'players'} onCheckedChange={(v) => setSetting('reporting', v ? 'players' : 'organizer')} label="Players report their own results" hint="The opponent confirms; accepted automatically after 24h" />
              <Switch id="unlisted" checked={draft.visibility === 'unlisted'} onCheckedChange={(v) => update({ visibility: v ? 'unlisted' : 'public' })} label="Unlisted" hint="Only people with the link or code can find it" />
              <div className="grid grid-cols-2 gap-2">
                <Field label="Entry fee (K, optional)" htmlFor="fee" hint="Shown to players. Amangalo never handles money.">
                  <Input id="fee" inputMode="decimal" value={settings.entryFee?.amount ? String(settings.entryFee.amount) : ''} onChange={(e) => { const v = Number(e.target.value); setSetting('entryFee', v > 0 ? { amount: v, currency: 'ZMW', payTo: settings.entryFee?.payTo ?? '' } : null); }} placeholder="0" />
                </Field>
                <Field label="Pay to" htmlFor="payto">
                  <Input id="payto" value={settings.entryFee?.payTo ?? ''} disabled={!settings.entryFee} onChange={(e) => settings.entryFee && setSetting('entryFee', { ...settings.entryFee, payTo: e.target.value.slice(0, 80) })} placeholder="MoMo 097…" />
                </Field>
              </div>
            </div>
          </details>
          <Button type="submit" size="lg" className="w-full">Next</Button>
        </form>
      ) : null}

      {draft.step === 3 ? (
        <div className="space-y-4">
          <Field
            label="Paste names, one per line"
            htmlFor="names"
            hint="Numbers and bullets are removed automatically. Duplicates are skipped."
          >
            <Textarea ref={namesRef} id="names" value={draft.names} onChange={(e) => update({ names: e.target.value })} className="min-h-[200px]" placeholder={'Chipolopolo FC\nNkana Rangers\nRed Arrows\nPower Dynamos'} />
          </Field>
          <p className="flex flex-wrap items-center gap-2 text-sm" aria-live="polite">
            <span className={cn('rounded-full border px-2 py-0.5 text-xs tnum', names.length > max ? 'border-live text-live' : 'border-border-strong text-fg-2')}>
              {names.length} {names.length === 1 ? 'name' : 'names'}
            </span>
            {byes ? <span className="text-xs text-fg-3">{names.length} players: {byes} {byes === 1 ? 'bye' : 'byes'} for the top seeds</span> : null}
            {format === 'round_robin' && names.length >= 2 ? (
              <span className="text-xs text-fg-3">{(names.length * (names.length - 1)) / 2 * settings.legs} matches</span>
            ) : null}
            {names.length > max ? <span className="text-xs text-live">Max {max} for this format</span> : null}
          </p>
          <Switch
            id="open-join"
            checked={draft.openJoin}
            onCheckedChange={(v) => update({ openJoin: v })}
            label="Let people join by link"
            hint={draft.openJoin ? 'You’ll start the competition when everyone is in.' : 'Fixtures are generated as soon as you create it.'}
          />
          {error ? <Notice tone="error">{error}</Notice> : null}
          <div className={inSheet ? SHEET_STICKY_FOOTER : 'sticky bottom-[calc(64px+env(safe-area-inset-bottom))] bg-bg py-2 lg:bottom-0'}>
            <Button size="lg" className="w-full" onClick={create} loading={busy}>
              {draft.openJoin ? 'Create and share link' : 'Create'}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** Opened from inside the app: a page on desktop, a sheet over the page you were on elsewhere. */
export function CreateRouteForm(props: Parameters<typeof CreateFlow>[0]) {
  return <RouteForm id="competition" title="Create a competition">{(mode) => <CreateFlow {...props} inSheet={mode === 'sheet'} />}</RouteForm>;
}
