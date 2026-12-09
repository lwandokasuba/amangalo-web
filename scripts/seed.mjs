/* Fills the local Firebase emulators with demo data: competitions in every
 * format and state, two venues with bookings and a regular booking, and two
 * sign-in accounts. It goes through the app's own API, so every rule the
 * server enforces applies to the seed too.
 *
 *   npm run emulators          # terminal 1
 *   npm run dev                # terminal 2 (or npm run build && npm start)
 *   npm run seed               # terminal 3
 *
 * Accounts (emulator only):
 *   organizer  demo@amangalo.test    / amangalo-demo
 *   player     player@amangalo.test  / amangalo-demo
 *
 * It refuses to run unless the Admin SDK points at the emulators, so it can
 * never write to a real Firebase project. It starts by removing what an
 * earlier run made (and nothing else), so every run gives the same data. */
import { randomBytes } from 'node:crypto';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const BASE = process.env.SEED_BASE ?? 'http://127.0.0.1:3000';
const AUTH_HOST = process.env.FIREBASE_AUTH_EMULATOR_HOST;
const PROJECT = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? 'demo-amangalo';

if (!process.env.FIRESTORE_EMULATOR_HOST || !AUTH_HOST || !process.env.FIREBASE_DATABASE_EMULATOR_HOST) {
  console.error('Refusing to seed: FIRESTORE_EMULATOR_HOST, FIREBASE_AUTH_EMULATOR_HOST and FIREBASE_DATABASE_EMULATOR_HOST must point at the emulators (see .env.example).');
  process.exit(1);
}

initializeApp({ projectId: PROJECT });
const db = getFirestore();
const auth = getAuth();
const PASSWORD = 'amangalo-demo';

/* ------------------------------------------------------------------ */

