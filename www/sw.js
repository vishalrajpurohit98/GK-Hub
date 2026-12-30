// Offline worker for the merged app, Tech and GK (website only; the Android app carries its own files).
// Pages load from the saved copy straight away while a fresh copy is fetched behind the scenes.
const CACHE = 'gk-hub-v2';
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
// The page that was open last stores its own timetable days and what it knows of the other side.
// remindText is the same function as in the page (see the hub loader in index.html): keep the two alike.
function line(x) { return [x.n ? x.n + ' new chapter' + (x.n > 1 ? 's' : '') : '', x.r ? x.r + ' revision' + (x.r > 1 ? 's' : '') : '', x.t ? 'a test' : ''].filter(Boolean).join(' + '); }
function mins(x) { return (x.n || 0) * 25 + (x.r || 0) * 8 + (x.t ? 15 : 0); }
function work(x) { return !!(x && (x.n || x.r || x.t)); }
function remindText(name, ownLabel, own, o, ds, kind) {
  const oOn = !!(o && o.plan), od = oOn && o.days ? o.days[ds] : null, end = n => kind === 'native' ? ' · about ' + n + ' min' : ' today';
  if (!work(od)) {
    if (!own) return oOn ? (kind === 'native' ? null : { title: name, body: 'All done for today ✓ — a quick flashcard round?' }) : { title: name, body: 'Time for today’s study — 15 minutes keeps it fresh.' };
    if (!work(own)) return kind === 'native' ? null : { title: name, body: 'Day ' + own.day + ': all done for today ✓ — a quick flashcard round?' };
    return { title: name + ' · Day ' + own.day, body: line(own) + end(mins(own)) };
  }
  if (!work(own)) return { title: name, body: o.label + ': ' + line(od) + end(mins(od)) };
  return { title: name, body: ownLabel + ': ' + line(own) + ' · ' + o.label + ': ' + line(od) + end(mins(own) + mins(od)) };
}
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
  const msg = remindText(p.name || 'Study Hub', p.side || 'GK', p.plan && d ? d : null, p.other || null, today, 'text');
  await self.registration.showNotification(msg.title, { body: msg.body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'gk-daily', data: { url: './#timetable' } });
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
