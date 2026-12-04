// Macht aus dem Web-Export eine iPhone-taugliche Web-App (PWA):
// Home-Bildschirm-Symbol, Vollbild ohne Safari-Leisten und Offline-Nutzung.
// Aufruf: node scripts/pwa.mjs dist
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const dist = process.argv[2] ?? 'dist';
const app = JSON.parse(readFileSync('app.json', 'utf8')).expo;
const base = (app.experiments?.baseUrl ?? '').replace(/\/$/, '') + '/';

// 1) Kopfzeilen für iPhone und Manifest in index.html einfügen
const head = `
    <link rel="manifest" href="${base}manifest.webmanifest" />
    <link rel="apple-touch-icon" href="${base}apple-touch-icon.png" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-title" content="FitApp" />
    <meta name="apple-mobile-web-app-status-bar-style" content="default" />
    <meta name="theme-color" content="#4F46E5" />
    <script>
      if ('serviceWorker' in navigator) {
        window.addEventListener('load', () => navigator.serviceWorker.register('${base}sw.js', { scope: '${base}' }));
      }
      // Daten dauerhaft speichern (iPhone löscht sonst evtl. bei Speichermangel)
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
    </script>
  </head>`;
let html = readFileSync(join(dist, 'index.html'), 'utf8');
html = html
  .replace('<html lang="en">', '<html lang="de">')
  .replace('initial-scale=1, shrink-to-fit=no', 'initial-scale=1, viewport-fit=cover')
  .replace('</head>', head);
writeFileSync(join(dist, 'index.html'), html);
// GitHub Pages: unbekannte Adressen (z. B. /fitapp/training) landen auf 404.html → gleiche App laden
writeFileSync(join(dist, '404.html'), html);

// 2) Service Worker mit Liste aller Dateien (für Offline-Betrieb)
const files = [];
const walk = (dir) =>
  readdirSync(dir).forEach((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (!/(^|\/)(sw\.js|404\.html|metadata\.json)$/.test(p)) files.push(base + relative(dist, p).split('\\').join('/'));
  });
walk(dist);
const version = createHash('sha1').update(files.join('|') + html).digest('hex').slice(0, 10);

const sw = `// Automatisch erzeugt von scripts/pwa.mjs
const VERSION = '${version}';
const BASE = '${base}';
const APP_CACHE = 'fitapp-' + VERSION;
const IMG_CACHE = 'fitapp-bilder';
const FILES = ${JSON.stringify([base, ...files.filter((f) => f !== base + 'index.html')], null, 0)};

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(APP_CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('fitapp-') && k !== APP_CACHE && k !== IMG_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Übungsbilder und Kartenkacheln: einmal geladen, danach auch offline da
  if (url.hostname === 'raw.githubusercontent.com' || /(^|\\.)(tile\\.openstreetmap\\.org|server\\.arcgisonline\\.com|basemaps\\.cartocdn\\.com|tile\\.opentopomap\\.org|tile-cyclosm\\.openstreetmap\\.fr|tile\\.waymarkedtrails\\.org|tiles\\.opensnowmap\\.org)$/.test(url.hostname)) {
    e.respondWith(
      caches.open(IMG_CACHE).then((c) =>
        c.match(req).then((hit) => hit || fetch(req).then((res) => { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; })),
      ),
    );
    return;
  }
  if (url.origin !== location.origin || !url.pathname.startsWith(BASE)) return;

  // Seitenaufrufe (z. B. /training): immer die App-Hülle, online zuerst, sonst aus dem Speicher
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(() => caches.match(BASE)));
    return;
  }
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req)));
});
`;
writeFileSync(join(dist, 'sw.js'), sw);
// Jekyll auf GitHub Pages ausschalten (sonst fehlen Ordner mit _ wie _expo)
writeFileSync(join(dist, '.nojekyll'), '');
console.log(`PWA fertig: ${files.length} Dateien, Version ${version}, Basis ${base}`);
