import { chromium, devices } from 'playwright';
const base = process.env.BASE ?? 'http://localhost:8090/';
const out = process.env.OUT ?? '/tmp';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
await page.goto(base);
await page.getByTestId('new-career').click();
await page.getByTestId('manager-name').fill('André');
await page.getByTestId('career-name').fill('Testkarriere');
await page.getByTestId('step-next').click();
await page.getByTestId('step-next').click();
await page.waitForSelector('[data-club]');
await page.locator('[data-club]').nth(5).click();
await page.getByTestId('start-career').click();
await page.waitForSelector('[data-testid=tour]');
await page.screenshot({ path: `${out}/01-tour.png` });
await page.getByTestId('tour-skip').click();
await page.screenshot({ path: `${out}/02-office.png` });
for (const s of ['squad', 'lineup', 'transfers', 'finance', 'stadium', 'club', 'league', 'news', 'training']) {
  await page.locator(`.side [data-nav=${s}]`).click();
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${out}/03-${s}.png` });
}
await page.locator('.side [data-nav=office]').click();
await page.getByTestId('next-top').click(); // Saison starten
await page.waitForTimeout(300);
await page.getByTestId('next-top').click(); // erster Spieltag
await page.waitForSelector('[data-testid=scoreboard]');
await page.waitForTimeout(1500);
await page.screenshot({ path: `${out}/04-match.png` });
await page.getByTestId('to-end').click();
await page.getByTestId('finish-matchday').click();
await page.waitForTimeout(500);
await page.screenshot({ path: `${out}/05-after.png` });
console.log(JSON.stringify(errors, null, 1));
await browser.close();
