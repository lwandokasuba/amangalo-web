/* End-to-end check against `next start` + Firebase emulators.
 * Usage: npm run build && npm start (with .env.local pointing at emulators), then `npm run e2e`.
 * Uses the globally installed Playwright (NODE_PATH=$(npm root -g)). */
const { chromium, devices } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const BASE = process.env.E2E_BASE ?? 'http://127.0.0.1:3000';
const OUT = path.join(__dirname, 'screenshots');
fs.mkdirSync(OUT, { recursive: true });

const results = [];
async function step(name, fn) {
  const t = Date.now();
  try {
    const note = await fn();
    results.push({ name, ok: true, ms: Date.now() - t, note });
    console.log(`✓ ${name}${note ? ` (${note})` : ''}`);
  } catch (err) {
    results.push({ name, ok: false, ms: Date.now() - t, note: String(err.message ?? err).split('\n')[0] });
    console.log(`✗ ${name}: ${String(err.message ?? err).split('\n').slice(0, 3).join(' | ')}`);
  }
}

const mobile = { viewport: { width: 360, height: 740 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: devices['Pixel 5'].userAgent };
const desktop = { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 };

async function shot(page, name) {
  await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
}

async function createCompetition(page, { template, name, names, openJoin = false }) {
  await page.goto(`${BASE}/competitions/new`);
  await page.getByRole('button', { name: new RegExp(template) }).first().click();
  await page.locator('#name').fill(name);
  await page.getByRole('button', { name: 'Next' }).click();
  if (names) await page.locator('#names').fill(names);
  if (openJoin) await page.locator('#open-join').click();
  await page.getByRole('button', { name: openJoin ? 'Create and share link' : /^Create$/ }).click();
  await page.waitForURL(/\/manage\?share=1/, { timeout: 30000 });
  return page.url().match(/competitions\/([^/]+)\/manage/)[1];
}

/** Opens a match row by its status label and enters a score as the organizer. */
async function enterResult(page, slug, rowFilter, { home = 2, away = 0, saveLabel = /Save result|Save correction/ } = {}) {
  await page.goto(`${BASE}/competitions/${slug}?tab=matches`);
  const row = page.locator('a[data-row]').filter(rowFilter).first();
  await row.click();
  const dialog = page.getByRole('dialog');
  await dialog.waitFor();
  const inc = dialog.getByRole('button', { name: /^Increase .* score$/ });
  try {
    await inc.first().waitFor({ timeout: 10000 });
  } catch (err) {
    await shot(page, `fail-${slug}-${Date.now()}`);
    console.log('  dialog text:', (await dialog.innerText()).replace(/\n+/g, ' | ').slice(0, 300));
    throw err;
  }
  for (let i = 0; i < home; i += 1) await inc.nth(0).click();
  for (let i = 0; i < away; i += 1) await inc.nth(1).click();
  await dialog.getByRole('button', { name: saveLabel }).click();
  await dialog.waitFor({ state: 'detached', timeout: 15000 });
}

const scheduled = (page) => ({ has: page.locator('.sr-only', { hasText: /^Scheduled$/ }) });

(async () => {
  const browser = await chromium.launch();
  const organizer = await browser.newContext(mobile);
  const org = await organizer.newPage();
  org.on('pageerror', (e) => console.log('  [organizer pageerror]', e.message));
  let league; let knockout; let board; let de;

  await step('Organizer creates a league anonymously in under 60 s', async () => {
    const t = Date.now();
    league = await createCompetition(org, {
      template: '5-a-side league',
      name: 'Kabulonga Sunday 5-a-side',
      names: '1. Chipolopolo FC\n2. Nkana Rangers\n3. Red Arrows\n4. Power Dynamos',
    });
    const ms = Date.now() - t;
    await org.getByRole('dialog', { name: 'Share' }).waitFor();
    await shot(org, '01-mobile-share-sheet');
    if (ms > 60000) throw new Error(`took ${ms}ms`);
    return `${(ms / 1000).toFixed(1)}s, share sheet open`;
  });

  await step('Share sheet offers WhatsApp, copy and join code', async () => {
    const dialog = org.getByRole('dialog', { name: 'Share' });
    const wa = await dialog.getByRole('link', { name: /WhatsApp/ }).getAttribute('href');
    if (!wa.startsWith('https://wa.me/?text=')) throw new Error(wa);
    await dialog.getByRole('button', { name: 'Show QR code' }).click();
    await dialog.getByRole('img', { name: /QR code/ }).waitFor();
    return 'wa.me link + QR';
  });

  await step('Organizer enters a result and the table updates', async () => {
    await enterResult(org, league, scheduled(org), { home: 3, away: 1 });
    await org.goto(`${BASE}/competitions/${league}`);
    const first = org.locator('tbody tr').first();
    const pts = await first.locator('td').nth(3).innerText();
    if (pts.trim() !== '3') throw new Error(`leader has ${pts} pts`);
    await shot(org, '02-mobile-league-table');
    return 'leader on 3 pts';
  });

  await step('Spectator follows without an account and sees live scores', async () => {
    const spectator = await browser.newContext(mobile);
    const sp = await spectator.newPage();
    await sp.goto(`${BASE}/competitions/${league}`);
    await sp.getByRole('button', { name: 'Follow', exact: true }).first().click(); // a first visit also shows a Follow banner
    await sp.getByRole('button', { name: 'Following' }).waitFor();

    // Organizer starts live scoring on the next scheduled match.
    await org.goto(`${BASE}/competitions/${league}?tab=matches`);
    await org.locator('a[data-row]').filter(scheduled(org)).first().click();
    const dialog = org.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Start live scoring' }).click();
    await dialog.getByText(/Every tap updates/).waitFor();

    await sp.goto(`${BASE}/competitions/${league}?tab=matches`);
    await sp.locator('[aria-live="polite"]', { hasText: '0–0' }).first().waitFor({ timeout: 10000 });
    await dialog.getByRole('button', { name: /^Increase .* score$/ }).first().click();
    await sp.locator('[aria-live="polite"]', { hasText: '1–0' }).first().waitFor({ timeout: 10000 });
    await shot(sp, '03-mobile-spectator-live');
    await dialog.getByRole('button', { name: 'Save result' }).click();
    await dialog.waitFor({ state: 'detached', timeout: 15000 });

    await sp.goto(`${BASE}/following`);
    await sp.getByRole('heading', { name: 'Following' }).waitFor();
    await sp.getByRole('link', { name: /Kabulonga Sunday/ }).first().waitFor();
    await spectator.close();
    return 'live 0–0 → 1–0 seen by spectator; Home lists Following';
  });

  await step('Knockout with byes plays to a champion', async () => {
    knockout = await createCompetition(org, { template: 'Pool knockout', name: 'Friday Pool Night', names: 'Mwila\nChanda\nBupe\nNatasha\nMulenga' });
    for (let i = 0; i < 6; i += 1) {
      await org.goto(`${BASE}/competitions/${knockout}?tab=matches`);
      if (!(await org.locator('a[data-row]').filter(scheduled(org)).count())) break;
      await enterResult(org, knockout, scheduled(org), { home: 3, away: 1 });
    }
    await org.goto(`${BASE}/competitions/${knockout}`);
    await shot(org, '04-mobile-bracket');
    await org.getByRole('button', { name: 'Declare champion' }).click();
    await org.getByText('Champion', { exact: true }).waitFor({ timeout: 15000 });
    const champ = await org.locator('p.text-lg.font-semibold').first().innerText();
    return `champion ${champ}`;
  });

  await step('Leaderboard ranks entries', async () => {
    board = await createCompetition(org, { template: 'Inter-house sports day', name: 'Munali Sports Day', names: 'Red House\nBlue House\nGreen House' });
    await org.goto(`${BASE}/competitions/${board}`);
    for (const [who, value] of [['Blue House', '12'], ['Red House', '7'], ['Blue House', '5']]) {
      await org.getByRole('button', { name: /Add points/ }).click();
      const d = org.getByRole('dialog');
      await d.locator('#score-who').selectOption({ label: who });
      await d.locator('#score-value').fill(value);
      await d.getByRole('button', { name: 'Add', exact: true }).click();
      await d.getByText('Score added.').waitFor();
      await org.keyboard.press('Escape');
    }
    await org.reload();
    const top = await org.locator('ol li').first().innerText();
    if (!top.includes('Blue House') || !top.includes('17')) throw new Error(top);
    await shot(org, '05-mobile-leaderboard');
    return 'Blue House 17 (total)';
  });

  await step('Players join by code, report, confirm and dispute (double elimination)', async () => {
    de = await createCompetition(org, { template: 'eFootball', name: 'Lusaka FC Masters', openJoin: true });
    const code = (await org.locator('.font-mono').first().innerText()).trim();
    const players = [];
    for (const name of ['Mwila', 'Chanda']) {
      const ctx = await browser.newContext(mobile);
      const p = await ctx.newPage();
      await p.goto(`${BASE}/j/${code}`);
      await p.locator('#join-name').fill(name);
      await p.getByRole('button', { name: 'Join' }).click();
      await p.waitForURL(new RegExp(`/competitions/${de}`));
      players.push({ ctx, p, name });
    }
    await org.goto(`${BASE}/competitions/${de}/manage`);
    await org.getByRole('button', { name: 'Start' }).click();
    await org.getByRole('heading', { name: 'Manage' }).waitFor();
    await org.waitForTimeout(1500);

    const [a, b] = players;
    await a.p.goto(`${BASE}/competitions/${de}`);
    await a.p.getByText('Your next match').click();
    let d = a.p.getByRole('dialog');
    await d.getByRole('button', { name: /^Increase .* score$/ }).first().click();
    await d.getByRole('button', { name: 'Report result' }).click();
    await d.getByText(/Waiting for your opponent to confirm/).first().waitFor();
    await a.p.keyboard.press('Escape');

    await b.p.goto(`${BASE}/competitions/${de}`);
    await b.p.getByText(/Needs confirmation/).click();
    d = b.p.getByRole('dialog');
    await d.getByRole('button', { name: /^Confirm \d+–\d+$/ }).click();
    console.log('  confirm clicked');
    await d.waitFor({ state: 'detached', timeout: 15000 }).catch(async (e) => { await shot(b.p, 'fail-confirm'); console.log('  dialog:', (await d.innerText()).replace(/\n+/g, ' | ')); throw e; });

    // Grand final: one player reports, the other disputes, the organizer settles it.
    await b.p.goto(`${BASE}/competitions/${de}`);
    await b.p.getByText('Your next match').click();
    d = b.p.getByRole('dialog');
    await d.getByRole('button', { name: /^Increase .* score$/ }).nth(1).click();
    await d.getByRole('button', { name: 'Report result' }).click();
    await d.getByText(/Waiting for your opponent/).first().waitFor();

    await a.p.goto(`${BASE}/competitions/${de}`);
    await a.p.getByText(/Needs confirmation/).click();
    d = a.p.getByRole('dialog');
    await d.getByRole('button', { name: 'Dispute' }).click();
    await d.locator('#dispute-note').fill('It was 2–2, I won on penalties');
    await d.getByRole('button', { name: 'Send dispute' }).click();
    await d.getByText(/organizer will settle it/).first().waitFor();
    await shot(a.p, '06-mobile-dispute');

    await org.goto(`${BASE}/competitions/${de}/manage`);
    await org.getByRole('tab', { name: /Needs attention/ }).waitFor();
    await shot(org, '07-mobile-manage-attention');
    await org.locator('a[data-row]').filter({ has: org.locator('.sr-only', { hasText: /^Disputed$/ }) }).first().click();
    d = org.getByRole('dialog');
    await d.getByRole('button', { name: /^Increase .* score$/ }).first().click();
    await d.getByRole('button', { name: /^Increase .* score$/ }).first().click();
    await d.getByRole('button', { name: /^Increase .* score$/ }).nth(1).click();
    // Level after the correction → the sheet asks who went through (penalties).
    if (await d.getByText('Level. Who went through?').count()) await d.locator('fieldset button').first().click();
    await d.getByRole('button', { name: /Save result|Save correction/ }).click();
    console.log('  settle clicked');
    await d.waitFor({ state: 'detached', timeout: 15000 }).catch(async (e) => { await shot(org, 'fail-settle'); console.log('  dialog:', (await d.innerText()).replace(/\n+/g, ' | ')); throw e; });
    await org.goto(`${BASE}/competitions/${de}?tab=matches`);
    const disputed = await org.locator('.sr-only', { hasText: /^Disputed$/ }).count();
    if (disputed) throw new Error('dispute not settled');
    for (const p of players) await p.ctx.close();
    return `code ${code}, confirmed + dispute settled`;
  });

  await step('Double-elimination bracket views render', async () => {
    const dt = await browser.newContext(desktop);
    const p = await dt.newPage();
    await p.goto(`${BASE}/competitions/${knockout}`);
    await shot(p, '08-desktop-bracket');
    await p.goto(`${BASE}/competitions/${de}?b=finals`);
    await p.getByText(/Grand final/).first().waitFor();
    await p.goto(`${BASE}/competitions/${league}?full=1`);
    await shot(p, '09-desktop-league-full-table');
    await p.goto(`${BASE}/`);
    await shot(p, '10-desktop-home');
    await p.waitForTimeout(1500); // command menu loads lazily after hydration
    await p.keyboard.press('Control+k');
    await p.getByPlaceholder(/Search competitions/).waitFor();
    await shot(p, '11-desktop-command-menu');
    await dt.close();
    return 'winners/finals, full table, ⌘K';
  });

  await step('Guest organizer saves their work with an email (account linking)', async () => {
    await org.goto(`${BASE}/register?next=/dashboard`);
    await org.getByRole('heading', { name: 'Save your competition' }).waitFor();
    await org.locator('#name').fill('Chanda Organizer');
    await org.locator('#email').fill(`organizer${Date.now()}@example.com`);
    await org.locator('#password').fill('kabulonga123');
    await org.getByRole('button', { name: 'Save', exact: true }).click();
    await org.waitForURL((u) => u.pathname === '/dashboard');
    await org.goto(`${BASE}/organise`);
    await org.getByText('Kabulonga Sunday 5-a-side').waitFor({ timeout: 15000 });
    await shot(org, '12-mobile-dashboard');
    const banner = await org.getByText('You’re a guest on this phone').count();
    if (banner) throw new Error('still a guest');
    return 'same uid kept; competitions listed under Organising';
  });

  await step('Lite mode and light theme', async () => {
    await org.goto(`${BASE}/profile`);
    await org.locator('#lite').click();
    const lite = await org.evaluate(() => document.documentElement.dataset.lite);
    if (lite !== '1') throw new Error('lite not applied');
    await org.getByRole('radio', { name: 'light' }).click();
    await org.goto(`${BASE}/competitions/${league}`);
    const theme = await org.evaluate(() => document.documentElement.dataset.theme);
    if (theme !== 'light') throw new Error(`theme ${theme}`);
    await shot(org, '13-mobile-light-lite');
    return 'data-lite=1, data-theme=light persisted across navigation';
  });

  await step('Offline: a visited competition still opens', async () => {
    const ctx = await browser.newContext(mobile);
    const p = await ctx.newPage();
    await p.goto(`${BASE}/competitions/${league}`);
    await p.evaluate(() => navigator.serviceWorker.ready);
    await p.reload();
    await p.waitForTimeout(500);
    await ctx.setOffline(true);
    await p.goto(`${BASE}/competitions/${league}`);
    await p.getByRole('heading', { name: 'Kabulonga Sunday 5-a-side' }).waitFor({ timeout: 10000 });
    await p.getByText(/^Offline/).waitFor();
    await shot(p, '14-mobile-offline');
    await p.goto(`${BASE}/competitions?never-visited=1`).catch(() => undefined);
    const offlinePage = await p.getByRole('heading', { name: 'You’re offline' }).count();
    await ctx.close();
    return `cached page served; unvisited page → ${offlinePage ? '/offline' : 'browser error'}`;
  });

  await step('Dark theme (default) renders key screens', async () => {
    const ctx = await browser.newContext({ ...mobile, colorScheme: 'dark' });
    const p = await ctx.newPage();
    await p.goto(`${BASE}/competitions/${league}`);
    const theme = await p.evaluate(() => document.documentElement.dataset.theme);
    if (theme !== 'dark') throw new Error(theme);
    await shot(p, '16-dark-mobile-table');
    await p.goto(`${BASE}/competitions/${knockout}`);
    await shot(p, '17-dark-mobile-bracket');
    await p.goto(`${BASE}/competitions/new`);
    await shot(p, '18-dark-mobile-create');
    const dctx = await browser.newContext({ ...desktop, colorScheme: 'dark' });
    const d = await dctx.newPage();
    await d.goto(`${BASE}/competitions/${de}`);
    await shot(d, '19-dark-desktop-double-elim');
    await d.goto(`${BASE}/competitions/${league}`);
    await shot(d, '20-dark-desktop-league');
    await ctx.close(); await dctx.close();
    return 'data-theme=dark';
  });

  await step('Link previews: Open Graph image renders', async () => {
    // The route group adds a suffix to the image's path, so follow the page's own tag as a link preview does.
    const html = await (await org.request.get(`${BASE}/competitions/${league}`)).text();
    const { pathname, search } = new URL(html.match(/og:image" content="([^"]+)"/)[1].replace(/&amp;/g, '&'));
    const res = await org.request.get(`${BASE}${pathname}${search}`);
    const body = await res.body();
    if (res.status() !== 200 || res.headers()['content-type'] !== 'image/png') throw new Error(`${res.status()} ${res.headers()['content-type']}`);
    fs.writeFileSync(path.join(OUT, '15-og-image.png'), body);
    return `${Math.round(body.length / 1024)} KB png`;
  });

  await browser.close();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 2));
  process.exit(failed.length ? 1 : 0);
})();
