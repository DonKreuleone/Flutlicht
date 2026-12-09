// Cloud im Claude-Konto: die Einzeldatei mit nachgebildeter Seitendatenbank, Rechner beginnt, Handy setzt fort, Rechner sieht den neueren Stand.
// Aufruf: node tests/e2e/claude-cloud.mjs (vorher node scripts/build.mjs)
import { chromium, devices } from 'playwright';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
let failed = 0;
const expect = (c, msg) => { console.log((c ? 'OK     ' : 'FEHLER ') + msg); if (!c) failed++; };
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
const html = readFileSync(join(root, 'dist', 'flutlicht-artifact.html'), 'utf8');
const srv = createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end('<!doctype html><html><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"></head><body>' + html + '</body></html>'); }).listen(8111);
const store = new Map(); let writes = 0, maxDoc = 0;
const b = await chromium.launch();
const errs = [];
const mock = () => {
  const call = (op, path, data) => window.__db(op, path, data ? JSON.stringify(data) : null).then((x) => (x ? JSON.parse(x) : x));
  const snap = (id, x) => ({ id, exists: !!x, data: () => x ?? undefined, metadata: { fromCache: false, hasPendingWrites: false } });
  const docRef = (path) => ({ id: path.split('/').pop(), path,
    get: async () => snap(path.split('/').pop(), await call('get', path)),
    set: async (d) => { await call('set', path, d); }, delete: async () => { await call('del', path); },
    collection: (c) => colRef(path + '/' + c) });
  const colRef = (path) => ({ path, doc: (id) => docRef(path + '/' + id),
    get: async () => { const list = await call('list', path); return { docs: list.map(([id, x]) => snap(id, x)), size: list.length, empty: !list.length }; } });
  const db = { doc: docRef, collection: colRef };
  window.claude = { use: async (n) => { await new Promise((r) => setTimeout(r, 50)); return n === 'db' ? db : n === 'user' ? { id: async () => 'u123' } : null; } };
};
async function page(opts) {
  const ctx = await b.newContext(opts);
  await ctx.exposeFunction('__db', (op, path, data) => {
    if (op === 'get') return store.has(path) ? store.get(path) : null;
    if (op === 'set') { writes++; maxDoc = Math.max(maxDoc, data.length); if (data.length > 256 * 1024) throw new Error('zu groß ' + data.length); store.set(path, data); return null; }
    if (op === 'del') { store.delete(path); return null; }
    if (op === 'list') { const segs = path.split('/').length; return JSON.stringify([...store.entries()].filter(([k]) => k.startsWith(path + '/') && k.split('/').length === segs + 1).map(([k, v]) => [k.split('/').pop(), JSON.parse(v)])); }
  });
  await ctx.addInitScript(mock);
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push('console ' + m.text()); });
  await p.goto('http://localhost:8111/');
  return p;
}
// Rechner: Karriere beginnen, ein paar Wochen spielen, speichern
const d = await page({ viewport: { width: 1440, height: 900 } });
await d.getByTestId('new-career').click(); await d.getByTestId('step-next').click(); await d.getByTestId('step-next').click();
await d.locator('[data-club]').nth(4).click(); await d.getByTestId('start-career').click();
const tour = d.getByTestId('tour'); await tour.waitFor({ timeout: 15000 }).catch(() => {}); if (await tour.isVisible()) await d.getByTestId('tour-skip').click();
for (let i = 0; i < 3; i++) { await d.getByTestId('next-top').click(); await d.waitForTimeout(1200); if (await d.getByTestId('report-close').isVisible().catch(() => false)) await d.getByTestId('report-close').click(); }
const lbl = await d.locator('.topinfo .small').first().textContent();
await d.locator('.side button', { hasText: 'Speichern' }).click(); await d.waitForTimeout(2500);
await d.locator('.side button', { hasText: 'Spielstände' }).click(); await d.waitForTimeout(1200);
expect((await d.getByTestId('cloud-card').textContent()).includes('Claude-Konto'), 'Spielstände zeigen die Cloud im Claude-Konto');
expect(store.size >= 2 && maxDoc < 256 * 1024, `Spielstand in ${store.size} Dokumenten, größtes ${maxDoc} Zeichen`);
// Handy: neue Ansicht, Cloud fortsetzen
const m = await page({ ...devices['iPhone 13'] });
await m.getByTestId('continue-cloud').waitFor({ timeout: 8000 });
expect((await m.getByTestId('continue-cloud').textContent()).includes(lbl.split(' · ')[0]), 'Handy bietet den aktuellen Stand vom Rechner an');
await m.getByTestId('continue-cloud').tap(); await m.locator('.topinfo').waitFor({ timeout: 15000 });
{ const t = m.getByTestId('tour'); await t.waitFor({ timeout: 4000 }).catch(() => {}); if (await t.isVisible()) await m.getByTestId('tour-skip').tap(); }
expect((await m.locator('.topinfo .small').first().textContent()) === lbl, 'Handy setzt am selben Termin fort');
// Handy spielt weiter und sichert, Rechner sieht neuere Version
await m.waitForTimeout(800); await m.getByTestId('next-bottom').tap(); await m.waitForTimeout(1500); if (await m.getByTestId('report-close').isVisible().catch(() => false)) await m.getByTestId('report-close').tap();
await m.getByTestId('menu').tap(); await m.locator('.sheetmenu button', { hasText: 'Speichern' }).tap(); await m.waitForTimeout(2500);
const head = JSON.parse([...store.entries()].find(([k]) => k.split('/').length === 4)[1]);
expect(head.device === 'iPhone oder iPad' && head.enc === 'gz64', `Handy hat gesichert (Version ${head.rev}, ${head.n} Teile)`);
await d.reload(); await d.waitForTimeout(1500);
expect((await d.getByTestId('continue-cloud').count()) === 1 && (await d.getByTestId('continue-cloud').textContent()).includes('iPhone'), 'Rechner bietet den neueren Stand vom Handy an');
expect(!errs.length, `keine Fehler auf der Seite ${errs.join(' | ')}`);
await b.close(); srv.close();
console.log(failed ? `${failed} Prüfungen fehlgeschlagen.` : 'Alle Prüfungen bestanden.');
process.exit(failed ? 1 : 0);
