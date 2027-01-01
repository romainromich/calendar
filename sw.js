const V = '154';
const CACHE = 'calendar-v' + V;
// страница календаря — в app/, а в корне теперь презентация
const FILES = ['./app/', './app/index.html', './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './badge-96.png']
  .concat(['style.css', 'parse.js', 'app.js', 'notify.js', 'sync.js', 'push.js', 'backup.js', 'prep.js', 'voice.js', 'review.js', 'offline.js', 'focus.js', 'cloudsync.js', 'boot.js', 'ny.js', 'tilt.js', 'native.js', 'splash.js', 'schedimport.js', 'daynotes.js', 'move.js', 'account.js', 'select.js', 'time.js', 'date.js', 'bg.js', 'glass.js', 'nudge.js', 'guide.js', 'wp-thumbs.webp'].map((f) => './' + f + '?v=' + V));
// по одному файлу: если какого-то нет (ещё не загружен на GitHub), остальное всё равно сохранится и сайт откроется без сети
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(FILES.map((f) => c.add(new Request(f, { cache: 'reload' })).catch(() => {})))));
  self.skipWaiting();
});
// удаляем только файлы прошлых версий: calendar-user (свой фон), push-cfg (напоминания) и site-pages — не наши
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => /^calendar-v\d/.test(k) && k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});
// Без сети запрос в интернет может висеть десятки секунд (режим «в самолёте» на Windows) — тогда окно
// так и остаётся пустым. Поэтому: файлы с ?v= берём сразу из сохранённого (внутри версии они не меняются),
// страницу — из сети, но ждём её не дольше 3 секунд, а если система говорит «нет сети» — не ждём вовсе.
const NET_WAIT = 3000;
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  const fromCache = () => caches.match(req)
    .then((r) => r || caches.match(req, { ignoreSearch: true }))
    .then((r) => r || (req.mode === 'navigate' ? caches.match('./app/index.html').then((x) => x || caches.match('./app/')) : undefined));
  const keep = (r) => { if (r && r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return r; };
  if (url.searchParams.has('v')) {
    e.respondWith(caches.match(req).then((r) => r || fetch(req).then(keep).catch(() => fromCache())));
    return;
  }
  if (self.navigator && self.navigator.onLine === false) {
    e.respondWith(fromCache().then((r) => r || fetch(req).then(keep)));
    return;
  }
  e.respondWith(new Promise((resolve) => {
    let done = false;
    const finish = (r) => { if (!done && r) { done = true; resolve(r); } };
    const net = fetch(req, { cache: 'no-cache' }).then(keep);
    const timer = setTimeout(() => { fromCache().then(finish); }, NET_WAIT);
    net.then((r) => { clearTimeout(timer); finish(r); }, () => { clearTimeout(timer); fromCache().then((r) => finish(r || Response.error())); });
  }));
});

self.addEventListener('push', (e) => {
  e.waitUntil((async () => {
    let items = [];
    const c = await caches.open('push-cfg');
    const u = (n) => new URL(n, self.registration.scope).href;
    const read = async (n, def) => { try { const r = await c.match(u(n)); return r ? await r.json() : def; } catch (err) { return def; } };
    const shown = await read('push-shown.json', {});
    try {
      const cfg = await read('push-cfg.json', null);
      if (cfg) {
        // текст напоминания сервер отдаёт только хозяину устройства — по токену
        const d = await fetch(cfg.url + '/due?id=' + encodeURIComponent(cfg.id), { headers: cfg.token ? { 'X-Cal-Token': cfg.token } : {} });
        items = (await d.json()).items || [];
      }
    } catch (err) { /* сервер не ответил — возьмём текст из копии расписания */ }
    const now = Date.now();
    if (!items.length) {
      const local = await read('push-items.json', []);
      items = local.filter((i) => i.at <= now + 2 * 60000 && i.at >= now - 20 * 60000 && !shown[i.k]);
    }
    items = items.filter((i) => !i.k || !shown[i.k]);
    if (!items.length) items = [{ title: 'My Calendar', body: 'Откройте приложение, чтобы увидеть напоминание' }];
    items.forEach((i) => { if (i.k) shown[i.k] = now; });
    Object.keys(shown).forEach((k) => { if (now - shown[k] > 3 * 86400000) delete shown[k]; });
    await c.put(u('push-shown.json'), new Response(JSON.stringify(shown)));
    await Promise.all(items.map(notify));
    await news(c, u, read).catch(() => {});
  })());
});
// Новинка: раз уж пуш разбудил нас, заодно смотрим news.json — не чаще раза в 12 часов и не ночью.
// Что человек уже видел и можно ли с ним на «ты», страница записала в news-cfg.json (nudge.js).
async function news(c, u, read) {
  const cfg = await read('news-cfg.json', null), hour = new Date().getHours();
  if (!cfg || !cfg.on || hour < 10 || hour >= 21 || Date.now() - (cfg.at || 0) < 12 * 3600000) return;
  const put = () => c.put(u('news-cfg.json'), new Response(JSON.stringify(cfg)));
  cfg.at = Date.now();
  await put();
  const r = await fetch(new URL('../news.json', self.registration.scope).href, { cache: 'no-store' });
  const n = r.ok ? await r.json() : null;
  if (!n || typeof n.v !== 'number' || !n.title || n.v <= (cfg.seen || 0)) return;
  cfg.seen = n.v;
  await put();
  const joke = cfg.joke && n.jokeTitle;
  await self.registration.showNotification(String(joke ? n.jokeTitle : n.title).slice(0, 60), { body: String((joke ? n.jokeBody : n.body) || '').slice(0, 120), icon: 'icon-192.png', badge: 'badge-96.png', tag: 'news', data: {} });
}

