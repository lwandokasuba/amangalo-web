'use client';

/** localStorage that never throws (private mode, blocked storage, SSR). */
export const store = {
  get<T>(key: string, fallback: T): T {
    try {
      const raw = window.localStorage.getItem(key);
      return raw == null ? fallback : (JSON.parse(raw) as T);
    } catch {
      return fallback;
    }
  },
  set(key: string, value: unknown) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* ignore */
    }
  },
  remove(key: string) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  },
  /** Removes every key that starts with `prefix`. */
  removePrefix(prefix: string) {
    try {
      Object.keys(window.localStorage).filter((k) => k.startsWith(prefix)).forEach((k) => window.localStorage.removeItem(k));
    } catch {
      /* ignore */
    }
  },
};

export const KEYS = {
  session: 'ama.session',
  follows: 'ama.follows',
  me: 'ama.me',
  theme: 'ama.theme',
  lite: 'ama.lite',
  draft: 'ama.draft',
  outbox: 'ama.outbox',
  /** Per venue: `ama.members.{venueId}`, the desk's offline copy. Cleared on sign-out. */
  members: 'ama.members.',
} as const;

export interface LocalFollow {
  id: string;
  slug: string;
  name: string;
}

export function getFollows(): LocalFollow[] {
  return store.get<LocalFollow[]>(KEYS.follows, []);
}

export function setFollowLocal(f: LocalFollow, follow: boolean) {
  const list = getFollows().filter((x) => x.id !== f.id);
  if (follow) list.unshift(f);
  store.set(KEYS.follows, list.slice(0, 50));
  window.dispatchEvent(new Event('ama:follows'));
}

/** Which participant "you" are in each competition (set on join/claim). */
export function getMe(competitionId: string): string | null {
  return store.get<Record<string, string>>(KEYS.me, {})[competitionId] ?? null;
}

export function setMe(competitionId: string, participantId: string) {
  const all = store.get<Record<string, string>>(KEYS.me, {});
  all[competitionId] = participantId;
  store.set(KEYS.me, all);
}

export function isLite(): boolean {
  return typeof document !== 'undefined' && document.documentElement.dataset.lite === '1';
}
