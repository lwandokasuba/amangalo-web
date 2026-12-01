/* Captures pitch screenshots from a seeded demo venue.
 * Needs: Firebase emulators + `next start` with PAYMENTS_FAKE=1 (see README).
 * Run:   NODE_PATH=$(npm root -g) node marketing/venue-pitch/capture.cjs
 * Demo data is fictional ("Arena 5"); no real venue or customer is shown. */
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const BASE = process.env.E2E_BASE ?? 'http://127.0.0.1:3000';
const AUTH = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1';
const OUT = path.join(__dirname, 'screenshots');
fs.mkdirSync(OUT, { recursive: true });

const phone = { viewport: { width: 360, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'light' };
const HIDE_TABBAR = 'nav[aria-label="Main"].fixed{display:none!important} main{padding-bottom:16px!important}';

const iso = (d) => d.toISOString().slice(0, 10);
const day = (n) => iso(new Date(Date.now() + n * 86400000 + 2 * 3600000)); // Lusaka date n days ahead
const H = (h, m = 0) => h * 60 + m;
const rid = (p) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`.slice(0, 36);

async function authCall(endpoint, body) {
  const r = await fetch(`${AUTH}/${endpoint}?key=demo-api-key`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json();
  if (!r.ok) throw new Error(`${endpoint}: ${JSON.stringify(j)}`);
  return j;
}

async function api(token, pathname, body, method = 'POST') {
  const r = await fetch(`${BASE}${pathname}`, {
    method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${method} ${pathname} ${r.status}: ${j.error}`);
  return j;
}

const anon = async () => (await authCall('accounts:signUp', { returnSecureToken: true })).idToken;

async function shot(page, name, height) {
  await page.addStyleTag({ content: HIDE_TABBAR });
  await page.mouse.move(0, 0);
  await page.waitForTimeout(1000);
  const full = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.screenshot({ path: path.join(OUT, name), type: 'jpeg', quality: 86, fullPage: true, clip: { x: 0, y: 0, width: 360, height: Math.min(height, full) } });
  console.log(`  saved ${name} (${Math.round(fs.statSync(path.join(OUT, name)).size / 1024)} KB)`);
}

