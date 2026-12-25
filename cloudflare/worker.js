/* Сервер push-уведомлений для календаря (Cloudflare Worker).
   Хранит подписки и расписание напоминаний в KV (привязка с именем KV),
   раз в минуту (Cron Trigger) отправляет push без содержимого; сервис-воркер
   приложения забирает текст через /due и показывает уведомление.
   Ещё хранит зашифрованную копию данных календаря для синхронизации устройств
   (/data): сервер видит только хэш ключа и шифротекст, расшифровать его не может.
   Пользователи: владелец входит секретом OWNER, остальные — по коду приглашения,
   который владелец создаёт в приложении; у каждого свой токен и свой дневной лимит распознаваний.
   KV по ключам: acl — пользователи и приглашения; u:<хэш токена> — пользователь; idx — список устройств;
   sub:<id> — подписка и расписание устройства; f:<id> — что уже отправлено; due:<id> — тексты для показа;
   ai:<uid>:<день> — сколько картинок распознано; aih:<uid>:<хэш картинки> — эта картинка уже посчитана;
   d:<id> — зашифрованные данные синхронизации (с uid владельца записи); dq:<uid> — какие d:<id> принадлежат человеку. */
// сайт и Android-приложение (Capacitor открывает страницу как https://localhost)
const ALLOWED = ['https://prosto-skazhite-kogda.ru', 'https://www.prosto-skazhite-kogda.ru', 'https://romainromich-calendar-7779.twc1.net', 'https://romainromich.github.io', 'https://localhost'];
const SUBJECT = 'https://prosto-skazhite-kogda.ru/';
const WINDOW = 15 * 60 * 1000;      // опоздавшие больше чем на 15 минут не отправляются
const MAX_ITEMS = 150;
const MAX_DEVICES = 6;              // устройств с push на одного человека
const MAX_SUBS = 300;               // всего устройств на сервере
const AI_USER_DAY = 20;             // картинок в день на человека (можно поменять переменной AI_USER_LIMIT)
const MAX_DATA = 4 * 1024 * 1024;   // зашифрованные данные одного календаря
const MAX_DATA_IDS = 4;             // сколько разных ключей синхронизации может завести один человек (владелец — 10)
const MAX_BODY = 256 * 1024;        // обычные запросы: расписание до 150 напоминаний с текстом
const PUSH_TIMEOUT = 8000;          // сервер push не ответил за 8 с — считаем, что не отправлено

/* Распознавание расписания по картинке (Workers AI, привязка AI в настройках воркера).
   chat — модели с картинкой в сообщении (OpenAI-формат), image — Llama 3.2 Vision (картинка отдельным полем). */
const AI_MODELS = {
  '@cf/meta/llama-4-scout-17b-16e-instruct': 'chat',
  '@cf/google/gemma-4-26b-a4b-it': 'chat',
  '@cf/qwen/qwen3.8-27b': 'chat',
  '@cf/moondream/moondream3.1-9B-A2B': 'chat',
  '@cf/meta/llama-3.2-11b-vision-instruct': 'image'
};
const MAX_IMAGE = 3 * 1024 * 1024;
const SCHEDULE_PROMPT = 'Ты извлекаешь расписание учебных занятий с изображения. Верни ТОЛЬКО JSON без пояснений и без markdown, строго в формате ' +
  '{"lessons":[{"day":1,"start":"09:00","end":"10:20","title":"","kind":"","room":"","teacher":"","weeks":"all"}]}. ' +
  'day: 1 — понедельник … 7 — воскресенье. start и end: время в формате ЧЧ:ММ. title: название дисциплины полностью, как написано. ' +
  'kind: вид занятия словом (лекция, практика, лабораторная, семинар, консультация, экзамен) — сокращения Лек, Пр, Лаб, Сем раскрывай; если не указан — пустая строка. ' +
  'room: аудитория как написано, без слова «ауд.». teacher: преподаватель как написано. ' +
  'weeks: "odd" — только нечётные недели (нечёт, I, числитель), "even" — только чётные (чёт, II, знаменатель), иначе "all". ' +
  'Если в одной ячейке две разные пары для чётной и нечётной недели — это два объекта. Каждое занятие — отдельный объект. Не выдумывай: чего нет на изображении — пустая строка.';
// v2: сначала оси таблицы (дни и время), потом занятия по дням — против путаницы столбцов
const SCHEDULE_PROMPT_V2 = 'Ты извлекаешь расписание учебных занятий с изображения и возвращаешь ТОЛЬКО JSON, без пояснений и без markdown.\n' +
  'Действуй по шагам.\n' +
  'Шаг 1. Найди оси. Определи, где на изображении дни недели (заголовки столбцов, строк или разделов) и где время пар. Запиши их в "axes".\n' +
  'Шаг 2. Пройди дни по порядку. Для каждого дня перечисли занятия только из ЕГО столбца (строки, раздела). День занятия определяй по заголовку столбца, под которым стоит текст, а не по соседним ячейкам. Пустой столбец — пустой список.\n' +
  'Шаг 3. Время занятия бери из строки (или подписи), на уровне которой оно стоит. Если указан номер пары и время — используй время.\n' +
  'Недели: если ячейка разделена на верх и низ с подписями «числитель/знаменатель», «чёт/нечёт», «I/II» или похожими — верхняя или помеченная «числитель», «нечёт», «I» половина это "odd", «знаменатель», «чёт», «II» это "even". ' +
  'Текст, занимающий всю ячейку целиком, или одинаковый в обеих половинах — "all". Две разные пары в одной ячейке — два объекта.\n' +
  'Поля: title — название дисциплины полностью; kind — вид словом (лекция, практика, лабораторная, семинар, консультация, экзамен), сокращения Лек, Пр, Лаб, Сем раскрывай; room — аудитория как написано (например «3223 ОМС», «1202 м», «А-305»), без слова «ауд.»; teacher — преподаватель как написано. Чего нет на изображении — пустая строка, ничего не выдумывай.\n' +
  'Если у дня на изображении видна дата (например «25 ноября», «25.11», «Вт, 25.11»), добавь в объект дня поле "date" в формате "ДД.ММ"; если даты нет — не добавляй.\n' +
  'Формат ответа строго: {"axes":{"days":["Понедельник","…"],"times":["09:00-10:20","…"]},"days":[{"day":1,"date":"25.11","lessons":[{"start":"09:00","end":"10:20","title":"","kind":"","room":"","teacher":"","weeks":"all"}]}]}. day: 1 — понедельник … 7 — воскресенье.';