async function signIn(email, displayName) {
  try {
    await auth.createUser({ email, password: PASSWORD, displayName, emailVerified: true });
  } catch (err) {
    if (err.code !== 'auth/email-already-exists') throw err;
  }
  const res = await fetch(`http://${AUTH_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD, returnSecureToken: true }),
  });
  const { idToken, localId } = await res.json();
  if (!res.ok || !idToken) throw new Error(`Emulator sign-in for ${email} failed (${res.status})`);
  const user = { email, uid: localId, token: idToken };
  await api(user, 'POST', '/api/me', {});
  return user;
}

async function api(user, method, path, body) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(user ? { Authorization: `Bearer ${user.token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}

const requestId = () => randomBytes(12).toString('base64url');

function dateIn(days) {
  const d = new Date(Date.now() + days * 86_400_000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lusaka' }).format(d);
}

async function openMatches(id) {
  const snap = await db.collection('competitions').doc(id).collection('matches').get();
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((m) => m.homeId && m.awayId && ['pending', 'scheduled'].includes(m.status))
    .sort((a, b) => a.round - b.round || a.position - b.position);
}

/** Enters `count` results in play order; knockouts never get a draw. */
async function playMatches(user, id, count, { draws = false } = {}) {
  for (let i = 0; i < count; i += 1) {
    const [m] = await openMatches(id);
    if (!m) return;
    let home = (i * 7 + 3) % 5;
    let away = (i * 3 + 1) % 4;
    if (!draws && home === away) home += 1;
    await api(user, 'POST', `/api/competitions/${id}/matches/${m.id}/result`, { homeScore: home, awayScore: away });
  }
}

async function goLive(user, id) {
  const [m] = await openMatches(id);
  if (m) await api(user, 'POST', `/api/competitions/${id}/matches/${m.id}/live`);
}

async function competition(user, input) {
  const c = await api(user, 'POST', '/api/competitions', { visibility: 'public', ...input });
  console.log(`  ${input.name}  /competitions/${c.slug}`);
  return c;
}

/* ------------------------------------------------------------------ */

async function seedCompetitions(org, player) {
  console.log('Competitions');

  const league = await competition(org, {
    name: 'Lusaka Sunday League',
    description: 'Eight teams, home and away on Sunday mornings at Arena 7.',
    format: 'round_robin',
    participants: ['Kabwata Lions', 'Matero United', 'Chelstone Stars', 'Woodlands FC', 'Kalingalinga Rangers', 'Mtendere Eagles', 'Libala Dynamos', 'Chilenje Hotspurs'],
  });
  await api(org, 'POST', `/api/competitions/${league.id}/start`);
  await playMatches(org, league.id, 16, { draws: true });
  await goLive(org, league.id);

  const cup = await competition(org, {
    name: 'Copperbelt Cup',
    description: 'Single elimination, third-place match included.',
    format: 'single_elim',
    participants: ['Nkana Juniors', 'Power Dynamos B', 'Kitwe Warriors', 'Ndola Rovers', 'Chingola Blues', 'Mufulira Wanderers B', 'Luanshya Lions', 'Kalulushi Stars'],
    settings: { thirdPlace: true },
  });
  await api(org, 'POST', `/api/competitions/${cup.id}/start`);
  await playMatches(org, cup.id, 5);
  await goLive(org, cup.id);

  const pool = await competition(org, {
    name: 'Friday Pool Masters',
    description: 'Double elimination at the Roma lounge. Lose twice and you are out.',
    format: 'double_elim',
    participants: ['Mwila', 'Chanda', 'Bwalya', 'Natasha', 'Kondwani', 'Thandiwe'],
  });
  await api(org, 'POST', `/api/competitions/${pool.id}/start`);
  await playMatches(org, pool.id, 4);

  const boot = await competition(org, {
    name: 'Futsal Golden Boot',
    description: 'Total goals across the season. Highest wins.',
    format: 'leaderboard',
    participants: ['Joseph Banda', 'Grace Mulenga', 'Peter Phiri', 'Esther Zulu', 'Daniel Tembo', 'Ruth Mwale'],
    settings: { aggregate: 'total', sort: 'highest', scoreLabel: 'Goals' },
  });
  await api(org, 'POST', `/api/competitions/${boot.id}/start`);
  const bootPlayers = await db.collection('competitions').doc(boot.id).collection('participants').get();
  for (const [i, p] of bootPlayers.docs.entries()) {
    for (const value of [((i * 5) % 4) + 1, ((i * 3) % 3) + 1]) {
      await api(org, 'POST', `/api/competitions/${boot.id}/scores`, { participantId: p.id, value, note: '' });
    }
  }

  const finished = await competition(org, {
    name: 'Independence Day 5-a-side',
    description: 'One-day knockout, 24 October.',
    format: 'single_elim',
    participants: ['Team Kafue', 'Team Zambezi', 'Team Luangwa', 'Team Kabompo'],
  });
  await api(org, 'POST', `/api/competitions/${finished.id}/start`);
  await playMatches(org, finished.id, 3);
  await api(org, 'POST', `/api/competitions/${finished.id}/finish`).catch(() => {});

  await competition(org, {
    name: 'Netball Open 2027',
    description: 'Registration is open. Fixtures go out once eight teams are in.',
    format: 'round_robin',
    registration: 'open',
    participants: ['Lusaka Queens', 'Kitwe Netters', 'Ndola Flames'],
  });

  // The player follows three competitions, so their dashboard is not empty.
  for (const c of [league, cup, boot]) {
    await api(player, 'POST', '/api/follows', { competitionId: c.id, follow: true });
  }
  return { league };
}

async function seedVenues(org, player) {
  console.log('Venues');
  const hours = Array.from({ length: 7 }, (_, d) => ({ open: d === 0 ? 8 * 60 : 6 * 60, close: 22 * 60 }));

  const arena = await api(org, 'POST', '/api/venues', {
    name: 'Arena 7 Futsal', area: 'Woodlands', city: 'Lusaka', sports: ['futsal', 'football'],
    courtCount: 3, courtSport: 'futsal', rate: 250, hours, phone: '+260 97 1234567',
  });
  await api(org, 'PATCH', `/api/venues/${arena.id}`, {
    description: 'Three floodlit futsal courts with changing rooms and parking. Bibs and balls included.',
    address: 'Plot 12, Lukasu Road',
    priceRules: [
      { name: 'Evening peak', courtIds: null, days: [1, 2, 3, 4, 5], fromMin: 17 * 60, toMin: 22 * 60, rate: 350 },
      { name: 'Weekend', courtIds: null, days: [0, 6], fromMin: 8 * 60, toMin: 22 * 60, rate: 300 },
    ],
    deposit: { kind: 'percent', value: 30 },
    payTo: 'MTN 097 1234567 (Arena 7)',
    bookingMode: 'request',
  });
  console.log(`  Arena 7 Futsal  /venues/${arena.slug}`);

  const walkIn = (courtId, date, h, name, extra = {}) => api(org, 'POST', `/api/venues/${arena.id}/bookings`, {
    requestId: requestId(), courtId, date, startMin: h * 60, endMin: (h + 1) * 60,
    customerName: name, customerPhone: '+260 96 5550101', source: 'phone', note: '', ...extra,
  });
  const tomorrow = dateIn(1);
  await walkIn('c1', tomorrow, 17, 'Kabwata Lions', { payment: { amount: 350, method: 'mtn', ref: 'MP2412091' } });
  await walkIn('c1', tomorrow, 18, 'Bank of Zambia staff');
  await walkIn('c2', tomorrow, 18, 'Chelstone Stars', { payment: { amount: 100, method: 'cash', ref: '' } });
  await walkIn('c3', tomorrow, 19, 'Woodlands FC');
  await walkIn('c2', dateIn(2), 7, 'Morning runners', { source: 'walk_in' });

  // A player's own request waits in the desk's queue.
  await api(player, 'POST', `/api/venues/${arena.id}/bookings`, {
    requestId: requestId(), courtId: 'c3', date: tomorrow, startMin: 20 * 60, endMin: 21 * 60,
    customerName: 'Mtendere Eagles', customerPhone: '+260 97 7770202', source: 'online', note: 'Ten players',
  });

  // A company's weekly staff game on Tuesdays and Thursdays.
  await api(org, 'POST', `/api/venues/${arena.id}/series`, {
    courtId: 'c2', weekdays: [2, 4], startMin: 17 * 60, endMin: 18 * 60, from: dateIn(1), until: null,
    customerName: 'Zanaco staff league', customerPhone: '+260 95 3330303', note: 'Invoice monthly', weeks: 8,
  });

  const courts = await api(org, 'POST', '/api/venues', {
    name: 'Kabulonga Hoops', area: 'Kabulonga', city: 'Lusaka', sports: ['basketball', 'netball'],
    courtCount: 2, courtSport: 'basketball', rate: 180, hours, phone: '+260 96 4440404',
  });
  await api(org, 'PATCH', `/api/venues/${courts.id}`, {
    description: 'Two outdoor hard courts. Instant booking, pay at the gate.', bookingMode: 'instant',
  });
  console.log(`  Kabulonga Hoops  /venues/${courts.slug}`);
}

/** Removes what an earlier run made, and only that: other work may share the emulators. */
async function clearEarlierRun(uids) {
  const rtdb = process.env.FIREBASE_DATABASE_EMULATOR_HOST;
  const owned = async (col) => (await Promise.all(uids.map((u) => db.collection(col).where('ownerId', '==', u).get()))).flatMap((s) => s.docs);
  const lookups = async (col, field, id) => (await db.collection(col).where(field, '==', id).get()).docs.map((d) => d.ref.delete());
  for (const c of await owned('competitions')) {
    await Promise.all([...await lookups('slugs', 'competitionId', c.id), ...await lookups('joinCodes', 'competitionId', c.id)]);
    for (const root of ['competitionAdmins', 'live', 'presence']) {
      await fetch(`http://${rtdb}/${root}/${c.id}.json?ns=${PROJECT}-default-rtdb`, { method: 'DELETE', headers: { Authorization: 'Bearer owner' } });
    }
    await db.recursiveDelete(c.ref);
  }
  for (const v of await owned('venues')) {
    await Promise.all([...await lookups('venueSlugs', 'venueId', v.id), ...await lookups('venueCodes', 'venueId', v.id), ...await lookups('bookingCodes', 'venueId', v.id)]);
    await fetch(`http://${rtdb}/venueLive/${v.id}.json?ns=${PROJECT}-default-rtdb`, { method: 'DELETE', headers: { Authorization: 'Bearer owner' } });
    await db.recursiveDelete(v.ref);
  }
  for (const u of uids) {
    await db.recursiveDelete(db.collection('users').doc(u).collection('follows'));
    for (const key of ['create', 'venue', 'book', 'join']) await db.collection('rateLimits').doc(`${key}:${u}`).delete();
  }
}

/* ------------------------------------------------------------------ */

const org = await signIn('demo@amangalo.test', 'Chipo Mwansa');
const player = await signIn('player@amangalo.test', 'Musonda Kaunda');
await clearEarlierRun([org.uid, player.uid]);
await api(org, 'PATCH', '/api/me', { firstName: 'Chipo', lastName: 'Mwansa', city: 'Lusaka', country: 'Zambia' });
await seedCompetitions(org, player);
await seedVenues(org, player);
console.log(`\nDone. Sign in at ${BASE}/login as demo@amangalo.test or player@amangalo.test, password ${PASSWORD}.`);
