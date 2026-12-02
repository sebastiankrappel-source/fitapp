// Automatisch erzeugt von scripts/pwa.mjs
const VERSION = '8768ece5ed';
const BASE = '/fitapp/';
const APP_CACHE = 'fitapp-' + VERSION;
const IMG_CACHE = 'fitapp-bilder';
const FILES = ["/fitapp/","/fitapp/_expo/static/js/web/[id]-246a7c58c2913a0027345936a001edcb.js","/fitapp/_expo/static/js/web/[id]-454e657b64eefc2123d525e6bc5592f6.js","/fitapp/_expo/static/js/web/[id]-7351d1c1a691c14fba0ea3765a786a1a.js","/fitapp/_expo/static/js/web/[name]-39ccb2facda7f699a87319f80da83377.js","/fitapp/_expo/static/js/web/[name]-55fc7f41e7ed3acfba7ef8e8706b1ffe.js","/fitapp/_expo/static/js/web/__common-ccdc84c60e368eab9dea629bc8caf91f.js","/fitapp/_expo/static/js/web/__expo-metro-runtime-b6df207378fad70f7d5676de945fdb11.js","/fitapp/_expo/static/js/web/_layout-a82baf7f2c0ccdfebbc2f20884a52f20.js","/fitapp/_expo/static/js/web/_layout-e4b3e929c99b3e16ac3dc1772251ba8a.js","/fitapp/_expo/static/js/web/entry-dfd66c8f4e7307c5a3ef509e3af2fef9.js","/fitapp/_expo/static/js/web/exercises-9377297d7a99a3436486da823d50dbd1.js","/fitapp/_expo/static/js/web/history-0ca2cab1d45c181398f5b3b5dbd43b6b.js","/fitapp/_expo/static/js/web/index-60ec43f4878d49979e71815f2b733eec.js","/fitapp/_expo/static/js/web/nutrition-066c7a113d1aa6d84f12242ddf9cf813.js","/fitapp/_expo/static/js/web/plans-81a2b8c0f0d443b29ad15a71879b021f.js","/fitapp/_expo/static/js/web/profile-c6e7f4a6590b62164638d780467ed337.js","/fitapp/_expo/static/js/web/record-098f69288c6850e6a5c926b779ac4e49.js","/fitapp/_expo/static/js/web/stats-7d7bf21d16344c2560725645741bf772.js","/fitapp/_expo/static/js/web/training-afea8b86054d4e21f6f86c77cfcaced9.js","/fitapp/apple-touch-icon.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Ionicons.b4eb097d35f44ed943676fd56f6bdc51.ttf","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/MaterialCommunityIcons.6e435534bd35da5fef04168860a9b8fa.ttf","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/arrow_down.017bc6ba3fc25503e5eb5e53826d48a8.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/error.d1ea1496f9057eb392d5bbf3732a61b7.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/file.19eeb73b9593a38f8e9f418337fc7d10.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/forward.d8b800c443b8972542883e0b9de2bdc6.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/pkg.ab19f4cbc543357183a20571f68380a3.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/react-navigation/elements/back-icon-mask.0a328cd9c1afd0afe8e3b1ec5165b1b4.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/react-navigation/elements/back-icon.35ba0eaec5a4f5ed12ca16fabeae451d.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55@2x.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55@3x.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55@4x.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7@2x.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7@3x.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7@4x.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/react-navigation/elements/search-icon.286d67d3f74808a60a78d3ebf1a5fb57.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/sitemap.412dd9275b6b48ad28f5e3d81bb1f626.png","/fitapp/assets/___tmp/claude-0/-home-user/aff3bce2-f90e-5ac1-bc5d-05c1d0a0ebaf/scratchpad/work/fitapp/node_modules/expo-router/assets/unmatched.20e71bdf79e3a97bf55fd9e164041578.png","/fitapp/favicon.ico","/fitapp/icon-192.png","/fitapp/icon-512.png","/fitapp/icon-maskable-512.png","/fitapp/manifest.webmanifest"];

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
  if (url.hostname === 'raw.githubusercontent.com' || url.hostname.endsWith('tile.openstreetmap.org')) {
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
