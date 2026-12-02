// Automatisch erzeugt von scripts/pwa.mjs
const VERSION = 'e4eb9721db';
const BASE = '/fitapp/';
const APP_CACHE = 'fitapp-' + VERSION;
const IMG_CACHE = 'fitapp-bilder';
const FILES = ["/fitapp/","/fitapp/_expo/static/js/web/[id]-1e971611c9c617fd00a2d36c25d5a77f.js","/fitapp/_expo/static/js/web/[id]-a023bde3edeb6eef9b024d21dc335cd2.js","/fitapp/_expo/static/js/web/[id]-c6caccfca3f41dfc99459dc87594413d.js","/fitapp/_expo/static/js/web/[name]-d41a1de2b8787efa16141e348a07adab.js","/fitapp/_expo/static/js/web/[name]-fdb8e18d375cc27990201209488e4bd7.js","/fitapp/_expo/static/js/web/[type]-030668a51b1d70201466a169450bf75c.js","/fitapp/_expo/static/js/web/__common-c46a38ae913927172dd00d1ed5e8c704.js","/fitapp/_expo/static/js/web/__expo-metro-runtime-b6df207378fad70f7d5676de945fdb11.js","/fitapp/_expo/static/js/web/_layout-4c1d26c28b0013ec797701663f46b91f.js","/fitapp/_expo/static/js/web/_layout-f394eebd2e869813da86e966d0ec3285.js","/fitapp/_expo/static/js/web/entry-6ea4df5e8b9f9ff989d93ec27b99b64b.js","/fitapp/_expo/static/js/web/exercises-686442e726a5eb9927a1f2d4109e8c82.js","/fitapp/_expo/static/js/web/history-dd98d2f422fcb845d885381280030e9f.js","/fitapp/_expo/static/js/web/index-ff7e629fc67bc9abe6761a4b4dd3d0d3.js","/fitapp/_expo/static/js/web/nutrition-253276a16fe21248baf5967097708e02.js","/fitapp/_expo/static/js/web/plans-a329854500ccc6e2ff47c9e77d53b4f2.js","/fitapp/_expo/static/js/web/profile-530ead185797d604f340222238c00ff2.js","/fitapp/_expo/static/js/web/record-febe3d4f62607592a0a254d8194ed89e.js","/fitapp/_expo/static/js/web/stats-da2c863135fc1d98cd83f343e4e167f6.js","/fitapp/_expo/static/js/web/training-ff47990e0d1a73459a4c1090f3fe7b8b.js","/fitapp/apple-touch-icon.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Ionicons.b4eb097d35f44ed943676fd56f6bdc51.ttf","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/MaterialCommunityIcons.6e435534bd35da5fef04168860a9b8fa.ttf","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/arrow_down.017bc6ba3fc25503e5eb5e53826d48a8.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/error.d1ea1496f9057eb392d5bbf3732a61b7.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/file.19eeb73b9593a38f8e9f418337fc7d10.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/forward.d8b800c443b8972542883e0b9de2bdc6.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/pkg.ab19f4cbc543357183a20571f68380a3.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/react-navigation/elements/back-icon-mask.0a328cd9c1afd0afe8e3b1ec5165b1b4.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/react-navigation/elements/back-icon.35ba0eaec5a4f5ed12ca16fabeae451d.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55@2x.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55@3x.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55@4x.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7@2x.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7@3x.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7@4x.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/react-navigation/elements/search-icon.286d67d3f74808a60a78d3ebf1a5fb57.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/sitemap.412dd9275b6b48ad28f5e3d81bb1f626.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/unmatched.20e71bdf79e3a97bf55fd9e164041578.png","/fitapp/favicon.ico","/fitapp/icon-192.png","/fitapp/icon-512.png","/fitapp/icon-maskable-512.png","/fitapp/manifest.webmanifest"];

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