(async () => {
  // Owner with an email account (so the venue can be listed publicly).
  const email = `arena5.${Date.now()}@example.com`;
  const password = 'arena5-demo';
  const signed = await authCall('accounts:signUp', { email, password, returnSecureToken: true });
  await authCall('accounts:update', { idToken: signed.idToken, displayName: 'Arena 5', returnSecureToken: true });
  const owner = (await authCall('accounts:signInWithPassword', { email, password, returnSecureToken: true })).idToken;
  await api(owner, '/api/me', {});

  // A weekday (Mon–Thu) from tomorrow on, so both day and evening-peak prices show.
  let off = 1;
  while (![1, 2, 3, 4].includes(new Date(`${day(off)}T12:00:00Z`).getUTCDay())) off += 1;
  const D1 = day(off);
  const D2 = day(off + 1);
  const hours = Array.from({ length: 7 }, () => ({ open: H(6), close: H(22) }));
  const venue = await api(owner, '/api/venues', {
    name: 'Arena 5 Futsal & Basketball', area: 'Kabulonga', city: 'Lusaka', sports: ['futsal', 'basketball'],
    courtCount: 3, courtSport: 'futsal', rate: 300, hours, phone: '0966 555 012',
  });
  const vid = venue.id;
  await api(owner, `/api/venues/${vid}`, {
    address: 'Off Kabulonga Road',
    description: 'Two floodlit futsal courts and an outdoor basketball court. Bibs and balls available.',
    whatsapp: '0966 555 012',
    courts: [
      { id: 'c1', name: 'Futsal 1', sport: 'futsal', surface: 'Artificial turf', lit: true, baseRate: 300, active: true },
      { id: 'c2', name: 'Futsal 2', sport: 'futsal', surface: 'Artificial turf', lit: true, baseRate: 300, active: true },
      { id: 'c3', name: 'Basketball', sport: 'basketball', surface: 'Hard court', lit: true, baseRate: 250, active: true },
    ],
    priceRules: [
      { name: 'Weekday evenings', courtIds: null, days: [0, 1, 2, 3, 4], fromMin: H(17), toMin: H(22), rate: 400 },
      { name: 'Weekend', courtIds: null, days: [5, 6], fromMin: H(6), toMin: H(22), rate: 350 },
    ],
    deposit: { kind: 'percent', value: 50 },
    payTo: 'MTN 0966 555 012 (Arena 5)',
    holdMinutes: 120,
  }, 'PATCH');
  await api(owner, `/api/venues/${vid}/payments/connect`, { provider: 'fake', apiKey: 'test_demo_key', webhookSecret: 'whsec_demo_key', accountId: '' });
  const photoFiles = (process.env.DEMO_PHOTOS ?? '').split(',').filter(Boolean);

  /** pay: null (unpaid), 'full', or a part amount; method/ref recorded like staff would. */
  const walkIn = async (courtId, date, s, e, name, phoneNo, pay) => {
    const b = await api(owner, `/api/venues/${vid}/bookings`, {
      requestId: rid('w'), courtId, date, startMin: s, endMin: e, customerName: name, customerPhone: phoneNo, source: 'phone',
    });
    if (pay) await api(owner, `/api/venues/${vid}/bookings/${b.id}/payments`, { amount: pay.amount === 'full' ? b.price : pay.amount, method: pay.method, ref: pay.ref });
    return b;
  };
  const request = async (courtId, date, s, e, name, phoneNo) => api(await anon(), `/api/venues/${vid}/bookings`, {
    requestId: rid('r'), courtId, date, startMin: s, endMin: e, customerName: name, customerPhone: phoneNo, source: 'online',
  });

  // Day 1: a realistic busy day.
  await walkIn('c1', D1, H(7), H(8), 'Kabulonga Morning Runners', '0977 120 334', { amount: 'full', method: 'cash', ref: '' });
  await walkIn('c1', D1, H(12), H(13), 'ZESCO Staff 5-a-side', '0955 811 207', { amount: 'full', method: 'mtn', ref: 'MP2611.4821' });
  await walkIn('c1', D1, H(17), H(19), 'Kabulonga United', '0966 403 118', { amount: 'full', method: 'airtel', ref: 'PP2611.0093' });
  await walkIn('c2', D1, H(16), H(17), 'Twin Palm Juniors', '0977 640 552', null);
  await walkIn('c2', D1, H(19), H(20), 'Chelstone Ballers', '0966 220 981', { amount: 'full', method: 'cash', ref: '' });
  await walkIn('c3', D1, H(18), H(20), 'Woodlands Hoops', '0955 300 447', { amount: 400, method: 'mtn', ref: 'MP2611.7712' });
  await request('c2', D1, H(18), H(19), 'Mwila & friends', '0966 123 456');
  await request('c3', D1, H(20), H(21), 'Roma Ballers', '0977 553 210');
  // A player whose request the venue accepts → deposit screen.
  const player = await anon();
  const req = await api(player, `/api/venues/${vid}/bookings`, {
    requestId: rid('p'), courtId: 'c1', date: D1, startMin: H(20), endMin: H(21), customerName: 'Chanda & the boys', customerPhone: '0966 778 201', source: 'online',
  });
  await api(owner, `/api/venues/${vid}/bookings/${req.id}/accept`, {});

  // Day 2: evening bookings that a power cut will hit.
  await walkIn('c1', D2, H(18), H(19), 'Kabulonga United', '0966 403 118', { amount: 200, method: 'cash', ref: '' });
  await walkIn('c2', D2, H(19), H(20), 'Ibex Hill FC', '0977 902 144', null);
  await walkIn('c3', D2, H(18), H(19), 'Woodlands Hoops', '0955 300 447', null);

  // A league at the venue, ready to schedule.
  const comp = await api(owner, '/api/competitions', {
    name: 'Arena 5 Corporate League', format: 'round_robin', templateId: 'five-a-side', visibility: 'unlisted',
    participants: ['Airtel Strikers', 'Stanbic FC', 'ZESCO United Staff', 'Zambeef Rovers'],
  });
  await api(owner, `/api/competitions/${comp.id}/start`, {});
  await api(owner, `/api/competitions/${comp.id}/venue`, { venueId: vid });

  // A company's regular booking: Tue & Thu lunchtime for six months, first month paid in one go.
  const series = await api(owner, `/api/venues/${vid}/series`, {
    courtId: 'c2', weekdays: [1, 3], startMin: H(12), endMin: H(13), from: day(1), until: null,
    customerName: 'Zanaco staff', customerPhone: '0977 410 200', note: 'Invoiced monthly', weeks: 26,
  });
  await api(owner, `/api/venues/${vid}/series/${series.seriesId}`, { action: 'pay', amount: 2400, method: 'bank', ref: 'INV-2611' });

  // Two teams with confirmed bookings; one offers the other a swap by booking ref.
  const D3 = day(off + 3);
  const teamA = await api(await anon(), `/api/venues/${vid}/bookings`, {
    requestId: rid('s'), courtId: 'c1', date: D3, startMin: H(18), endMin: H(19), customerName: 'Kabulonga United', customerPhone: '0966 403 118', source: 'online',
  });
  const teamB = await api(await anon(), `/api/venues/${vid}/bookings`, {
    requestId: rid('s'), courtId: 'c2', date: D3, startMin: H(20), endMin: H(21), customerName: 'Chelstone Ballers', customerPhone: '0966 220 981', source: 'online',
  });
  for (const b of [teamA, teamB]) {
    await api(owner, `/api/venues/${vid}/bookings/${b.id}/accept`, {});
    await api(owner, `/api/venues/${vid}/bookings/${b.id}/payments`, { amount: b.depositDue, method: 'mtn', ref: 'MP2611.5530' });
  }
  const teamBView = await api(null, `/api/bookings/${encodeURIComponent(teamB.token)}`, undefined, 'GET');
  await api(null, `/api/bookings/${encodeURIComponent(teamA.token)}/swap-offer`, { code: teamBView.booking.code });

  const browser = await chromium.launch();

  // Owner signs in once in the browser (and uploads demo photos, if given).
  const octx = await browser.newContext(phone);
  const op = await octx.newPage();
  await op.goto(`${BASE}/login?next=/venues/${venue.slug}/manage`);
  await op.locator('#email').fill(email);
  await op.locator('#password').fill(password);
  await op.getByRole('button', { name: 'Sign in', exact: true }).click();
  await op.waitForURL(/\/manage/, { timeout: 30000 });
  if (photoFiles.length) {
    await op.locator('#photo-input').setInputFiles(photoFiles);
    await op.waitForFunction((n) => document.querySelectorAll('img[src*="/photos/"]').length === n, photoFiles.length, { timeout: 90000 });
  }

  // 0. Venue page hero (photo blends into the page).
  {
    const ctx = await browser.newContext(phone);
    const p = await ctx.newPage();
    await p.goto(`${BASE}/venues/${venue.slug}`);
    await p.waitForLoadState('networkidle');
    await shot(p, '0-venue-page.jpg', 820);
    // 1. The slot picker with a selection (players' view).
    await p.getByRole('tab').nth(off).click();
    await p.locator('button[aria-label*="Futsal 2, 17:00, free"]').click();
    await p.mouse.move(0, 0);
    await p.evaluate(() => {
      const h = [...document.querySelectorAll('h2')].find((x) => x.textContent.includes('free slot'));
      window.scrollTo(0, h.getBoundingClientRect().top + window.scrollY - 60);
    });
    await p.addStyleTag({ content: HIDE_TABBAR });
    await p.waitForTimeout(400);
    await p.screenshot({ path: path.join(OUT, '1-free-slots.jpg'), type: 'jpeg', quality: 86 });
    console.log('  saved 1-free-slots.jpg');
    await ctx.close();
  }
  await op.goto(`${BASE}/venues/${venue.slug}/desk`);

  // 2. Desk: requests queue, day stats, timeline.
  await op.getByRole('tab').nth(7 + off).click(); // desk strip starts a week back
  await op.getByText('Kabulonga United').first().waitFor();
  await op.mouse.move(0, 0);
  await op.evaluate(() => window.scrollTo(0, 0));
  await shot(op, '2-desk.jpg', 1240);

  // 3. Player's booking page: pay the deposit by mobile money.
  {
    const ctx = await browser.newContext(phone);
    const p = await ctx.newPage();
    await p.addInitScript(() => localStorage.setItem('ama.contact', JSON.stringify({ name: 'Chanda', phone: '0966 778 201' })));
    await p.goto(`${BASE}/b/${encodeURIComponent(req.token)}`);
    await p.getByText('Pay deposit to confirm').waitFor();
    await shot(p, '3-deposit.jpg', 1000);
    await ctx.close();
  }

  // 4. Power cut: block the evening and message affected customers.
  await op.goto(`${BASE}/venues/${venue.slug}/desk`);
  await op.getByRole('tab').nth(8 + off).click();
  await op.locator('button[data-row]', { hasText: 'Kabulonga United' }).first().waitFor();
  await op.getByRole('button', { name: 'Block time' }).click();
  const sheet = op.getByRole('dialog');
  await sheet.locator('#bl-from').selectOption(String(H(17)));
  await sheet.locator('#bl-to').selectOption(String(H(22)));
  await sheet.locator('#bl-note').fill('ZESCO load-shedding');
  await sheet.getByRole('button', { name: 'Block', exact: true }).click();
  await sheet.getByRole('button', { name: /^Cancel \d+ and block$/ }).click();
  await op.getByRole('dialog').getByText('Blocked. Tell the customers').waitFor();
  await op.addStyleTag({ content: HIDE_TABBAR });
  await op.waitForTimeout(400);
  await op.getByRole('dialog').screenshot({ path: path.join(OUT, '4-power-cut.jpg'), type: 'jpeg', quality: 86 });
  console.log('  saved 4-power-cut.jpg');
  await op.getByRole('dialog').getByRole('button', { name: 'Done' }).click();

  // 5. League auto-scheduled into free courts.
  await op.goto(`${BASE}/competitions/${comp.slug}/manage`);
  await op.getByRole('tab', { name: 'Venue' }).click();
  await op.locator('#vs-wf').fill('09:00');
  await op.locator('#vs-wt').fill('13:00');
  await op.getByRole('button', { name: 'Preview schedule' }).click();
  await op.getByText(/of 6 fixtures fit/).waitFor();
  await op.getByText(/of 6 fixtures fit/).scrollIntoViewIfNeeded();
  await op.addStyleTag({ content: HIDE_TABBAR });
  const box = await op.getByText(/of 6 fixtures fit/).boundingBox();
  const y = Math.max(0, (await op.evaluate(() => window.scrollY)) + box.y - 120);
  await op.screenshot({ path: path.join(OUT, '5-league-schedule.jpg'), type: 'jpeg', quality: 86, fullPage: true, clip: { x: 0, y, width: 360, height: 600 } });
  console.log('  saved 5-league-schedule.jpg');

  // 6. Regular bookings: a company's six-month block, paid monthly.
  await op.goto(`${BASE}/venues/${venue.slug}/desk`);
  await op.getByRole('button', { name: 'Regulars' }).click();
  await op.getByRole('dialog').getByText('Zanaco staff').click();
  await op.getByRole('dialog').getByRole('button', { name: 'Record payment' }).waitFor();
  await op.addStyleTag({ content: HIDE_TABBAR });
  await op.waitForTimeout(500);
  await op.screenshot({ path: path.join(OUT, '6-regulars.jpg'), type: 'jpeg', quality: 86, clip: { x: 0, y: 0, width: 360, height: 780 } });
  console.log('  saved 6-regulars.jpg');

  // 7. A team accepts another team's swap offer from its booking link.
  {
    const ctx = await browser.newContext(phone);
    const p = await ctx.newPage();
    await p.goto(`${BASE}/b/${encodeURIComponent(teamB.token)}`);
    await p.getByText('Kabulonga United wants to swap slots').waitFor();
    await shot(p, '7-swap.jpg', 900);
    await ctx.close();
  }

  await browser.close();
  fs.writeFileSync(path.join(OUT, 'demo.json'), JSON.stringify({ venue: venue.slug, competition: comp.slug, D1, D2 }, null, 2));
  console.log('done');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
