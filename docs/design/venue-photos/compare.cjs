/* Renders the four venue-hero variants (and the new slot picker) with real
 * photos for side-by-side comparison. Needs emulators + `next start`.
 * Run: NODE_PATH=$(npm root -g) node docs/design/venue-photos/compare.cjs <photo1.jpg> <photo2.jpg> ...
 * Demo photos used for the committed images: Unsplash (free licence). */
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const BASE = process.env.E2E_BASE ?? 'http://127.0.0.1:3000';
const AUTH = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1';
const OUT = process.env.COMPARE_OUT ? path.resolve(process.env.COMPARE_OUT) : __dirname;
fs.mkdirSync(OUT, { recursive: true });
const photos = process.argv.slice(2);
if (!photos.length) throw new Error('Pass photo paths');

const H = (h, m = 0) => h * 60 + m;
const day = (n) => new Date(Date.now() + n * 86400000 + 2 * 3600000).toISOString().slice(0, 10);
const rid = (p) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`.slice(0, 36);
async function auth(ep, body) {
  const r = await fetch(`${AUTH}/${ep}?key=x`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return r.json();
}
async function api(token, p, body, method = 'POST') {
  const r = await fetch(`${BASE}${p}`, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${p}: ${j.error}`);
  return j;
}

(async () => {
  const email = `cmp${Date.now()}@example.com`;
  const password = 'compare123';
  const s = await auth('accounts:signUp', { email, password, returnSecureToken: true });
  await auth('accounts:update', { idToken: s.idToken, displayName: 'Arena 5', returnSecureToken: true });
  const owner = (await auth('accounts:signInWithPassword', { email, password, returnSecureToken: true })).idToken;
  await api(owner, '/api/me', {});
  const v = await api(owner, '/api/venues', {
    name: 'Arena 5 Futsal & Basketball', area: 'Kabulonga', city: 'Lusaka', sports: ['futsal', 'basketball'], courtCount: 3, courtSport: 'futsal', rate: 300,
    hours: Array.from({ length: 7 }, () => ({ open: H(6), close: H(22) })), phone: '0966 555 012',
  });
  await api(owner, `/api/venues/${v.id}`, {
    address: 'Off Kabulonga Road', whatsapp: '0966 555 012',
    description: 'Two floodlit futsal courts and an outdoor basketball court. Bibs and balls available.',
    courts: [
      { id: 'c1', name: 'Futsal 1', sport: 'futsal', surface: 'Turf', lit: true, baseRate: 300, active: true },
      { id: 'c2', name: 'Futsal 2', sport: 'futsal', surface: 'Turf', lit: true, baseRate: 300, active: true },
      { id: 'c3', name: 'Basketball', sport: 'basketball', surface: 'Hard', lit: true, baseRate: 250, active: true },
    ],
    priceRules: [{ name: 'Weekday evenings', courtIds: null, days: [0, 1, 2, 3, 4], fromMin: H(17), toMin: H(22), rate: 400 }],
    deposit: { kind: 'percent', value: 50 },
  }, 'PATCH');
  let off = 1;
  while (![1, 2, 3, 4].includes(new Date(`${day(off)}T12:00:00Z`).getUTCDay())) off += 1;
  const D = day(off);
  for (const [c, s1, e1, n] of [['c1', 7, 8, 'Morning Runners'], ['c1', 17, 19, 'Kabulonga United'], ['c2', 18, 19, 'Chelstone Ballers'], ['c3', 18, 20, 'Woodlands Hoops'], ['c2', 12, 13, 'ZESCO Staff']]) {
    await api(owner, `/api/venues/${v.id}/bookings`, { requestId: rid('b'), courtId: c, date: D, startMin: H(s1), endMin: H(e1), customerName: n, customerPhone: '0966000000', source: 'phone' });
  }
  const anon = (await auth('accounts:signUp', { returnSecureToken: true })).idToken;
  await api(anon, `/api/venues/${v.id}/bookings`, { requestId: rid('r'), courtId: 'c1', date: D, startMin: H(20), endMin: H(21), customerName: 'Mwila', customerPhone: '0966123456', source: 'online' });

  const browser = await chromium.launch();
  // Upload photos through the real Manage UI (exercises client-side resizing).
  const octx = await browser.newContext({ viewport: { width: 400, height: 900 } });
  const op = await octx.newPage();
  await op.goto(`${BASE}/login?next=/venues/${v.slug}/manage`);
  await op.locator('#email').fill(email);
  await op.locator('#password').fill(password);
  await op.getByRole('button', { name: 'Sign in', exact: true }).click();
  await op.waitForURL(/manage/);
  await op.locator('#photo-input').setInputFiles(photos);
  await op.waitForFunction((n) => document.querySelectorAll('img[src*="/photos/"]').length === n, photos.length, { timeout: 90000 });
  console.log('uploaded', photos.length);

  const shots = [];
  const take = async (name, opts, url, prep) => {
    const ctx = await browser.newContext(opts);
    const p = await ctx.newPage();
    await p.goto(url);
    await p.waitForLoadState('networkidle');
    if (prep) await prep(p);
    await p.addStyleTag({ content: 'nav[aria-label="Main"].fixed{display:none!important}' });
    await p.waitForTimeout(500);
    const file = path.join(OUT, `${name}.jpg`);
    await p.screenshot({ path: file, type: 'jpeg', quality: 84 });
    shots.push(name);
    console.log('  ', name);
    await ctx.close();
  };
  const phone = { viewport: { width: 360, height: 760 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
  const desk = { viewport: { width: 1280, height: 820 }, deviceScaleFactor: 1 };
  for (const variant of ['A', 'B', 'C', 'D', 'C1', 'C2', 'C3', 'C4', 'auto']) {
    for (const scheme of ['light', 'dark']) {
      await take(`hero-${variant}-${scheme}`, { ...phone, colorScheme: scheme }, `${BASE}/venues/${v.slug}${variant === 'auto' ? '' : `?hero=${variant}`}`);
    }
    await take(`hero-${variant}-desktop`, { ...desk, colorScheme: variant === 'auto' ? 'light' : 'dark' }, `${BASE}/venues/${v.slug}${variant === 'auto' ? '' : `?hero=${variant}`}`);
  }
  await take('hero-lite', { ...phone, colorScheme: 'light' }, `${BASE}/venues/${v.slug}`, async (p) => {
    await p.evaluate(() => { document.documentElement.dataset.lite = '1'; });
  });
  // New slot picker with a selection.
  const picker = async (p) => {
    await p.getByRole('tab').nth(off).click();
    await p.waitForTimeout(800);
    await p.locator('button[aria-label*="Futsal 2, 17:00, free"]').click();
    await p.mouse.move(0, 0);
    await p.locator('button[aria-label*="Futsal 2, 18:00"]').scrollIntoViewIfNeeded().catch(() => undefined);
    await p.evaluate(() => {
      const h = [...document.querySelectorAll('h2')].find((x) => x.textContent.includes('free slot'));
      window.scrollTo(0, h.getBoundingClientRect().top + window.scrollY - 60);
    });
  };
  await take('picker-light', { ...phone, colorScheme: 'light' }, `${BASE}/venues/${v.slug}`, picker);
  await take('picker-dark', { ...phone, colorScheme: 'dark' }, `${BASE}/venues/${v.slug}`, picker);
  await take('picker-desktop', { ...desk, colorScheme: 'light', viewport: { width: 1280, height: 1000 } }, `${BASE}/venues/${v.slug}`, picker);
  await take('desk-compact', { ...phone, colorScheme: 'light' }, `${BASE}/venues/${v.slug}/desk`, async (p) => {
    await p.goto(`${BASE}/login?next=/venues/${v.slug}/desk`);
    await p.locator('#email').fill(email);
    await p.locator('#password').fill(password);
    await p.getByRole('button', { name: 'Sign in', exact: true }).click();
    await p.waitForURL(/desk/);
    await p.getByRole('tab').nth(7 + off).click();
    await p.getByText('Kabulonga United').first().waitFor();
    await p.mouse.move(0, 0);
    await p.evaluate(() => window.scrollTo(0, document.querySelector('[aria-label="Futsal 1"]')?.getBoundingClientRect().top + window.scrollY - 140));
  });
  await take('venues-list', { ...phone, colorScheme: 'light' }, `${BASE}/venues`);

  // Comparison sheet.
  const html = `<!doctype html><html><body style="margin:0;background:#e9e9ec;font:600 14px Inter,system-ui,sans-serif">
  <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:16px;padding:16px">
  ${['A', 'B', 'C', 'D'].map((x) => `<div><div style="padding:4px 0 8px">${{ A: 'A · Blurred backdrop + photo card', B: 'B · Ambient wash only', C: 'C · Dissolving cover', D: 'D · Gallery strip + backdrop' }[x]}</div>
  <img src="hero-${x}-light.jpg" style="width:100%;border-radius:12px;display:block;margin-bottom:12px"><img src="hero-${x}-dark.jpg" style="width:100%;border-radius:12px;display:block"></div>`).join('')}
  </div></body></html>`;
  const overlay = `<!doctype html><html><body style="margin:0;background:#e9e9ec;font:600 14px Inter,system-ui,sans-serif">
  <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:16px;padding:16px">
  ${['C', 'C1', 'C2', 'C3', 'C4'].map((x) => `<div><div style="padding:4px 0 8px">${{ C: 'C · Text below photo', C1: 'C1 · Centred on photo', C2: 'C2 · Lower-left on photo', C3: 'C3 · Frosted card', C4: 'C4 · Photo melts into blur' }[x]}</div>
  <img src="hero-${x}-light.jpg" style="width:100%;border-radius:12px;display:block;margin-bottom:12px"><img src="hero-${x}-dark.jpg" style="width:100%;border-radius:12px;display:block"></div>`).join('')}
  </div></body></html>`;
  const sp = await browser.newPage({ viewport: { width: 1500, height: 900 } });
  for (const [name, doc, width] of [['compare-heroes', html, 1500], ['compare-overlay', overlay, 1800]]) {
    fs.writeFileSync(path.join(OUT, 'sheet.html'), doc);
    await sp.setViewportSize({ width, height: 900 });
    await sp.goto(`file://${path.join(OUT, 'sheet.html')}`);
    await sp.waitForTimeout(800);
    await sp.screenshot({ path: path.join(OUT, `${name}.jpg`), type: 'jpeg', quality: 82, fullPage: true });
    fs.unlinkSync(path.join(OUT, 'sheet.html'));
  }
  await browser.close();
  console.log('done', v.slug);
})().catch((e) => { console.error(e); process.exit(1); });
