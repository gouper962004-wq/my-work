// Service worker: เก็บไฟล์ของแอปไว้ในเครื่อง เพื่อให้เปิดเร็วและเปิดได้แม้สัญญาณไม่ดี
// ข้อมูลจาก Asana ไม่ถูกเก็บที่นี่ (ดึงสดทุกครั้ง)
const VERSION = 'ut-v23';
const SHELL = [
  './', './index.html', './app.css', './i18n.js', './i18n-dict.js', './app.js', './team.js', './stations.js', './onedrive.js', './fx.js', './kuro.js', './game.js', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/favicon-32.png',
  './img/kuro-hero.png', './img/k/k-idle.jpg', './img/k/k-party.jpg', './img/kuro-mine.png', './img/kuro-team.png', './img/kuro-station.png',
  './img/kuro-cloud.png', './img/kuro-working.png',
  './img/i-overdue.png', './img/i-due14.png', './img/i-due30.png', './img/i-done14.png', './img/i-pile.png',
  './img/i-mine.png', './img/i-overview.png', './img/i-station.png', './img/i-op2026.png', './img/i-working.png', './img/i-active.png', './img/i-subproj.png', './img/i-risk.png', './img/i-files.png', './img/i-odopen.png', './img/i-mail.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  // เฉพาะไฟล์ของแอปเอง (ไม่ยุ่งกับ Asana / Microsoft)
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  // วิดีโอคุโระ: ให้เบราว์เซอร์โหลดเอง (รองรับการเล่นแบบสตรีมบน iPhone)
  if (/\.(mp4|mp3)$/.test(url.pathname)) return;
  // โหลดจากเน็ตก่อน ถ้าไม่มีเน็ตค่อยใช้ของที่เก็บไว้
  e.respondWith(
    fetch(req, { cache: 'no-cache' }).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html')))
  );
});
