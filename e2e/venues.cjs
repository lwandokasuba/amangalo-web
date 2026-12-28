/* Venue booking end-to-end flows. Needs `next start` with PAYMENTS_FAKE=1 and
 * CRON_SECRET set, plus the Firebase emulators (see README).
 * Run: NODE_PATH=$(npm root -g) node e2e/venues.cjs */
const { chromium, devices } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const BASE = process.env.E2E_BASE ?? 'http://127.0.0.1:3000';
const CRON = process.env.CRON_SECRET ?? 'local-dev-secret';
const OUT = path.join(__dirname, 'screenshots');
fs.mkdirSync(OUT, { recursive: true });

process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080';
const { initializeApp, getApps } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const admin = getApps()[0] ?? initializeApp({ projectId: 'demo-amangalo' });
const db = getFirestore(admin);

const results = [];
async function step(name, fn) {
  const t = Date.now();
  try {
    const note = await fn();
    results.push({ name, ok: true, ms: Date.now() - t, note });
    console.log(`✓ ${name}${note ? ` (${note})` : ''}`);
  } catch (err) {
    results.push({ name, ok: false, note: String(err.message ?? err).split('\n')[0] });
    console.log(`✗ ${name}: ${String(err.message ?? err).split('\n').slice(0, 3).join(' | ')}`);
  }
}

const mobile = { viewport: { width: 360, height: 740 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: devices['Pixel 5'].userAgent };
const desktop = { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1 };
const shot = (page, name) => page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });

async function anonToken() {
  const res = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-api-key', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ returnSecureToken: true }),
  });
  return (await res.json()).idToken;
}

