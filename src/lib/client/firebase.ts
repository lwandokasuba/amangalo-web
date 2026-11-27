'use client';

import type { FirebaseApp } from 'firebase/app';
import type { Auth } from 'firebase/auth';
import type { Database } from 'firebase/database';

const useEmulators = process.env.NEXT_PUBLIC_USE_EMULATORS === '1';
const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? 'demo-amangalo';

const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || 'demo-api-key',
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || `${projectId}.firebaseapp.com`,
  projectId,
  databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL || `https://${projectId}-default-rtdb.firebaseio.com`,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

let appPromise: Promise<FirebaseApp> | null = null;
let authPromise: Promise<Auth> | null = null;
let dbPromise: Promise<Database> | null = null;

/** Firebase is loaded on demand so public pages ship no Firebase JS up front. */
function app() {
  appPromise ??= import('firebase/app').then(({ getApps, initializeApp }) => getApps()[0] ?? initializeApp(config));
  return appPromise;
}

export function firebaseAuth(): Promise<Auth> {
  authPromise ??= Promise.all([app(), import('firebase/auth')]).then(([a, mod]) => {
    const auth = mod.initializeAuth(a, {
      persistence: [mod.indexedDBLocalPersistence, mod.browserLocalPersistence],
      popupRedirectResolver: mod.browserPopupRedirectResolver,
    });
    if (useEmulators) mod.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    return auth;
  });
  return authPromise;
}

export function realtimeDb(): Promise<Database> {
  dbPromise ??= Promise.all([app(), import('firebase/database')]).then(([a, mod]) => {
    const db = mod.getDatabase(a);
    if (useEmulators) mod.connectDatabaseEmulator(db, '127.0.0.1', 9000);
    return db;
  });
  return dbPromise;
}
