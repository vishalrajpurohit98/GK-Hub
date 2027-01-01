// Offline worker for the merged app, Tech and GK (website only; the Android app carries its own files).
// Pages load from the saved copy straight away. A newer copy is looked for behind the scenes, at most
// once every ten minutes, and all the app's files are replaced together so they always match each other.
const CACHE = 'gk-hub-v3';
// The app itself: the page, its settings, and each track's script, data and styles.
const APP = ['./', 'config.js', 'manifest.webmanifest',
  'app/gk.js', 'app/gk.json', 'app/gk-base.css', 'app/gk-plus.css',
  'app/tech.js', 'app/tech.json', 'app/tech-base.css', 'app/tech-plus.css'];
// Saved once and kept: these never change under the same name. After changing an icon or a font, raise the number in CACHE.
const SHELL = [...APP, 'icons/icon-192.png', 'icons/icon.svg',
  'vendor/firebase/firebase-app.js', 'vendor/firebase/firebase-auth.js', 'vendor/firebase/firebase-firestore.js',
  'vendor/ajax_libs_xlsx_0.18.5_xlsx.full.min.js', 'vendor/ajax_libs_jszip_3.10.1_jszip.min.js',
  'vendor/ajax_libs_jspdf_2.5.1_jspdf.umd.min.js', 'vendor/ajax_libs_jspdf-autotable_3.8.2_jspdf.plugin.autotable.min.js'];
const CHECK_EVERY = 10 * 60 * 1000;
const abs = u => new URL(u, self.registration.scope).href;
const APP_KEYS = APP.map(abs), STAMP = abs('__checked');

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

// What the server says identifies this version of a file. Empty when the server gives nothing to go by.
const mark = r => r ? (r.headers.get('etag') || [r.headers.get('last-modified'), r.headers.get('content-length')].filter(Boolean).join('/')) : '';
async function differs(old, res) {
  if (!old) return true;
  const a = mark(old), b = mark(res);
  if (a && b) return a !== b;
  return await old.clone().text() !== await res.clone().text();   // no version marks: compare the contents
}

// Look for a newer copy of the app. Nothing is replaced unless every file arrived, so the page, the scripts
// and the data never come from different versions. Open pages are told when something changed.
let checking = null;
function checkForUpdate() {
  return checking || (checking = (async () => {
    const cache = await caches.open(CACHE);
    const last = await cache.match(STAMP);
    if (last && Date.now() - (+await last.text() || 0) < CHECK_EVERY) return;
    await cache.put(STAMP, new Response(String(Date.now())));
    const got = await Promise.all(APP_KEYS.map(async key => {
      const res = await fetch(key, { cache: 'no-cache' });
      if (!res.ok || res.redirected) throw new Error('fetch ' + key);
      return { key, res, changed: await differs(await cache.match(key), res) };
    }));
    const changed = got.filter(x => x.changed);
    if (!changed.length) return;
    await Promise.all(changed.map(x => cache.put(x.key, x.res)));
    await tellPages();
  })().catch(() => {}).then(() => { checking = null; }));
}

// Any other file: from the saved copy if there is one, otherwise fetched and saved.
async function saved(key, request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(key);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok && !res.redirected && res.type === 'basic') cache.put(key, res.clone()).catch(() => {});
  return res;
}

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/__/')) return;
  const page = e.request.mode === 'navigate';
  const key = page ? abs('./') : url.href.split('#')[0];
  if (page) e.waitUntil(checkForUpdate());
  e.respondWith(saved(key, e.request));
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
    if (!own) return oOn ? (kind === 'native' ? null : { title: name, body: 'All done for today ✓' }) : { title: name, body: 'Time for today’s study — 15 minutes keeps it fresh.' };
    if (!work(own)) return kind === 'native' ? null : { title: name, body: 'Day ' + own.day + ': all done for today ✓' };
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
