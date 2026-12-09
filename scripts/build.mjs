// Baut die Web-App (PWA), eine Einzeldatei-Version und den Server.
import { build } from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync, cpSync, rmSync, existsSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const out = join(root, 'dist');
const web = join(out, 'web');
rmSync(web, { recursive: true, force: true });
mkdirSync(join(web, 'assets'), { recursive: true });
const version = `${pkg.version}`;

const STAMP = new Date().toLocaleString('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const r = await build({
  entryPoints: [join(root, 'src/web/main.tsx')],
  bundle: true, minify: true, sourcemap: false, format: 'esm', target: ['es2020', 'chrome90', 'safari15', 'firefox90'],
  outdir: join(web, 'assets'), entryNames: 'app', jsx: 'automatic', write: true, metafile: true,
  define: { __APP_VERSION__: JSON.stringify(version), __BUILD_STAMP__: JSON.stringify(STAMP), 'process.env.NODE_ENV': '"production"' },
  logLevel: 'warning',
});
const js = readFileSync(join(web, 'assets/app.js'), 'utf8');
const css = readFileSync(join(web, 'assets/app.css'), 'utf8');
const hash = createHash('sha1').update(js + css).digest('hex').slice(0, 10);
cpSync(join(root, 'public'), web, { recursive: true });

const head = (inline) => `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#154629">
<meta name="description" content="Flutlicht Fußballmanager. Verein führen, Kader bauen, Saisons spielen. Auf Smartphone und Rechner, auch mit Freunden online.">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Flutlicht">
<title>Flutlicht Fußballmanager</title>
${inline ? '' : '<link rel="manifest" href="manifest.webmanifest">\n<link rel="icon" href="favicon-32.png" sizes="32x32">\n<link rel="apple-touch-icon" href="apple-touch-icon.png">'}
${inline ? `<style>${css}</style>` : `<link rel="stylesheet" href="assets/app.css?v=${hash}">`}
</head>
<body>
<div id="root"><div style="min-height:100vh;display:grid;place-items:center;background:#0c1a12;color:#f7f5ec;font:16px system-ui">Flutlicht wird geladen …</div></div>
<noscript>Flutlicht benötigt JavaScript.</noscript>
${inline ? `<script>window.__NO_SW__=true</script><script type="module">${js.replace(/<\/script/g, '<\\/script')}</script>` : `<script type="module" src="assets/app.js?v=${hash}"></script>`}
</body>
</html>
`;
writeFileSync(join(web, 'index.html'), head(false));
writeFileSync(join(out, 'flutlicht-einzeldatei.html'), head(true));
// Variante zur Veröffentlichung als Artifact (Grundgerüst wird beim Veröffentlichen ergänzt)
const art = `<title>Flutlicht Fußballmanager</title>
<style>${css}
.topbar{top:env(safe-area-inset-top,0px);padding-top:0}
</style>
<div id="root"><div style="min-height:60vh;display:grid;place-items:center;background:#0c1a12;color:#f7f5ec;font:16px system-ui">Flutlicht wird geladen …</div></div>
<script>window.__NO_SW__=true</script><script type="module">${js.replace(/<\/script/g, '<\\/script')}</script>
`;
writeFileSync(join(out, 'flutlicht-artifact.html'), art);

// Service Worker mit Versionsstempel
const files = ['./', 'index.html', `assets/app.js?v=${hash}`, `assets/app.css?v=${hash}`, 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable.png', 'apple-touch-icon.png', 'favicon-32.png'];
writeFileSync(join(web, 'sw.js'), `// Offline-Cache für Flutlicht ${version}
const CACHE = 'flutlicht-${hash}';
const FILES = ${JSON.stringify(files)};
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.pathname.startsWith('/api/') || u.origin !== location.origin) return;
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).then((r) => { const c = r.clone(); caches.open(CACHE).then((x) => x.put('index.html', c)); return r; }).catch(() => caches.match('index.html')));
    return;
  }
  e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((r) => { if (r.ok && u.pathname.startsWith('/custom/') === false) { const c = r.clone(); caches.open(CACHE).then((x) => x.put(e.request, c)); } return r; })));
});
`);

// Server
await build({
  entryPoints: [join(root, 'src/server/index.ts')], bundle: true, platform: 'node', format: 'esm', target: 'node22',
  outfile: join(out, 'server.mjs'), logLevel: 'warning', banner: { js: '// Flutlicht-Server, gebaut aus src/server' },
  define: { __APP_VERSION__: JSON.stringify(version), __BUILD_STAMP__: JSON.stringify(STAMP) },
});
const kb = (f) => (readFileSync(f).length / 1024).toFixed(0) + ' KB';
console.log(`Gebaut: Version ${version}, app.js ${kb(join(web, 'assets/app.js'))}, Einzeldatei ${kb(join(out, 'flutlicht-einzeldatei.html'))}, Server ${kb(join(out, 'server.mjs'))}`);
