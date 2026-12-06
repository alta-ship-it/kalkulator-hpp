// Service worker Pandera: aplikasi tetap bisa dibuka tanpa internet.
// - Halaman, katalog.json, ikon: ambil dari internet dulu (selalu versi terbaru), kalau offline pakai simpanan terakhir.
// - jsPDF, pdf-lib, font: alamatnya sudah berversi, jadi pakai simpanan dulu.
// - Sinkron ke Google (script.google.com) tidak disentuh.
var CACHE = 'pandera-v1';
var INTI = ['./', './index.html', './manifest.webmanifest', './katalog.json', './pandera-192.png', './pandera-512.png', './pandera-touch-icon.png',
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.all(INTI.map(function (u) { return c.add(new Request(u, { cache: 'reload' })).catch(function () {}); }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

function simpan(req, res) {
  if (res && (res.ok || res.type === 'opaque')) { var cp = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, cp); }); }
  return res;
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  var sendiri = url.origin === self.location.origin;
  var berversi = /^(cdnjs\.cloudflare\.com|fonts\.googleapis\.com|fonts\.gstatic\.com)$/.test(url.hostname);
  if (!sendiri && !berversi) return;

  if (berversi) {
    e.respondWith(caches.match(req).then(function (r) { return r || fetch(req).then(function (res) { return simpan(req, res); }); }));
    return;
  }
  // Milik sendiri: internet dulu. katalog.json?v=... disimpan tanpa query supaya tetap ketemu saat offline.
  var kunci = url.pathname.endsWith('katalog.json') ? new Request(url.origin + url.pathname) : req;
  e.respondWith(fetch(req).then(function (res) { return simpan(kunci, res); }).catch(function () {
    return caches.match(kunci, { ignoreSearch: true }).then(function (r) {
      return r || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error());
    });
  }));
});
