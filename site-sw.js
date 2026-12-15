/* Сервис-воркер сайта-презентации и страниц документов.
   Хостинг (Timeweb App Platform, статический сайт) не даёт задать заголовки кэша, и браузер сам решает,
   сколько держать старую страницу. Здесь каждая страница сайта перед показом сверяется с сервером
   (условный запрос по ETag: если не менялась — приходит короткий ответ 304), а без сети показывается
   последняя сохранённая копия. Календарь /app/ сюда не относится: у него свой сервис-воркер sw.js. */
const CACHE = 'site-pages';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET' || r.mode !== 'navigate') return;
  const u = new URL(r.url);
  if (u.origin !== self.location.origin || u.pathname.startsWith('/app')) return;
  e.respondWith(
    fetch(new Request(r, { cache: 'no-cache' })).then((res) => {
      if (res.ok && res.type === 'basic') {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(u.origin + u.pathname, copy)).catch(() => {});
      }
      return res;
    }).catch(() => caches.open(CACHE).then((c) => c.match(u.origin + u.pathname)).then((hit) => hit || Response.error()))
  );
});
