// Erzeugt die App-Icons aus public/icon.svg (einmalig, Ergebnis liegt im Repository).
import sharp from 'sharp';
import { readFileSync } from 'node:fs';
const svg = readFileSync(new URL('../public/icon.svg', import.meta.url));
for (const [n, s] of [['icon-192.png', 192], ['icon-512.png', 512], ['apple-touch-icon.png', 180], ['favicon-32.png', 32]]) {
  await sharp(svg).resize(s, s).png().toFile(new URL(`../public/${n}`, import.meta.url).pathname);
}
// Maskierbares Icon mit Rand
await sharp({ create: { width: 512, height: 512, channels: 4, background: '#154629' } })
  .composite([{ input: await sharp(svg).resize(400, 400).png().toBuffer(), left: 56, top: 56 }]).png()
  .toFile(new URL('../public/icon-maskable.png', import.meta.url).pathname);
console.log('Icons erzeugt');