// бесплатные 10 000 нейронов в день — общие на весь сервер; обнуляются в 00:00 UTC (03:00 по Москве)
function aiError(e, json) {
  const m = String(e && e.message || e);
  if (/4006|daily free allocation|neurons/i.test(m)) return json({ error: 'quota', message: 'Лимит нейросети на сервере на сегодня исчерпан. Он обновится в 03:00 по Москве. Пока можно загрузить Excel, CSV или .ics — они разбираются без нейросети.' }, 429);
  console.error('ai', m);
  return json({ error: 'ai', message: 'Нейросеть не ответила, попробуйте ещё раз или другую модель' }, 502);
}
// проверка запроса до списания лимита: неверная модель или картинка не должна тратить попытку
function aiBad(env, b) {
  if (!env.AI) return ['no-ai', 501, 'К воркеру не подключён Workers AI (привязка AI)'];
  if (!b || !AI_MODELS[b.model]) return ['model', 400];
  if (typeof b.image !== 'string' || !/^data:image\/(png|jpeg|webp);base64,/.test(b.image) || b.image.length > MAX_IMAGE) return ['image', 400];
  return null;
}
async function aiSchedule(env, b, json) {
  const mode = AI_MODELS[b.model];
  const prompt = b.prompt === 'v2' ? SCHEDULE_PROMPT_V2 : SCHEDULE_PROMPT;
  const task = 'Извлеки все занятия с этого изображения расписания.' + (b.hint ? ' Подсказка: ' + String(b.hint).slice(0, 300) : '');
  const input = mode === 'image'
    ? { messages: [{ role: 'system', content: prompt }, { role: 'user', content: task }], image: b.image, max_tokens: 6000, temperature: 0 }
    : { messages: [{ role: 'system', content: prompt }, { role: 'user', content: [{ type: 'text', text: task }, { type: 'image_url', image_url: { url: b.image } }] }], max_tokens: 6000, temperature: 0 };
  const t0 = Date.now();
  let out;
  try { out = await env.AI.run(b.model, input); }
  catch (e) {
    // Llama 3.2 Vision просит один раз принять лицензию Meta
    if (/agree/i.test(String(e && e.message)) && mode === 'image') {
      try { await env.AI.run(b.model, { prompt: 'agree' }); } catch (e3) { /* «спасибо, что согласились» приходит ошибкой */ }
      try { out = await env.AI.run(b.model, input); }
      catch (e2) { return aiError(e2, json); }
    } else return aiError(e, json);
  }
  const text = typeof out === 'string' ? out
    : out && typeof out.response === 'string' ? out.response
    : out && out.response && typeof out.response === 'object' ? JSON.stringify(out.response)
    : out && out.choices && out.choices[0] && out.choices[0].message ? (out.choices[0].message.content || '')
    : JSON.stringify(out);
  // пустой ответ (бывает у Gemma): отдаём, что пришло, чтобы понять причину
  const shown = text && text.trim() ? text : 'ПУСТОЙ ОТВЕТ, пришло: ' + JSON.stringify(out).slice(0, 1500);
  return json({ model: b.model, ms: Date.now() - t0, text: shown, usage: out && out.usage || null });
}

/* Защита. Код доступа задаётся секретом OWNER в настройках воркера (Settings → Variables and Secrets).
   Без секрета сервер не пускает никого: раньше он считал владельцем любого, а это открывало админку всем. */
