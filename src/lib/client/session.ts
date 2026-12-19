'use client';

import type { User } from 'firebase/auth';
import { firebaseAuth } from './firebase';
import { KEYS, store } from './storage';

export interface SessionUser {
  uid: string;
  isAnonymous: boolean;
  displayName: string | null;
  email: string | null;
}

type State = { status: 'unknown' | 'ready'; user: SessionUser | null };

let state: State = { status: 'unknown', user: null };
const listeners = new Set<() => void>();
let started: Promise<void> | null = null;
let current: User | null = null;

function emit(next: State) {
  state = next;
  listeners.forEach((l) => l());
}

function toSession(u: User | null): SessionUser | null {
  if (!u) return null;
  return { uid: u.uid, isAnonymous: u.isAnonymous, displayName: u.displayName, email: u.email };
}

export const session = {
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  get: () => state,
};

/** Loads Firebase Auth and starts listening. Safe to call many times. */
export function startSession(): Promise<void> {
  started ??= (async () => {
    const auth = await firebaseAuth();
    const { onAuthStateChanged, getRedirectResult } = await import('firebase/auth');
    await new Promise<void>((resolve) => {
      onAuthStateChanged(auth, (u) => {
        current = u;
        if (u) store.set(KEYS.session, 1);
        emit({ status: 'ready', user: toSession(u) });
        resolve();
      });
    });
    const pendingAnon = store.get<string | null>('ama.pendingAnon', null);
    const result = await getRedirectResult(auth).catch(() => null);
    if (result?.user && !result.user.isAnonymous) {
      store.remove('ama.pendingAnon');
      await syncAfterSignIn(pendingAnon ?? undefined);
    }
  })();
  return started;
}

/** True if this device has signed in before, so it's worth loading auth eagerly. */
export function hasPreviousSession(): boolean {
  return store.get<number | null>(KEYS.session, null) === 1;
}

export async function ensureUser(): Promise<User> {
  await startSession();
  if (current) return current;
  const auth = await firebaseAuth();
  const { signInAnonymously } = await import('firebase/auth');
  const cred = await signInAnonymously(auth);
  current = cred.user;
  store.set(KEYS.session, 1);
  emit({ status: 'ready', user: toSession(cred.user) });
  return cred.user;
}

export async function idToken(): Promise<string | null> {
  await startSession();
  return current ? current.getIdToken() : null;
}

async function syncAfterSignIn(anonToken?: string) {
  const token = await current?.getIdToken();
  if (!token) return;
  await fetch('/api/me', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(anonToken ? { anonToken } : {}),
  }).catch(() => undefined);
}

function refreshState() {
  emit({ status: 'ready', user: toSession(current) });
}

function inAppBrowser(): boolean {
  return /FBAN|FBAV|Instagram|WhatsApp|Line\/|; wv\)/i.test(navigator.userAgent);
}

export function authErrorMessage(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  const map: Record<string, string> = {
    'auth/invalid-credential': 'That email and password don’t match.',
    'auth/wrong-password': 'That email and password don’t match.',
    'auth/user-not-found': 'No account with that email. Create one instead?',
    'auth/email-already-in-use': 'That email already has an account. Sign in instead.',
    'auth/weak-password': 'Use at least 6 characters for your password.',
    'auth/invalid-email': 'That email address doesn’t look right.',
    'auth/popup-closed-by-user': 'Sign-in was cancelled.',
    'auth/network-request-failed': 'No connection. Check your data and try again.',
    'auth/too-many-requests': 'Too many attempts. Please wait a minute.',
  };
  return map[code] ?? 'Couldn’t sign you in. Check your connection and try again, or use another way to sign in.';
}

/** Google sign-in that keeps work done as a guest (links the anonymous account when possible). */
export async function signInWithGoogle(): Promise<void> {
  await startSession();
  const auth = await firebaseAuth();
  const mod = await import('firebase/auth');
  const provider = new mod.GoogleAuthProvider();
  const anon = current?.isAnonymous ? current : null;
  const anonToken = anon ? await anon.getIdToken() : undefined;

  if (inAppBrowser()) {
    if (anonToken) store.set('ama.pendingAnon', anonToken);
    if (anon) await mod.linkWithRedirect(anon, provider);
    else await mod.signInWithRedirect(auth, provider);
    return;
  }

  if (anon) {
    try {
      const cred = await mod.linkWithPopup(anon, provider);
      current = cred.user;
      await cred.user.reload();
      refreshState();
      await syncAfterSignIn();
      return;
    } catch (err) {
      if ((err as { code?: string }).code !== 'auth/credential-already-in-use') throw err;
      const credential = mod.GoogleAuthProvider.credentialFromError(err as never);
      if (!credential) throw err;
      const cred = await mod.signInWithCredential(auth, credential);
      current = cred.user;
      refreshState();
      await syncAfterSignIn(anonToken);
      return;
    }
  }
  const cred = await mod.signInWithPopup(auth, provider);
  current = cred.user;
  refreshState();
  await syncAfterSignIn();
}

export async function signInWithEmail(email: string, password: string): Promise<void> {
  await startSession();
  const auth = await firebaseAuth();
  const mod = await import('firebase/auth');
  const anonToken = current?.isAnonymous ? await current.getIdToken() : undefined;
  const cred = await mod.signInWithEmailAndPassword(auth, email, password);
  current = cred.user;
  refreshState();
  await syncAfterSignIn(anonToken);
}

export async function registerWithEmail(email: string, password: string, displayName: string): Promise<void> {
  await startSession();
  const auth = await firebaseAuth();
  const mod = await import('firebase/auth');
  let user: User;
  if (current?.isAnonymous) {
    const cred = await mod.linkWithCredential(current, mod.EmailAuthProvider.credential(email, password));
    user = cred.user;
  } else {
    user = (await mod.createUserWithEmailAndPassword(auth, email, password)).user;
  }
  if (displayName) await mod.updateProfile(user, { displayName });
  await user.getIdToken(true);
  current = user;
  refreshState();
  await syncAfterSignIn();
}

export async function signOut(): Promise<void> {
  const auth = await firebaseAuth();
  await auth.signOut();
  store.remove(KEYS.session);
  store.removePrefix(KEYS.members);
  current = null;
  refreshState();
}
