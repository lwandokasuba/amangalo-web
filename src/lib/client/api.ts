'use client';

import { ensureUser, idToken } from './session';
import { KEYS, store } from './storage';

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = 'ApiError';
  }
}

/** What to show for a failed call: the server's reason, or a plain fallback for a dropped connection. */
export function errorMessage(err: unknown): string {
  return err instanceof ApiError ? err.message : 'That didn’t go through. Check your connection and try again.';
}

/** Thrown when a write was saved to the outbox to send once back online. */
export class QueuedError extends Error {
  constructor() {
    super('No connection. This will be sent when you’re back online.');
    this.name = 'QueuedError';
  }
}

interface Options {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  /** Sign in anonymously first if there's no session (creating, joining, following). */
  anonymous?: boolean;
  /** Queue the request while offline and replay it later. */
  queueOffline?: boolean;
}

interface Queued {
  path: string;
  method: string;
  body: unknown;
  at: number;
}

export async function api<T = { ok: true }>(path: string, opts: Options = {}): Promise<T> {
  const method = opts.method ?? (opts.body === undefined ? 'GET' : 'POST');
  if (opts.queueOffline && typeof navigator !== 'undefined' && !navigator.onLine) {
    enqueue({ path, method, body: opts.body, at: Date.now() });
    throw new QueuedError();
  }
  const token = opts.anonymous ? await (await ensureUser()).getIdToken() : await idToken();
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers: {
        ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    if (opts.queueOffline) {
      enqueue({ path, method, body: opts.body, at: Date.now() });
      throw new QueuedError();
    }
    throw new ApiError(0, 'No connection. Check your data and try again.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error ?? `That didn’t go through (error ${res.status}). Try again in a minute.`);
  return data as T;
}

function enqueue(item: Queued) {
  const list = store.get<Queued[]>(KEYS.outbox, []);
  list.push(item);
  store.set(KEYS.outbox, list.slice(-50));
}

export function outboxSize(): number {
  return store.get<Queued[]>(KEYS.outbox, []).length;
}

/** Replays queued writes in order. Failed items that the server rejects are dropped. */
export async function flushOutbox(): Promise<number> {
  const list = store.get<Queued[]>(KEYS.outbox, []);
  if (!list.length || !navigator.onLine) return 0;
  store.set(KEYS.outbox, []);
  let sent = 0;
  for (let i = 0; i < list.length; i += 1) {
    const item = list[i];
    try {
      await api(item.path, { method: item.method as Options['method'], body: item.body });
      sent += 1;
    } catch (err) {
      if (err instanceof ApiError && err.status === 0) {
        store.set(KEYS.outbox, [...list.slice(i), ...store.get<Queued[]>(KEYS.outbox, [])]);
        break;
      }
    }
  }
  return sent;
}

export function track(name: string, props?: Record<string, string | number | boolean>) {
  try {
    const body = JSON.stringify({ name, props });
    if (navigator.sendBeacon) navigator.sendBeacon('/api/e', new Blob([body], { type: 'application/json' }));
    else void fetch('/api/e', { method: 'POST', body, headers: { 'Content-Type': 'application/json' }, keepalive: true });
  } catch {
    /* analytics must never break the app */
  }
}
