'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Button, ButtonLink } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { Notice, Skeleton } from '@/components/ui/notice';
import { Switch } from '@/components/ui/switch';
import { api, ApiError, track } from '@/lib/client/api';
import { useRequiredSession } from '@/lib/client/hooks';
import { signOut } from '@/lib/client/session';
import { KEYS, store } from '@/lib/client/storage';
import { applyLite, applyTheme, type ThemePref } from '@/lib/client/theme';
import { cn } from '@/lib/cn';
import { useSpaces } from '@/lib/client/spaces';
import { SPACE_LABEL, spaceHome } from '@/lib/spaces';
import { AddSpaceLinks } from '@/components/shell/AddSpace';
import Link from 'next/link';

interface Profile { displayName: string; firstName: string; lastName: string; phone: string; city: string; country: string; email: string | null; isAnonymous: boolean }

/** The spaces this person has, and plain-word ways to add the others ("Run a league", "List your venue"). */
function SpacesSection() {
  const { info } = useSpaces();
  return (
    <section className="space-y-2 border-t border-border pt-6">
      <h2 className="section-title">Your spaces</h2>
      <ul className="flex flex-wrap gap-2">
        {info.spaces.map((s) => (
          <li key={s}><Link href={spaceHome(s, info.venues)} className="inline-flex h-11 items-center rounded-full border border-border-strong px-4 text-sm hover:bg-hover">{SPACE_LABEL[s]}</Link></li>
        ))}
      </ul>
      <AddSpaceLinks spaces={info.spaces} className="-mx-3" />
    </section>
  );
}

function DevicePrefs() {
  const [theme, setTheme] = useState<ThemePref>('system');
  const [lite, setLite] = useState(false);
  useEffect(() => {
    setTheme(store.get<ThemePref>(KEYS.theme, 'system'));
    setLite(document.documentElement.dataset.lite === '1');
  }, []);
  const pickTheme = (t: ThemePref) => { setTheme(t); store.set(KEYS.theme, t); applyTheme(t); };
  const toggleLite = (v: boolean) => { setLite(v); store.set(KEYS.lite, v); applyLite(v); track('lite_toggle', { on: v }); };
  return (
    <section className="space-y-3">
      <h2 className="section-title">This device</h2>
      <div role="radiogroup" aria-label="Theme" className="inline-flex rounded border border-border-strong p-0.5">
        {(['system', 'light', 'dark'] as ThemePref[]).map((t) => (
          <button key={t} type="button" role="radio" aria-checked={theme === t} onClick={() => pickTheme(t)} className={cn('h-10 rounded-sm px-3 text-sm capitalize text-fg-2 lg:h-7', theme === t && 'bg-hover font-medium text-fg')}>
            {t}
          </button>
        ))}
      </div>
      <Switch id="lite" checked={lite} onCheckedChange={toggleLite} label="Lite mode" hint="Saves data: no live updates, no web font, no animation. Pull to refresh instead." />
    </section>
  );
}

export function ProfileClient() {
  const router = useRouter();
  const { status, user } = useRequiredSession();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!user) return;
    api<Profile>('/api/me').then(setProfile).catch(() => setMsg({ tone: 'error', text: 'Could not load your profile.' }));
  }, [user]);

  if (status === 'unknown') return <div className="space-y-3"><Skeleton className="h-8 w-40" /><Skeleton className="h-12 w-full" /></div>;

  if (!user) {
    return (
      <div className="mx-auto max-w-sm space-y-6 pt-4">
        <div>
          <h1 className="font-display text-xl font-bold tracking-tight">Profile</h1>
          <p className="mt-1 text-sm text-fg-2">You don’t need an account to follow or create competitions. Sign in to keep them on every phone.</p>
        </div>
        <div className="flex gap-2">
          <ButtonLink href="/login">Sign in</ButtonLink>
          <ButtonLink href="/register" variant="secondary">Create account</ButtonLink>
        </div>
        <SpacesSection />

      <DevicePrefs />
      </div>
    );
  }

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setBusy('save');
    setMsg(null);
    try {
      const { email: _e, isAnonymous: _a, ...patch } = profile;
      await api('/api/me', { method: 'PATCH', body: patch });
      setMsg({ tone: 'success', text: 'Saved.' });
    } catch (err) {
      setMsg({ tone: 'error', text: err instanceof ApiError ? err.message : 'Could not save.' });
    } finally {
      setBusy(null);
    }
  };

  const set = (k: keyof Profile) => (e: React.ChangeEvent<HTMLInputElement>) => setProfile((p) => (p ? { ...p, [k]: e.target.value } : p));

  return (
    <div className="mx-auto max-w-[640px] space-y-8">
      <div>
        <h1 className="font-display text-xl font-bold tracking-tight">Profile</h1>
        <p className="mt-1 text-sm text-fg-2">{user.isAnonymous ? 'You’re using Amangalo as a guest on this phone.' : user.email}</p>
      </div>

      {user.isAnonymous ? (
        <Notice tone="accent" title="Save your work" action={<ButtonLink href="/register?next=/profile" size="sm">Add account</ButtonLink>}>
          Add Google or an email so you don’t lose your competitions if you change phones.
        </Notice>
      ) : null}

      {profile && !user.isAnonymous ? (
        <form onSubmit={save} className="space-y-4">
          <Field label="Display name" htmlFor="p-display" hint="Shown as the organizer on your competitions.">
            <Input id="p-display" value={profile.displayName} onChange={set('displayName')} maxLength={40} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="First name" htmlFor="p-first"><Input id="p-first" value={profile.firstName} onChange={set('firstName')} maxLength={40} autoComplete="given-name" /></Field>
            <Field label="Last name" htmlFor="p-last"><Input id="p-last" value={profile.lastName} onChange={set('lastName')} maxLength={40} autoComplete="family-name" /></Field>
            <Field label="Phone" htmlFor="p-phone" hint="Private. Never shown publicly."><Input id="p-phone" type="tel" value={profile.phone} onChange={set('phone')} maxLength={20} autoComplete="tel" /></Field>
            <Field label="Town / city" htmlFor="p-city"><Input id="p-city" value={profile.city} onChange={set('city')} maxLength={40} autoComplete="address-level2" /></Field>
          </div>
          {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
          <Button type="submit" loading={busy === 'save'}>Save profile</Button>
        </form>
      ) : null}

      <SpacesSection />

      <DevicePrefs />

      <section className="space-y-3 border-t border-border pt-6">
        <Button variant="secondary" onClick={async () => { await signOut(); router.push('/'); }}>Sign out</Button>
        {!user.isAnonymous ? (
          <div className="space-y-2">
            {confirmDelete ? (
              <Notice tone="error" title="Delete your account?" action={<Button variant="danger" size="sm" loading={busy === 'delete'} onClick={async () => { setBusy('delete'); try { await api('/api/me', { method: 'DELETE' }); await signOut(); router.push('/'); } catch (err) { setMsg({ tone: 'error', text: err instanceof ApiError ? err.message : 'Could not delete. Sign in again and retry.' }); setBusy(null); } }}>Delete</Button>}>
                Your profile is removed and your claimed spots become guest spots. Competitions you created stay published.
              </Notice>
            ) : (
              <Button variant="ghost" onClick={() => setConfirmDelete(true)}>Delete account</Button>
            )}
          </div>
        ) : null}
      </section>
    </div>
  );
}
