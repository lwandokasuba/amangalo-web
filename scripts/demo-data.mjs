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
 * list of everything it added. delete removes every listed competition and
 * venue with everything under it (including what was added since), and the
 * lookups, invites and follows that point at them. */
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
  const rtdb = getDatabase();
  const roots = (col) => manifest.docs.filter((p) => p.split('/').length === 2 && p.startsWith(`${col}/`)).map((p) => p.split('/')[1]);
  const compIds = roots('competitions');
  const venueIds = roots('venues');

  // Lookups and invites that point at a demo competition or venue, including
  // ones made after the push (new bookings, invites, other people's follows).
  const refs = new Map();
  const sweep = async (query) => (await query.get()).docs.forEach((d) => refs.set(d.ref.path, d.ref));
  for (const ids of chunks(compIds)) {
    await sweep(db.collection('slugs').where('competitionId', 'in', ids));
    await sweep(db.collection('joinCodes').where('competitionId', 'in', ids));
    await sweep(db.collection('adminInvites').where('competitionId', 'in', ids));
  }
  for (const ids of chunks(venueIds)) {
    await sweep(db.collection('bookingCodes').where('venueId', 'in', ids));
    await sweep(db.collection('venueInvites').where('venueId', 'in', ids));
  }
  for (const p of manifest.docs) if (!p.startsWith('competitions/') && !p.startsWith('venues/')) refs.set(p, db.doc(p));
  // Follows live at users/{uid}/follows/{competitionId}. A collection-group
  // query would need an index the project may not have, so walk the users.
  for (const user of await db.collection('users').listDocuments()) {
    for (const id of compIds) refs.set(`${user.path}/follows/${id}`, user.collection('follows').doc(id));
  }
  for (const ref of refs.values()) await ref.delete();

  // Each competition and venue goes with everything under it.
  for (const id of compIds) await db.recursiveDelete(db.collection('competitions').doc(id));
  for (const id of venueIds) {
    await db.recursiveDelete(db.collection('venues').doc(id));
    await db.collection('venueSecrets').doc(id).delete();
  }
  for (const id of compIds) for (const root of ['competitionAdmins', 'live', 'presence']) await rtdb.ref(`${root}/${id}`).remove();
  for (const id of venueIds) await rtdb.ref(`venueLive/${id}`).remove();

  unlinkSync(MANIFEST);
  console.log(`Removed ${compIds.length} competitions, ${venueIds.length} venues and their lookups from ${manifest.projectId}.`);
}

/** Firestore `in` filters take at most 30 values. */
function chunks(list, size = 30) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

const commands = { export: exportDump, push, delete: remove };
if (!commands[cmd]) {
  console.error('Usage: demo-data.mjs export | push --project <id> --email <account> | delete --project <id>');
  process.exit(1);
}
await commands[cmd]();
process.exit(0);
