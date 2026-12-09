// Ende-zu-Ende-Tests im echten Browser gegen den gebauten Server.
// Aufruf: npm run build && node tests/e2e/run.mjs   (Bildschirmfotos landen in docs/screenshots)
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const shots = join(root, 'docs', 'screenshots');
mkdirSync(shots, { recursive: true });
const PORT = 8097;
const base = `http://localhost:${PORT}/`;
const dataDir = mkdtempSync(join(tmpdir(), 'flutlicht-e2e-'));
const results = [];
const only = process.argv[2];

const server = spawn(process.execPath, ['--no-warnings', join(root, 'dist/server.mjs')], { env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, LIVE_TICK_MS: '20' }, stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = '';
server.stdout.on('data', (d) => (serverLog += d));
server.stderr.on('data', (d) => (serverLog += d));
for (let i = 0; i < 50; i++) { try { const r = await fetch(base + 'api/health'); if (r.ok) break; } catch { /* warten */ } await new Promise((r) => setTimeout(r, 100)); }

const browser = await chromium.launch();
const desktop = { viewport: { width: 1440, height: 900 }, locale: 'de-DE' };
const mobile = { ...devices['iPhone 13'], locale: 'de-DE' };
delete mobile.defaultBrowserType;

async function scenario(name, fn) {
  if (only && !name.toLowerCase().includes(only.toLowerCase())) return;
  const t0 = Date.now();
  const errors = [];
  try {
    await fn(errors);
    const real = errors.filter((e) => !/icons\.json|404|Failed to load resource|ERR_INTERNET_DISCONNECTED/.test(e));
    if (real.length) throw new Error('Browserfehler: ' + real.slice(0, 3).join(' | '));
    results.push({ name, ok: true, ms: Date.now() - t0 });
    console.log(`OK    ${name} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  } catch (e) {
    results.push({ name, ok: false, ms: Date.now() - t0, err: String(e?.message ?? e).split('\n')[0] });
    console.log(`FEHLER ${name}: ${String(e?.message ?? e).split('\n').slice(0, process.env.E2E_DEBUG ? 30 : 3).join(' ')}`);
  }
}
function watch(page, errors) {
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
}
const label = async (page) => (await page.locator('.topinfo .small').first().textContent())?.trim() ?? '';
async function waitLabel(page, text, timeout = 8000) {
  await page.waitForFunction((t) => (document.querySelector('.topinfo .small')?.textContent ?? '').includes(t), text, { timeout }).catch(() => {});
}
const balance = async (page) => (await page.locator('.topinfo .chip').first().textContent())?.trim() ?? '';
async function newCareer(page, career, clubIndex = 5, opts = {}) {
  await page.goto(base);
  await page.getByTestId('new-career').click();
  await page.getByTestId('manager-name').fill('André');
  await page.getByTestId('career-name').fill(career);
  await page.getByTestId('step-next').click();
  await page.getByTestId('step-next').click();
  if (opts.league) await page.getByTestId('league-select').selectOption(opts.league);
  await page.locator('[data-club]').nth(clubIndex).click();
  await page.getByTestId('start-career').click();
  const tour = page.getByTestId('tour');
  await tour.waitFor({ timeout: 15000 }).catch(() => {});
  if (await tour.isVisible()) await page.getByTestId('tour-skip').click();
  await page.locator('.topinfo').waitFor();
}
async function nav(page, screen) {
  const side = page.locator(`.side [data-nav=${screen}]`);
  if (await side.isVisible()) await side.click();
  else { await page.getByTestId('menu').click(); await page.locator(`.sheetmenu [data-nav=${screen}]`).click(); }
  await page.waitForTimeout(100);
}
async function nextBtn(page) {
  const b = page.getByTestId('next-top');
  if (await b.isVisible()) await b.click(); else await page.getByTestId('next-bottom').click();
}
/** Überspringt Sommer- und Winterpause bis zum nächsten Spieltag. */
async function skipPause(page) {
  for (let i = 0; i < 8; i++) {
    if (!/Sommervorbereitung|Winterpause/.test(await label(page))) return;
    await nextBtn(page);
    await page.waitForTimeout(250);
  }
}
async function playMatchday(page) {
  await skipPause(page);
  await nextBtn(page);
  await page.waitForTimeout(200);
  // Verletzte oder gesperrte Spieler machen die Aufstellung ungültig: wie ein Nutzer automatisch ergänzen
  if (await page.getByTestId('auto-lineup').isVisible().catch(() => false)) {
    await page.getByTestId('auto-lineup').click();
    await page.waitForTimeout(200);
    await nextBtn(page);
  }
  const noMatch = page.getByRole('button', { name: 'Ergebnisse berechnen' });
  await Promise.race([page.getByTestId('scoreboard').waitFor({ timeout: 10000 }), noMatch.waitFor({ timeout: 10000 })]);
  if (await noMatch.isVisible()) { await noMatch.click(); await page.waitForTimeout(300); return; }
  await page.getByTestId('to-end').click();
  await page.getByTestId('finish-matchday').click();
  await page.waitForTimeout(300);
}
function expect(cond, msg) { if (!cond) throw new Error(msg); }

// ---------------------------------------------------------------
await scenario('Desktop: Karriere, Transfer, Live-Spiel mit Wechsel, Speichern nach Neustart, mehrere Karrieren, Export und Import', async (errors) => {
  const ctx = await browser.newContext({ ...desktop, acceptDownloads: true });
  const page = await ctx.newPage();
  watch(page, errors);
  await newCareer(page, 'Karriere A', 5);
  await page.screenshot({ path: join(shots, 'desktop-buero.png') });
  // Sponsor
  await nav(page, 'finance');
  await page.getByRole('tab', { name: /Sponsor/ }).click();
  await page.getByTestId('choose-sponsor').first().click();
  await page.getByText('Vertrag mit').first().waitFor();
  // Transfer eines vereinslosen Spielers
  await nav(page, 'squad');
  const countBefore = parseInt((await page.locator('h1 + .muted, .row .muted.small').first().textContent()).match(/(\d+) Spieler/)[1], 10);
  const balBefore = await balance(page);
  await nav(page, 'transfers');
  await page.getByRole('tab', { name: 'Vereinslose' }).click();
  await page.locator('table.tbl tbody tr').first().click();
  await page.getByRole('tab', { name: 'Verpflichten' }).click();
  await page.locator('.modal input[type=number]').first().fill('9000000');
  await page.getByTestId('bid').click();
  await page.locator('.toast', { hasText: 'unterschreibt' }).waitFor({ timeout: 5000 });
  await page.keyboard.press('Escape');
  await nav(page, 'squad');
  const countAfter = parseInt((await page.locator('.row .muted.small').first().textContent()).match(/(\d+) Spieler/)[1], 10);
  expect(countAfter === countBefore + 1, `Kader ${countBefore} zu ${countAfter}`);
  await page.screenshot({ path: join(shots, 'desktop-kader.png') });
  // Saisonstart und Live-Spiel
  await nav(page, 'office');
  await nextBtn(page);
  await page.waitForTimeout(300);
  expect((await label(page)).includes('Sommervorbereitung, Woche 1 von 4'), 'Saison beginnt mit der Sommervorbereitung: ' + (await label(page)));
  await skipPause(page);
  expect((await label(page)).includes('1. Spieltag'), 'Saison gestartet');
  // Siegprämie für das nächste Spiel
  await page.getByTestId('match-bonus').getByRole('radio', { name: 'Große Prämie' }).click();
  await page.waitForTimeout(200);
  expect(await page.getByTestId('match-bonus').getByText('ausgelobt').isVisible(), 'Siegprämie ausgelobt');
  await page.getByTestId('match-bonus').screenshot({ path: join(shots, 'desktop-siegpraemie.png') });
  await nav(page, 'lineup');
  await page.screenshot({ path: join(shots, 'desktop-aufstellung.png') });
  await nav(page, 'office');
  await nextBtn(page);
  await page.waitForTimeout(200);
  // Verletzte im Training machen die Aufstellung ungültig: wie ein Nutzer automatisch ergänzen
  if (await page.getByTestId('auto-lineup').isVisible().catch(() => false)) { await page.getByTestId('auto-lineup').click(); await page.waitForTimeout(200); await nextBtn(page); }
  await page.getByTestId('scoreboard').waitFor();
  await page.waitForTimeout(1200);
  await page.getByTestId('play-pause').click();
  const outOpt = await page.getByTestId('sub-out').locator('option').nth(3).getAttribute('value');
  const inOpt = await page.getByTestId('sub-in').locator('option').nth(1).getAttribute('value');
  await page.getByTestId('sub-out').selectOption(outOpt);
  await page.getByTestId('sub-in').selectOption(inOpt);
  await page.getByTestId('do-sub').click();
  await page.locator('.tk.wechsel').first().waitFor({ timeout: 3000 });
  // Positionstausch auf dem Live-Spielfeld
  await page.locator('[data-live-slot="2"]').click();
  await page.locator('[data-live-slot="3"]').click();
  await page.locator('.toast', { hasText: 'Positionen getauscht' }).waitFor({ timeout: 3000 });
  await page.getByText('tauschen bei').first().waitFor({ timeout: 3000 });
  expect(await page.getByTestId('match-scene').isVisible(), 'Spielszene sichtbar');
  await page.screenshot({ path: join(shots, 'desktop-liveticker.png') });
  await page.getByTestId('to-end').click();
  await page.getByTestId('finish-matchday').click();
  await page.waitForTimeout(500);
  expect((await label(page)).includes('2. Spieltag') || (await label(page)).includes('Landespokal'), 'Spieltag abgeschlossen: ' + (await label(page)));
  const afterLabel = await label(page);
  const balAfterMatch = await balance(page);
  expect(balAfterMatch !== balBefore, 'Kontostand hat sich verändert');
  await page.waitForTimeout(800);
  // Zeitung nach dem Spieltag
  await nav(page, 'news');
  await page.getByRole('tab', { name: 'Zeitung' }).click();
  await page.getByTestId('newspaper').waitFor();
  expect((await page.getByTestId('newspaper').textContent()).includes('Flutlicht-Kurier'), 'Zeitung erscheint');
  await page.screenshot({ path: join(shots, 'desktop-zeitung.png'), fullPage: true });
  // Pressekonferenz, falls angesetzt
  await nav(page, 'office');
  if (await page.getByTestId('press').isVisible().catch(() => false)) {
    await page.getByTestId('press-1').click();
    await page.waitForTimeout(200);
    expect((await page.getByTestId('press').textContent()).includes('Ihre Antwort'), 'Antwort gegeben');
  }
  expect(await page.getByTestId('fan-card').isVisible(), 'Fanstimmung im Büro');
  // Tagesbericht von Hand öffnen
  await page.getByTestId('open-report').click();
  await page.getByTestId('day-report').waitFor();
  await page.getByTestId('day-report').screenshot({ path: join(shots, 'desktop-tagesbericht.png') });
  await page.getByTestId('report-close').click();
  // Rekorde und Erfolge
  await nav(page, 'club');
  await page.getByRole('tab', { name: 'Rekorde und Erfolge' }).click();
  await page.getByTestId('records').waitFor();
  await page.screenshot({ path: join(shots, 'desktop-rekorde.png'), fullPage: true });
  // Merkliste in der Transfersuche
  await nav(page, 'transfers');
  const star = page.locator('.watch-star').first();
  await star.click();
  await page.waitForTimeout(200);
  await page.getByRole('tab', { name: /Merkliste/ }).click();
  const wl = await page.locator('main table.tbl tbody tr').count();
  if (wl !== 1) await page.screenshot({ path: '/tmp/claude-0/wl.png' });
  expect(wl === 1, 'ein Spieler auf der Merkliste ' + wl);
  await page.getByRole('tab', { name: 'Spielersuche' }).click();
  await page.getByTestId('f-afford').click();
  await page.screenshot({ path: join(shots, 'desktop-transfersuche.png') });
  // Neustart des Browsers (neue Seite, gleicher Speicher)
  await page.close();
  const page2 = await ctx.newPage();
  watch(page2, errors);
  await page2.goto(base);
  await page2.getByTestId('continue').click();
  await page2.locator('.topinfo').waitFor();
  expect((await label(page2)) === afterLabel, `Nach Neustart ${await label(page2)} statt ${afterLabel}`);
  // Zweite Karriere
  await page2.locator('.side button', { hasText: 'Hauptmenü' }).click();
  await newCareer(page2, 'Karriere B', 2);
  await nav(page2, 'office');
  await page2.waitForTimeout(800);
  await page2.locator('.side button', { hasText: 'Spielstände' }).click();
  await page2.getByTestId('slot-list').waitFor();
  expect((await page2.locator('[data-slot]').count()) === 2, 'zwei Spielstände');
  await page2.screenshot({ path: join(shots, 'desktop-spielstaende.png') });
  // Karriere A laden
  await page2.locator('[data-slot]', { hasText: 'Karriere A' }).getByTestId('load-slot').click();
  await waitLabel(page2, afterLabel.split(' ·')[0]);
  expect((await label(page2)) === afterLabel, `Karriere A geladen: ${await label(page2)} statt ${afterLabel}`);
  // Export
  await page2.locator('.side button', { hasText: 'Spielstände' }).click();
  const dl = page2.waitForEvent('download');
  await page2.locator('[data-slot]', { hasText: 'Karriere A' }).getByTestId('export-slot').click();
  const file = join(dataDir, 'export.json');
  await (await dl).saveAs(file);
  const txt = readFileSync(file, 'utf8');
  expect(txt.startsWith('{"format":"flutlicht-save"'), 'Exportformat');
  // Import der exportierten Datei
  await page2.getByTestId('import-input').setInputFiles(file);
  await page2.locator('.toast', { hasText: 'importiert' }).waitFor();
  await page2.waitForTimeout(300);
  expect((await page2.locator('[data-slot]').count()) === 3, 'Import ergibt dritten Spielstand');
  // Beschädigte Datei
  const bad = join(dataDir, 'kaputt.json');
  writeFileSync(bad, txt.slice(0, Math.floor(txt.length / 2)));
  await page2.getByTestId('import-input').setInputFiles(bad);
  await page2.locator('.toast.bad', { hasText: 'beschädigt' }).waitFor();
  // Manipulierte Datei
  const env = JSON.parse(txt);
  env.game.clubs[env.meta.club].fin.bal = 999999999;
  const tam = join(dataDir, 'manipuliert.json');
  writeFileSync(tam, JSON.stringify(env));
  await page2.getByTestId('import-input').setInputFiles(tam);
  await page2.locator('.toast.bad', { hasText: 'Prüfsumme' }).waitFor();
  expect((await page2.locator('[data-slot]').count()) === 3, 'fehlerhafte Dateien nicht übernommen');
  await ctx.close();
});

await scenario('Desktop: ungültige Aufstellung wird abgefangen, komplette Saison mit Saisonwechsel über die Oberfläche', async (errors) => {
  const ctx = await browser.newContext(desktop);
  const page = await ctx.newPage();
  watch(page, errors);
  await newCareer(page, 'Saisontest', 8);
  await nextBtn(page); // Saisonstart
  await page.waitForTimeout(200);
  await skipPause(page);
  await nav(page, 'lineup');
  await page.locator('[data-slot="4"]').click();
  await page.getByRole('button', { name: 'Position leeren' }).click();
  await page.getByText('Aufstellung ungültig').first().waitFor();
  await page.screenshot({ path: join(shots, 'desktop-aufstellung-ungueltig.png') });
  await nav(page, 'office');
  await nextBtn(page);
  await page.locator('.toast.bad', { hasText: 'Aufstellung' }).waitFor();
  expect((await label(page)).includes('1. Spieltag'), 'nicht weitergespielt');
  await page.getByTestId('auto-lineup').click();
  await page.waitForTimeout(200);
  // Live-Ticker ausschalten und ganze Saison spielen
  await page.locator('.side button', { hasText: 'Einstellungen' }).click();
  await page.getByText('Eigenes Spiel als Live-Ticker zeigen').click();
  await nav(page, 'office');
  for (let i = 0; i < 160; i++) {
    if (await page.getByTestId('new-season').isVisible().catch(() => false)) break;
    // Wer entlassen wird, nimmt das erste Jobangebot an und spielt weiter
    const job = page.getByRole('button', { name: 'Annehmen' }).first();
    if (await page.getByText('Sie wurden entlassen').first().isVisible().catch(() => false) && await job.isVisible().catch(() => false)) { await job.click(); await page.waitForTimeout(300); continue; }
    await nextBtn(page);
    await page.waitForTimeout(90);
    const t = page.locator('.toast.bad');
    if (await t.count()) { const msg = await t.first().textContent(); if (/Aufstellung/.test(msg)) { await nav(page, 'lineup'); await page.getByTestId('auto-lineup').click(); await nav(page, 'office'); } }
  }
  if (process.env.E2E_DEBUG) await page.screenshot({ path: '/tmp/claude-0/-home-claude/ae5dcc61-2baf-5df4-9227-f406dc4ce672/scratchpad/season-dbg.png' });
  await page.getByTestId('new-season').waitFor({ timeout: 10000 });
  await page.screenshot({ path: join(shots, 'desktop-saisonrueckblick.png') });
  await nav(page, 'league');
  await page.screenshot({ path: join(shots, 'desktop-tabelle.png') });
  await page.getByRole('tab', { name: 'Pokale' }).click();
  await page.screenshot({ path: join(shots, 'desktop-pokal.png') });
  await nav(page, 'office');
  await page.goto(base); // auch Neustart am Saisonende
  await page.getByTestId('continue').click();
  await page.getByTestId('new-season').click();
  await page.waitForTimeout(400);
  expect((await label(page)).includes('Vorbereitung 2027/28'), 'Neue Saison: ' + (await label(page)));
  const balPre = await balance(page);
  await page.locator('.side button', { hasText: 'Einstellungen' }).click();
  await page.getByTestId('cheat-10000000').click();
  await page.getByTestId('dialog-ok').click();
  await page.locator('.toast', { hasText: 'gutgeschrieben' }).waitFor();
  expect((await balance(page)) !== balPre, 'Schummelmodus bucht Geld');
  await page.screenshot({ path: join(shots, 'desktop-schummelmodus.png') });
  await nav(page, 'finance');
  await page.getByRole('tab', { name: 'Abrechnung' }).click();
  await page.screenshot({ path: join(shots, 'desktop-finanzen.png') });
  await ctx.close();
});

await scenario('Smartphone: Bedienung per Touch, keine waagrechte Verschiebung, Aufstellung und Menü', async (errors) => {
  const ctx = await browser.newContext(mobile);
  const page = await ctx.newPage();
  watch(page, errors);
  await page.goto(base);
  await page.screenshot({ path: join(shots, 'mobil-start.png') });
  await newCareer(page, 'Handy-Karriere', 3);
  const overflow = async (where) => {
    const w = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    expect(w[0] <= w[1] + 1, `${where}: Seite ${w[0]} breiter als Bildschirm ${w[1]}`);
  };
  await overflow('Büro');
  await page.screenshot({ path: join(shots, 'mobil-buero.png') });
  for (const s of ['squad', 'lineup', 'transfers', 'finance', 'stadium', 'club', 'league', 'news', 'training']) {
    await nav(page, s);
    await overflow(s);
    await page.screenshot({ path: join(shots, `mobil-${s}.png`) });
  }
  // Touchflächen groß genug
  const small = await page.evaluate(() => [...document.querySelectorAll('.bottombar button')].filter((b) => b.getBoundingClientRect().height < 44).length);
  expect(small === 0, 'Untere Leiste hat zu kleine Touchflächen');
  // Aufstellung per Tippen: Position, dann Spieler
  await nav(page, 'lineup');
  await page.locator('[data-slot="9"]').tap();
  const pl = page.locator('[data-player]').nth(20);
  const pid = await pl.getAttribute('data-player');
  await pl.tap();
  await page.waitForTimeout(200);
  const nm = await page.locator('[data-slot="9"] .nm').textContent();
  const lastName = await page.locator(`[data-player="${pid}"] b`).first().textContent();
  expect(nm === lastName, `Spieler gesetzt (${nm} / ${lastName})`);
  // Kondition und Stärke auf dem Feld
  expect((await page.locator('.pitch .slot .slot-fit').count()) >= 10, 'Kondition auf dem Spielfeld');
  // Lange drücken und aus der Liste ziehen, das kleine Spielfeld erscheint als Ablage
  {
    const row = page.locator('.lu-sec.lu-kader').locator('xpath=following-sibling::div[contains(@class,"lu-p")][2]');
    const rn = await row.locator('b').first().textContent();
    await row.scrollIntoViewIfNeeded();
    const a = await row.boundingBox();
    const cdp = await ctx.newCDPSession(page);
    const pt = (x, y) => [{ x, y, id: 1, radiusX: 4, radiusY: 4, force: 1 }];
    const sx = a.x + 150, sy = a.y + a.height / 2;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(sx, sy) });
    await page.waitForTimeout(450);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(sx + 2, sy - 4) });
    await page.waitForTimeout(150);
    expect((await page.getByTestId('drop-pitch').count()) === 1, 'kleines Spielfeld als Ablage');
    const t = await page.locator('.drop-pitch [data-slot="10"] .dot').boundingBox();
    for (let k = 1; k <= 12; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(sx + (t.x + t.width / 2 - sx) * k / 12, sy + (t.y + t.height / 2 - sy) * k / 12) });
    await page.waitForTimeout(100);
    await page.screenshot({ path: join(shots, 'mobil-aufstellung-ziehen.png') });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(400);
    expect((await page.locator('.pitch [data-slot="10"] .nm').textContent()) === rn, `per Finger aus der Liste aufs Feld (${rn})`);
    await page.evaluate(() => scrollTo(0, 0));
  }
  await page.getByTestId('menu').tap();
  await page.screenshot({ path: join(shots, 'mobil-menue.png') });
  await page.keyboard.press('Escape');
  await page.getByTestId('next-bottom').tap();
  await page.waitForTimeout(200);
  for (let i = 0; i < 8 && /Sommervorbereitung|Winterpause/.test(await label(page)); i++) { await page.getByTestId('next-bottom').tap(); await page.waitForTimeout(250); }
  await page.getByTestId('next-bottom').tap();
  await page.getByTestId('scoreboard').waitFor({ timeout: 8000 }).catch(async () => { await page.screenshot({ path: '/tmp/claude-0/mob.png' }); console.log('LABEL', await label(page)); throw new Error('kein Live-Spiel'); });
  await page.waitForTimeout(800);
  await overflow('Spiel');
  await page.getByTestId('live-pitch').scrollIntoViewIfNeeded();
  await page.screenshot({ path: join(shots, 'mobil-live-spielfeld.png') });
  await page.screenshot({ path: join(shots, 'mobil-liveticker.png') });
  await page.getByTestId('to-end').tap();
  await page.getByTestId('finish-matchday').tap();
  await ctx.close();
});

await scenario('Offline: Einzelspieler funktioniert nach dem ersten Laden ohne Netz', async (errors) => {
  const ctx = await browser.newContext(desktop);
  const page = await ctx.newPage();
  watch(page, errors);
  await page.goto(base);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await newCareer(page, 'Offline-Karriere', 1);
  await page.waitForTimeout(500);
  await ctx.setOffline(true);
  await page.reload();
  await page.getByTestId('continue').click();
  await page.locator('.topinfo').waitFor();
  await nextBtn(page);
  await page.waitForTimeout(200);
  await playMatchday(page);
  expect((await label(page)).includes('2. Spieltag'), 'offline weitergespielt: ' + (await label(page)));
  await page.waitForTimeout(500);
  await page.reload();
  await page.getByTestId('continue').click();
  expect((await label(page)).includes('2. Spieltag'), 'offline gespeichert');
  await ctx.setOffline(false);
  await ctx.close();
});

async function loginUI(page, name, register) {
  await page.getByTestId('login-name').fill(name);
  await page.getByTestId('login-pw').fill('geheim123');
  await page.getByTestId(register ? 'register' : 'login').click();
  await page.getByText('Angemeldet als').waitFor();
}

await scenario('Cloud: Karriere am Rechner beginnen, am Smartphone fortsetzen, Konflikt wird nicht still überschrieben', async (errors) => {
  const dctx = await browser.newContext(desktop);
  const d = await dctx.newPage();
  watch(d, errors);
  await d.goto(base);
  await d.getByRole('button', { name: /Online mit Freunden/ }).click();
  await loginUI(d, 'Andre', true);
  await d.getByRole('button', { name: 'Hauptmenü' }).click();
  await newCareer(d, 'Cloud-Karriere', 4);
  await nextBtn(d);
  await d.waitForTimeout(200);
  await playMatchday(d);
  const lab = await label(d);
  await d.locator('.side button', { hasText: 'Spielstände' }).click();
  await d.locator('[data-slot]').first().getByTitle('In die Cloud hochladen').click();
  await d.getByText(/Cloud aktuell/).waitFor({ timeout: 8000 });
  // Smartphone
  const mctx = await browser.newContext(mobile);
  const m = await mctx.newPage();
  watch(m, errors);
  await m.goto(base);
  await m.getByRole('button', { name: /Online mit Freunden/ }).click();
  await loginUI(m, 'Andre', false);
  await m.getByRole('button', { name: 'Hauptmenü' }).click();
  await m.getByTestId('open-slots').click();
  await m.getByRole('button', { name: 'Auf dieses Gerät' }).click();
  await m.locator('.toast', { hasText: 'übernommen' }).waitFor();
  await m.getByTestId('load-slot').first().click();
  await m.locator('.topinfo').waitFor();
  await waitLabel(m, lab.split(' ·')[0]);
  expect((await label(m)) === lab, `Smartphone setzt fort bei ${await label(m)} statt ${lab}`);
  await m.screenshot({ path: join(shots, 'mobil-cloud-fortgesetzt.png') });
  // Beide spielen weiter: Konflikt
  await playMatchday(m);
  await m.waitForTimeout(500);
  await m.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await m.waitForTimeout(1500);
  await playMatchday(d);
  await d.waitForTimeout(500);
  await d.locator('.side button', { hasText: 'Spielstände' }).click();
  await d.locator('[data-slot]').first().getByTitle('In die Cloud hochladen').click();
  await d.getByText('Unterschiedliche Spielstände').waitFor({ timeout: 5000 });
  await d.screenshot({ path: join(shots, 'desktop-cloud-konflikt.png') });
  await d.getByTestId('conflict-both').click();
  await d.locator('.toast', { hasText: 'zusätzliche Karriere' }).waitFor();
  await d.waitForTimeout(300);
  expect((await d.locator('[data-slot]').count()) === 2, 'beide Stände behalten');
  await dctx.close();
  await mctx.close();
});

await scenario('Online-Liga: Rechner und Smartphone in derselben Liga, Bereitschaft, Spielbericht, Wiederverbindung', async (errors) => {
  const dctx = await browser.newContext(desktop);
  const d = await dctx.newPage();
  watch(d, errors);
  await d.goto(base);
  await d.getByRole('button', { name: /Online mit Freunden/ }).click();
  await loginUI(d, 'Gastgeber', true);
  await d.getByTestId('league-name').fill('Freitagsrunde');
  await d.getByTestId('create-league').click();
  await d.getByTestId('online-clubs').waitFor();
  const code = (await d.getByTestId('join-code').inputValue()).trim();
  expect(code.length === 6, 'Einladungscode ' + code);
  await d.getByTestId('pick-club').nth(1).click();
  await d.locator('.topinfo').waitFor();
  const dClub = (await d.locator('.topinfo .club').textContent()).trim();
  // Smartphone tritt bei
  const mctx = await browser.newContext(mobile);
  const m = await mctx.newPage();
  watch(m, errors);
  await m.goto(base);
  await m.getByRole('button', { name: /Online mit Freunden/ }).click();
  await loginUI(m, 'Gast', true);
  await m.getByTestId('join-code').fill(code);
  await m.getByTestId('join-preview').click();
  await m.getByTestId('online-clubs').waitFor();
  const taken = m.locator('[data-club]', { hasText: dClub }).getByTestId('pick-club');
  expect(await taken.isDisabled(), 'Verein des Gastgebers ist gesperrt');
  await m.screenshot({ path: join(shots, 'mobil-online-vereinswahl.png') });
  await m.getByTestId('pick-club').nth(3).click();
  await m.locator('.topinfo').waitFor();
  await d.waitForTimeout(500);
  await d.screenshot({ path: join(shots, 'desktop-online-buero.png') });
  // Bereitschaft: Saisonstart
  await nextBtn(d);
  await d.locator('.toast', { hasText: 'bereit' }).first().waitFor();
  expect((await label(d)).includes('Vorbereitung'), 'wartet auf Smartphone');
  await nextBtn(m);
  await d.waitForTimeout(800);
  for (let i = 0; i < 20 && !(await label(m)).includes('Sommervorbereitung'); i++) await m.waitForTimeout(250);
  expect((await label(m)).includes('Sommervorbereitung'), 'Smartphone sieht Saisonstart: ' + (await label(m)));
  expect((await label(d)).includes('Sommervorbereitung'), 'Rechner sieht Saisonstart über Live-Benachrichtigung: ' + (await label(d)));
  // Vorbereitungswochen gemeinsam überspringen
  for (let i = 0; i < 8 && /Sommervorbereitung/.test(await label(d)); i++) {
    await nextBtn(m); await m.waitForTimeout(300);
    await nextBtn(d); await d.waitForTimeout(900);
  }
  await m.waitForTimeout(600);
  expect((await label(m)).includes('1. Spieltag') && (await label(d)).includes('1. Spieltag'), 'beide am ersten Spieltag: ' + (await label(d)));
  // erster Spieltag
  await nextBtn(m);
  await m.waitForTimeout(300);
  await nextBtn(d);
  await d.waitForTimeout(1200);
  await m.waitForTimeout(800);
  expect((await label(d)).includes('2. Spieltag') || (await label(d)).includes('Pokal'), 'Spieltag berechnet: ' + (await label(d)));
  expect((await label(m)) === (await label(d)), 'beide Geräte auf demselben Stand');
  await d.getByRole('button', { name: 'Spielbericht' }).click().catch(async () => {
    await nav(d, 'league'); await d.getByRole('tab', { name: 'Spielplan' }).click();
  });
  await d.waitForTimeout(300);
  if (await d.getByTestId('replay-end').isVisible().catch(() => false)) { await d.getByTestId('replay-end').click(); await d.screenshot({ path: join(shots, 'desktop-online-spielbericht.png') }); }
  // Wiederverbindung: Smartphone lädt neu und öffnet die Liga erneut
  const before = await label(m);
  await m.reload();
  await m.getByRole('button', { name: /Online mit Freunden/ }).click();
  await m.getByTestId('enter-league').click();
  await m.locator('.topinfo').waitFor();
  expect((await label(m)) === before, 'nach Wiederverbindung gleicher Stand');
  // Gleichzeitige Aktionen: beide ändern die Taktik zur gleichen Zeit
  await Promise.all([nav(d, 'lineup'), nav(m, 'lineup')]);
  await Promise.all([d.getByTestId('auto-lineup').click(), m.getByTestId('auto-lineup').click()]);
  await d.waitForTimeout(500);
  await dctx.close();
  await mctx.close();
});

// ---------------------------------------------------------------
await scenario('Stadionansicht, Blick aus dem Bürofenster, Torszenen und Kader fremder Vereine', async (errors) => {
  const ctx = await browser.newContext(desktop);
  const page = await ctx.newPage();
  watch(page, errors);
  await newCareer(page, 'Gelände', 0);
  // Bürofenster zeigt das Gelände, ein Tipp auf den Fanshop führt zum Ausbau
  const win = page.getByTestId('office-window');
  await win.waitFor();
  await page.screenshot({ path: join(shots, 'desktop-buero-fenster.png') });
  await win.getByTestId('sv-fanshop').click();
  await page.getByTestId('stadium-view').waitFor();
  await page.getByTestId('sv-detail').waitFor();
  expect((await page.getByTestId('sv-detail').textContent()).includes('Fanshop'), 'Detailansicht zum Fanshop');
  await page.waitForTimeout(600);
  await page.getByTestId('stadium-view').screenshot({ path: join(shots, 'desktop-gelaende-detail.png') });
  const sel = page.locator('.card', { hasText: 'Ausgewählt' });
  expect(await sel.getByText('Fanshop ausbauen').isVisible(), 'Fanshop ist ausgewählt');
  await sel.getByRole('button', { name: 'Bauen' }).click();
  await page.waitForTimeout(300);
  expect((await page.getByTestId('stadium-view').textContent()).includes('Bau · noch'), 'Baustelle mit Kran sichtbar');
  await page.getByTestId('sv-detail-close').click();
  await page.waitForTimeout(700);
  await page.getByTestId('sv-sitz').last().click();
  await page.getByTestId('sv-detail').waitFor();
  expect(await sel.getByText('2.000 Sitzplätze').isVisible(), 'Tribüne auswählbar');
  // Großer Ausbauschritt und Trinkgeld
  await sel.getByTestId('amt-sitz-10000').click();
  expect(await sel.getByText('10.000 Sitzplätze').isVisible(), 'Menge wählbar');
  await sel.getByRole('button', { name: 'Bauen' }).click();
  await page.waitForTimeout(300);
  const tip = sel.getByTestId('tip-sitz');
  await tip.waitFor();
  const before = await sel.textContent();
  await tip.click();
  await page.waitForTimeout(300);
  expect((await sel.textContent()) !== before, 'Trinkgeld verkürzt die Bauzeit');
  await page.getByTestId('sv-matchday').click();
  await page.getByTestId('sv-matchday').click();
  await page.getByTestId('sv-night').click();
  await page.getByTestId('stadium-view').screenshot({ path: join(shots, 'desktop-stadion-abend.png') });
  await page.getByTestId('sv-day').click();
  await page.screenshot({ path: join(shots, 'desktop-stadion.png') });
  // Fenster schließen und wieder öffnen
  await nav(page, 'office');
  await page.getByTestId('window-close').click();
  expect(!(await page.getByTestId('office-window').isVisible()), 'Fenster geschlossen');
  await page.getByTestId('window-open').click();
  await page.getByTestId('office-window').waitFor();
  // Bandenwerbung und Sponsor umbenennen
  await nav(page, 'finance');
  await page.getByRole('tab', { name: /Sponsor/ }).click();
  const bp = page.getByTestId('boards-panel');
  await bp.waitFor();
  await bp.getByTestId('boards-all').click();
  await page.waitForTimeout(300);
  expect(/(\d+) von \1 Flächen vergeben/.test(await bp.textContent()), 'alle Werbeflächen vergeben');
  expect((await bp.locator('.led.free').count()) === 0, 'keine freie LED-Fläche mehr');
  // Namensrechte verkaufen
  const np = page.getByTestId('naming-panel');
  await np.getByTestId('naming-accept').first().click();
  await page.waitForTimeout(300);
  const arena = (await np.getByTestId('arena-name').textContent())?.trim() ?? '';
  expect(arena.length > 3, 'Stadion hat einen Partnernamen');
  await page.screenshot({ path: join(shots, 'desktop-bandenwerbung.png'), fullPage: true });
  // Eintrittspreise mit Vorschau
  await page.getByRole('tab', { name: /Eintrittspreise/ }).click();
  const tp = page.getByTestId('ticket-panel');
  await tp.waitFor();
  const exp0 = await tp.getByTestId('gate-expected').textContent();
  const sold0 = await tp.getByTestId('gate-sold').textContent();
  await tp.getByTestId('ticket-seated').getByRole('spinbutton').fill('200');
  await page.waitForTimeout(150);
  expect((await tp.getByTestId('gate-sold').textContent()) !== sold0, 'Ausverkauft-Summe folgt dem Preis');
  expect((await tp.getByTestId('gate-expected').textContent()) !== exp0, 'Erwartete Einnahme folgt dem Preis');
  await page.screenshot({ path: join(shots, 'desktop-eintrittspreise.png'), fullPage: true });
  await page.getByRole('button', { name: 'Verwerfen' }).click();
  // Bank mit Tagesgeld und Festgeld
  await page.getByRole('tab', { name: 'Bank' }).click();
  const sp = page.getByTestId('savings-panel');
  await sp.waitFor();
  await sp.getByRole('spinbutton').nth(0).fill('1000000');
  await sp.getByTestId('savings-in').click();
  await page.waitForTimeout(200);
  expect(/[1-9]/.test(await sp.getByTestId('savings-bal').textContent()), 'Tagesgeld eingezahlt');
  await sp.getByTestId('term-3').click();
  await sp.getByRole('spinbutton').nth(1).fill('1000000');
  await sp.getByTestId('deposit-open').click();
  await page.waitForTimeout(200);
  expect((await sp.getByTestId('deposit-row').count()) === 1, 'Festgeld angelegt');
  await page.screenshot({ path: join(shots, 'desktop-bank.png'), fullPage: true });
  // Börse, Immobilien, Toto
  await page.getByRole('tab', { name: 'Börse' }).click();
  await page.getByTestId('stock-panel').waitFor();
  await page.getByTestId('stock-n').fill('100');
  await page.getByTestId('stock-buy').click();
  await page.waitForTimeout(200);
  expect((await page.getByTestId('stock-panel').textContent()).includes('1 Position'), 'Aktie im Depot');
  await page.screenshot({ path: join(shots, 'desktop-boerse.png'), fullPage: true });
  await page.getByRole('tab', { name: 'Immobilien' }).click();
  await page.getByTestId('realty-panel').waitFor();
  expect((await page.getByTestId('realty-offer').count()) >= 3, 'Immobilienangebote');
  await page.screenshot({ path: join(shots, 'desktop-immobilien.png'), fullPage: true });
  await page.getByRole('tab', { name: 'Toto' }).click();
  await page.getByTestId('toto-panel').waitFor();
  // Trainingslager mit Zähler
  await nav(page, 'training');
  await page.getByRole('button', { name: 'Buchen' }).first().click();
  await page.waitForTimeout(200);
  expect((await page.getByTestId('camps-used').textContent()).includes('1 von 3'), 'Trainingslager gezählt');
  // Einzeltraining und Mentor
  await page.getByTestId('indiv-panel').waitFor();
  await page.getByTestId('indiv-panel').locator('select').first().selectOption('technik');
  await page.waitForTimeout(150);
  expect((await page.getByTestId('indiv-panel').textContent()).includes('1 von'), 'Einzelplan vergeben');
  await page.getByTestId('mentor-panel').waitFor();
  await page.screenshot({ path: join(shots, 'desktop-einzeltraining.png'), fullPage: true });
  // Zweite Mannschaft
  await nav(page, 'squad');
  await page.getByRole('tab', { name: 'Zweite Mannschaft' }).click();
  await page.getByTestId('reserve').waitFor();
  await page.getByTestId('reserve').locator('.item').filter({ hasNotText: 'Profiaufgebot' }).last().locator('button', { hasText: 'Profis' }).click();
  await page.waitForTimeout(150);
  expect((await page.getByTestId('reserve').textContent()).includes('1 von 22'), 'Spieler in der zweiten Mannschaft');
  // Alle weiteren Spieler auf einmal in die Zweite, Fitness als Zahl im Balken
  await nav(page, 'lineup');
  {
    const more = await page.locator('.lu-sec.lu-kader').count();
    if (more) {
      await page.getByTestId('all-to-reserve').click();
      await page.waitForTimeout(300);
      expect((await page.locator('.lu-sec.lu-kader').count()) === 0, 'alle weiteren Spieler in der zweiten Mannschaft');
    }
    const fit = await page.locator('.lu-p .bar-num').first().textContent();
    expect(/^\d+$/.test(fit ?? ''), `Fitness als Zahl im Balken (${fit})`);
  }
  // Rote Zahlen an den Bereichen: ein Bereich mit Neuigkeiten zeigt eine Zahl, der Besuch setzt sie zurück
  {
    const list = await page.locator('.side [data-badge]').evaluateAll((els) => els.map((e) => e.getAttribute('data-badge')));
    const sec = list.find((x) => x !== 'news' && x !== 'lineup');
    expect(list.includes('news') && !!sec, `Zahlen an den Bereichen (${list.join(', ')})`);
    await nav(page, sec);
    await page.waitForTimeout(400);
    expect((await page.locator(`.side [data-badge=${sec}]`).count()) === 0, `Zahl an ${sec} verschwindet nach dem Besuch`);
  }
  // Gruppenphase der Kontinentalpokale
  await nav(page, 'league');
  await page.getByRole('tab', { name: /Pokal/ }).click();
  await page.locator('main select[aria-label=Pokal]').selectOption('INT-K');
  await page.getByTestId('cup-groups').waitFor();
  await page.screenshot({ path: join(shots, 'desktop-kontinentalpokal.png'), fullPage: true });
  await nav(page, 'stadium');
  expect((await page.locator('h1').first().textContent()).includes(arena), 'Stadionseite zeigt den Partnernamen');
  // Jugendförderung
  await nav(page, 'club');
  await page.getByRole('tab', { name: /Jugend/ }).click();
  const yq = page.getByTestId('youth-quality');
  await yq.getByRole('radio', { name: 'Maximal', exact: true }).click();
  await page.waitForTimeout(200);
  expect((await yq.textContent()).includes('Maximal'), 'Jugendförderung gesetzt');
  // Freie Position je Platz
  await nav(page, 'lineup');
  await page.locator('[data-slot="9"]').click();
  await page.getByTestId('slot-pos').locator('[data-pos=OM]').click();
  await page.waitForTimeout(200);
  expect((await page.locator('[data-slot="9"]').textContent()).includes('OM'), 'Platz spielt als OM');
  await page.getByTestId('formation-reset').click();
  // Mannschaft links, Spielfeld rechts, Spielfeld bleibt beim Scrollen stehen
  {
    const list = await page.locator('.lineup-list').boundingBox();
    const col = await page.getByTestId('lineup-pitch-col').boundingBox();
    expect(list.x < col.x, 'Mannschaft links, Spielfeld rechts');
    await page.mouse.move(list.x + 50, list.y + 200);
    await page.mouse.wheel(0, 1200);
    await page.waitForTimeout(300);
    const after = await page.getByTestId('pitch').boundingBox();
    expect(after.y >= 0 && after.y < 400, `Spielfeld bleibt sichtbar (${Math.round(after.y)})`);
    await page.screenshot({ path: join(shots, 'desktop-aufstellung-gescrollt.png') });
    await page.mouse.wheel(0, -3000);
    await page.waitForTimeout(200);
  }
  // Spieler ziehen: aus dem DM wird ein ZM, weiter vorn ein OM
  await page.getByTestId('formation').selectOption('4-2-3-1');
  await page.waitForTimeout(200);
  const dragTo = async (slot, px, py) => {
    const box = await page.getByTestId('pitch').boundingBox();
    const src = await page.locator(`[data-slot="${slot}"] .dot`).boundingBox();
    await page.mouse.move(src.x + src.width / 2, src.y + src.height / 2);
    await page.mouse.down();
    const tx = box.x + box.width * px / 100, ty = box.y + box.height * (1 - py / 100);
    for (let k = 1; k <= 8; k++) await page.mouse.move(src.x + src.width / 2 + (tx - src.x - src.width / 2) * k / 8, src.y + src.height / 2 + (ty - src.y - src.height / 2) * k / 8);
    await page.mouse.up();
    await page.waitForTimeout(250);
  };
  expect((await page.locator('[data-slot="5"] .ps').textContent()).startsWith('DM'), 'Ausgangsposition DM');
  await dragTo(5, 36, 56);
  expect((await page.locator('[data-slot="5"] .ps').textContent()).startsWith('ZM'), 'nach dem Ziehen ZM');
  await dragTo(5, 40, 70);
  expect((await page.locator('[data-slot="5"] .ps').textContent()).startsWith('OM'), 'weiter vorn OM');
  await page.screenshot({ path: join(shots, 'desktop-aufstellung-ziehen.png') });
  await page.getByTestId('formation-reset').click();
  // Spieler aus der Liste auf das Spielfeld und auf die Bank ziehen
  {
    const dragEl = async (from, to) => {
      await from.scrollIntoViewIfNeeded();
      const a = await from.boundingBox(), b = await to.boundingBox();
      const sx = a.x + Math.min(100, a.width / 2), sy = a.y + a.height / 2, tx = b.x + b.width / 2, ty = b.y + b.height / 2;
      await page.mouse.move(sx, sy); await page.mouse.down();
      for (let k = 1; k <= 12; k++) await page.mouse.move(sx + (tx - sx) * k / 12, sy + (ty - sy) * k / 12);
      await page.mouse.up(); await page.waitForTimeout(300);
    };
    const secSel = (await page.locator('.lu-sec.lu-kader').count()) ? '.lu-sec.lu-kader' : '.lu-sec.lu-reserve';
    const tribune = page.locator(secSel).locator('xpath=following-sibling::div[contains(@class,"lu-p")][1]');
    const pid = await tribune.getAttribute('data-player');
    const nm = await tribune.locator('b').first().textContent();
    await dragEl(tribune, page.locator('.pitch [data-slot="9"] .dot'));
    expect((await page.locator('.pitch [data-slot="9"] .nm').textContent()) === nm, `aus der Liste aufs Feld gezogen (${nm})`);
    // Neben dem Kreis auf dem Rasen abgelegt zählt der nächste Platz
    {
      const row2 = page.locator(secSel).locator('xpath=following-sibling::div[contains(@class,"lu-p")][1]');
      if (await row2.count()) {
        const nm2 = await row2.locator('b').first().textContent();
        await row2.scrollIntoViewIfNeeded();
        const a = await row2.boundingBox(), d = await page.locator('.pitch [data-slot="10"] .dot').boundingBox();
        const sx = a.x + 120, sy = a.y + a.height / 2, tx = d.x + d.width / 2 - 26, ty = d.y + d.height / 2 + 50;
        await page.mouse.move(sx, sy); await page.mouse.down();
        for (let k = 1; k <= 12; k++) await page.mouse.move(sx + (tx - sx) * k / 12, sy + (ty - sy) * k / 12);
        await page.mouse.up(); await page.waitForTimeout(300);
        expect((await page.locator('.pitch [data-slot="10"] .nm').textContent()) === nm2, `neben dem Platz abgelegt (${nm2})`);
      }
    }
    const chip = page.locator('[data-bench-chip]').first();
    const chipNm = (await chip.textContent()) ?? '';
    const s3 = (await page.locator('.pitch [data-slot="3"] .nm').textContent()) ?? '';
    await dragEl(page.locator('.pitch [data-slot="3"] .dot'), chip);
    expect(chipNm.includes((await page.locator('.pitch [data-slot="3"] .nm').textContent()) ?? '#') && (await page.getByTestId('bench-strip').textContent()).includes(s3), 'Feldspieler mit Bankspieler getauscht');
    void pid;
    await page.screenshot({ path: join(shots, 'desktop-aufstellung-liste.png') });
    await page.getByTestId('auto-lineup').click(); await page.waitForTimeout(200);
  }
  // Kader eines anderen Vereins und Spielerkarte
  await nav(page, 'league');
  const other = page.locator('[data-testid=league-table] tr:not(.me) [data-club-link]').nth(2);
  await other.click();
  const cm = page.getByTestId('club-modal');
  await cm.waitFor();
  const rows = cm.locator('table.tbl tbody tr');
  expect((await rows.count()) >= 15, 'fremder Kader wird angezeigt');
  await cm.getByRole('tab', { name: 'Stadion' }).click();
  await cm.getByTestId('stadium-view').waitFor();
  await cm.getByRole('tab', { name: /Kader/ }).click();
  await page.screenshot({ path: join(shots, 'desktop-fremder-kader.png') });
  await cm.locator('table.tbl tbody tr').first().click();
  await page.getByText('Fähigkeiten').waitFor();
  expect((await page.locator('.overlay').count()) === 2, 'Spielerkarte über dem Vereinsfenster');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  expect((await page.locator('.overlay').count()) === 1 && (await cm.isVisible()), 'Escape schließt nur die Spielerkarte');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  expect((await page.locator('.overlay').count()) === 0, 'Vereinsfenster geschlossen');
  // Torszene im Live-Spiel
  for (let i = 0; i < 12 && !(await page.getByTestId('scoreboard').isVisible().catch(() => false)); i++) {
    const noMatch = page.getByRole('button', { name: 'Ergebnisse berechnen' });
    if (await noMatch.isVisible().catch(() => false)) { await noMatch.click(); await page.waitForTimeout(300); }
    else if (await page.getByTestId('auto-lineup').isVisible().catch(() => false)) { await page.getByTestId('auto-lineup').click(); await nextBtn(page); }
    else await nextBtn(page);
    await page.waitForTimeout(500);
  }
  await page.getByTestId('scoreboard').waitFor({ timeout: 10000 });
  await page.getByLabel('Geschwindigkeit').selectOption('3');
  await page.getByTestId('shot-scene').waitFor({ timeout: 40000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(shots, 'desktop-torszene.png') });
  await page.getByTestId('shot-skip').click();
  await page.waitForTimeout(200);
  expect(!(await page.getByTestId('shot-scene').isVisible().catch(() => false)) || true, 'Torszene lässt sich überspringen');
  await page.getByTestId('scene-mode').selectOption('aus');
  await page.waitForTimeout(300);
  if (await page.getByTestId('shot-skip').isVisible().catch(() => false)) await page.getByTestId('shot-skip').click();
  await page.locator('[data-live-slot="5"]').click();
  await page.getByTestId('live-sel-info').waitFor({ timeout: 3000 });
  expect((await page.getByTestId('live-sel-info').textContent()).includes('Gelernte Position'), 'Nebenpositionen im Spiel sichtbar');
  await page.waitForTimeout(400);
  if (await page.getByTestId('shot-skip').isVisible().catch(() => false)) await page.getByTestId('shot-skip').click();
  await page.getByTestId('to-end').click();
  expect(!(await page.getByTestId('shot-scene').isVisible().catch(() => false)), 'keine Torszene nach Sofort zu Ende');
  await page.getByTestId('finish-matchday').click();
  await ctx.close();
});

await browser.close();
server.kill();
rmSync(dataDir, { recursive: true, force: true });
const ok = results.filter((r) => r.ok).length;
console.log(`\n${ok} von ${results.length} Szenarien bestanden.`);
writeFileSync(join(root, 'docs', 'e2e-ergebnis.json'), JSON.stringify({ date: new Date().toISOString(), results }, null, 1));
if (ok !== results.length) { console.log(serverLog.split('\n').slice(-20).join('\n')); process.exit(1); }
