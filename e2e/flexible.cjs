/* Flexible bookings end to end: long-term (company) bookings, block payments, moving a whole
 * series, reschedules, staff and team-to-team swaps, and league matches played in teams' own slots.
 * Needs `next start` + the Firebase emulators (see README).
 * Run: NODE_PATH=$(npm root -g) node e2e/flexible.cjs */
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const BASE = process.env.E2E_BASE ?? 'http://127.0.0.1:3000';
const AUTH = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1';
const OUT = path.join(__dirname, 'screenshots');
fs.mkdirSync(OUT, { recursive: true });
process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080';
const { initializeApp, getApps } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const db = getFirestore(getApps()[0] ?? initializeApp({ projectId: 'demo-amangalo' }));

const results = [];
async function step(name, fn) {
  try {
    const note = await fn();
    results.push({ name, ok: true });
    console.log(`✓ ${name}${note ? ` (${note})` : ''}`);
  } catch (err) {
    results.push({ name, ok: false });
    console.log(`✗ ${name}: ${String(err.message ?? err).split('\n').slice(0, 3).join(' | ')}`);
  }
}
const assert = (c, m) => { if (!c) throw new Error(m); };
const H = (h) => h * 60;
const day = (n) => new Date(Date.now() + n * 86400000 + 2 * 3600000).toISOString().slice(0, 10);
const wd = (d) => (new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7;
const rid = (p) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`.slice(0, 36);
async function auth(ep, body) {
  return (await fetch(`${AUTH}/${ep}?key=x`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();
}
async function call(token, p, body, method) {
  const r = await fetch(`${BASE}${p}`, {
    method: method ?? (body === undefined ? 'GET' : 'POST'),
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  return { ...j, http: r.status };
}
async function api(token, p, body, method) {
  const r = await call(token, p, body, method);
  if (r.http >= 400) throw new Error(`${p}: ${r.http} ${r.error}`);
  return r;
}
const bookingsCol = (v) => db.collection('venues').doc(v).collection('bookings');
const getB = async (v, id) => (await bookingsCol(v).doc(id).get()).data();

(async () => {
  const email = `flex${Date.now()}@example.com`;
  const password = 'flexible123';
  const s = await auth('accounts:signUp', { email, password, returnSecureToken: true });
  await auth('accounts:update', { idToken: s.idToken, displayName: 'Arena Owner', returnSecureToken: true });
  const owner = (await auth('accounts:signInWithPassword', { email, password, returnSecureToken: true })).idToken;
  await api(owner, '/api/me', {});
  const v = await api(owner, '/api/venues', {
    name: `Flex Arena ${Date.now().toString(36)}`, area: 'Woodlands', city: 'Lusaka', sports: ['futsal'], courtCount: 2, courtSport: 'futsal', rate: 300,
    hours: Array.from({ length: 7 }, () => ({ open: H(6), close: H(22) })), phone: '0966 555 012',
  });
  await api(owner, `/api/venues/${v.id}`, { cancelCutoffHours: 2, advanceDays: 30 }, 'PATCH');
  const venue = (await db.collection('venues').doc(v.id).get()).data();
  const [c1, c2] = venue.courts.map((c) => c.id);
  const start = day(2);
  let sid;

  await step('Company books Tue & Thu for 26 weeks in one go', async () => {
    const r = await api(owner, `/api/venues/${v.id}/series`, {
      courtId: c1, weekdays: [1, 3], startMin: H(12), endMin: H(13), from: start, until: null, customerName: 'Zanaco staff', customerPhone: '0977000111', note: 'Invoiced monthly', weeks: 26,
    });
    sid = r.seriesId;
    assert(r.booked.length >= 50, `only ${r.booked.length} booked`);
    assert(r.booked.every((d) => [1, 3].includes(wd(d))), 'wrong weekday');
    const last = r.booked[r.booked.length - 1];
    assert(last > day(170), `last session ${last} is not ~6 months out`);
    return `${r.booked.length} sessions, last ${last}`;
  });

  await step('Block payment spreads over sessions oldest first', async () => {
    const before = await api(owner, `/api/venues/${v.id}/series/${sid}`);
    const r = await api(owner, `/api/venues/${v.id}/series/${sid}`, { action: 'pay', amount: 1000, method: 'bank', ref: 'INV-01' });
    assert(r.covered.length === 4, `covered ${r.covered.length}`); // 300 + 300 + 300 + 100
    const after = await api(owner, `/api/venues/${v.id}/series/${sid}`);
    assert(after.totals.paid - before.totals.paid === 1000, 'paid total');
    assert(after.sessions[0].paid === 300 && after.sessions[3].paid === 100, 'allocation order');
    const over = await call(owner, `/api/venues/${v.id}/series/${sid}`, { action: 'pay', amount: after.totals.owed + 1, method: 'cash' });
    assert(over.http === 400, `overpaying accepted (${over.http})`);
    return `owed now K${after.totals.owed}`;
  });

  await step('Whole series moves to a new time and court from a date on', async () => {
    const d = await api(owner, `/api/venues/${v.id}/series/${sid}`);
    const from = d.sessions[4].date;
    // Someone already has court 2 at 19:00 on the 6th session: that one must stay put.
    const blocker = d.sessions[5].date;
    await api(owner, `/api/venues/${v.id}/bookings`, { requestId: rid('blk'), courtId: c2, date: blocker, startMin: H(19), endMin: H(20), customerName: 'Walk-in', customerPhone: '0966000000', source: 'walk_in' });
    const r = await api(owner, `/api/venues/${v.id}/series/${sid}`, { action: 'move', fromDate: from, courtId: c2, startMin: H(19), endMin: H(20) });
    assert(r.conflicts.length === 1 && r.conflicts[0].date === blocker, `conflicts ${JSON.stringify(r.conflicts)}`);
    const after = await api(owner, `/api/venues/${v.id}/series/${sid}`);
    assert(after.sessions[3].startMin === H(12) && after.sessions[3].courtId === c1, 'earlier sessions unchanged');
    assert(after.sessions[4].startMin === H(19) && after.sessions[4].courtId === c2, 'moved');
    assert(after.sessions[4].paid === 0 && after.sessions[0].paid === 300, 'payments stayed');
    return `${r.moved.length} moved, 1 clash kept`;
  });

  await step('Series can move Thursday sessions to Friday', async () => {
    const d = await api(owner, `/api/venues/${v.id}/series/${sid}`);
    const later = d.sessions.filter((b) => b.date > day(40))[0].date;
    const r = await api(owner, `/api/venues/${v.id}/series/${sid}`, { action: 'move', fromDate: later, courtId: c2, startMin: H(19), endMin: H(20), weekdays: [1, 4] });
    const after = await api(owner, `/api/venues/${v.id}/series/${sid}`);
    const moved = after.sessions.filter((b) => b.date >= later && ['confirmed'].includes(b.status));
    assert(moved.every((b) => [1, 4].includes(wd(b.date))), 'days not remapped');
    return `${r.moved.length} remapped`;
  });

  await step('Extend and end a regular booking', async () => {
    const before = await api(owner, `/api/venues/${v.id}/series/${sid}`);
    const ext = await api(owner, `/api/venues/${v.id}/series/${sid}`, { action: 'extend', weeks: 4 });
    assert(ext.booked.length >= 7, `extend booked ${ext.booked.length}`);
    const cut = before.sessions[10].date;
    const end = await api(owner, `/api/venues/${v.id}/series/${sid}`, { action: 'end', fromDate: cut });
    const after = await api(owner, `/api/venues/${v.id}/series/${sid}`);
    assert(after.totals.upcoming === 10, `upcoming ${after.totals.upcoming}`);
    return `+${ext.booked.length}, then ${end.cancelled.length} cancelled`;
  });

  // Two player bookings for reschedule and swap tests.
  const playerA = (await auth('accounts:signUp', { returnSecureToken: true })).idToken;
  const playerB = (await auth('accounts:signUp', { returnSecureToken: true })).idToken;
  const D = day(3);
  const bookAs = (tok, name, courtId, h) => api(tok, `/api/venues/${v.id}/bookings`, { requestId: rid('p'), courtId, date: D, startMin: H(h), endMin: H(h + 1), customerName: name, customerPhone: '0966123456', source: 'online' });
  let a; let b;

  await step('Player reschedules their own booking from the link', async () => {
    a = await bookAs(playerA, 'Kabulonga United', c1, 17);
    await api(owner, `/api/venues/${v.id}/bookings/${a.id}/accept`, {});
    const r = await call(null, `/api/bookings/${encodeURIComponent(a.token)}/move`, { courtId: c2, date: D, startMin: H(15), endMin: H(16) });
    assert(r.http === 200, `move ${r.http} ${r.error}`);
    const doc = await getB(v.id, a.id);
    assert(doc.courtId === c2 && doc.startMin === H(15) && doc.status === 'confirmed', 'not moved');
    assert(doc.history.some((h) => h.action === 'rescheduled'), 'no history');
    const longer = await call(null, `/api/bookings/${encodeURIComponent(a.token)}/move`, { courtId: c2, date: D, startMin: H(15), endMin: H(17) });
    assert(longer.http === 400, 'customer changed length');
    return 'confirmed booking moved, length kept';
  });

  await step('Staff moves a booking to another day', async () => {
    await api(owner, `/api/venues/${v.id}/bookings/${a.id}`, { courtId: c1, date: day(4), startMin: H(17), endMin: H(18) }, 'PATCH');
    const doc = await getB(v.id, a.id);
    assert(doc.date === day(4), 'date');
    await api(owner, `/api/venues/${v.id}/bookings/${a.id}`, { courtId: c1, date: D, startMin: H(17), endMin: H(18) }, 'PATCH');
  });

  await step('Staff swaps two bookings; payments stay with each team', async () => {
    b = await bookAs(playerB, 'Chelstone Ballers', c2, 20);
    await api(owner, `/api/venues/${v.id}/bookings/${b.id}/accept`, {});
    await api(owner, `/api/venues/${v.id}/bookings/${a.id}/payments`, { amount: 100, method: 'cash', ref: '' });
    await api(owner, `/api/venues/${v.id}/bookings/${a.id}/swap`, { withBookingId: b.id });
    const [da, dbk] = [await getB(v.id, a.id), await getB(v.id, b.id)];
    assert(da.courtId === c2 && da.startMin === H(20), 'A not in B slot');
    assert(dbk.courtId === c1 && dbk.startMin === H(17), 'B not in A slot');
    assert(da.paid === 100 && dbk.paid === 0, 'payments moved');
    const dayDoc = (await db.collection('venues').doc(v.id).collection('days').doc(D.replace(/-/g, '')).get()).data();
    assert(dayDoc.busy[c2].some((i) => i.ref === a.id && i.s === H(20)) && dayDoc.busy[c1].some((i) => i.ref === b.id && i.s === H(17)), 'calendar not updated');
    return 'slots traded atomically';
  });

  await step('Team offers a swap by ref; the other team accepts from its link', async () => {
    const bDoc = await getB(v.id, b.id);
    const offer = await call(null, `/api/bookings/${encodeURIComponent(a.token)}/swap-offer`, { code: bDoc.code });
    assert(offer.http === 200, `offer ${offer.http} ${offer.error}`);
    const seen = await call(null, `/api/bookings/${encodeURIComponent(b.token)}`);
    assert(seen.swaps.incoming.length === 1 && seen.swaps.incoming[0].name === 'Kabulonga United', 'B does not see offer');
    const mine = await call(null, `/api/bookings/${encodeURIComponent(a.token)}`);
    assert(mine.swaps.outgoing.length === 1, 'A does not see outgoing');
    // A can't accept its own offer: replying from A's side withdraws it.
    const self = await call(null, `/api/bookings/${encodeURIComponent(a.token)}/swap-reply`, { offerId: offer.offerId, accept: true });
    assert(self.http === 200 && self.status === 'withdrawn', `self reply → ${self.status}`);
    const offer2 = await call(null, `/api/bookings/${encodeURIComponent(a.token)}/swap-offer`, { code: bDoc.code });
    const acc = await call(null, `/api/bookings/${encodeURIComponent(b.token)}/swap-reply`, { offerId: offer2.offerId, accept: true });
    assert(acc.http === 200 && acc.status === 'accepted', `accept ${acc.http} ${acc.error}`);
    const [da, dbk] = [await getB(v.id, a.id), await getB(v.id, b.id)];
    assert(da.startMin === H(17) && dbk.startMin === H(20), 'not swapped back');
    const stale = await call(null, `/api/bookings/${encodeURIComponent(b.token)}/swap-reply`, { offerId: offer2.offerId, accept: true });
    assert(stale.http === 400, 'accepted twice');
    return 'withdrawn, re-offered, accepted';
  });

  await step('Strangers cannot swap without the other team’s ref', async () => {
    const r = await call(null, `/api/bookings/${encodeURIComponent(a.token)}/swap-offer`, { code: 'ZZZZZZ' });
    assert(r.http === 404, `got ${r.http}`);
    const forged = await call(null, `/api/bookings/${encodeURIComponent(`${v.id}.${b.id}.nope`)}/swap-offer`, { code: 'ABCD' });
    assert(forged.http === 403, `forged token got ${forged.http}`);
  });

  // League in teams' own slots.
  let compId; let teams; let sA; let sB;
  await step('League plays in teams’ own weekly slots, joining back-to-back slots', async () => {
    const comp = await api(owner, '/api/competitions', { name: `Flex League ${Date.now().toString(36)}`, format: 'round_robin', participants: ['Kabulonga United', 'Chelstone Ballers', 'Woodlands Hoops', 'Rhodes Park'] });
    compId = comp.id;
    await api(owner, `/api/competitions/${compId}/start`, {});
    await api(owner, `/api/competitions/${compId}/venue`, { venueId: v.id });
    const parts = await db.collection('competitions').doc(compId).collection('participants').get();
    teams = Object.fromEntries(parts.docs.map((d) => [d.data().name, d.id]));
    // Kabulonga 18:00 and Chelstone 19:00 on Saturdays, same court: back to back.
    sA = (await api(owner, `/api/venues/${v.id}/series`, { courtId: c1, weekdays: [5], startMin: H(18), endMin: H(19), from: day(2), customerName: 'Kabulonga United', weeks: 8 })).seriesId;
    sB = (await api(owner, `/api/venues/${v.id}/series`, { courtId: c1, weekdays: [5], startMin: H(19), endMin: H(20), from: day(2), customerName: 'Chelstone Ballers', weeks: 8 })).seriesId;
    const sC = (await api(owner, `/api/venues/${v.id}/series`, { courtId: c2, weekdays: [6], startMin: H(10), endMin: H(12), from: day(2), customerName: 'Woodlands Hoops', weeks: 8 })).seriesId;
    for (const [sidX, name] of [[sA, 'Kabulonga United'], [sB, 'Chelstone Ballers'], [sC, 'Woodlands Hoops']]) {
      await api(owner, `/api/venues/${v.id}/series/${sidX}`, { action: 'team', competitionId: compId, participantId: teams[name] });
    }
    const body = { venueId: v.id, from: day(1), weekdays: [5, 6], windowFrom: H(9), windowTo: H(21), courtIds: [], matchMinutes: 120, restMinutes: 0, useTeamSlots: true };
    const plan = await api(owner, `/api/competitions/${compId}/auto-schedule`, { ...body, apply: false });
    assert(plan.placed.length > 0 && plan.placed.every((p) => p.host), 'nothing placed in team slots');
    const joined = plan.placed.filter((p) => p.slots === 2);
    assert(joined.length > 0, 'no back-to-back join');
    assert(joined.every((p) => p.courtId === c1 && p.startMin === H(18) && p.endMin === H(20)), 'join spans wrong');
    const res = await api(owner, `/api/competitions/${compId}/auto-schedule`, { ...body, apply: true, planHash: plan.planHash });
    const matches = await db.collection('competitions').doc(compId).collection('matches').get();
    const hosted = matches.docs.map((d) => ({ id: d.id, ...d.data() })).filter((m) => m.hostBookingIds?.length);
    assert(hosted.length === res.applied, `hosted ${hosted.length} vs applied ${res.applied}`);
    const firstHost = await getB(v.id, hosted[0].hostBookingIds[0]);
    assert(firstHost.fixture?.matchId === hosted[0].id, 'booking not marked');
    return `${res.applied} matches in team slots, ${hosted.filter((m) => m.hostBookingIds.length === 2).length} in joined slots`;
  });

  await step('Moving a hosting booking moves its match; cancelling frees the match', async () => {
    const matches = (await db.collection('competitions').doc(compId).collection('matches').get()).docs.map((d) => ({ id: d.id, ...d.data() }));
    const single = matches.find((m) => m.hostBookingIds?.length === 1);
    assert(single, 'no single-slot match (Woodlands 2h slot)');
    const bid = single.hostBookingIds[0];
    const bk = await getB(v.id, bid);
    await api(owner, `/api/venues/${v.id}/bookings/${bid}`, { courtId: c1, date: bk.date, startMin: H(8), endMin: H(10) }, 'PATCH');
    const m1 = (await db.collection('competitions').doc(compId).collection('matches').doc(single.id).get()).data();
    assert(m1.courtId === c1 && m1.scheduledAt === (await getB(v.id, bid)).startAt, 'match did not follow');
    const pair = matches.find((m) => m.hostBookingIds?.length === 2);
    await api(owner, `/api/venues/${v.id}/bookings/${pair.hostBookingIds[0]}/cancel`, { reason: 'Team withdrew' });
    const m2 = (await db.collection('competitions').doc(compId).collection('matches').doc(pair.id).get()).data();
    assert(m2.scheduledAt == null && m2.hostBookingIds == null, 'match not released');
    const other = await getB(v.id, pair.hostBookingIds[1]);
    assert(other.fixture == null && other.status === 'confirmed', 'partner slot not freed');
    return 'match followed; joined match released, partner keeps its slot';
  });

  // UI smoke: the new sheets render.
  const browser = await chromium.launch();
  await step('Desk shows regular bookings and the move / swap controls', async () => {
    const ctx = await browser.newContext({ viewport: { width: 400, height: 860 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => console.log('  [pageerror]', e.message));
    await p.goto(`${BASE}/login?next=/venues/${v.slug}/desk`);
    await p.locator('#email').fill(email);
    await p.locator('#password').fill(password);
    await p.getByRole('button', { name: 'Sign in', exact: true }).click();
    await p.waitForURL(/desk/);
    await p.getByRole('button', { name: 'Regulars' }).click();
    await p.getByText('Zanaco staff').waitFor();
    await p.screenshot({ path: path.join(OUT, 'f01-regulars.png') });
    await p.getByText('Zanaco staff').click();
    await p.getByRole('button', { name: 'Record payment' }).waitFor();
    await p.screenshot({ path: path.join(OUT, 'f02-regular-detail.png') });
    await p.getByRole('button', { name: 'League team' }).click();
    await p.getByLabel('League').waitFor();
    await p.keyboard.press('Escape');
    await p.getByRole('dialog').waitFor({ state: 'detached' });
    // Open a player booking and its Move panel.
    await p.goto(`${BASE}/venues/${v.slug}/calendar`);
    const strip = p.getByRole('tablist', { name: 'Day' });
    const dayLabel = new Date(`${D}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
    await strip.getByRole('tab', { name: new RegExp(`\\b${dayLabel}\\b`) }).first().click();
    await p.getByText('Kabulonga United').first().click();
    await p.getByRole('button', { name: 'Move' }).click();
    await p.locator('button[aria-label*=", "][aria-pressed]').first().waitFor();
    await p.locator('button[aria-label*=", "][aria-pressed]').first().click();
    await p.screenshot({ path: path.join(OUT, 'f03-move.png') });
    await p.getByRole('button', { name: 'Swap', exact: true }).click();
    await p.getByLabel('Swap with a booking on this day').waitFor();
    await p.screenshot({ path: path.join(OUT, 'f04-swap.png') });
    await ctx.close();
  });

  await step('Player sees Change time, Swap and an incoming offer', async () => {
    const bDoc = await getB(v.id, b.id);
    await call(null, `/api/bookings/${encodeURIComponent(a.token)}/swap-offer`, { code: bDoc.code });
    const ctx = await browser.newContext({ viewport: { width: 400, height: 860 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => console.log('  [pageerror]', e.message));
    await p.goto(`${BASE}/b/${encodeURIComponent(b.token)}`);
    await p.getByText('Kabulonga United wants to swap slots').waitFor();
    await p.screenshot({ path: path.join(OUT, 'f05-swap-offer.png'), fullPage: true });
    await p.getByRole('button', { name: 'Change time' }).click();
    await p.locator('button[aria-label*=", "][aria-pressed]').first().click();
    await p.screenshot({ path: path.join(OUT, 'f06-change-time.png'), fullPage: true });
    await p.getByRole('button', { name: /^Move to/ }).click();
    await p.getByRole('button', { name: /^Move to/ }).waitFor({ state: 'detached' });
    const moved = await getB(v.id, b.id);
    assert(moved.history.some((h) => h.action === 'rescheduled'), 'UI move did not save');
    await ctx.close();
  });
  await browser.close();

  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