/* ---------- вид уведомления и кнопки «Отложить на 10 мин» / «Открыть» ---------- */
const SNOOZE = 10;
const pad = (n) => (n < 10 ? '0' : '') + n;
function hhmm(ms) { const d = new Date(ms); return d.getHours() + ':' + pad(d.getMinutes()); }
function dur(m) { return m < 60 ? m + ' мин' : Math.floor(m / 60) + ' ч' + (m % 60 ? ' ' + (m % 60) + ' мин' : ''); }
// текст считаем в момент показа: после «Отложить» или задержки пуша «через 10 мин» уже неверно
function bodyOf(i) {
  if (!i.start) return i.body || '';
  const left = Math.round((i.start - Date.now()) / 60000);
  const when = left > 0 ? 'Через ' + dur(left) + ', в ' + hhmm(i.start) : left === 0 ? 'Начинается сейчас, в ' + hhmm(i.start) : 'Началось в ' + hhmm(i.start);
  return when + (i.info ? ' · ' + i.info : '');
}
function notify(i) {
  const real = !!(i.k || i.start);
  return self.registration.showNotification(i.title, {
    body: bodyOf(i), icon: 'icon-192.png', badge: 'badge-96.png', tag: i.k || (i.title + '|' + i.body),
    data: { k: i.k, title: i.title, body: i.body, start: i.start, info: i.info },
    actions: real ? (/^n\|(?!habit)/.test(i.k || '') ? [] : [{ action: 'snooze', title: 'Отложить на ' + SNOOZE + ' мин' }]).concat({ action: 'open', title: 'Открыть' }) : []
  });
}
// сообщения от календаря (nudge.js) открывают своё: привычки, итоги недели, нужный день
async function focusApp(k) {
  const nudge = /(?:^|\|)n\|/.test(k || '');
  const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const c of list) if ('focus' in c) { if (nudge) c.postMessage({ type: 'nudge', k }); return c.focus(); }
  return self.clients.openWindow(self.registration.scope + (nudge ? '#nudge=' + encodeURIComponent(k) : ''));
}
async function snooze(d) {
  const at = Date.now() + SNOOZE * 60000, item = { k: d.k || d.title, at, title: d.title, body: d.body, start: d.start, info: d.info };
  // 1) сервер пришлёт снова через 10 минут, даже если приложение закрыто
  try {
    const c = await caches.open('push-cfg');
    const r = await c.match(new URL('push-cfg.json', self.registration.scope).href);
    const cfg = r ? await r.json() : null;
    if (cfg && cfg.id) {
      const res = await fetch(cfg.url + '/snooze', { method: 'POST', headers: { 'Content-Type': 'text/plain', 'X-Cal-Token': cfg.token || '' }, body: JSON.stringify({ id: cfg.id, item }) });
      if (res.ok) return;
    }
  } catch (err) { /* нет связи — попробуем через открытое приложение */ }
  // 2) без сервера — таймер в открытом приложении
  const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  if (list.length) { list.forEach((c) => c.postMessage({ type: 'snooze', item })); return; }
  await self.registration.showNotification('Не получилось отложить', { body: 'Нет связи с сервером. ' + d.title + (d.start ? ' — в ' + hhmm(d.start) : ''), icon: 'icon-192.png', badge: 'badge-96.png', tag: 'snooze-fail' });
}
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const d = e.notification.data || {};
  e.waitUntil(e.action === 'snooze' ? snooze(d) : focusApp(d.k));
});
// открытое приложение показывает свои напоминания тоже через сервис-воркер — с теми же кнопками
self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'notify' && e.data.item) e.waitUntil(notify(e.data.item));
});
