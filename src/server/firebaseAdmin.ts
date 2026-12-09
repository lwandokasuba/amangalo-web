import 'server-only';
import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getDatabase } from 'firebase-admin/database';
import { getFirestore } from 'firebase-admin/firestore';

const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? 'demo-amangalo';
const databaseURL = process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL
  ?? `https://${projectId}-default-rtdb.firebaseio.com`;

function init(): App {
  const existing = getApps()[0];
  if (existing) return existing;
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (raw) {
    return initializeApp({ credential: cert(JSON.parse(raw)), projectId, databaseURL });
  }
  // Emulators, or Application Default Credentials on Firebase App Hosting.
  return initializeApp({ projectId, databaseURL });
}

const app = init();

export const adminDb = getFirestore(app);
export const adminRtdb = getDatabase(app);
export const adminAuth = getAuth(app);

try {
  adminDb.settings({ ignoreUndefinedProperties: true });
} catch {
  // settings() throws if called twice during hot reload; safe to ignore.
}
