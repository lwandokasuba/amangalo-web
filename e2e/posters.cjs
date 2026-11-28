/* Matchday and full-time posters end to end: every style and size renders, versioned URLs are
 * immutable, link previews carry the poster, the poster sheet previews, switches style, uses a
 * custom photo and downloads a JPEG, organisers get the "share full-time graphic" prompt, team
 * colours change the poster, and Lite mode loads nothing until asked.
 * Needs `next start` + the Firebase emulators. Run: NODE_PATH=$(npm root -g) node e2e/posters.cjs */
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
    results.push(true);
    console.log(`✓ ${name}${note ? ` (${note})` : ''}`);
  } catch (err) {
    results.push(false);
    console.log(`✗ ${name}: ${String(err.message ?? err).split('\n').slice(0, 3).join(' | ')}`);
  }
}
const assert = (c, m) => { if (!c) throw new Error(m); };
async function auth(ep, body) {
  return (await fetch(`${AUTH}/${ep}?key=x`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();
}
async function api(token, p, body, method = 'POST') {
  const r = await fetch(`${BASE}${p}`, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${p}: ${r.status} ${j.error}`);
  return j;
}
/** Width and height from a PNG's IHDR chunk. */
const pngSize = (buf) => ({ w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) });
async function getPng(url) {
  const r = await fetch(`${BASE}${url}`);
  const buf = Buffer.from(await r.arrayBuffer());
  return { status: r.status, type: r.headers.get('content-type'), cache: r.headers.get('cache-control'), buf };
}

(async () => {
  const email = `poster${Date.now()}@example.com`;
  const password = 'posters123';
  const s = await auth('accounts:signUp', { email, password, returnSecureToken: true });
  await auth('accounts:update', { idToken: s.idToken, displayName: 'League Admin', returnSecureToken: true });
  const owner = (await auth('accounts:signInWithPassword', { email, password, returnSecureToken: true })).idToken;
  await api(owner, '/api/me', {});
  const comp = await api(owner, '/api/competitions', { name: 'Poster Test League', format: 'round_robin', participants: ['Kabwe Warriors', 'Zesco Stars', 'Nkana Red Devils', 'Power Dynamos'] });
  await api(owner, `/api/competitions/${comp.id}/start`, {});
  const matches = (await db.collection('competitions').doc(comp.id).collection('matches').get()).docs.map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => a.round - b.round || a.position - b.position);
  const [m1, m2] = matches.filter((m) => m.round === 1);
  const later = matches.find((m) => m.round === 2);
  for (const [i, m] of [m1, m2, later].entries()) {
    await api(owner, `/api/competitions/${comp.id}/matches/${m.id}/schedule`, { scheduledAt: Date.now() + (i + 1) * 86400000, venue: 'Woodlands Stadium' });
  }
  await api(owner, `/api/competitions/${comp.id}/matches/${m1.id}/result`, { homeScore: 3, awayScore: 1 });
  const slug = comp.slug;
  const mUrl = (id, q) => `/competitions/${slug}/matches/${id}/poster?${q}`;

  await step('Every style renders matchday and full-time posters at story, post and preview sizes', async () => {
    const sizes = { story: [810, 1440], feed: [810, 1013], og: [1200, 630] };
    let biggest = 0;
    for (const style of ['split', 'floodlight', 'terrace']) {
      for (const [kind, id] of [['fulltime', m1.id], ['matchday', m2.id]]) {
        for (const [size, [w, h]] of Object.entries(sizes)) {
          const r = await getPng(mUrl(id, `style=${style}&size=${size}`));
          assert(r.status === 200 && r.type === 'image/png', `${style} ${kind} ${size}: ${r.status}`);
          const d = pngSize(r.buf);
          assert(d.w === w && d.h === h, `${style} ${size} is ${d.w}x${d.h}`);
          assert(r.buf.length < 400_000, `${style} ${kind} ${size} is ${r.buf.length} bytes`);
          biggest = Math.max(biggest, r.buf.length);
          if (size !== 'og' || style === 'split') fs.writeFileSync(path.join(OUT, `poster-${style}-${kind}-${size}.png`), r.buf);
        }
      }
    }
    const hd = pngSize((await getPng(mUrl(m1.id, 'size=story&hd=1'))).buf);
    assert(hd.w === 1080 && hd.h === 1920, 'hd size');
    return `18 renders, largest ${Math.round(biggest / 1024)} KB`;
  });

  await step('Round-up, table and photo-mode posters render', async () => {
    for (const k of ['fixtures', 'results', 'table']) {
      const r = await getPng(`/competitions/${slug}/poster/${k}?style=floodlight&size=story`);
      assert(r.status === 200, `${k}: ${r.status}`);
      fs.writeFileSync(path.join(OUT, `poster-${k}.png`), r.buf);
    }
    const photo = await getPng(mUrl(m1.id, 'style=split&size=story&photo=1'));
    assert(photo.status === 200 && photo.buf[25] === 6, 'photo mode should be RGBA (transparent background)');
    const champion = await fetch(`${BASE}/competitions/${slug}/poster/champion`);
    assert(champion.status === 404, 'no champion yet');
  });

  let ogUrl;
  await step('Match pages carry the poster as their link preview; versioned URLs are immutable', async () => {
    const html = await (await fetch(`${BASE}/competitions/${slug}/matches/${m1.id}`)).text();
    ogUrl = html.match(/<meta property="og:image" content="([^"]+)"/)?.[1]?.replace(/&amp;/g, '&');
    assert(ogUrl && ogUrl.includes('size=og') && /v=\w+/.test(ogUrl), `og:image ${ogUrl}`);
    const r = await fetch(ogUrl.replace(/^https?:\/\/[^/]+/, BASE));
    assert(r.status === 200 && r.headers.get('cache-control').includes('immutable'), `cache ${r.headers.get('cache-control')}`);
    const unversioned = await getPng(mUrl(m1.id, 'size=og'));
    assert(!unversioned.cache.includes('immutable'), 'unversioned must not be immutable');
    assert(html.includes('twitter:card" content="summary_large_image'), 'twitter card');
  });

  await step('Bad requests are refused', async () => {
    assert((await fetch(`${BASE}${mUrl(m1.id, 'style=bogus')}`)).status === 400, 'style');
    assert((await fetch(`${BASE}${mUrl(m1.id, 'size=huge')}`)).status === 400, 'size');
    assert((await fetch(`${BASE}/competitions/${slug}/poster/table?size=og`)).status === 400, 'og list');
    assert((await fetch(`${BASE}/competitions/${slug}/poster/nope`)).status === 404, 'kind');
    const ko = await api(owner, '/api/competitions', { name: 'Bye Cup', format: 'single_elim', participants: ['A', 'B', 'C'] });
    await api(owner, `/api/competitions/${ko.id}/start`, {});
    const bye = (await db.collection('competitions').doc(ko.id).collection('matches').where('status', '==', 'bye').get()).docs[0];
    assert(bye, 'no bye match');
    assert((await fetch(`${BASE}/competitions/${ko.slug}/matches/${bye.id}/poster`)).status === 404, 'bye should 404');
  });

  await step('A team colour changes the poster and its version', async () => {
    const pid = m1.homeId;
    const ogNow = async () => (await (await fetch(`${BASE}/competitions/${slug}/matches/${m1.id}`)).text()).match(/<meta property="og:image" content="([^"]+)"/)?.[1];
    await api(owner, `/api/competitions/${comp.id}/participants/${pid}`, { kit: 'violet' }, 'PATCH');
    const violet = await ogNow();
    await api(owner, `/api/competitions/${comp.id}/participants/${pid}`, { kit: 'amber' }, 'PATCH');
    const amber = await ogNow();
    assert(violet && amber && violet !== amber, 'version did not change with the colour');
    await api(owner, `/api/competitions/${comp.id}/participants/${pid}`, { kit: 'violet' }, 'PATCH');
    const p = (await db.collection('competitions').doc(comp.id).collection('participants').doc(pid).get()).data();
    assert(p.kit === 'violet', 'kit not saved');
    const bad = await fetch(`${BASE}/api/competitions/${comp.id}/participants/${pid}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${owner}` }, body: JSON.stringify({ kit: 'gold-sparkle' }) });
    assert(bad.status === 400, 'unknown kit accepted');
  });

  const browser = await chromium.launch();
  const phone = { viewport: { width: 400, height: 860 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, acceptDownloads: true };

  await step('Poster sheet: preview, style switch, your own photo, JPEG download', async () => {
    const ctx = await browser.newContext(phone);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => console.log('  [pageerror]', e.message));
    await p.goto(`${BASE}/competitions/${slug}/matches/${m1.id}`);
    await p.getByRole('button', { name: 'Full-time poster' }).click();
    const img = p.locator('img[data-poster-preview]');
    await img.waitFor({ timeout: 30000 });
    assert((await img.getAttribute('data-poster-preview')).includes('style=split'), 'default style');
    await p.screenshot({ path: path.join(OUT, 'poster-sheet.png') });
    await p.getByRole('radio', { name: 'Floodlight' }).click();
    await p.waitForFunction(() => document.querySelector('img[data-poster-preview]')?.getAttribute('data-poster-preview')?.includes('style=floodlight'), null, { timeout: 30000 });
    await p.locator('[data-testid="poster-photo"]').setInputFiles(path.join(__dirname, '..', 'docs/design/venue-photos/desk-compact.jpg'));
    await p.waitForFunction(() => document.querySelector('img[data-poster-preview]')?.getAttribute('data-poster-preview')?.includes('photo=1'), null, { timeout: 30000 });
    await p.getByText('Your photo stays on this phone').waitFor();
    await p.screenshot({ path: path.join(OUT, 'poster-sheet-photo.png') });
    const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Download' }).click()]);
    const file = await dl.path();
    const head = fs.readFileSync(file).subarray(0, 3);
    assert(dl.suggestedFilename().endsWith('-floodlight.jpg') && head[0] === 0xff && head[1] === 0xd8, `download ${dl.suggestedFilename()}`);
    const kb = Math.round(fs.statSync(file).size / 1024);
    // Share falls back to a download where the browser can't share files.
    const [dl2] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Share image' }).click()]);
    assert(dl2.suggestedFilename().endsWith('.jpg'), 'share fallback');
    await p.getByText('Saved to your downloads').waitFor();
    await ctx.close();
    return `${kb} KB JPEG with photo`;
  });

  await step('Organiser saves a result and is offered the full-time graphic', async () => {
    const ctx = await browser.newContext(phone);
    const p = await ctx.newPage();
    await p.goto(`${BASE}/login?next=/competitions/${slug}/matches/${m2.id}`);
    await p.locator('#email').fill(email);
    await p.locator('#password').fill(password);
    await p.getByRole('button', { name: 'Sign in', exact: true }).click();
    await p.waitForURL(new RegExp(`matches/${m2.id}`));
    await p.getByRole('button', { name: 'Matchday poster' }).waitFor();
    await p.getByRole('button', { name: /^Increase/ }).first().click();
    await p.getByRole('button', { name: 'Save result' }).click();
    await p.getByText('Share the full-time graphic?').waitFor({ timeout: 20000 });
    await p.getByRole('button', { name: 'Share full-time graphic' }).click();
    await p.locator('img[data-poster-preview]').waitFor({ timeout: 30000 });
    await p.screenshot({ path: path.join(OUT, 'poster-after-result.png') });
    await ctx.close();
  });

  await step('Share sheet lists competition posters', async () => {
    const ctx = await browser.newContext(phone);
    const p = await ctx.newPage();
    await p.goto(`${BASE}/competitions/${slug}/share`);
    await p.getByRole('button', { name: 'Share', exact: true }).click();
    await p.getByRole('button', { name: 'Latest results' }).click();
    await p.locator('img[data-poster-preview]').waitFor({ timeout: 30000 });
    assert((await p.locator('img[data-poster-preview]').getAttribute('data-poster-preview')).includes('/poster/results'), 'results poster');
    await ctx.close();
  });

  await step('Lite mode loads no poster until asked', async () => {
    const ctx = await browser.newContext(phone);
    await ctx.addInitScript(() => localStorage.setItem('ama.lite', 'true'));
    const p = await ctx.newPage();
    const posterRequests = [];
    p.on('request', (r) => { if (r.url().includes('/poster?')) posterRequests.push(r.url()); });
    await p.goto(`${BASE}/competitions/${slug}/matches/${m1.id}`);
    await p.getByRole('button', { name: 'Full-time poster' }).click();
    await p.getByText('Show preview').waitFor();
    await p.waitForTimeout(800);
    assert(posterRequests.length === 0, `${posterRequests.length} poster requests in Lite mode`);
    await p.getByText('Show preview').click();
    await p.locator('img[data-poster-preview]').waitFor({ timeout: 30000 });
    assert(posterRequests.length >= 1, 'no request after tapping');
    await ctx.close();
  });
  await browser.close();

  const failed = results.filter((r) => !r).length;
  console.log(`\n${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
