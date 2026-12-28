// GK Hub offline worker (website only; the Android app carries its own files).
// Pages load from the saved copy straight away while a fresh copy is fetched behind the scenes.
const CACHE = 'gk-hub-v1';
const SHELL = ['./', 'config.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon.svg',
  'vendor/firebase/firebase-app.js', 'vendor/firebase/firebase-auth.js', 'vendor/firebase/firebase-firestore.js',
  'vendor/ajax_libs_xlsx_0.18.5_xlsx.full.min.js', 'vendor/ajax_libs_jszip_3.10.1_jszip.min.js',
  'vendor/ajax_libs_jspdf_2.5.1_jspdf.umd.min.js', 'vendor/ajax_libs_jspdf-autotable_3.8.2_jspdf.plugin.autotable.min.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  // Keep 'gk-reminder': the page stores the daily reminder there.
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith('gk-hub-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function tellPages() {
  for (const c of await self.clients.matchAll({ type: 'window' })) c.postMessage({ type: 'updated' });
}

// Fetch a fresh copy, save it, and tell open pages if an app file changed.
async function refresh(key, watch) {
  const cache = await caches.open(CACHE);
  const old = await cache.match(key);
  const res = await fetch(key, { cache: 'no-cache' });
  if (!res.ok || res.redirected) return res;
  const copy = res.clone(), forText = watch && old ? res.clone() : null;
  const before = forText ? await old.text() : null;
  const changed = forText ? before !== await forText.text() : false;
  await cache.put(key, copy);
  if (changed) await tellPages();
  return res;
}

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/__/')) return;
  const page = e.request.mode === 'navigate';
  const key = page ? new URL('./', self.registration.scope).href : url.href.split('#')[0];
  // Library files carry their version in the name, so the saved copy is final.
  const fixed = url.pathname.includes('/vendor/ajax') || url.pathname.includes('/vendor/npm');
  const cached = caches.open(CACHE).then(c => c.match(key));
  const fresh = cached.then(hit => (hit && fixed) ? hit : refresh(key, page || url.pathname.endsWith('/config.js')));
  e.waitUntil(fresh.catch(() => {}));
  e.respondWith(cached.then(hit => hit || fresh));
});

// ---------- Daily study reminder (browsers that support background sync)
async function dailyReminder() {
  const c = await caches.open('gk-reminder');
  const r = await c.match('./__reminder.json');
  if (!r) return;
  const p = await r.json();
  const now = new Date(), pad = n => String(n).padStart(2, '0');
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const [h, m] = String(p.time || '20:00').split(':').map(Number);
  if (!p.on || p.last === today || now.getHours() * 60 + now.getMinutes() < h * 60 + m) return;
  const d = (p.days || {})[today];
  let title = 'GK Hub', body = 'Time for today’s study — 15 minutes keeps it fresh.';
  if (p.plan && d) {
    title = `GK Hub · Day ${d.day}`;
    body = !d.n && !d.r && !d.t ? 'All done for today ✓ — a quick flashcard round?'
      : [d.n ? `${d.n} new chapter${d.n > 1 ? 's' : ''}` : '', d.r ? `${d.r} revision${d.r > 1 ? 's' : ''}` : '', d.t ? 'a test' : ''].filter(Boolean).join(' + ') + ' today';
  }
  await self.registration.showNotification(title, { body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'gk-daily', data: { url: './#timetable' } });
  p.last = today;
  await c.put('./__reminder.json', new Response(JSON.stringify(p), { headers: { 'Content-Type': 'application/json' } }));
}
self.addEventListener('periodicsync', e => { if (e.tag === 'gk-daily') e.waitUntil(dailyReminder()); });

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async ws => {
    for (const w of ws) { try { await w.navigate(url); return w.focus(); } catch (err) {} }
    return self.clients.openWindow(url);
  }));
});
