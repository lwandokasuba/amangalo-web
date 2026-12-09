/* Copies the demo data that `npm run seed` made in the emulators to a real
 * Firebase project, owned by an existing account, and takes it out again.
 *
 *   node --env-file=.env.local scripts/demo-data.mjs export            # emulators → demo-data.json
 *   node scripts/demo-data.mjs push   --project amangalo-app --email you@example.com
 *   node scripts/demo-data.mjs delete --project amangalo-app
 *
 * push and delete use your gcloud application-default credentials.
 *
 * export reads every competition and venue tree, the slug and code lookups,
 * the demo accounts' follows and the Realtime Database mirrors. push swaps the
 * demo accounts' uids for the given account's uid, creates each document
 * (it never overwrites one that exists) and writes demo-manifest.json, the
 * list of everything it added. delete removes exactly what that list names. */
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getDatabase } from 'firebase-admin/database';
import { getFirestore } from 'firebase-admin/firestore';

const DUMP = new URL('../demo-data.json', import.meta.url);
const MANIFEST = new URL('../demo-manifest.json', import.meta.url);
const DEMO_EMAILS = ['demo@amangalo.test', 'player@amangalo.test'];
const DEMO_NAMES = ['Chipo Mwansa', 'Musonda Kaunda'];
const COLLECTIONS = ['competitions', 'slugs', 'joinCodes', 'venues', 'venueSlugs', 'venueCodes', 'bookingCodes'];
const RTDB_ROOTS = ['competitionAdmins', 'live', 'venueLive'];

const [cmd, ...rest] = process.argv.slice(2);
const arg = (name) => {
  const i = rest.indexOf(`--${name}`);
  return i === -1 ? null : rest[i + 1];
};

async function walk(ref, out) {
  for (const doc of (await ref.get()).docs) {
    out[doc.ref.path] = doc.data();
    for (const sub of await doc.ref.listCollections()) await walk(sub, out);
  }
}

async function exportDump() {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('export reads the emulators: run it with --env-file=.env.local');
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  initializeApp({ projectId, databaseURL: `http://${process.env.FIREBASE_DATABASE_EMULATOR_HOST}?ns=${projectId}-default-rtdb` });
  const db = getFirestore();
  const uids = await Promise.all(DEMO_EMAILS.map(async (e) => (await getAuth().getUserByEmail(e)).uid));
  const docs = {};
  for (const c of COLLECTIONS) await walk(db.collection(c), docs);
  for (const uid of uids) await walk(db.collection('users').doc(uid).collection('follows'), docs);
  const rtdb = {};
  for (const root of RTDB_ROOTS) rtdb[root] = (await getDatabase().ref(root).get()).val() ?? {};
  writeFileSync(DUMP, JSON.stringify({ uids, docs, rtdb }));
  console.log(`Exported ${Object.keys(docs).length} documents to demo-data.json`);
}

function prodApp() {
  const projectId = arg('project');
  if (!projectId) throw new Error('--project is required');
  process.env.GOOGLE_CLOUD_QUOTA_PROJECT ??= projectId;
  initializeApp({ projectId, databaseURL: `https://${projectId}-default-rtdb.firebaseio.com` });
  return projectId;
}

async function push() {
  const email = arg('email');
  if (!email) throw new Error('--email is required');
  if (existsSync(MANIFEST)) throw new Error('demo-manifest.json exists: run delete first, so nothing is added twice');
  const projectId = prodApp();
  const user = await getAuth().getUserByEmail(email);
  const owner = user.uid;

  const raw = readFileSync(DUMP, 'utf8');
  const { uids } = JSON.parse(raw);
  // Uids are 28 random characters, so a plain text swap only hits real uids,
  // in values, map keys and document paths alike.
  const swapped = uids.reduce((s, uid) => s.split(uid).join(owner), raw);
  // The organizer's name is stamped on what they made: use the real one.
  const named = user.displayName ? DEMO_NAMES.reduce((s, n) => s.split(n).join(user.displayName), swapped) : swapped;
  const { docs, rtdb } = JSON.parse(named);

  const db = getFirestore();
  const paths = Object.keys(docs);
  const manifest = { projectId, owner, docs: [], rtdb: [] };
  for (let i = 0; i < paths.length; i += 400) {
    const batch = db.batch();
    for (const p of paths.slice(i, i + 400)) batch.create(db.doc(p), docs[p]);
    await batch.commit();
    manifest.docs.push(...paths.slice(i, i + 400));
    writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2));
  }
  for (const [root, tree] of Object.entries(rtdb)) {
    for (const [key, value] of Object.entries(tree)) {
      await getDatabase().ref(`${root}/${key}`).set(value);
      manifest.rtdb.push(`${root}/${key}`);
    }
  }
  writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2));
  console.log(`Added ${manifest.docs.length} documents and ${manifest.rtdb.length} live entries to ${projectId}. demo-manifest.json lists them.`);
}

async function remove() {
  const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
  if (manifest.projectId !== prodApp()) throw new Error(`demo-manifest.json is for ${manifest.projectId}`);
  const db = getFirestore();
  // Deepest first, so a parent goes after its subcollections.
  const paths = [...manifest.docs].sort((a, b) => b.split('/').length - a.split('/').length);
  for (let i = 0; i < paths.length; i += 400) {
    const batch = db.batch();
    for (const p of paths.slice(i, i + 400)) batch.delete(db.doc(p));
    await batch.commit();
  }
  for (const p of manifest.rtdb) await getDatabase().ref(p).remove();
  unlinkSync(MANIFEST);
  console.log(`Removed ${paths.length} documents and ${manifest.rtdb.length} live entries from ${manifest.projectId}.`);
}

const commands = { export: exportDump, push, delete: remove };
if (!commands[cmd]) {
  console.error('Usage: demo-data.mjs export | push --project <id> --email <account> | delete --project <id>');
  process.exit(1);
}
await commands[cmd]();
process.exit(0);
