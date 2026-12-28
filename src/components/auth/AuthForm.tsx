'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { track } from '@/lib/client/api';
import { useRequiredSession } from '@/lib/client/hooks';
import { authErrorMessage, registerWithEmail, signInWithEmail, signInWithGoogle } from '@/lib/client/session';

function GoogleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden>
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.2-2.1 3.5-5.1 3.5-8.8Z" />
      <path fill="#34A853" d="M12 24c3.2 0 6-1.1 7.9-2.9l-3.9-3c-1 .7-2.4 1.2-4 1.2-3.1 0-5.7-2.1-6.6-4.9H1.4v3.1A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.4 14.4a7.2 7.2 0 0 1 0-4.7V6.6h-4a12 12 0 0 0 0 10.9l4-3.1Z" />
      <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.4 6.6l4 3.1C6.3 6.9 8.9 4.8 12 4.8Z" />
    </svg>
  );
}

export function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get('next')?.startsWith('/') ? params.get('next')! : '/dashboard';
  const { user } = useRequiredSession();
  const guest = user?.isAnonymous;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const done = () => {
    track('account_linked', { guest: Boolean(guest), mode });
    router.push(next);
    router.refresh();
  };

  const google = async () => {
    setBusy('google');
    setError(null);
    try {
      await signInWithGoogle();
      done();
    } catch (err) {
      setError(authErrorMessage(err));
      setBusy(null);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy('email');
    setError(null);
    try {
      if (mode === 'register') await registerWithEmail(email.trim(), password, name.trim());
      else await signInWithEmail(email.trim(), password);
      done();
    } catch (err) {
      setError(authErrorMessage(err));
      setBusy(null);
    }
  };

  const title = mode === 'register' ? (guest ? 'Save your competition' : 'Create your account') : 'Sign in';
  const subtitle = mode === 'register'
    ? (guest ? 'Add Google or an email so you keep everything you created as a guest.' : 'Keep your competitions on every phone.')
    : 'Welcome back.';

  return (
    <div className="mx-auto max-w-sm space-y-5 pt-4">
      <div>
        <h1 className="font-display text-xl font-bold tracking-tight">{title}</h1>
        <p className="mt-1 text-sm text-fg-2">{subtitle}</p>
      </div>
      <Button variant="secondary" size="lg" className="w-full" onClick={google} loading={busy === 'google'}>
        <GoogleIcon /> Continue with Google
      </Button>
      <div className="flex items-center gap-3 text-xs text-fg-3"><span className="h-px flex-1 bg-border" />or<span className="h-px flex-1 bg-border" /></div>
      <form onSubmit={submit} className="space-y-3">
        {mode === 'register' ? (
          <Field label="Display name" htmlFor="name" hint="Shown as the organizer of your competitions.">
            <Input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoComplete="nickname" />
          </Field>
        ) : null}
        <Field label="Email" htmlFor="email">
          <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" />
        </Field>
        <Field label="Password" htmlFor="password" hint={mode === 'register' ? 'At least 6 characters.' : undefined}>
          <div className="relative">
            <Input id="password" type={show ? 'text' : 'password'} required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'register' ? 'new-password' : 'current-password'} className="pr-12" />
            <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-1 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center text-fg-3 hover:text-fg" aria-label={show ? 'Hide password' : 'Show password'}>
              {show ? <EyeOff size={16} strokeWidth={1.5} /> : <Eye size={16} strokeWidth={1.5} />}
            </button>
          </div>
        </Field>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button type="submit" size="lg" className="w-full" loading={busy === 'email'}>{mode === 'register' ? (guest ? 'Save' : 'Create account') : 'Sign in'}</Button>
      </form>
      <p className="text-sm text-fg-2">
        {mode === 'register'
          ? <>Already have an account? <Link href={`/login?next=${encodeURIComponent(next)}`} className="text-fg underline underline-offset-4">Sign in</Link></>
          : <>New here? <Link href={`/register?next=${encodeURIComponent(next)}`} className="text-fg underline underline-offset-4">Create an account</Link></>}
      </p>
      {mode === 'login' && guest ? <p className="text-xs text-fg-3">Signing in moves what you created as a guest into your account.</p> : null}
    </div>
  );
}
