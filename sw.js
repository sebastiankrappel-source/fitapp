// Automatisch erzeugt von scripts/pwa.mjs
const VERSION = '8385d61301';
const BASE = '/fitapp/';
const APP_CACHE = 'fitapp-' + VERSION;
const IMG_CACHE = 'fitapp-bilder';
const FILES = ["/fitapp/","/fitapp/_expo/static/js/web/[id]-3d9de1ac93876bb58c9ef9c30a0f2d49.js","/fitapp/_expo/static/js/web/[id]-a928bab4d7194838161c2f0f008f65be.js","/fitapp/_expo/static/js/web/[id]-d91aedd141eacc8047c21e3a11486940.js","/fitapp/_expo/static/js/web/[name]-05e3db245f292c510c211a223fc36224.js","/fitapp/_expo/static/js/web/[name]-92e68e64041b5c0a15f846e016c41f5a.js","/fitapp/_expo/static/js/web/[type]-4db7b05803092f4d76252144f06e1a7e.js","/fitapp/_expo/static/js/web/__common-4683372fde984c08293245704e3b7889.js","/fitapp/_expo/static/js/web/__expo-metro-runtime-b6df207378fad70f7d5676de945fdb11.js","/fitapp/_expo/static/js/web/_layout-37bf0c93a2c1d3cb60f997ad2bc1e8ac.js","/fitapp/_expo/static/js/web/_layout-3809eb134ed07e62e622395b33180a73.js","/fitapp/_expo/static/js/web/entry-4bf6ae7413979a1ff7fe1178c626c1be.js","/fitapp/_expo/static/js/web/exercises-e30ad77e07e79f5ff941e8fbbdf5565f.js","/fitapp/_expo/static/js/web/heatmap-62ba6a3ee0e2a768b7f903a57587dc7e.js","/fitapp/_expo/static/js/web/history-ebb9eaccd612582ddf6967a02ba3a972.js","/fitapp/_expo/static/js/web/index-87a5a6b04eb8019f4ea51f09880adf6f.js","/fitapp/_expo/static/js/web/nutrition-6fea13bd4c646bc4e0a5d27c1f340ef1.js","/fitapp/_expo/static/js/web/plans-7a536394351f79df6ee65212527a2411.js","/fitapp/_expo/static/js/web/profile-5b7fa0443d219bb7a6bd761eeac10134.js","/fitapp/_expo/static/js/web/record-1055a2eedf40d2ad33da1b0cdc03c6ca.js","/fitapp/_expo/static/js/web/recovery-07caed9c52bfd712eddf09c146f861ed.js","/fitapp/_expo/static/js/web/runplan-40ae2169a6bab7ea44391d6e525617d4.js","/fitapp/_expo/static/js/web/shoes-5e146999033828cdaa033bc5cbfbba7a.js","/fitapp/_expo/static/js/web/stats-0e1c080ba2e4b5cba80dcfd842ff9a87.js","/fitapp/_expo/static/js/web/steps-33b7b3a4492400c40d49432f3e331103.js","/fitapp/_expo/static/js/web/training-6db2b0d29200752cf58d68ac7b70de00.js","/fitapp/apple-touch-icon.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Ionicons.b4eb097d35f44ed943676fd56f6bdc51.ttf","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/MaterialCommunityIcons.6e435534bd35da5fef04168860a9b8fa.ttf","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/arrow_down.017bc6ba3fc25503e5eb5e53826d48a8.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/error.d1ea1496f9057eb392d5bbf3732a61b7.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/file.19eeb73b9593a38f8e9f418337fc7d10.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/forward.d8b800c443b8972542883e0b9de2bdc6.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/pkg.ab19f4cbc543357183a20571f68380a3.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/react-navigation/elements/back-icon-mask.0a328cd9c1afd0afe8e3b1ec5165b1b4.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/react-navigation/elements/back-icon.35ba0eaec5a4f5ed12ca16fabeae451d.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55@2x.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55@3x.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55@4x.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7@2x.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7@3x.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7@4x.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/react-navigation/elements/search-icon.286d67d3f74808a60a78d3ebf1a5fb57.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/sitemap.412dd9275b6b48ad28f5e3d81bb1f626.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/unmatched.20e71bdf79e3a97bf55fd9e164041578.png","/fitapp/favicon.ico","/fitapp/icon-192.png","/fitapp/icon-512.png","/fitapp/icon-maskable-512.png","/fitapp/manifest.webmanifest"];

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
  if (url.hostname === 'raw.githubusercontent.com' || url.hostname.endsWith('tile.openstreetmap.org') || url.hostname === 'server.arcgisonline.com') {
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