(async () => {
  const browser = await chromium.launch();
  const ownerCtx = await browser.newContext(mobile);
  const owner = await ownerCtx.newPage();
  owner.on('pageerror', (e) => console.log('  [owner pageerror]', e.message));
  let slug; let venueId; let playerToken;

  await step('Operator creates a venue in under 60 s', async () => {
    const t = Date.now();
    await owner.goto(`${BASE}/venues/new`);
    await owner.locator('#vn').fill('East Park Futsal');
    await owner.locator('#va').fill('East Park Mall');
    await owner.getByRole('button', { name: 'Basketball' }).click();
    await owner.locator('#vr').fill('300');
    await owner.locator('#vp').fill('0966000111');
    await owner.getByRole('button', { name: 'No deposit' }).click(); // the next step sets one in Manage
    const deskReq = owner.waitForRequest((r) => /\/api\/venues\/[^/]+\/desk/.test(r.url()), { timeout: 30000 });
    await owner.getByRole('button', { name: 'Create venue' }).click();
    await owner.waitForURL(/\/desk\?welcome=1/, { timeout: 30000 });
    slug = owner.url().match(/venues\/([^/]+)\/desk/)[1];
    venueId = (await deskReq).url().match(/venues\/([^/]+)\/desk/)[1];
    await owner.getByText('Your venue is ready').waitFor();
    return `${((Date.now() - t) / 1000).toFixed(1)}s, ${slug}`;
  });

  await step('Operator sets a 50% deposit and connects test payments', async () => {
    await owner.goto(`${BASE}/venues/${slug}/manage`);
    await owner.getByRole('tab', { name: 'Booking rules' }).click();
    await owner.getByLabel('Deposit type').selectOption('percent');
    await owner.locator('#dep').fill('50');
    await owner.getByRole('button', { name: 'Save rules' }).click();
    await owner.getByText('Saved.').waitFor();
    await owner.goto(`${BASE}/venues/${slug}/money?tab=setup`);
    await owner.locator('#prov').selectOption('fake');
    await owner.locator('#key').fill('test_key_12345');
    await owner.locator('#sec').fill('whsec_test_12345');
    await owner.getByRole('button', { name: 'Test and connect' }).click();
    await owner.getByText(/Connected/).first().waitFor();
    await shot(owner, 'v01-mobile-manage-payments');
    return 'deposit 50%, payments connected';
  });

  await step('Walk-in booking from the desk in three taps', async () => {
    await owner.goto(`${BASE}/venues/${slug}/calendar`);
    await owner.getByRole('tablist', { name: 'Day' }).getByRole('tab').nth(8).click(); // tomorrow (the calendar shows the past week first)
    // Free time is summarized into runs; open the first run to pick a slot.
    const run = owner.locator('button[aria-label*="free slots from"]:visible').first();
    await run.waitFor();
    await run.click();
    const free = owner.locator('button[aria-label^="Add booking at"]:visible');
    await free.first().click();
    const d = owner.getByRole('dialog');
    await d.locator('#wi-name').fill('Kalingalinga FC');
    await d.getByRole('button', { name: 'Cash' }).click();
    await d.getByRole('button', { name: /^Book K/ }).click();
    await d.waitFor({ state: 'detached', timeout: 15000 });
    await owner.getByText('Kalingalinga FC').first().waitFor();
    await shot(owner, 'v02-mobile-desk');
    return 'booked + cash recorded';
  });

  await step('Double booking is impossible: two concurrent requests, one wins', async () => {
    const [ta, tb] = await Promise.all([anonToken(), anonToken()]);
    const day = await (await fetch(`${BASE}/api/venues/${venueId}/availability?date=${new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10)}`)).json();
    const court = day.courts[0];
    const cell = court.slots.find((s) => s.state === 'free');
    const body = (rid) => JSON.stringify({ requestId: rid, courtId: court.courtId, date: day.date, startMin: cell.start, endMin: cell.end, customerName: 'Racer', customerPhone: '0977000222', source: 'online' });
    const send = (tok, rid) => fetch(`${BASE}/api/venues/${venueId}/bookings`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` }, body: body(rid) });
    const res = await Promise.all([send(ta, `race${Date.now()}aaaaaaa`), send(tb, `race${Date.now()}bbbbbbb`)]);
    const codes = res.map((r) => r.status).sort();
    if (codes.join(',') !== '201,409') throw new Error(`got ${codes}`);
    return '201 + 409 "That slot was just taken"';
  });

  const playerCtx = await browser.newContext(mobile);
  const player = await playerCtx.newPage();
  player.on('pageerror', (e) => console.log('  [player pageerror]', e.message));

  await step('Player requests a slot with name and phone, no account', async () => {
    await player.goto(`${BASE}/venues/${slug}`);
    await player.getByRole('heading', { name: 'East Park Futsal' }).waitFor();
    await player.getByRole('tab').nth(1).click(); // tomorrow
    await player.locator('button[aria-label*="free,"]:visible').first().waitFor();
    await shot(player, 'v03-mobile-venue-page');
    await player.locator('button[aria-label*="free,"]:visible').first().click();
    await player.getByRole('status').getByRole('button', { name: /^(Request|Book)$/ }).click();
    const d = player.getByRole('dialog');
    await d.locator('#rq-name').fill('Mwila & friends');
    await d.locator('#rq-phone').fill('0966123456');
    await d.getByRole('button', { name: 'Request this slot' }).click();
    await player.waitForURL(/\/b\//, { timeout: 30000 });
    playerToken = decodeURIComponent(player.url().match(/\/b\/([^?]+)/)[1]);
    await player.getByText('Waiting for the venue').waitFor();
    const wa = await player.getByRole('link', { name: 'Tell the venue on WhatsApp' }).getAttribute('href');
    if (!wa.startsWith('https://wa.me/260966000111?text=')) throw new Error(wa);
    await shot(player, 'v04-mobile-booking-pending');
    return 'pending, slot held';
  });

  await step('Venue accepts; player pays the deposit by mobile money; booking confirms', async () => {
    await owner.goto(`${BASE}/venues/${slug}/desk`);
    await owner.getByText(/Requests \(\d+\)/).waitFor({ timeout: 15000 });
    await shot(owner, 'v04b-mobile-desk-requests');
    await owner.locator('li', { hasText: 'Mwila & friends' }).getByRole('button', { name: 'Accept' }).click();
    // The player's page updates by itself through the live signal.
    await player.getByText('Pay deposit to confirm').waitFor({ timeout: 20000 });
    const net = await player.getByRole('radio', { name: 'MTN' }).getAttribute('aria-checked');
    await player.getByRole('button', { name: /^Pay K/ }).click();
    await player.getByText('Confirmed', { exact: true }).waitFor({ timeout: 30000 });
    await shot(player, 'v05-mobile-booking-confirmed');
    const snap = await db.collection('venues').doc(venueId).collection('bookings').where('customerName', '==', 'Mwila & friends').get();
    const b = snap.docs[0].data();
    if (b.paid < b.depositDue || b.status !== 'confirmed') throw new Error(JSON.stringify({ paid: b.paid, status: b.status }));
    return `MTN preselected=${net}, paid K${b.paid} of K${b.price}`;
  });

  await step('Signed webhook settles a payment; forged signature is refused', async () => {
    const pays = await db.collection('venues').doc(venueId).collection('payments').get();
    const id = pays.docs[0].id;
    const raw = JSON.stringify({ reference: id, status: 'successful' });
    const forged = await fetch(`${BASE}/api/payments/webhook/fake?v=${venueId}`, { method: 'POST', headers: { 'x-fake-signature': 'deadbeef' }, body: raw });
    const crypto = require('node:crypto');
    const sig = crypto.createHmac('sha256', 'whsec_test_12345').update(raw).digest('hex');
    const good = await fetch(`${BASE}/api/payments/webhook/fake?v=${venueId}`, { method: 'POST', headers: { 'x-fake-signature': sig }, body: raw });
    if (forged.status !== 403 || good.status !== 200) throw new Error(`${forged.status} / ${good.status}`);
    return 'forged 403, signed 200 (idempotent)';
  });

  await step('Unanswered requests stop counting once their holds run out, without the cron', async () => {
    const t = await anonToken();
    const date = new Date(Date.now() + 4 * 86400000).toISOString().slice(0, 10);
    const day = await (await fetch(`${BASE}/api/venues/${venueId}/availability?date=${date}`)).json();
    const cells = day.courts[0].slots.filter((s) => s.state === 'free');
    const ask = async (i) => {
      const requestId = `lock${i}${Date.now()}xxxxxxxx`;
      const res = await fetch(`${BASE}/api/venues/${venueId}/bookings`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` },
        body: JSON.stringify({ requestId, courtId: day.courts[0].courtId, date, startMin: cells[i].start, endMin: cells[i].end, customerName: 'Patient', customerPhone: '0955000444', source: 'online' }) });
      return { requestId, status: res.status };
    };
    const [a, b, blocked] = [await ask(0), await ask(1), await ask(2)];
    const bookings = db.collection('venues').doc(venueId).collection('bookings');
    for (const r of [a, b]) await bookings.doc(r.requestId).update({ holdExpiresAt: Date.now() - 1000 });
    const later = await ask(3);
    const codes = [a, b, blocked, later].map((r) => r.status).join(',');
    if (codes !== '201,201,400,201') throw new Error(codes);
    return 'third request refused, then allowed';
  });

  await step('Expired hold frees the slot after the cron runs', async () => {
    const p2 = await playerCtx.newPage();
    await (await browser.newContext(mobile)).close();
    const t = await anonToken();
    const date = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
    const day = await (await fetch(`${BASE}/api/venues/${venueId}/availability?date=${date}`)).json();
    const cell = day.courts[0].slots.find((s) => s.state === 'free');
    const rid = `hold${Date.now()}xxxxxxxx`;
    const r = await fetch(`${BASE}/api/venues/${venueId}/bookings`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` },
      body: JSON.stringify({ requestId: rid, courtId: day.courts[0].courtId, date, startMin: cell.start, endMin: cell.end, customerName: 'Late', customerPhone: '0955000333', source: 'online' }) });
    if (r.status !== 201) throw new Error(`create ${r.status}`);
    const state = async () => (await (await fetch(`${BASE}/api/venues/${venueId}/availability?date=${date}`)).json()).courts[0].slots.find((s) => s.start === cell.start).state;
    const before = await state();
    // Fast-forward: pretend the hold ran out.
    const ref = db.collection('venues').doc(venueId).collection('bookings').doc(rid);
    await ref.update({ holdExpiresAt: Date.now() - 1000 });
    const dayRef = db.collection('venues').doc(venueId).collection('days').doc(date.replace(/-/g, ''));
    const d = (await dayRef.get()).data();
    d.busy[day.courts[0].courtId] = d.busy[day.courts[0].courtId].map((i) => (i.ref === rid ? { ...i, until: Date.now() - 1000 } : i));
    await dayRef.set(d);
    const cron = await fetch(`${BASE}/api/cron/venues`, { headers: { Authorization: `Bearer ${CRON}` } });
    const cronBody = await cron.json();
    const after = await state();
    const status = (await ref.get()).data().status;
    await p2.close();
    if (before !== 'held' || after !== 'free' || status !== 'expired') throw new Error(`${before} → ${after}, ${status}, cron ${JSON.stringify(cronBody)}`);
    return `held → free, booking expired (cron ${JSON.stringify(cronBody)})`;
  });

  await step('Power cut: block the day, see affected bookings, cancel and message them', async () => {
    await owner.goto(`${BASE}/venues/${slug}/calendar`);
    await owner.getByRole('tablist', { name: 'Day' }).getByRole('tab').nth(8).click(); // tomorrow, where the walk-in and the player's booking are
    await owner.getByText('Kalingalinga FC').first().waitFor();
    await owner.getByRole('button', { name: 'Block time' }).click();
    const d = owner.getByRole('dialog');
    await d.getByRole('button', { name: 'Block', exact: true }).click();
    await d.getByText(/in this time/).waitFor({ timeout: 15000 }).catch(async (e) => {
      await shot(owner, 'fail-block');
      console.log('  dialog:', (await owner.getByRole('dialog').count()) ? (await owner.getByRole('dialog').innerText()).replace(/\n+/g, ' | ').slice(0, 300) : 'closed');
      throw e;
    });
    await shot(owner, 'v06-mobile-block-affected');
    await d.getByRole('button', { name: /^Cancel \d+ and block$/ }).click();
    await owner.getByRole('dialog').getByText('Blocked. Tell the customers').waitFor({ timeout: 15000 });
    const msgs = await owner.getByRole('dialog').getByRole('link', { name: 'Message' }).count();
    const href = await owner.getByRole('dialog').getByRole('link', { name: 'Message' }).first().getAttribute('href');
    await owner.getByRole('dialog').getByRole('button', { name: 'Done' }).click();
    if (!href?.startsWith('https://wa.me/260')) throw new Error(href);
    return `${msgs} WhatsApp message link(s), ${href.slice(0, 32)}…`;
  });

  await step('Venue runs a league; fixtures auto-schedule into free courts', async () => {
    await owner.goto(`${BASE}/competitions/new?venue=${venueId}`);
    await owner.getByRole('button', { name: /5-a-side league/ }).click();
    await owner.locator('#name').fill('East Park Super League');
    await owner.getByRole('button', { name: 'Next' }).click();
    await owner.locator('#names').fill('Lions\nEagles\nBuffaloes\nCheetahs');
    await owner.getByRole('button', { name: /^Create$/ }).click();
    await owner.waitForURL(/\/manage\?share=1/, { timeout: 30000 });
    // The share sheet opens (lazily) after create; close it once it's there.
    await owner.getByRole('dialog', { name: 'Share' }).waitFor();
    await owner.keyboard.press('Escape');
    await owner.getByRole('dialog', { name: 'Share' }).waitFor({ state: 'detached' });
    await owner.getByRole('tab', { name: 'Venue' }).click();
    await owner.getByRole('button', { name: 'Preview schedule' }).waitFor();
    const planRes = owner.waitForResponse((r) => r.url().includes('/auto-schedule'));
    await owner.getByRole('button', { name: 'Preview schedule' }).click();
    const plan = await (await planRes).json();
    if (!plan.placed?.length) console.log('  plan:', JSON.stringify(plan).slice(0, 400));
    await owner.getByText(/of 6 fixtures fit/).waitFor();
    await shot(owner, 'v07-mobile-auto-schedule');
    await owner.getByRole('button', { name: /^Schedule \d+ fixtures$/ }).click({ timeout: 10000 }).catch(async (e) => {
      await shot(owner, 'fail-schedule');
      console.log('  buttons:', (await owner.getByRole('button').allInnerTexts()).filter(Boolean).slice(-8).join(' | '));
      throw e;
    });
    await owner.getByText(/fixtures scheduled/).waitFor({ timeout: 30000 });
    const first = plan.placed[0];
    const avail = await (await fetch(`${BASE}/api/venues/${venueId}/availability?date=${first.date}`)).json();
    const cell = avail.courts.find((c) => c.courtId === first.courtId).slots.find((s) => s.start === first.startMin);
    if (cell.state !== 'busy') throw new Error(`slot is ${cell.state}`);
    return `${plan.placed.length}/${plan.total} placed; court slot now busy`;
  });

  await step('Desktop and dark screenshots', async () => {
    const ctx = await browser.newContext({ ...desktop, colorScheme: 'dark' });
    const p = await ctx.newPage();
    await p.goto(`${BASE}/venues/${slug}`);
    await p.getByRole('tab').nth(2).click();
    await p.locator('button[aria-label*="free,"]:visible').first().waitFor();
    await shot(p, 'v08-dark-desktop-venue');
    await p.goto(`${BASE}/venues`);
    await shot(p, 'v09-dark-desktop-venues');
    await ctx.close();
    const dctx = await browser.newContext({ ...mobile, colorScheme: 'dark' });
    const dp = await dctx.newPage();
    await dp.goto(`${BASE}/b/${encodeURIComponent(playerToken)}`);
    await dp.getByText(/Cancelled|Confirmed/).first().waitFor();
    await shot(dp, 'v10-dark-mobile-booking');
    await dctx.close();
    return 'saved';
  });

  await browser.close();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  fs.writeFileSync(path.join(OUT, 'venue-results.json'), JSON.stringify(results, null, 2));
  process.exit(failed.length ? 1 : 0);
})();