const TOKEN_HDR = 'X-Cal-Token';
// push отправляется только на серверы браузеров, а не на произвольный адрес
const PUSH_HOSTS = /^https:\/\/(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com|web\.push\.apple\.com)\//;
const LIMIT = { n: 300, ms: 10 * 60 * 1000 };   // записей с одного адреса за 10 минут
const hits = new Map();
function limited(req) {
  const ip = req.headers.get('CF-Connecting-IP') || 'x', now = Date.now();
  let h = hits.get(ip);
  if (!h || now - h.t > LIMIT.ms) { h = { t: now, n: 0 }; hits.set(ip, h); }
  h.n++;
  if (hits.size > 5000) hits.clear();
  return h.n > LIMIT.n;
}
function same(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
const OWNER_USER = { uid: 'owner', name: 'Владелец', owner: true };
const users = new Map();             // кэш токенов в памяти воркера, чтобы не читать KV на каждый запрос
// поколение кода владельца: токены «войти на другом устройстве» владельца привязаны к нему,
// поэтому смена OWNER отключает и их
const ownerGen = (env) => sha('gen:' + env.OWNER);
async function who(req, env) {
  if (!env.OWNER) return null;
  const t = req.headers.get(TOKEN_HDR) || '';
  if (same(t.trim(), env.OWNER.trim())) return OWNER_USER;   // лишний пробел или перевод строки при вставке секрета не мешает
  if (!/^[0-9a-f]{48}$/.test(t)) return null;
  const h = await sha(t), c = users.get(h);
  let u;
  if (c && Date.now() - c.at < 60000) u = c.u;
  else {
    u = await env.KV.get('u:' + h, 'json');
    if (users.size > 2000) users.clear();
    users.set(h, { u, at: Date.now() });
  }
  if (u && u.owner && u.gen !== await ownerGen(env)) return null;   // токен владельца от прежнего OWNER или без отметки
  return u && Object.assign({ h }, u);
}
// тело запроса не больше max байт: сначала по заголовку, потом по факту
async function readBody(req, max) {
  const n = +req.headers.get('Content-Length');
  if (n > max) return { big: true };
  const raw = await req.text();
  return raw.length > max ? { big: true } : { raw };
}
const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((x) => x.toString(16).padStart(2, '0')).join('');
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';   // без похожих O/0, I/1, L
const inviteCode = () => [...crypto.getRandomValues(new Uint8Array(8))].map((x) => ABC[x % ABC.length]).join('');
const today = () => new Date().toISOString().slice(0, 10);   // сутки по UTC — как у квоты Workers AI
async function aiUsed(env, uid) { return +(await env.KV.get('ai:' + uid + ':' + today())) || 0; }
// дневной лимит тестировщика: переменная AI_USER_LIMIT, 0 — распознавание для тестировщиков выключено
const aiLimit = (env) => { const v = String(env.AI_USER_LIMIT ?? '').trim(); return v === '' || isNaN(+v) ? AI_USER_DAY : Math.max(0, Math.round(+v)); };
// людям, получившим код в Telegram-боте, — меньше распознаваний (BOT_AI_LIMIT, по умолчанию 5)
const aiLimitFor = (env, me) => {
  const all = aiLimit(env);
  if (!me.bot) return all;
  const v = String(env.BOT_AI_LIMIT ?? '').trim(), b = v === '' || isNaN(+v) ? 5 : Math.max(0, Math.round(+v));
  return Math.min(all, b);
};
// сколько раз в сутки человек может записать синхронизацию и обновить расписание push (владельца не касается)
const syncLimit = (env) => { const v = String(env.USER_SYNCS ?? '').trim(); return v === '' || isNaN(+v) ? 40 : Math.max(1, Math.round(+v)); };
const schedLimit = (env) => { const v = String(env.USER_SCHEDULES ?? '').trim(); return v === '' || isNaN(+v) ? 60 : Math.max(1, Math.round(+v)); };
const dayCount = (w) => (w && w.d === today() ? w.n : 0);

/* Сообщения владельцу в Telegram через бота: упёрлись в лимит, кончилась квота.
   Каждое — не чаще раза в сутки на ключ. Если хранилище само упёрлось в лимит, помним только в памяти. */
const alerted = new Set();
async function alertOwner(env, key, text) {
  if (!env.BOT_KEY) return;
  const k = key + ':' + today();
  if (alerted.has(k)) return;
  alerted.add(k);
  if (alerted.size > 500) alerted.clear();
  try {
    if (await env.KV.get('al:' + k)) return;
    await env.KV.put('al:' + k, '1', { expirationTtl: 2 * 86400 });
  } catch (e) { /* хранилище недоступно — всё равно сообщаем */ }
  const init = { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Bot-Key': String(env.BOT_KEY).trim() }, body: JSON.stringify({ text }) };
  try {
    // привязка BOT (Service binding) работает всегда; запасной путь через интернет Cloudflare может не пустить (ошибка 1042)
    if (env.BOT) await env.BOT.fetch(new Request(BOT_URL + '/notify', init));
    else await fetch(BOT_URL + '/notify', init);
  } catch (e) { console.error('alert', String(e && e.message || e)); }
}
const BOT_URL = 'https://calendar-bot.efremovr449.workers.dev';
const whoName = (me) => '«' + (me.name || 'без имени') + '» (' + me.uid + ')';
const aiBusy = new Set();
const subsToday = new Map();            // один запрос распознавания на человека за раз (в пределах экземпляра воркера)
async function acl(env) { const a = (await env.KV.get('acl', 'json')) || {}; a.users = a.users || {}; a.inv = a.inv || {}; return a; }
const saveAcl = (env, a) => env.KV.put('acl', JSON.stringify(a));
const joins = new Map();
function joinLimited(req) {           // подбор кодов приглашения: не больше 20 попыток с адреса за 10 минут
  const ip = req.headers.get('CF-Connecting-IP') || 'x', now = Date.now();
  let h = joins.get(ip);
  if (!h || now - h.t > LIMIT.ms) { h = { t: now, n: 0 }; joins.set(ip, h); }
  if (joins.size > 5000) joins.clear();
  return ++h.n > 20;
}

const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const text = (s, n) => String(s == null ? '' : s).slice(0, n);

async function sha(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, 32);
}
/* Устройства. Раньше всё лежало в одном ключе state; когда людей несколько, одновременные записи
   затирали бы друг друга, поэтому у каждого устройства свои ключи, а общий список idx меняется
   только при подписке и отписке. */
async function index(env) {
  let idx = await env.KV.get('idx', 'json');
  if (idx) return idx;
  idx = {};
  const old = await env.KV.get('state', 'json');       // переезд со старой схемы
  if (old && old.subs) {
    for (const [id, u] of Object.entries(old.subs)) {
      await env.KV.put('sub:' + id, JSON.stringify({ sub: u.sub, sch: u.sch || [] }));
      if (u.fired && Object.keys(u.fired).length) await env.KV.put('f:' + id, JSON.stringify(u.fired), { expirationTtl: 172800 });
      idx[id] = { uid: 'owner', t: Date.now() };
    }
    await env.KV.put('idx', JSON.stringify(idx));
    await env.KV.delete('state');
  }
  return idx;
}
const saveIdx = (env, idx) => env.KV.put('idx', JSON.stringify(idx));
async function dropDevice(env, id) {
  await Promise.all(['sub:', 'f:', 'due:'].map((p) => env.KV.delete(p + id)));
}
async function addDue(env, id, list) {
  const now = Date.now();
  // повторная попытка после неудачной отправки не должна задвоить текст
  const keys = new Set(list.map((d) => d.k).filter(Boolean));
  const due = ((await env.KV.get('due:' + id, 'json')) || []).filter((d) => d.t > now - 3600000 && !(d.k && keys.has(d.k))).concat(list);
  await env.KV.put('due:' + id, JSON.stringify(due.slice(-20)), { expirationTtl: 3600 });
}

async function vapid(env) {
  let v = await env.KV.get('vapid', 'json');
  if (!v) {
    const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    v = { jwk: await crypto.subtle.exportKey('jwk', kp.privateKey), pub: b64u(await crypto.subtle.exportKey('raw', kp.publicKey)) };
    await env.KV.put('vapid', JSON.stringify(v));
  }
  return v;
}
async function jwt(v, aud) {
  const enc = (o) => b64u(new TextEncoder().encode(JSON.stringify(o)));
  const head = enc({ typ: 'JWT', alg: 'ES256' });
  const body = enc({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: SUBJECT });
  const key = await crypto.subtle.importKey('jwk', v.jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(head + '.' + body));
  return head + '.' + body + '.' + b64u(sig);
}
async function sendPush(sub, v) {
  const aud = new URL(sub.endpoint).origin;
  const r = await fetch(sub.endpoint, { method: 'POST', headers: { Authorization: 'vapid t=' + (await jwt(v, aud)) + ', k=' + v.pub, TTL: '600', Urgency: 'high' }, signal: AbortSignal.timeout(PUSH_TIMEOUT) });
  return r.status;
}

/* Раз в минуту: что пора отправить. Пишет в KV только когда действительно что-то отправляет. */
async function tick(env) {
  const now = Date.now();
  const idx = await index(env), ids = Object.keys(idx);
  if (!ids.length) return { sent: 0 };
  const subs = await Promise.all(ids.map((id) => env.KV.get('sub:' + id, 'json')));
  let v = null, sent = 0;
  const gone = [];
  for (let n = 0; n < ids.length; n++) {
    const id = ids[n], u = subs[n];
    if (!u) continue;
    const cand = (u.sch || []).filter((i) => i.at <= now && i.at > now - WINDOW);
    if (!cand.length) continue;
    const fired = (await env.KV.get('f:' + id, 'json')) || {};
    const fire = cand.filter((i) => !fired[i.k]);
    if (!fire.length) continue;
    await addDue(env, id, fire.map((i) => ({ k: i.k, title: i.title, body: i.body, start: i.start, info: i.info, t: now })));   // сначала текст: приложение сразу запросит /due
    v = v || await vapid(env);
    let st = 0;
    try { st = await sendPush(u.sub, v); } catch (e) { console.error('push', id, e && e.message); }
    if (st === 404 || st === 410) { gone.push(id); continue; }
    // «отправлено» отмечаем только после ответа 2xx: при 429, 5xx, таймауте напоминание повторится
    // в следующую минуту, пока не выйдет 15-минутное окно
    if (st < 200 || st >= 300) continue;
    sent++;
    fire.forEach((i) => { fired[i.k] = now; });
    for (const k of Object.keys(fired)) if (fired[k] < now - 86400000) delete fired[k];
    await env.KV.put('f:' + id, JSON.stringify(fired), { expirationTtl: 172800 });
  }
  if (gone.length) {
    const idx2 = await index(env);
    for (const id of gone) { delete idx2[id]; await dropDevice(env, id); }
    await saveIdx(env, idx2);
  }
  return { sent, gone: gone.length };
}

function corsFor(req) {
  const o = req.headers.get('Origin');
  const h = { 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, ' + TOKEN_HDR, 'Access-Control-Max-Age': '86400', Vary: 'Origin', 'X-Content-Type-Options': 'nosniff' };
  if (o && ALLOWED.includes(o)) h['Access-Control-Allow-Origin'] = o;
  return h;
}

async function handle(req, env) {
  const url = new URL(req.url);
  const cors = corsFor(req);
  const origin = req.headers.get('Origin');
  const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (url.pathname === '/') return new Response('calendar-push ok', { headers: cors });
  // Telegram-бот выдаёт коды приглашения: запрос идёт с сервера бота, без Origin, по общему секрету BOT_KEY
  if (req.method === 'POST' && url.pathname === '/bot/invite') return botInvite(req, env, json);
  // /vapid читает сервис-воркер без страницы; остальное — только со страницы календаря
  const open = req.method === 'GET' && (url.pathname === '/due' || url.pathname === '/vapid');
  if (!open && (!origin || !ALLOWED.includes(origin))) return json({ error: 'origin' }, 403);
  if (url.pathname === '/vapid') return json({ key: (await vapid(env)).pub });
  if (!env.OWNER) return json({ error: 'setup', message: 'Сервер не настроен: в Cloudflare не задан секрет OWNER' }, 503);
  let me = null;
  if (req.method === 'POST') {
    if (limited(req)) return json({ error: 'rate' }, 429);
    if (url.pathname === '/join') return join(req, env, json);
    me = await who(req, env);
    if (!me) return json({ error: 'token', message: 'Нет доступа к серверу: войдите по коду приглашения (Настройки → Доступ к серверу)' }, 401);
  }
  if (url.pathname === '/due') {
    // тексты напоминаний отдаются только хозяину устройства: сервис-воркер присылает токен из push-cfg
    const id = url.searchParams.get('id') || '';
    if (!/^[0-9a-f]{16,64}$/.test(id)) return json({ items: [] });
    const who2 = await who(req, env);
    if (!who2) return json({ error: 'token' }, 401);
    const dev = (await index(env))[id];
    if (!dev || (dev.uid !== who2.uid && !who2.owner)) return json({ items: [] });
    const items = (await env.KV.get('due:' + id, 'json')) || [];
    if (items.length) await env.KV.delete('due:' + id);
    return json({ items });
  }
  if (url.pathname === '/ai/schedule') {
    if (req.method !== 'POST') return json({ error: 'method' }, 405);
    const { raw, big } = await readBody(req, MAX_IMAGE + 4096);
    if (big) return json({ error: 'image' }, 400);
    let b;
    try { b = JSON.parse(raw); } catch (e) { return json({ error: 'json' }, 400); }
    const bad = aiBad(env, b);
    if (bad) return json({ error: bad[0], message: bad[2] }, bad[1]);
    const lim = me.owner ? Infinity : aiLimitFor(env, me), used = await aiUsed(env, me.uid);
    if (lim === 0) return json({ error: 'limit', message: 'Распознавание скриншотов на этом сервере сейчас выключено. Excel, CSV и .ics можно загружать как обычно.' }, 429);
    if (used >= lim && lim > 0) await alertOwner(env, 'ai:' + me.uid, '🖼 ' + whoName(me) + ' распознал(а) ' + used + ' скриншотов из ' + lim + ' и упёрся(-лась) в дневной лимит.');
    if (used >= lim) return json({ error: 'limit', message: 'Сегодня вы уже распознали ' + used + ' картинок из ' + lim + '. Лимит обновится в 03:00 по Москве; Excel, CSV и .ics можно загружать без ограничений.' }, 429);
    if (aiBusy.has(me.uid)) return json({ error: 'busy', message: 'Предыдущая картинка ещё распознаётся' }, 429);
    aiBusy.add(me.uid);
    try {
      const res = await aiSchedule(env, b, json);
      if (res.status !== 200) {
        const e = await res.clone().json().catch(() => ({}));
        if (e.error === 'quota') await alertOwner(env, 'aiquota', '🧠 Кончилась дневная квота нейросети Workers AI: распознавание скриншотов не работает у всех до 03:00 по Москве.');
      }
      // списываем только за удачный ответ и один раз за картинку: запасная модель на ту же картинку бесплатна
      if (res.status === 200) {
        const ih = 'aih:' + me.uid + ':' + await sha(b.image);
        if (!(await env.KV.get(ih))) {
          await env.KV.put(ih, '1', { expirationTtl: 3600 });
          await env.KV.put('ai:' + me.uid + ':' + today(), String((await aiUsed(env, me.uid)) + 1), { expirationTtl: 172800 });
        }
      }
      return res;
    } finally { aiBusy.delete(me.uid); }
  }
  if (url.pathname === '/data') {
    // синхронизация: id — хэш секретного ключа (64 hex), data — шифротекст
    const id = url.searchParams.get('id') || '';
    if (!/^[0-9a-f]{64}$/.test(id)) return json({ error: 'id' }, 400);
    const k = 'd:' + id;
    const cur = (await env.KV.get(k, 'json')) || { rev: 0, data: null, t: 0 };
    if (req.method === 'GET') return json({ rev: cur.rev, data: cur.data, t: cur.t });
    if (req.method !== 'POST') return json({ error: 'method' }, 405);
    // запись — только тому, кто её завёл: чужой токен не может ни затереть, ни занять место
    if (cur.o && cur.o !== me.uid && !me.owner) return json({ error: 'owner', message: 'Этот ключ синхронизации принадлежит другому пользователю сервера' }, 403);
    const { raw, big } = await readBody(req, MAX_DATA);
    if (big) return json({ error: 'size' }, 413);
    let b;
    try { b = JSON.parse(raw); } catch (e) { return json({ error: 'json' }, 400); }
    if (typeof b.data !== 'string' || typeof b.rev !== 'number') return json({ error: 'body' }, 400);
    if (b.rev !== cur.rev) return json({ error: 'conflict', rev: cur.rev, data: cur.data, t: cur.t }, 409);   // кто-то успел раньше: клиент сольёт и повторит
    const o = cur.o || me.uid;
    // дневной лимит записей на человека: счётчик хранится в самих записях, сумма по всем его ключам
    let usedW = dayCount(cur.w), limW = Infinity;
    if (!me.owner) {
      limW = syncLimit(env);
      const ids = ((await env.KV.get('dq:' + o, 'json')) || []).filter((x) => x !== id);
      for (const x of ids) { const r = await env.KV.get('d:' + x, 'json'); usedW += dayCount(r && r.w); }
      if (usedW >= limW) {
        await alertOwner(env, 'sync:' + o, '🔄 ' + whoName(me) + ' сделал(а) ' + usedW + ' синхронизаций за сутки и упёрся(-лась) в лимит ' + limW + '. Если это похоже на злоупотребление, отключите: Настройки → Подключения → Доступ к серверу.');
        return json({ error: 'wlimit', message: 'На сегодня синхронизаций больше нет (лимит ' + limW + ' в сутки). Изменения сохранены на устройстве и уйдут после 03:00 по Москве.' }, 429);
      }
    }
    if (!cur.o) {
      const mine = (await env.KV.get('dq:' + o, 'json')) || [];
      if (!mine.includes(id)) {
        if (mine.length >= (me.owner ? 10 : MAX_DATA_IDS)) return json({ error: 'limit', message: 'Слишком много ключей синхронизации: отключите старые на других устройствах' }, 429);
        await env.KV.put('dq:' + o, JSON.stringify(mine.concat(id)));
      }
    }
    const next = { rev: cur.rev + 1, data: b.data, t: Date.now(), o, w: { d: today(), n: dayCount(cur.w) + 1 } };
    await env.KV.put(k, JSON.stringify(next));
    return json({ rev: next.rev, t: next.t, left: limW === Infinity ? null : Math.max(0, limW - usedW - 1) });
  }
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const { raw, big } = await readBody(req, MAX_BODY);
  if (big) return json({ error: 'size' }, 413);
  let body;
  try { body = JSON.parse(raw); } catch (e) { return json({ error: 'json' }, 400); }
  body = body || {};

  if (url.pathname === '/me') {
    // limit: 0 у владельца — без лимита; off — распознавание для тестировщиков выключено
    const lim = me.owner ? 0 : aiLimitFor(env, me);
    return json({ uid: me.uid, name: me.name, owner: !!me.owner, ai: { used: await aiUsed(env, me.uid), limit: lim, off: !me.owner && lim === 0 } });
  }
  if (url.pathname === '/logout') {
    // выход с этого устройства: токен удаляется на сервере, а не только в браузере
    if (!me.h) return json({ ok: true });            // вход секретом OWNER — удалять нечего
    await env.KV.delete('u:' + me.h); users.delete(me.h);
    const a = await acl(env);
    if (me.owner) a.owner = (a.owner || []).filter((x) => x !== me.h);
    else if (a.users[me.uid]) a.users[me.uid].hs = hashes(a.users[me.uid]).filter((x) => x !== me.h);
    await saveAcl(env, a);
    return json({ ok: true });
  }
  if (url.pathname === '/link') {
    // одноразовый код на 10 минут, чтобы войти тем же человеком на другом устройстве
    const code = inviteCode();
    await env.KV.put('lnk:' + code, JSON.stringify({ uid: me.uid, exp: Date.now() + 600000 }), { expirationTtl: 600 });
    return json({ code, exp: Date.now() + 600000 });
  }
  if (url.pathname.startsWith('/admin/')) {
    if (!me.owner) return json({ error: 'owner' }, 403);
    return admin(url.pathname.slice(7), body, env, json);
  }

  const idx = await index(env);
  if (url.pathname === '/subscribe') {
    const sub = body.sub;
    if (!sub || typeof sub.endpoint !== 'string' || sub.endpoint.length > 1000 || !PUSH_HOSTS.test(sub.endpoint)) return json({ error: 'sub' }, 400);
    const keys = sub.keys || {};
    if (typeof keys.p256dh !== 'string' || typeof keys.auth !== 'string' || keys.p256dh.length > 200 || keys.auth.length > 100) return json({ error: 'keys' }, 400);
    const id = await sha(sub.endpoint);
    const old = await env.KV.get('sub:' + id, 'json');
    // та же подписка ещё раз — ничего не записываем
    if (old && idx[id] && idx[id].uid === me.uid && old.sub && old.sub.keys && old.sub.keys.p256dh === keys.p256dh && old.sub.keys.auth === keys.auth) return json({ id });
    // новых устройств с push — не больше 10 в сутки на человека (счётчик в памяти: грубая защита от потока записей)
    if (!me.owner) {
      const sk = me.uid + ':' + today(), n = (subsToday.get(sk) || 0) + 1;
      subsToday.set(sk, n);
      if (subsToday.size > 2000) subsToday.clear();
      if (n > 10) {
        await alertOwner(env, 'subs:' + me.uid, '📱 ' + whoName(me) + ' подписал(а) больше 10 устройств на push за сутки.');
        return json({ error: 'wlimit', message: 'Слишком много подключений push за сутки, попробуйте завтра' }, 429);
      }
    }
    if (!idx[id]) {
      const mine = Object.keys(idx).filter((k) => idx[k].uid === me.uid).sort((a, b) => idx[a].t - idx[b].t);
      if (mine.length >= MAX_DEVICES) { delete idx[mine[0]]; await dropDevice(env, mine[0]); }   // самое старое устройство уступает место
      if (Object.keys(idx).length >= MAX_SUBS) return json({ error: 'limit', message: 'На сервере слишком много устройств' }, 429);
    }
    await env.KV.put('sub:' + id, JSON.stringify({ sub: { endpoint: sub.endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } }, sch: (old && old.sch) || [] }));
    if (!idx[id] || idx[id].uid !== me.uid) { idx[id] = { uid: me.uid, t: Date.now() }; await saveIdx(env, idx); }
    return json({ id });
  }
  const id = typeof body.id === 'string' ? body.id : '';
  const dev = idx[id];
  if (!dev || (dev.uid !== me.uid && !me.owner)) return json({ error: 'unknown' }, 404);
  const u = await env.KV.get('sub:' + id, 'json');
  if (!u) return json({ error: 'unknown' }, 404);

  if (url.pathname === '/schedule') {
    const raw = Array.isArray(body.items) ? body.items.slice(0, MAX_ITEMS) : [];
    const now = Date.now(), fired = (await env.KV.get('f:' + id, 'json')) || {};
    const items = raw
      .filter((i) => i && typeof i.at === 'number' && typeof i.k === 'string' && i.at > now - WINDOW && i.at < now + (i.k.startsWith('n|miss|') ? 16 : 4) * 86400000 && !fired[i.k])   // «давно не виделись» ставится на 14 дней
      .map(item)
      .sort((a, b) => a.at - b.at);
    // отложенные кнопкой «Отложить» напоминания приложение не знает — сохраняем их сами
    (u.sch || []).forEach((i) => { if (i.k.startsWith('snz|') && i.at > now - WINDOW && !fired[i.k]) items.push(i); });
    items.sort((a, b) => a.at - b.at);
    if (JSON.stringify(items) !== JSON.stringify(u.sch || [])) {
      const n = dayCount(u.wq);
      if (!me.owner && n >= schedLimit(env)) {
        await alertOwner(env, 'sched:' + me.uid, '🔔 ' + whoName(me) + ' обновил(а) расписание напоминаний ' + n + ' раз за сутки на одном устройстве и упёрся(-лась) в лимит.');
        return json({ error: 'wlimit', message: 'На сегодня обновлений напоминаний больше нет: уже отправленные напоминания придут, новые — после 03:00 по Москве.' }, 429);
      }
      u.sch = items; u.wq = { d: today(), n: n + 1 };
      await env.KV.put('sub:' + id, JSON.stringify(u));
    }
    return json({ ok: true, n: items.length });
  }
  if (url.pathname === '/snooze') {
    const i = body.item, now = Date.now();
    if (!i || typeof i.at !== 'number' || i.at < now || i.at > now + 3 * 3600000) return json({ error: 'item' }, 400);
    const n = dayCount(u.wq);
    if (!me.owner && n >= schedLimit(env)) return json({ error: 'wlimit', message: 'На сегодня отложить больше не получится' }, 429);
    u.wq = { d: today(), n: n + 1 };
    const it = item(Object.assign({}, i, { k: 'snz|' + String(i.k || '').slice(0, 100) + '|' + now }));
    u.sch = (u.sch || []).filter((x) => !(x.k.startsWith('snz|') && x.at < now - WINDOW)).concat(it).sort((a, b) => a.at - b.at).slice(-MAX_ITEMS);
    await env.KV.put('sub:' + id, JSON.stringify(u));
    return json({ ok: true, at: it.at });
  }
  if (url.pathname === '/test') {
    await addDue(env, id, [{ title: 'My Calendar', body: 'Push-уведомления работают', t: Date.now() }]);
    const st = await sendPush(u.sub, await vapid(env));
    return json({ ok: st >= 200 && st < 300, status: st });
  }
  if (url.pathname === '/unsubscribe') {
    delete idx[id];
    await saveIdx(env, idx);
    await dropDevice(env, id);
    return json({ ok: true });
  }
  return json({ error: 'not found' }, 404);
}

// одно напоминание: когда показать, текст, а для пересчёта «через сколько» — начало события и подробности
function item(i) {
  const o = { k: text(i.k, 120), at: Math.round(i.at), title: text(i.title, 120), body: text(i.body, 200) };
  if (typeof i.start === 'number' && Math.abs(i.start - i.at) < 7 * 86400000) o.start = Math.round(i.start);
  if (i.info) o.info = text(i.info, 160);
  return o;
}

/* Вход по коду приглашения: код одноразовый (или на несколько человек), взамен выдаётся личный токен */
async function join(req, env, json) {
  if (joinLimited(req)) return json({ error: 'rate', message: 'Слишком много попыток, подождите 10 минут' }, 429);
  const { raw, big } = await readBody(req, 1024);
  if (big) return json({ error: 'size' }, 413);
  let b;
  try { b = JSON.parse(raw); } catch (e) { return json({ error: 'json' }, 400); }
  const code = String(b && b.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const bad = () => json({ error: 'code', message: 'Код не подошёл: проверьте его или попросите новый' }, 404);
  if (!/^[A-Z0-9]{8}$/.test(code)) return bad();
  const a = await acl(env), inv = a.inv[code], tok = hex(24), h = await sha(tok);
  if (!inv) {
    // код входа на другом устройстве: тот же человек, новый токен
    const ln = await env.KV.get('lnk:' + code, 'json');
    if (!ln || ln.exp < Date.now()) return bad();
    await env.KV.delete('lnk:' + code);
    if (ln.uid === 'owner' && !env.OWNER) return bad();
    const u = ln.uid === 'owner' ? { uid: 'owner', name: 'Владелец', owner: true, gen: await ownerGen(env), t: Date.now() } : a.users[ln.uid] && Object.assign({ uid: ln.uid, name: a.users[ln.uid].name, t: Date.now() }, a.users[ln.uid].bot ? { bot: true } : {});
    if (!u) return bad();
    await env.KV.put('u:' + h, JSON.stringify(u));
    // список входов ограничен 20; вытесненный токен удаляем, иначе «Отключить» до него не дотянется
    const list = (u.owner ? a.owner || [] : hashes(a.users[u.uid])).concat(h);
    for (const old of list.slice(0, -20)) { await env.KV.delete('u:' + old); users.delete(old); }
    if (u.owner) a.owner = list.slice(-20);
    else a.users[u.uid].hs = list.slice(-20);
    await saveAcl(env, a);
    return json({ token: tok, uid: u.uid, name: u.name });
  }
  if (inv.left <= 0 || inv.exp < Date.now()) return bad();
  const uid = hex(5);
  const u = { uid, name: inv.label || 'Тестировщик', t: Date.now() };
  if (inv.bot) u.bot = true;   // код из Telegram-бота: свои лимиты
  await env.KV.put('u:' + h, JSON.stringify(u));
  a.users[uid] = { name: u.name, t: u.t, hs: [h] };
  if (inv.bot) a.users[uid].bot = true;
  if (--inv.left <= 0) delete a.inv[code];
  await saveAcl(env, a);
  return json({ token: tok, uid, name: u.name });
}
const hashes = (u) => (u.hs || []).concat(u.h ? [u.h] : []).filter((x, i, l) => l.indexOf(x) === i);

/* Код приглашения через Telegram-бота.
   Один человек (who — хэш номера чата, сам номер сюда не приходит) получает один одноразовый код:
   пока код не использован, бот показывает тот же; новый — не чаще раза в сутки.
   Всего не больше BOT_DAILY новых кодов в сутки (по умолчанию 30): защита лимитов Cloudflare. */
async function botInvite(req, env, json) {
  if (!env.BOT_KEY || !env.OWNER) return json({ error: 'off' }, 404);
  if (!same((req.headers.get('X-Bot-Key') || '').trim(), String(env.BOT_KEY).trim())) return json({ error: 'key' }, 403);
  const { raw, big } = await readBody(req, 512);
  if (big) return json({ error: 'size' }, 413);
  let b;
  try { b = JSON.parse(raw); } catch (e) { return json({ error: 'json' }, 400); }
  const whoId = String(b && b.who || '');
  if (!/^[0-9a-f]{16,64}$/.test(whoId)) return json({ error: 'who' }, 400);
  const a = await acl(env), now = Date.now(), DAY = 86400000;
  const prev = await env.KV.get('bi:' + whoId, 'json');
  if (prev && a.inv[prev.code] && a.inv[prev.code].exp > now) return json({ code: prev.code, exp: a.inv[prev.code].exp, again: true });
  if (prev && now - prev.t < DAY) return json({ error: 'wait', next: prev.t + DAY }, 429);
  const cap = Math.max(0, Math.round(+(env.BOT_DAILY == null ? 30 : env.BOT_DAILY)) || 0), dk = 'bic:' + today();
  const used = +(await env.KV.get(dk)) || 0;
  if (used >= cap) {
    await alertOwner(env, 'codes', '🔑 Бот выдал все коды на сегодня (' + cap + '). Новые — после 03:00 по Москве; поднять лимит можно переменной BOT_DAILY.');
    return json({ error: 'limit' }, 429);
  }
  for (const c of Object.keys(a.inv)) if (a.inv[c].exp < now) delete a.inv[c];
  const code = inviteCode();
  a.inv[code] = { label: 'Telegram', left: 1, t: now, exp: now + 14 * DAY, bot: true };
  await saveAcl(env, a);
  await env.KV.put(dk, String(used + 1), { expirationTtl: 2 * 86400 });
  await env.KV.put('bi:' + whoId, JSON.stringify({ code, t: now }), { expirationTtl: 15 * 86400 });
  return json({ code, exp: a.inv[code].exp });
}

/* Управление тестировщиками — только для владельца */
async function admin(cmd, b, env, json) {
  const a = await acl(env), now = Date.now();
  for (const c of Object.keys(a.inv)) if (a.inv[c].exp < now) delete a.inv[c];
  if (cmd === 'invite') {
    const code = inviteCode(), left = Math.max(1, Math.min(30, Math.round(+b.uses || 1)));
    a.inv[code] = { label: text(b.label, 40).trim() || 'Тестировщик', left, t: now, exp: now + 14 * 86400000 };
    await saveAcl(env, a);
    return json({ code, left, exp: a.inv[code].exp });
  }
  if (cmd === 'users') {
    const idx = await index(env), day = today();
    const list = await Promise.all(Object.entries(a.users).map(async ([uid, u]) => ({
      uid, name: u.name, t: u.t, ai: +(await env.KV.get('ai:' + uid + ':' + day)) || 0, logins: hashes(u).length,
      devices: Object.values(idx).filter((d) => d.uid === uid).length
    })));
    const ownerAi = +(await env.KV.get('ai:owner:' + day)) || 0;
    return json({ users: list.sort((x, y) => y.t - x.t), invites: Object.entries(a.inv).map(([code, i]) => ({ code, label: i.label, left: i.left, exp: i.exp })), owner: { ai: ownerAi, devices: Object.values(idx).filter((d) => d.uid === 'owner').length }, limit: aiLimit(env) });
  }
  if (cmd === 'revoke') {
    const u = a.users[b.uid];
    if (!u) return json({ error: 'unknown' }, 404);
    for (const h of hashes(u)) { await env.KV.delete('u:' + h); users.delete(h); }
    delete a.users[b.uid];
    await saveAcl(env, a);
    const idx = await index(env);
    const mine = Object.keys(idx).filter((k) => idx[k].uid === b.uid);
    for (const id of mine) { delete idx[id]; await dropDevice(env, id); }
    if (mine.length) await saveIdx(env, idx);
    // его зашифрованные копии календаря больше никто не прочитает с сервера: удаляем
    const dq = (await env.KV.get('dq:' + b.uid, 'json')) || [];
    for (const id of dq) await env.KV.delete('d:' + id);
    await env.KV.delete('dq:' + b.uid);
    return json({ ok: true });
  }
  if (cmd === 'owner-logout') {
    // все устройства владельца, вошедшие кодом «Войти на другом устройстве»; вход секретом OWNER не затрагивается
    for (const h of a.owner || []) { await env.KV.delete('u:' + h); users.delete(h); }
    const n = (a.owner || []).length;
    a.owner = [];
    await saveAcl(env, a);
    return json({ ok: true, n });
  }
  if (cmd === 'uninvite') {
    delete a.inv[String(b.code || '')];
    await saveAcl(env, a);
    return json({ ok: true });
  }
  return json({ error: 'not found' }, 404);
}

export default {
  async fetch(req, env) {
    try { return await handle(req, env); } catch (e) {
      console.error('handle', e && e.stack || e);          // подробности — в логах воркера, наружу только общее
      if (/KV|limit|quota|exceeded|429/i.test(String(e && e.message || e))) await alertOwner(env, 'kv', '💾 Хранилище Cloudflare KV отказало в записи: похоже, кончился дневной лимит (на бесплатном тарифе 1000 записей в сутки). Синхронизация и push не работают до 03:00 по Москве.\n\n' + String(e && e.message || e).slice(0, 200));
      return new Response(JSON.stringify({ error: 'server' }), { status: 500, headers: { ...corsFor(req), 'Content-Type': 'application/json' } });
    }
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(tick(env).catch(async (e) => {
      console.error('tick', e && e.stack || e);
      if (/KV|limit|quota|exceeded|429/i.test(String(e && e.message || e))) await alertOwner(env, 'kv', '💾 Хранилище Cloudflare KV отказало в записи во время рассылки напоминаний: похоже, кончился дневной лимит. Push не работает до 03:00 по Москве.');
    }));
  }
};
