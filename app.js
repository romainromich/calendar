/* Календарь: приложение для ПК (без сборки, данные в localStorage) */
(function () {
  'use strict';
  var P = window.CalParse;
  var $ = function (s, r) { return (r || document).querySelector(s); };

  /* ---------- вспомогательное ---------- */
  function h(tag, a) {
    var e = document.createElement(tag);
    a = a || {};
    for (var k in a) {
      var v = a[k];
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'style') e.style.cssText = v;
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
      else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'selected') e[k] = v;
      else e.setAttribute(k, v === true ? '' : v);
    }
    var kids = Array.prototype.slice.call(arguments, 2);
    (function add(list) {
      list.forEach(function (c) {
        if (c == null || c === false) return;
        if (Array.isArray(c)) return add(c);
        e.append(c.nodeType ? c : document.createTextNode(String(c)));
      });
    })(kids);
    return e;
  }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function pad(n) { return P.pad(n); }
  function ymd(d) { return P.ymd(d); }
  function parseYmd(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function addDays(d, n) { return P.addDays(d, n); }
  function hm(min) { min = ((min % 1440) + 1440) % 1440; return Math.floor(min / 60) + ':' + pad(min % 60); }   // 26:00 → 2:00 (событие через полночь)
  function toInput(min) { return pad(Math.floor(min / 60)) + ':' + pad(min % 60); }
  function fromInput(v) { var p = v.split(':'); return +p[0] * 60 + +p[1]; }
  function sameDay(a, b) { return ymd(a) === ymd(b); }

  var MON_GEN = ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
  var MON_NOM = ['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
  var MON_SHORT = ['янв','фев','мар','апр','мая','июн','июл','авг','сен','окт','ноя','дек'];
  var DOW_SHORT = ['Вс','Пн','Вт','Ср','Чт','Пт','Сб'];
  var DOW_LONG = ['воскресенье','понедельник','вторник','среда','четверг','пятница','суббота'];

  /* ---------- данные ---------- */
  var KEY = 'calendar.v1';
  var PRESETS = {
    night:    { name: 'Мята и сирень', c: { bg: '#08090C', panel: '#14161B', ink: '#F4F5F7', line: '#2A2D33', accent: '#5EEAD4', a2: '#A78BFA' } },
    amber:    { name: 'Янтарь',   c: { bg: '#0B0907', panel: '#17140F', ink: '#F6F1EA', line: '#2E2A22', accent: '#FF9A3D', a2: '#FF6B6B' } },
    indigo:   { name: 'Индиго',   c: { bg: '#090A12', panel: '#14151F', ink: '#F2F3FA', line: '#2A2C3B', accent: '#8B9BFF', a2: '#F0ABFC' } },
    lime:     { name: 'Лайм',     c: { bg: '#090B08', panel: '#131610', ink: '#F3F6EE', line: '#2A2F24', accent: '#C6F24E', a2: '#5EEAD4' } },
    rose:     { name: 'Роза',     c: { bg: '#0D090B', panel: '#191215', ink: '#F8F1F3', line: '#33282D', accent: '#FF7AA8', a2: '#FFC6A0' } },
    dayMint:  { name: 'Мята · день',   c: { bg: '#F1F6F4', panel: '#FFFFFF', ink: '#10231F', line: '#D8E5E1', accent: '#0FA98F', a2: '#7C5CE0' } },
    dayAmber: { name: 'Янтарь · день', c: { bg: '#FAF4EC', panel: '#FFFFFF', ink: '#2A1D10', line: '#EADFCF', accent: '#E8730C', a2: '#D9455B' } },
    dayIndigo:{ name: 'Индиго · день', c: { bg: '#F3F4FB', panel: '#FFFFFF', ink: '#12142B', line: '#DEE0F0', accent: '#4F5FE0', a2: '#C04BE0' } },
    dayLime:  { name: 'Лайм · день',   c: { bg: '#F5F8EC', panel: '#FFFFFF', ink: '#1B2410', line: '#E0E8CC', accent: '#5E8F0B', a2: '#0FA98F' } },
    dayRose:  { name: 'Роза · день',   c: { bg: '#FBF2F4', panel: '#FFFFFF', ink: '#2B1119', line: '#F0DCE2', accent: '#E0457B', a2: '#F08A4B' } },
    light:    { name: 'Светлая',  c: { bg: '#F4F5F7', panel: '#FFFFFF', ink: '#14171C', line: '#E3E6EB', accent: '#3B5BDB' } },
    dark:     { name: 'Тёмная',   c: { bg: '#0F1217', panel: '#171B22', ink: '#E8EBF0', line: '#2A313C', accent: '#8FA8FF' } },
    warm:     { name: 'Тёплая',   c: { bg: '#F6F1E9', panel: '#FFFCF7', ink: '#2B2118', line: '#E6DCCB', accent: '#C2410C' } },
    graphite: { name: 'Графит',   c: { bg: '#1B1D21', panel: '#25282D', ink: '#ECECEC', line: '#383C43', accent: '#F2B84B' } },
    mint:     { name: 'Мятная',   c: { bg: '#EEF6F3', panel: '#FFFFFF', ink: '#10231D', line: '#D5E7E0', accent: '#0F9A82' } },
    // новогодние: scene — фон из bg.js, вместе с ними включаются стеклянные панели
    nyFir:    { name: 'Ёлка и мандарины', scene: 'fir',    c: { bg: '#05100C', panel: '#0D1C16', ink: '#F4F7F0', line: '#22382E', accent: '#FFA24A', a2: '#FF6F61' } },
    nyAurora: { name: 'Северное сияние',  scene: 'aurora', c: { bg: '#060A14', panel: '#0F1722', ink: '#F0F8F7', line: '#24323F', accent: '#6EF3C5', a2: '#B79CFF' } },
    nyVelvet: { name: 'Бархат и золото',  scene: 'velvet', c: { bg: '#14060A', panel: '#230D14', ink: '#FBF2EA', line: '#442029', accent: '#F0CB7E', a2: '#F27D86' } },
    nyCabin:  { name: 'Окно в домике',    scene: 'cabin',  c: { bg: '#0A0C14', panel: '#141822', ink: '#F5F3EE', line: '#2B3040', accent: '#A9D4FF', a2: '#FFC27A' } },
    nyCity:   { name: 'Вечерний город',   scene: 'city',   c: { bg: '#070A12', panel: '#121724', ink: '#F6F3EE', line: '#2A3245', accent: '#FFC27A', a2: '#9CD0FF' } },
    nySnow:   { name: 'Снежная ночь',     scene: 'snow',   c: { bg: '#060D1C', panel: '#0F1A30', ink: '#F1F6FF', line: '#24344F', accent: '#9CD0FF', a2: '#FFC27A' } },
    nyBerry:  { name: 'Ягоды под снегом', scene: 'berry',  c: { bg: '#0A121F', panel: '#131E30', ink: '#F3F7FC', line: '#2B3A52', accent: '#FF8794', a2: '#A9CBF0' } },
    nyFrost:  { name: 'Морозное утро',    scene: 'frost',  c: { bg: '#DCE8F4', panel: '#FFFFFF', ink: '#14233A', line: '#C3D3E4', accent: '#B3213F', a2: '#2B62B5' } },
    nyLinen:  { name: 'Апельсин и лён',   scene: 'linen',  c: { bg: '#F1E9DB', panel: '#FFFFFF', ink: '#2B2118', line: '#DCCFB9', accent: '#9A3F05', a2: '#3F6B3A' } },
    nyPearl:  { name: 'Жемчуг',           scene: 'pearl',  c: { bg: '#EDE7DC', panel: '#FFFFFF', ink: '#2A241B', line: '#D8CEBD', accent: '#80590F', a2: '#56678A' } },
    nySpring: { name: 'Первая весна',     scene: 'spring', c: { bg: '#E1EBF3', panel: '#FFFFFF', ink: '#16261C', line: '#C5D5DB', accent: '#2A7236', a2: '#2B62B5' } }
  };
  var COLOR_LABELS = [['bg', 'Фон приложения'], ['panel', 'Таблички и панели'], ['ink', 'Текст'], ['line', 'Линии и границы'], ['accent', 'Акцент']];

  function defaults() {
    return {
      settings: { colors: Object.assign({}, PRESETS.night.c), design: 2, semStart: '', font: 13, density: 'normal', weekStart: 1, hourStart: 8, hourEnd: 21, defaultCat: 'personal',
        view: (window.matchMedia && window.matchMedia('(max-width: 760px)').matches) ? 'day' : 'week',
        remDefault: 10, notify: false, vault: '', obsFolder: 'Календарь', gClientId: '', gAuto: true },
      cats: [
        { id: 'study', name: 'Учёба', color: '#4C6EF5' },
        { id: 'deadline', name: 'Дедлайны', color: '#E8590C' },
        { id: 'sport', name: 'Спорт', color: '#12B886' },
        { id: 'personal', name: 'Личное', color: '#F59F00' }
      ],
      events: [], tasks: [], habits: [], log: {}, hidden: {}, seeded: false, tomb: [], g: {}
    };
  }
  function load() {
    var d = defaults();
    try {
      var raw = JSON.parse(localStorage.getItem(KEY));
      if (raw && typeof raw === 'object') {
        d.settings = Object.assign(d.settings, raw.settings || {});
        if (/calendar-push\.efremovr449\.workers\.dev/.test(d.settings.pushUrl || '')) delete d.settings.pushUrl;   // прежний адрес сервера: теперь прямой, в Yandex Cloud
        d.settings.colors = Object.assign({}, PRESETS.light.c, (raw.settings || {}).colors || {});
        if ((raw.settings || {}).design !== 2) { d.settings.colors = Object.assign({}, PRESETS.night.c); d.settings.design = 2; }
        ['cats', 'events', 'tasks', 'habits'].forEach(function (k) { if (Array.isArray(raw[k]) && (k !== 'cats' || raw[k].length)) d[k] = raw[k]; });
        catRule(d.settings, raw.settings || {}, d.cats);
        d.log = raw.log || {}; d.hidden = raw.hidden || {}; d.seeded = !!raw.seeded;
        d.tomb = Array.isArray(raw.tomb) ? raw.tomb : []; d.g = raw.g || {};
      }
    } catch (e) { /* пустые данные */ }
    d.events.forEach(function (e) { e.rep = normRep(e.rep); if (!e.ex) e.ex = []; });
    return d;
  }
  // Раньше календарём по умолчанию с завода была «Учёба», и туда попадали даже личные дела. Один раз меняем на «Личное»;
  // кто потом сам выберет «Учёбу» в настройках, у того она и останется. saved — настройки как были сохранены (или из копии).
  function catRule(to, saved, cats) {
    if (!saved.catRule && to.defaultCat === 'study' && cats.some(function (c) { return c.id === 'personal'; })) to.defaultCat = 'personal';
    to.catRule = 1;
  }
  function normRep(r) {
    if (!r) return null;
    if (r.type === 'weekdays') return { type: 'weekly', interval: 1, days: [1, 2, 3, 4, 5], until: r.until || '' };
    if (r.type === 'biweekly') return { type: 'weekly', interval: 2, until: r.until || '' };
    var o = { type: r.type, interval: r.interval || 1, until: r.until || '' };
    if (r.days && r.days.length) o.days = r.days.slice();
    return o;
  }
  var hooks = { save: [] };
  var extra = [];
  var S = load();
  cleanColors();
  /* цвета попадают в стили: из файла копии, облака или Google принимаем только #rrggbb */
  function cleanColors() {
    var HEX = /^#[0-9a-f]{3}(?:[0-9a-f]{3})?(?:[0-9a-f]{2})?$/i;
    (S.cats || []).forEach(function (c) { if (!HEX.test(c.color || '')) c.color = '#5EEAD4'; });
    var sc = S.settings && S.settings.colors;
    if (sc) Object.keys(sc).forEach(function (k) { if (!HEX.test(sc[k] || '')) sc[k] = PRESETS.night.c[k] || '#0E1116'; });
  }
  function save() {
    cleanColors();
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* хранилище недоступно */ }
    hooks.save.forEach(function (f) { try { f(); } catch (e) { /* хук не должен ломать сохранение */ } });
  }
  function mark(e) { e.dirty = true; delete e.demo; return e; }

  /* Примеры для инструкции: обычная студенческая неделя с числителем и знаменателем, аудиториями и преподавателями.
     Новый календарь пуст; примеры появляются только на время показа (touring) и только там, где своего ещё нет.
     Всё помечено demo: такие записи не уходят в Google и не присылают напоминаний.
     У тех, кто пришёл до версии 154, примеры могли остаться с первого запуска: их убирает плашка «Демо-расписание». */
  var DEMO_UNTIL_WEEKS = 8, TOUR_KEY = 'calendar.tour', touring = false;
  function tourMark(on) { try { if (on) localStorage.setItem(TOUR_KEY, '1'); else localStorage.removeItem(TOUR_KEY); } catch (e) { /* хранилище недоступно */ } }
  function demoOn() {
    if (touring || hasDemo()) return;
    touring = true; tourMark(true);                      // приложение закрыли посреди показа — примеры уберём при запуске
    fillDemo(!S.events.length, !S.tasks.length, !S.habits.length);
    save(); render();
  }
  function demoOff() { if (!touring) return; touring = false; clearDemo(true); tourMark(false); }
  function fillDemo(evs, tasks, habits) {
    var ws = startOfWeek(new Date()), until = ymd(addDays(ws, 7 * DEMO_UNTIL_WEEKS));
    // эта неделя — числитель; если задано начало семестра, сверяемся с ним
    var odd = 0;
    if (S.settings.semStart) {
      var n = Math.floor(Math.round((ws - startOfWeek(parseYmd(S.settings.semStart))) / 864e5) / 7) + 1;
      if (n >= 1 && n % 2 === 0) odd = 7;
    }
    var even = 7 - odd;
    // [день 0–6, начало, конец, предмет, вид, ауд., преподаватель, недели: 1 — каждую, 'ч' — числитель, 'з' — знаменатель]
    var B = [[9, 0, 10, 20], [10, 30, 11, 50], [12, 0, 13, 20], [14, 0, 15, 20], [15, 30, 16, 50]];
    var pairs = [
      [0, 0, 'Математический анализ', 'лекция', '3204', 'Иванова А. П.', 1],
      [0, 1, 'Физика', 'практика', '1105', 'Петров С. В.', 'ч'],
      [0, 1, 'Физика', 'лабораторная', '4120', 'Петров С. В.', 'з'],
      [1, 1, 'Линейная алгебра', 'лекция', '1202', 'Смирнов Д. А.', 1],
      [1, 2, 'Программирование', 'лабораторная', '3118', 'Кузнецова Е. Н.', 1],
      [1, 3, 'Иностранный язык', 'практика', '4230', 'Орлова М. И.', 'ч'],
      [2, 0, 'Математический анализ', 'практика', '3244', 'Иванова А. П.', 1],
      [2, 2, 'Физика', 'лекция', '1203', 'Петров С. В.', 1],
      [2, 3, 'Физическая культура', 'практика', 'Спортзал', '', 1],
      [3, 1, 'Линейная алгебра', 'практика', '3102', 'Смирнов Д. А.', 'з'],
      [3, 2, 'Программирование', 'лекция', '1202', 'Кузнецова Е. Н.', 1],
      [4, 0, 'Иностранный язык', 'практика', '4304', 'Орлова М. И.', 1],
      [4, 1, 'История России', 'лекция', '1202', 'Белова Т. С.', 'ч'],
      [4, 1, 'История России', 'семинар', '2210', 'Белова Т. С.', 'з']
    ];
    if (evs) pairs.forEach(function (p) {
      var b = B[p[1]], off = p[6] === 'з' ? even : p[6] === 'ч' ? odd : 0, d = addDays(ws, p[0] + off);
      S.events.push({ id: uid(), title: p[2], date: ymd(d), start: b[0] * 60 + b[1], end: b[2] * 60 + b[3], cat: 'study', notes: '',
        kind: p[3], place: p[4], teacher: p[5] || undefined, rep: { type: 'weekly', interval: p[6] === 1 ? 1 : 2, days: [d.getDay()], until: until }, ex: [], demo: true });
    });
    var other = [
      [2, 19, 0, 20, 15, 'Зал', 'sport', true], [5, 11, 0, 12, 15, 'Зал', 'sport', true],
      [6, 20, 0, 20, 30, 'План недели', 'personal', true],
      [4, 17, 30, 18, 0, 'Сдать отчёт по лабе', 'deadline', false], [5, 17, 0, 19, 0, 'Встреча с друзьями', 'personal', false]
    ];
    if (evs) other.forEach(function (o) {
      var d = addDays(ws, o[0]);
      S.events.push({ id: uid(), title: o[5], date: ymd(d), start: o[1] * 60 + o[2], end: o[3] * 60 + o[4], cat: o[6], notes: '',
        rep: o[7] ? { type: 'weekly', interval: 1, days: [d.getDay()], until: until } : null, ex: [], demo: true });
    });
    if (tasks) S.tasks.push({ id: uid(), title: 'Решить ДЗ по матанализу', due: ymd(addDays(today(), 1)), dur: 60, done: false, demo: true }, { id: uid(), title: 'Подготовить отчёт по лабе', due: ymd(addDays(today(), 3)), done: false, demo: true });
    if (habits) {
      S.habits.push({ id: uid(), title: 'Английский 20 минут', demo: true }, { id: uid(), title: 'Конспект дня', demo: true }, { id: uid(), title: 'Прогулка', at: 19 * 60, demo: true });
      S.log[S.habits[0].id] = [1, 2, 3].map(function (n) { return ymd(addDays(today(), -n)); });
    }
  }
  function hasDemo() {
    return S.events.some(function (e) { return e.demo; }) || S.tasks.some(function (t) { return t.demo; }) || S.habits.some(function (x) { return x.demo; });
  }
  // удалить всё демонстрационное; silent — без всплывающего «Отменить» (когда удаление часть импорта)
  function clearDemo(silent) {
    var snap = snapshot();
    S.events.filter(function (e) { return e.demo; }).forEach(dropMaster);
    S.tasks = S.tasks.filter(function (t) { return !t.demo; });
    S.habits.filter(function (x) { return x.demo; }).forEach(function (x) { delete S.log[x.id]; });
    S.habits = S.habits.filter(function (x) { return !x.demo; });
    save(); render();
    if (!silent) offerUndo(snap, 'Демонстрационное расписание удалено');
  }
  /* Подсказка про демо. На компьютере — узкая строка над календарём, на телефоне — маленькая
     кнопка над нижним меню (сверху её закрывает затемнение при прокрутке), по нажатию — шторка. */
  function demoImport() { if (window.CalGuide) { window.CalGuide.open(); return; } if (window.CalImport) window.CalImport.open(); }
  function demoHide() { S.settings.demoBarHidden = true; save(); renderDemoBar(); }
  function demoSheet() {
    var dlg = h('dialog', { class: 'demo-sheet' });
    var close = function () { dlg.close(); };
    dlg.addEventListener('close', function () { dlg.remove(); });
    dlg.append(
      h('h2', null, 'Это демонстрационное расписание'),
      h('p', { class: 'mute', style: 'margin:0 0 16px' }, 'Оно показывает, как всё устроено: пары по числителю и знаменателю, аудитории, задачи и привычки. Загрузите своё расписание — демо удалится.'),
      h('div', { class: 'demo-sheet-act' },
        h('button', { type: 'button', class: 'btn primary', onclick: function () { close(); demoImport(); } }, 'Загрузить своё расписание'),
        h('button', { type: 'button', class: 'btn', onclick: function () { close(); clearDemo(); } }, 'Удалить демо'),
        h('button', { type: 'button', class: 'btn', onclick: function () { close(); demoHide(); } }, 'Скрыть подсказку')));
    document.body.append(dlg);
    dlg.showModal();
  }
  function renderDemoBar() {
    var bar = $('#demoBar'), pill = $('#demoPill');
    if (!bar) return;
    if (!pill) {
      pill = h('div', { id: 'demoPill', role: 'region', 'aria-label': 'Демонстрационное расписание' },
        h('button', { type: 'button', class: 'dp-main', onclick: demoSheet }, h('span', { class: 'dot' }), h('span', { class: 'dp-t' }, 'Демо-расписание'), h('span', { class: 'go' }, 'Загрузить своё')),
        h('button', { type: 'button', class: 'dp-x', 'aria-label': 'Скрыть подсказку (демо останется)', onclick: demoHide }, icon(IC_X, 16)));
      document.body.append(pill);
    }
    var off = touring || !hasDemo() || S.settings.demoBarHidden;
    bar.hidden = pill.hidden = off;
    if (off) { bar.replaceChildren(); return; }
    bar.replaceChildren(
      h('span', { class: 'demo-txt', title: 'Оно показывает, как всё устроено. Загрузите своё расписание — демо удалится.' }, h('b', null, 'Это демонстрационное расписание'), h('span', { class: 'demo-tail' }, ' — загрузите своё, и оно удалится')),
      h('button', { type: 'button', class: 'btn primary', onclick: demoImport }, 'Загрузить своё расписание'),
      h('button', { type: 'button', class: 'btn', onclick: function () { clearDemo(); } }, 'Удалить демо'),
      h('button', { type: 'button', class: 'icon-btn sm', 'aria-label': 'Скрыть подсказку', title: 'Скрыть подсказку (демо останется)', onclick: demoHide }, icon(IC_X, 16)));
  }

  /* ---------- даты и вид ---------- */
  var today = function () { var n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
  var anchor = today();
  var mini = new Date(anchor.getFullYear(), anchor.getMonth(), 1);

  function startOfWeek(d) {
    var diff = (d.getDay() - S.settings.weekStart + 7) % 7;
    return addDays(new Date(d.getFullYear(), d.getMonth(), d.getDate()), -diff);
  }
  function HH() {
    if (isLand()) return Math.max(20, Math.min(48, Math.floor((window.innerHeight - 92) / Math.max(1, S.settings.hourEnd - S.settings.hourStart))));   // весь день на экране
    return { compact: 40, normal: 48, comfy: 60 }[S.settings.density] || 48; }
  function isoWeek(d) {
    var t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    var day = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - day);
    var y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
    return Math.ceil(((t - y0) / 86400000 + 1) / 7);
  }
  function viewDays() {
    var m = S.settings.view;
    if (m === 'day') return [anchor];
    var s = startOfWeek(anchor), a = [];
    for (var i = 0; i < 7; i++) a.push(addDays(s, i));
    return a;
  }
  function viewRange() {
    var m = S.settings.view;
    if (m === 'month') return [new Date(anchor.getFullYear(), anchor.getMonth(), 1), new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0)];
    var d = viewDays();
    return [d[0], d[d.length - 1]];
  }
  function setAnchor(d) { anchor = d; mini = new Date(d.getFullYear(), d.getMonth(), 1); $('#app').classList.remove('menu'); render(); }
  function shift(dir) {
    var m = S.settings.view;
    if (m === 'month') setAnchor(new Date(anchor.getFullYear(), anchor.getMonth() + dir, 1));
    else setAnchor(addDays(anchor, dir * (m === 'day' ? 1 : 7)));
  }
  function catById(id) { return S.cats.filter(function (c) { return c.id === id; })[0] || S.cats[0]; }
  function dayDiff(a, b) { return Math.round((parseYmd(a) - parseYmd(b)) / 86400000); }
  function shiftDate(key, n) { return ymd(addDays(parseYmd(key), n)); }
  function occursOn(m, key) {
    if (!m.rep) {
      if (m.allDay && m.days > 1) return key >= m.date && key <= shiftDate(m.date, m.days - 1);
      return m.date === key;
    }
    if (key < m.date) return false;
    var r = m.rep;
    if (r.until && key > r.until) return false;
    if (m.ex && m.ex.indexOf(key) >= 0) return false;
    var d = parseYmd(key), s0 = parseYmd(m.date), diff = dayDiff(key, m.date), iv = r.interval || 1;
    if (r.type === 'daily') return diff % iv === 0;
    if (r.type === 'weekly') {
      var startMon = addDays(s0, -((s0.getDay() + 6) % 7));
      var wk = Math.floor(Math.round((d - startMon) / 86400000) / 7);
      if (wk % iv !== 0) return false;
      return r.days && r.days.length ? r.days.indexOf(d.getDay()) >= 0 : d.getDay() === s0.getDay();
    }
    if (r.type === 'monthly') {
      var mm = (d.getFullYear() - s0.getFullYear()) * 12 + d.getMonth() - s0.getMonth();
      return mm % iv === 0 && d.getDate() === s0.getDate();
    }
    if (r.type === 'yearly') {
      return d.getMonth() === s0.getMonth() && d.getDate() === s0.getDate() && (d.getFullYear() - s0.getFullYear()) % iv === 0;
    }
    return false;
  }
  function repPreset(r) {
    if (!r) return 'none';
    var iv = r.interval || 1, dd = r.days && r.days.length ? r.days.slice().sort().join() : '';
    if (r.type === 'daily' && iv === 1) return 'daily';
    if (r.type === 'weekly') {
      if (dd) return iv === 1 && dd === '1,2,3,4,5' ? 'weekdays' : (iv === 1 ? 'custom' : 'keep');
      if (iv === 1) return 'weekly';
      if (iv === 2) return 'biweekly';
    }
    if (r.type === 'monthly' && iv === 1) return 'monthly';
    if (r.type === 'yearly' && iv === 1) return 'yearly';
    return 'keep';
  }
  function presetRep(p, days, until) {
    var u = until || '', r = null;
    if (p === 'daily') r = { type: 'daily', interval: 1 };
    else if (p === 'weekdays') r = { type: 'weekly', interval: 1, days: [1, 2, 3, 4, 5] };
    else if (p === 'weekly') r = { type: 'weekly', interval: 1 };
    else if (p === 'biweekly') r = { type: 'weekly', interval: 2 };
    else if (p === 'monthly') r = { type: 'monthly', interval: 1 };
    else if (p === 'yearly') r = { type: 'yearly', interval: 1 };
    else if (p === 'custom') r = days && days.length ? { type: 'weekly', interval: 1, days: days.slice() } : { type: 'weekly', interval: 1 };
    if (r) r.until = u;
    return r;
  }
  function eventsOn(date, all) {
    var out = [];
    S.events.forEach(function (m) {
      if ((all || !S.hidden[m.cat]) && occursOn(m, date)) out.push(Object.assign({}, m, { date: date, _m: m }));
    });
    // события через полночь: хвост вчерашнего события в начале этого дня
    var prev = shiftDate(date, -1);
    S.events.forEach(function (m) {
      if (m.allDay || !(m.end > 1440) || !(all || !S.hidden[m.cat]) || !occursOn(m, prev)) return;
      out.push(Object.assign({}, m, { date: date, start: 0, end: Math.min(m.end - 1440, 1440), _m: m, _cont: true, _from: prev }));
    });
    return out.sort(function (a, b) { return (b.allDay ? 1 : 0) - (a.allDay ? 1 : 0) || a.start - b.start || a.end - b.end; });
  }
  var TRAVELS = [[0, 'Не нужна'], [5, '5 мин'], [10, '10 мин'], [15, '15 мин'], [20, '20 мин'], [30, '30 мин'], [45, '45 мин'], [60, '1 ч'], [90, '1,5 ч']];
  function leaveBuf() { return typeof S.settings.leaveBuf === 'number' ? S.settings.leaveBuf : 5; }
  function nowMin() { var n = new Date(); return n.getHours() * 60 + n.getMinutes(); }
  function remMinutes(e) {
    if (e.rem === null) return null;
    if (typeof e.rem === 'number') return e.rem;
    var c = S.cats.filter(function (x) { return x.id === e.cat; })[0];
    if (c && c.rem === null) return null;
    if (c && typeof c.rem === 'number') return c.rem;
    return typeof S.settings.remDefault === 'number' ? S.settings.remDefault : null;
  }
  // Ключевое событие — то, к чему готовятся: в дедлайнах с ⚑, к нему можно поставить подготовку.
  // Человек может отметить это сам (поле key); если не отмечал — угадываем по календарю и названию.
  function autoKey(e) { return e.cat === 'deadline' || /коллок|экзамен|зач[её]т|дедлайн|контрольн|защит|сдать/i.test(e.title || ''); }
  function isKey(e) {
    var m = e._m || e;
    if (e.prepFor || m.prepFor) return false;   // «Подготовка: коллоквиум» — не сам коллоквиум
    if (m.key === true || m.key === false) return m.key;
    return autoKey(e);
  }
  function evLabel(e) { return (e._cont ? '↪ ' : '') + (isKey(e) ? '⚑ ' : '') + e.title; }
  /* узкая колонка недели на телефоне (~44 px): короткое название без переносов посреди слова.
     «Математический анализ» → «Матем.», «Встреча с друзьями» → «Встр.», «Зал» → «Зал» */
  function shortTitle(text) {
    var w = String(text || '').trim().split(/\s+/)[0] || '';
    if (w.length <= 6) return w;
    var cut = 5, V = 'аеёиоуыэюяaeiouy';
    while (cut > 3 && V.indexOf(w[cut - 1].toLowerCase()) >= 0) cut--;   // обрезаем после согласной: «Встр.», а не «Встре.»
    return w.slice(0, cut) + '.';
  }
  function cap(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
  // телефон на боку — низкий сенсорный экран, у которого и короткая сторона не больше 500px (планшет с открытой клавиатурой сюда не попадает)
  function small(q) { return q + ' and (max-height: 500px) and (pointer: coarse) and (max-device-height: 500px), ' + q + ' and (max-height: 500px) and (pointer: coarse) and (max-device-width: 500px)'; }
  var PHONE = '(max-width: 760px), ' + small('(min-width: 761px)'), LAND = small('(min-width: 560px) and (orientation: landscape)');
  function isMobile() { return !!(window.matchMedia && window.matchMedia(PHONE).matches); }
  function isLand() { return !!(window.matchMedia && window.matchMedia(LAND).matches); }

  /* ---------- тема ---------- */
  function lum(hex) {
    var n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    function f(v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  }
  function ratio(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  function mixHex(a, b, t) {
    var p = parseInt(a.slice(1), 16), q = parseInt(b.slice(1), 16);
    var ch = function (s) { var u = (p >> s) & 255, v = (q >> s) & 255; return Math.round(u + (v - u) * t); };
    return '#' + ((1 << 24) + (ch(16) << 16) + (ch(8) << 8) + ch(0)).toString(16).slice(1);
  }
  /* акцент как цвет текста: на тёмной теме — сам акцент, на светлой — подтемнённый ровно до 4.5:1 к фону и панели */
  function accentInk(c) {
    for (var t = 0; t <= 1.0001; t += 0.05) {
      var x = mixHex(c.accent, c.ink, t);
      if (ratio(x, c.bg) >= 4.5 && ratio(x, c.panel) >= 4.5) return x;
    }
    return c.ink;
  }
  function applyTheme() {
    var r = document.documentElement.style, c = S.settings.colors;
    COLOR_LABELS.forEach(function (p) { r.setProperty('--' + p[0], c[p[0]]); });
    r.setProperty('--a2', c.a2 || '#A78BFA');
    r.setProperty('--glow', lum(c.bg) < 0.25 ? '1' : '.7');
    // текст на акцентной заливке: чёрный или белый — что контрастнее (мятный #0FA98F с белым был 2.96:1)
    r.setProperty('--onaccent', ratio(c.accent, '#111111') >= ratio(c.accent, '#FFFFFF') ? '#111111' : '#FFFFFF');
    r.setProperty('--accentInk', accentInk(c));
    r.setProperty('--fs', S.settings.font + 'px');
    r.setProperty('--hh', HH() + 'px');
    var meta = document.querySelector('meta[name=theme-color]');
    if (meta) meta.setAttribute('content', c.bg);
    document.documentElement.style.colorScheme = lum(c.bg) < 0.25 ? 'dark' : 'light';
    // стеклянные панели: стили в style.css (html[data-glass]), преломление краёв и капля меню — glass.js
    document.documentElement.toggleAttribute('data-glass', !!S.settings.glassOn);
    document.documentElement.toggleAttribute('data-day', lum(c.bg) >= 0.25);
    if (window.CalBg) window.CalBg.apply();
    // значок вкладки и рабочего стола Android — в цвет темы (boot.js); повторный вызов с той же темой ничего не делает
    if (window.CalBrand) window.CalBrand.apply(c, S.settings.bg && S.settings.bg.on ? '' : S.settings.scene);
  }

  /* ---------- отрисовка ---------- */
  function render() {
    applyTheme();
    $('#app').setAttribute('data-view', S.settings.view);
    renderTheme(); renderTop(); renderDemoBar(); renderMini(); renderCats(); renderView(); renderDeadlines(); renderTasks(); renderHabits();
    $('#logo').textContent = new Date().getDate();
  }

  var THEME_PAIR = { night: 'dayMint', dayMint: 'night', amber: 'dayAmber', dayAmber: 'amber', indigo: 'dayIndigo', dayIndigo: 'indigo', lime: 'dayLime', dayLime: 'lime', rose: 'dayRose', dayRose: 'rose',
    nyFir: 'nyLinen', nyLinen: 'nyFir', nyVelvet: 'nyPearl', nyPearl: 'nyVelvet', nyAurora: 'nyFrost', nySpring: 'nySnow', nyCabin: 'nyFrost', nyCity: 'nyFrost', nySnow: 'nyFrost', nyBerry: 'nyFrost', nyFrost: 'nySnow' };
  // у обычных тем фона нет; новогодняя приносит свой фон и включает стекло (выключить можно галочкой)
  function setScene(id) {
    var s = S.settings;
    s.scene = id || '';
    if (id) { s.glassOn = true; if (s.bg) s.bg.on = false; }
    if (s.bg && s.bg.on) { s.bg.pick = 'theme'; s.bg.prev = Object.assign({}, s.colors); }   // выбрали готовую тему: цвет картинки больше не берём
  }
  function presetKey() {
    var c = S.settings.colors;
    return Object.keys(PRESETS).filter(function (k) { return PRESETS[k].c.bg === c.bg && PRESETS[k].c.accent === c.accent; })[0] || '';
  }
  function renderTheme() {
    var k = presetKey(), el = $('#themeName');
    if (el) el.textContent = k ? PRESETS[k].name : window.CalBg && window.CalBg.tinted() ? 'По картинке' : 'Своя';
  }
  $('#themeToggle').addEventListener('click', function () {
    var k = presetKey(), to = THEME_PAIR[k] || (lum(S.settings.colors.bg) < 0.25 ? 'dayMint' : 'night');
    if (window.CalBg && window.CalBg.flip(lum(S.settings.colors.bg) < 0.25, PRESETS[to].c)) { save(); render(); return; }
    S.settings.colors = Object.assign({}, PRESETS[to].c); setScene(PRESETS[to].scene); save(); render();
  });

  /* «Сегодня» нужна, только когда открыт другой день, неделя или месяц */
  function paintToday() {
    var td = today(), m = S.settings.view, a = anchor;
    $('#today').hidden = m === 'day' ? sameDay(a, td) : m === 'month' ? a.getFullYear() === td.getFullYear() && a.getMonth() === td.getMonth()
      : viewDays().some(function (d) { return sameDay(d, td); });
  }
  /* Неделя семестра: во вкладке «Неделя» под датами, в «Дне» рядом с днём недели. Начало семестра не указано —
     в «Неделе» на телефоне стоит ссылка, где его указать. */
  function paintSem(m) {
    var b = $('#semNo'), has = !!S.settings.semStart, w = weekInfo(m === 'week' ? viewDays()[0] : anchor), on = has && !!w.par;
    b.hidden = m !== 'week' || has && !on;
    b.classList.toggle('ask', !has);
    b.textContent = on ? w.n + '-я неделя · ' + w.par : 'Неделя семестра · указать';
    b.title = on ? 'Неделя семестра' : 'Указать начало семестра';
    if (m === 'day' && on) $('#title').firstChild.textContent = DOW_LONG[anchor.getDay()] + ' · ' + w.n + '-я неделя';
  }
  $('#semNo').addEventListener('click', function () { window.Cal.openSettings('Семестр'); });
  function renderTop() {
    paintToday();
    var m = S.settings.view, t;
    if (m === 'month') t = MON_NOM[anchor.getMonth()] + ' ' + anchor.getFullYear();
    else if (m === 'day') t = DOW_LONG[anchor.getDay()] + ', ' + anchor.getDate() + ' ' + MON_GEN[anchor.getMonth()] + ' ' + anchor.getFullYear();
    else {
      var d = viewDays(), a = d[0], b = d[6];
      t = a.getMonth() === b.getMonth()
        ? a.getDate() + '–' + b.getDate() + ' ' + MON_GEN[b.getMonth()] + ' ' + b.getFullYear()
        : a.getDate() + ' ' + MON_SHORT[a.getMonth()] + ' – ' + b.getDate() + ' ' + MON_SHORT[b.getMonth()] + ' ' + b.getFullYear();
    }
    var ttl = $('#title');
    if (m === 'day') ttl.replaceChildren(h('small', null, DOW_LONG[anchor.getDay()]), h('span', null, anchor.getDate() + ' ' + MON_GEN[anchor.getMonth()]));
    else ttl.textContent = t;
    paintSem(m);
    // узкий телефон: «26 декабря» не влезло, пишем «26 дек»
    if (m === 'day' && ttl.lastChild.scrollWidth > ttl.lastChild.clientWidth + 1) ttl.lastChild.textContent = anchor.getDate() + ' ' + MON_SHORT[anchor.getMonth()];
    $('#weekNo').textContent = m === 'week' ? 'неделя ' + isoWeek(viewDays()[S.settings.weekStart === 1 ? 0 : 1]) : '';
    var seg = $('#seg');
    seg.replaceChildren.apply(seg, [['day', 'День'], ['week', 'Неделя'], ['month', 'Месяц']].map(function (v) {
      var key = { day: 'D', week: 'W', month: 'M' }[v[0]];
      return h('button', { type: 'button', title: v[1] + ' (' + key + ')', 'aria-keyshortcuts': key, 'aria-pressed': S.settings.view === v[0] ? 'true' : 'false', onclick: function () { S.settings.view = v[0]; save(); render(); } }, v[1]);
    }));
  }

  var miniMonths = false;   // маленький календарь: дни или выбор месяца
  function renderMini() {
    var tt = $('#miniTitle'), root = $('#mini'), kids = [];
    tt.replaceChildren(miniMonths ? String(mini.getFullYear()) : MON_NOM[mini.getMonth()] + ' ' + mini.getFullYear(), h('span', { class: 'dp-caret', 'aria-hidden': 'true' }, miniMonths ? '▴' : '▾'));
    tt.title = miniMonths ? 'Вернуться к дням' : 'Выбрать месяц и год';
    $('#miniPrev').setAttribute('aria-label', miniMonths ? 'Предыдущий год' : 'Предыдущий месяц');
    $('#miniNext').setAttribute('aria-label', miniMonths ? 'Следующий год' : 'Следующий месяц');
    root.classList.toggle('months', miniMonths);
    if (miniMonths) {
      var now = today();
      root.replaceChildren.apply(root, MON_NOM.map(function (m, i) {
        var isNow = now.getFullYear() === mini.getFullYear() && now.getMonth() === i, isSel = anchor.getFullYear() === mini.getFullYear() && anchor.getMonth() === i;
        return h('button', { type: 'button', class: (isNow ? 'today' : '') + (isSel ? ' sel' : ''), 'aria-label': m + ' ' + mini.getFullYear(), onclick: function () { mini = new Date(mini.getFullYear(), i, 1); miniMonths = false; renderMini(); tt.focus({ preventScroll: true }); } }, m.slice(0, 3).toLowerCase());
      }));
      return;
    }
    for (var i = 0; i < 7; i++) kids.push(h('div', { class: 'dow' }, DOW_SHORT[(S.settings.weekStart + i) % 7]));
    var first = startOfWeek(mini), ws = startOfWeek(anchor), range = [ws, addDays(ws, 6)], td = today();
    for (var j = 0; j < 42; j++) {
      (function (d) {
        var cls = [];
        if (d.getMonth() !== mini.getMonth()) cls.push('out');
        if (d >= range[0] && d <= range[1]) cls.push('inweek');
        if (sameDay(d, td)) cls.push('today');
        if (sameDay(d, anchor)) cls.push('sel');
        var n = eventsOn(ymd(d)).length;
        if (n) cls.push('has');
        kids.push(h('button', { type: 'button', class: cls.join(' '), title: n ? 'Событий: ' + n : '',
          'aria-label': d.getDate() + ' ' + MON_GEN[d.getMonth()] + (n ? ', событий: ' + n : ''), 'aria-current': sameDay(d, td) ? 'date' : null,
          onclick: function () { setAnchor(d); } }, d.getDate()));
      })(addDays(first, j));
    }
    root.replaceChildren.apply(root, kids);
  }

  function renderCats() {
    var root = $('#cats');
    root.replaceChildren.apply(root, S.cats.map(function (c) {
      var off = !!S.hidden[c.id];
      return h('button', { type: 'button', class: 'cat-row' + (off ? ' off' : ''), 'aria-pressed': off ? 'false' : 'true', style: '--c:' + c.color,
        onclick: function () { S.hidden[c.id] = !S.hidden[c.id]; save(); render(); } },
        h('span', { class: 'swatch' }), h('span', { class: 'grow' }, c.name),
        h('span', { class: 'mute' }, S.events.filter(function (e) { return e.cat === c.id; }).length));
    }));
  }

  function layoutDay(evs) {
    var out = [], cluster = [], clusterEnd = -1;
    function flush() {
      if (!cluster.length) return;
      var lanes = [];
      cluster.forEach(function (e) {
        var i = 0;
        while (lanes[i] !== undefined && lanes[i] > e.start) i++;
        lanes[i] = e.end; e._lane = i;
      });
      var cid = out.length;
      cluster.forEach(function (e) { e._lanes = lanes.length; e._cl = cid; });
      out = out.concat(cluster); cluster = [];
    }
    evs.forEach(function (src) {
      var e = { ev: src, start: src.start, end: src.end };
      if (e.start >= clusterEnd) { flush(); clusterEnd = e.end; } else clusterEnd = Math.max(clusterEnd, e.end);
      cluster.push(e);
    });
    flush();
    return out;
  }

  /* текст напоминания: что, когда, где; для пар — тип занятия и аудитория */
  var LESSON = [[/лекци/i, 'лекция'], [/семинар/i, 'семинар'], [/практи/i, 'практика'], [/лаб/i, 'лабораторная'], [/коллок/i, 'коллоквиум'], [/экзамен/i, 'экзамен'], [/зач[её]т/i, 'зачёт'], [/консульт/i, 'консультация']];
  // Занятие или обычное событие. Если человек выбрал сам (поле lesson), верим ему. У старых событий
  // угадываем по признакам пары: вид, преподаватель, импорт расписания или слово «лекция»/«пара» в названии.
  // Календарь «Учёба» сам по себе занятием не делает: «Скинуть бдз» — это не пара.
  function isLesson(e) {
    var m = e._m || e;
    if (m.lesson === true || m.lesson === false) return m.lesson;
    if (m.kind || m.teacher || m.imp) return true;
    var c = catById(m.cat);
    if (c.id === 'deadline' || /дедлайн|срок/i.test(c.name || '')) return false;
    return /(^|[^а-яё])пара([^а-яё]|$)|лекци|семинар|практическ|лабораторн/i.test(m.title || '');
  }
  /* тип занятия, аудитория, преподаватель — для «Дня» и уведомлений */
  function lessonInfo(e) {
    var lesson = isLesson(e), where = (e.place || '').trim(), kind = lesson ? e.kind || '' : '';
    if (lesson && !kind) LESSON.some(function (x) { if (x[0].test(e.title + ' ' + (e.notes || ''))) { kind = x[1]; return true; } return false; });
    if (lesson && where && /^[\dА-Яа-яA-Za-z]{0,2}-?\d{2,4}[а-яa-z]?$/i.test(where)) where = 'ауд. ' + where;     // «3204», «4-401» → «ауд. 3204»
    return { lesson: lesson, kind: kind, where: where, teacher: lesson ? (e.teacher || '').trim() : '' };
  }
  function remNote(e, mins) {
    var li = lessonInfo(e), where = li.where, lesson = li.lesson, kind = li.kind;
    var when = e.allDay ? 'весь день' : mins == null ? 'в ' + hm(e.start) : mins <= 0 ? 'начинается сейчас, в ' + hm(e.start) : 'через ' + durLabel(mins) + ', в ' + hm(e.start);
    var parts = [when.charAt(0).toUpperCase() + when.slice(1)];
    if (lesson) parts.push(kind ? kind : 'пара');
    if (where) parts.push(where);
    return { title: (isKey(e) ? '⚑ ' : '') + e.title, body: parts.join(' · ') };
  }

  /* выбор из нескольких событий, слитых в одну плашку */
  function pickEvent(list, d) {
    var dlg = h('dialog', { class: 'pick-dlg' });
    function close() { dlg.close(); dlg.remove(); }
    dlg.append(h('h2', null, cap(DOW_LONG[d.getDay()]) + ', ' + d.getDate() + ' ' + MON_GEN[d.getMonth()]),
      h('div', { class: 'pick-list' }, list.map(function (e) {
        return h('button', { type: 'button', class: 'mo-row' + (isKey(e) ? ' key' : ''), style: '--c:' + catById(e.cat).color, onclick: function () { close(); openEvent(e); } },
          h('span', { class: 'tm' }, hm(e.start) + '–' + hm(e.end)), h('span', { class: 'tt' }, evLabel(e) + (e._m.rep ? ' ↻' : '')));
      })),
      h('div', { class: 'dlg-actions' }, h('button', { type: 'button', class: 'btn', onclick: close }, 'Закрыть')));
    dlg.addEventListener('cancel', function () { setTimeout(function () { dlg.remove(); }, 0); });
    dlg.addEventListener('click', function (ev) { if (ev.target === dlg) close(); });
    document.body.append(dlg); dlg.showModal();
  }

  function adChip(e) {
    var chip = h('button', { type: 'button', class: 'ad-chip' + (isKey(e) ? ' key' : ''), style: '--c:' + catById(e.cat).color,
      onclick: function (ev) { ev.stopPropagation(); openEvent(e); } }, evLabel(e) + (e._m.rep ? ' ↻' : ''));
    return chip;
  }

  var lastViewMode = null;
  function renderView() {
    var SC = '.ag-main,.mo-day', was = {}, tag = S.settings.view + ymd(anchor);
    Array.prototype.forEach.call(document.querySelectorAll(SC), function (e) { was[e.className] = e.scrollTop; });
    drawView();
    if (renderView.tag === tag) Array.prototype.forEach.call(document.querySelectorAll(SC), function (e) { if (was[e.className]) e.scrollTop = was[e.className]; });
    renderView.tag = tag;
  }
  function drawView() {
    var root = $('#view');
    if (lastViewMode !== S.settings.view) { lastViewMode = S.settings.view; root.scrollTop = 0; }   // новый вид — с начала, а не с прокрутки прошлого
    if (S.settings.view === 'month') { root.replaceChildren(renderMonth()); return; }
    if (S.settings.view === 'day') { root.replaceChildren(renderAgenda()); return; }
    var days = viewDays(), hh = HH(), hs = S.settings.hourStart, he = S.settings.hourEnd, td = today();
    var now = new Date(), nowM = now.getHours() * 60 + now.getMinutes();
    var head = h('div', { class: 'wk-head', style: '--n:' + days.length }, h('div', null));
    var adCells = [];
    var body = h('div', { class: 'wk-body', style: '--n:' + days.length }, (function () {
      var g = h('div', { class: 'gutter', style: 'height:' + (he - hs) * hh + 'px' });
      for (var x = hs + 1; x < he; x++) g.append(h('span', { style: 'top:' + ((x - hs) * hh - 7) + 'px' }, x + ':00'));
      return g;
    })());
    days.forEach(function (d) {
      var key = ymd(d), isToday = sameDay(d, td), all = eventsOn(key);
      var evs = all.filter(function (e) { return !e.allDay; });
      adCells.push(h('div', { class: 'ad-cell' }, all.filter(function (e) { return e.allDay; }).map(adChip)));
      var mins = evs.reduce(function (a, e) { return a + (Math.min(e.end, 1440) - e.start); }, 0);
      // в шапке дня — только занятое время (в одну строку), число событий — во всплывающей подсказке
      var load = all.length ? (mins ? Math.floor(mins / 60) + ' ч' + (mins % 60 ? ' ' + (mins % 60) + ' м' : '') : 'весь день') : 'свободно';
      var loadTip = all.length ? 'Событий: ' + all.length : '';
      head.append(h('div', { class: 'dh' + (isToday ? ' today' : ''), title: loadTip || null },
        h('div', { class: 'top' }, h('span', { class: 'mute' }, DOW_SHORT[d.getDay()]),
          h('button', { type: 'button', class: 'num', 'aria-label': 'Открыть день: ' + DOW_LONG[d.getDay()] + ', ' + d.getDate() + ' ' + MON_GEN[d.getMonth()], onclick: function () { S.settings.view = 'day'; save(); setAnchor(d); } }, d.getDate())),
        h('div', { class: 'load' }, load)));
      var col = h('div', { class: 'col' + (isToday ? ' today' : ''), 'data-date': key, style: 'height:' + (he - hs) * hh + 'px',
        onpointerdown: function (ev) { startCreate(ev, col, key); } });
      // телефон, неделя: пересекающиеся события в узкой колонке — одной плашкой со списком, а не полосками по букве
      var narrow = isMobile() && !isLand() && days.length > 3, groups = {};
      // планшет до 900 px: колонка недели уже ~80 px — короткие названия, как на телефоне
      var shortT = narrow || (days.length > 3 && !!(window.matchMedia && window.matchMedia(isLand() ? '(max-width: 700px)' : '(max-width: 900px)').matches));
      // события целиком вне часов сетки не пропадают молча: метка у края колонки
      var before = evs.filter(function (e) { return e.end <= hs * 60; }), after = evs.filter(function (e) { return e.start >= he * 60; });
      [[before, 'up'], [after, 'down']].forEach(function (p) {
        var list = p[0], up = p[1] === 'up';
        if (!list.length) return;
        var first = up ? list[list.length - 1] : list[0];
        // узкая колонка недели на телефоне: только стрелка и число
        var txt = (up ? '↑ ' : '↓ ') + (narrow ? list.length : list.length > 1 ? list.length + ' ' + (up ? 'раньше' : 'позже') : hm(first.start) + ' ' + first.title);
        col.append(h('button', { type: 'button', class: 'ev-out ' + p[1] + (list.some(isKey) ? ' key' : ''), style: '--c:' + catById(first.cat).color,
          title: list.map(function (e) { return hm(e.start) + ' ' + e.title; }).join('\n'),
          'aria-label': list.length + ' ' + (up ? 'до ' + hs : 'после ' + he) + ':00, вне сетки: ' + list.map(function (e) { return e.title + ' ' + hm(e.start); }).join(', '),
          onpointerdown: function (ev) { ev.stopPropagation(); },
          onclick: function (ev) { ev.stopPropagation(); if (list.length === 1) openEvent(list[0]); else pickEvent(list, d); } }, txt));
      });
      var laid = layoutDay(evs).filter(function (L) { return !(L.ev.end <= hs * 60 || L.ev.start >= he * 60); });
      if (narrow) laid = laid.filter(function (L) {
        if (L._lanes < 2) return true;
        (groups[L._cl] = groups[L._cl] || []).push(L.ev);
        return false;
      });
      Object.keys(groups).forEach(function (k) {
        var g = groups[k], st = Math.min.apply(null, g.map(function (e) { return e.start; })), en = Math.max.apply(null, g.map(function (e) { return e.end; }));
        var top = (Math.max(st, hs * 60) - hs * 60) / 60 * hh, height = (Math.min(en, he * 60) - Math.max(st, hs * 60)) / 60 * hh - 2;
        col.append(h('button', { type: 'button', class: 'ev ev-group' + (g.some(isKey) ? ' key' : ''), style: '--c:' + catById(g[0].cat).color + ';top:' + (top + 1) + 'px;height:' + Math.max(height, 34) + 'px;left:2px;width:calc(100% - 4px)',
          'aria-label': DOW_LONG[d.getDay()] + ', ' + d.getDate() + ' ' + MON_GEN[d.getMonth()] + '. ' + g.length + ' события: ' + g.map(function (e) { return e.title + ' ' + hm(e.start); }).join(', '),
          onpointerdown: function (ev) { ev.stopPropagation(); }, onclick: function (ev) { ev.stopPropagation(); pickEvent(g, d); } },
          h('em', { class: 'ev-n' }, g.length),
          g.map(function (e) { return h('span', { class: 'ev-li', style: '--c:' + catById(e.cat).color }, shortTitle(e.title)); })));
      });
      laid.forEach(function (L) {
        var e = L.ev;
        var top = (Math.max(e.start, hs * 60) - hs * 60) / 60 * hh;
        var height = (Math.min(e.end, he * 60) - Math.max(e.start, hs * 60)) / 60 * hh - 2;
        var w = 100 / L._lanes;
        var node = h('div', { class: 'ev' + (isKey(e) ? ' key' : '') + (height < 34 ? ' short' : '') + (height < 29 ? ' one' : ''), tabindex: '0', role: 'button', 'aria-label': e.title + ', ' + DOW_LONG[d.getDay()] + ', ' + d.getDate() + ' ' + MON_GEN[d.getMonth()] + ', ' + hm(e.start) + '–' + hm(e.end) + (e.place ? ', ' + e.place : '') + (e._m.rep ? ', повторяется' : ''),
          style: '--c:' + catById(e.cat).color + ';top:' + (top + 1) + 'px;height:' + Math.max(height, 18) + 'px;left:calc(' + (L._lane * w) + '% + 2px);width:calc(' + w + '% - 4px)',
          onpointerdown: function (evt) { startMove(evt, node, e); },
          onkeydown: function (evt) { if (evt.key === 'Enter' || evt.key === ' ') { evt.preventDefault(); openEvent(e); } } },
          h('b', null, shortT ? shortTitle(e.title) : evLabel(e)), h('span', null, hm(e.start) + '–' + hm(e.end) + (e._m.rep ? ' ↻' : '') + (e.obs ? ' ↗' : '')),
          h('div', { class: 'rz', 'aria-hidden': 'true', onpointerdown: function (evt) { startResize(evt, node, e); } }));
        col.append(node);
      });
      if (isToday && nowM >= hs * 60 && nowM <= he * 60) col.append(h('div', { class: 'nowline', style: 'top:' + (nowM - hs * 60) / 60 * hh + 'px' }));
      body.append(col);
    });
    var parts = [head];
    if (adCells.some(function (c) { return c.childNodes.length; })) {
      parts.push(h('div', { class: 'wk-head wk-allday', style: '--n:' + days.length }, h('div', { class: 'ad-label' }, 'весь день'), adCells));
    }
    parts.push(body);
    root.replaceChildren(h('div', { class: 'wk' }, h('div', { class: 'wk-in' }, parts)));
  }

  // значки рисуем, а не печатаем символами: у «‹», «›» и «×» в шрифте место не по центру строки
  function icon(d, size, w) {
    var ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path');
    var a = { viewBox: '0 0 24 24', width: size, height: size, 'aria-hidden': 'true', fill: 'none', stroke: 'currentColor', 'stroke-width': w || 2.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'class': 'gl' };
    Object.keys(a).forEach(function (k) { svg.setAttribute(k, a[k]); });
    p.setAttribute('d', d); svg.append(p); return svg;
  }
  var IC_L = 'M14.5 6l-6 6 6 6', IC_R = 'M9.5 6l6 6-6 6', IC_X = 'M7 7l10 10M17 7L7 17';
  function weekInfo(d) {
    var ss = S.settings.semStart;
    if (ss) {
      var n = Math.round((startOfWeek(d) - startOfWeek(parseYmd(ss))) / 604800000) + 1;
      if (n >= 1) return { n: n, par: n % 2 ? 'числитель' : 'знаменатель' };
    }
    return { n: isoWeek(startOfWeek(d)), par: '' };
  }
  function fmtDur(min) {
    if (min < 60) return min + ' мин';
    return Math.floor(min / 60) + ' ч' + (min % 60 ? ' ' + (min % 60) + ' мин' : '');
  }
  function firstLine(t) { return String(t || '').split('\n').filter(function (x) { return x.trim(); })[0] || ''; }

  function renderAgenda() {
    var key = ymd(anchor), td = today(), ws = startOfWeek(anchor), isToday = sameDay(anchor, td), isPast = anchor < td, nm = nowMin();
    var strip = h('div', { class: 'strip2' }, [0, 1, 2, 3, 4, 5, 6].map(function (i) {
      var d = addDays(ws, i), es = eventsOn(ymd(d)), timed = es.filter(function (e) { return !e.allDay; });
      var mins = timed.reduce(function (a, e) { return a + (e.end - e.start); }, 0);
      var w = es.length ? Math.max(14, Math.min(100, Math.round(mins / 480 * 100))) : 0;
      return h('button', { type: 'button', class: 'sd' + (sameDay(d, anchor) ? ' sel' : '') + (sameDay(d, td) ? ' today' : ''),
        'aria-label': DOW_LONG[d.getDay()] + ', ' + d.getDate() + ' ' + MON_GEN[d.getMonth()] + ', событий: ' + es.length, onclick: function () { setAnchor(d); } },
        h('span', null, DOW_SHORT[d.getDay()]), h('b', null, d.getDate()),
        h('em', { class: es.some(isKey) ? 'key' : '' }, h('i', { style: 'width:' + w + '%' })));
    }));

    var evs = eventsOn(key), ad = evs.filter(function (e) { return e.allDay; }), timed = evs.filter(function (e) { return !e.allDay; });
    var tl = h('div', { class: 'tl' });
    var upcomingMarked = false;
    var habs = S.habits.filter(function (hb) { return typeof hb.at === 'number'; }).sort(function (a, b) { return a.at - b.at; }), habI = 0;
    var canMark = anchor <= td;
    function habitRow(hb) {
      var on = (S.log[hb.id] || []).indexOf(key) >= 0, late = !on && isToday && hb.at < nm;
      var b = h('button', { type: 'button', class: 'tl-hab' + (on ? ' on' : '') + (late ? ' late' : ''), disabled: !canMark, 'aria-pressed': on ? 'true' : 'false',
        'aria-label': (on ? 'Сделано: ' : 'Отметить: ') + hb.title, onclick: function () { toggleHabit(hb, key); } },
        h('span', { class: 'ck', 'aria-hidden': 'true' }, on ? '✓' : ''), h('b', { class: 'tm' }, hm(hb.at)), h('span', { class: 't' }, hb.title),
        h('em', { class: 'mute small' }, 'серия ' + streak(hb.id)));
      return h('div', { class: 'tl-row hab' }, h('span', { class: 'dot', 'aria-hidden': 'true' }), b);
    }
    function flushHabits(before) { while (habI < habs.length && habs[habI].at < before) tl.append(habitRow(habs[habI++])); }
    function noteOf(e) {
      var n = firstLine(e.notes), li = lessonInfo(e), info = [], bits = [];
      if (li.kind) info.push(h('span', { class: 'tl-kind' }, li.kind));
      if (li.where) info.push(h('span', { class: 'tl-i' }, h('i', { class: 'ic-pin', 'aria-hidden': 'true' }), li.where));
      if (li.teacher) info.push(h('span', { class: 'tl-i' }, h('i', { class: 'ic-user', 'aria-hidden': 'true' }), li.teacher));
      if (e.travel && !e.allDay) bits.push('дорога ' + fmtDur(e.travel) + ', выйти в ' + hm(Math.max(0, e.start - e.travel)));
      if (!n && !bits.length && !info.length) return null;
      return h('div', null, info.length ? h('div', { class: 'tl-info' }, info) : null,
        bits.length ? h('div', { class: 'tl-note' }, bits.join(' · ')) : null, n ? h('div', { class: 'tl-note' }, n) : null);
    }
    function badges(e) { return (e._m.rep ? ' ↻' : '') + (e.obs ? ' ↗' : ''); }
    timed.forEach(function (e, i) {
      flushHabits(e.start);
      var cat = catById(e.cat), state = isPast ? 'past' : isToday ? (e.end <= nm ? 'past' : e.start <= nm ? 'now' : 'next') : 'next';
      var cls = 'tl-card' + (isKey(e) ? ' keyc' : '');
      if (state === 'past') {
        tl.append(h('div', { class: 'tl-row past' }, h('span', { class: 'dot', 'aria-hidden': 'true' }, '✓'),
          h('button', { type: 'button', class: 'tl-past', onclick: function () { openEvent(e); } }, hm(e.start) + ' · ' + evLabel(e) + (lessonInfo(e).where ? ' · ' + lessonInfo(e).where : ''))));
      } else if (state === 'now') {
        var pct = Math.max(2, Math.min(100, Math.round((nm - e.start) / Math.max(1, e.end - e.start) * 100)));
        tl.append(h('div', { class: 'tl-row now' }, h('span', { class: 'dot', 'aria-hidden': 'true' }),
          h('button', { type: 'button', class: cls + ' now', style: '--c:' + cat.color, onclick: function () { openEvent(e); } },
            h('div', { class: 'meta' }, h('span', { class: 'tag' }, cat.name), h('b', { class: 'tm' }, hm(e.start) + '–' + hm(e.end)), h('em', { class: 'live' }, 'идёт сейчас')),
            h('div', { class: 'tl-title' }, evLabel(e) + badges(e)), noteOf(e),
            h('div', { class: 'bar', role: 'progressbar', 'aria-valuenow': pct, 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('i', { style: 'width:' + pct + '%' })),
            h('div', { class: 'left' }, 'Осталось ' + fmtDur(e.end - nm) + ' · до ' + hm(e.end)))));
      } else {
        var until = (isToday && !upcomingMarked) ? 'через ' + fmtDur(e.start - nm) : '';
        if (isToday) upcomingMarked = true;
        tl.append(h('div', { class: 'tl-row' }, h('span', { class: 'dot', 'aria-hidden': 'true' }),
          h('button', { type: 'button', class: cls, style: '--c:' + cat.color, onclick: function () { openEvent(e); } },
            h('div', { class: 'meta' }, h('span', { class: 'tag' }, cat.name), h('b', { class: 'tm' }, hm(e.start) + '–' + hm(e.end)), until ? h('span', { class: 'sub' }, until) : null),
            h('div', { class: 'tl-title' }, evLabel(e) + badges(e)), noteOf(e))));
      }
      var nx = timed[i + 1];
      if (nx && nx.start - e.end >= 15) {
        var gapPast = isPast || (isToday && nx.start <= nm);
        if (!gapPast) {
          var gap = nx.start - e.end, t0 = taskForWindow(gap);
          flushHabits(nx.start);
          tl.append(h('div', { class: 'tl-row win' }, h('span', { class: 'dot', 'aria-hidden': 'true' }),
            h('div', { class: 'tl-win' },
              h('div', { class: 'win-h' }, 'Окно ' + fmtDur(gap), h('span', { class: 'sub' }, hm(e.end) + '–' + hm(nx.start))),
              t0 ? h('button', { type: 'button', class: 'win-task', onclick: function () { var snap = snapshot(); t0.done = true; t0.doneAt = ymd(new Date()); save(); render(); offerUndo(snap, 'Готово: «' + t0.title + '»'); } },
                h('span', { class: 'ck', 'aria-hidden': 'true' }, '○'), h('span', null, h('b', null, 'Успеть: '), t0.title + (t0.dur ? ' · ' + durLabel(t0.dur) : ''))) : null)));
        }
      }
    });
    flushHabits(1e9);
    if (!evs.length && !habs.length) tl.classList.add('bare');
    if (!evs.length && !habs.length) tl.append(S.events.length ? h('div', { class: 'empty big' }, 'На этот день ничего нет.', h('br'), 'Нажмите «+» или скажите, например: «завтра в 15 консультация».')
      // записей ещё нет: один ясный призыв и мягкий путь для тех, кто хочет сначала посмотреть
      : h('div', { class: 'empty big first' }, h('b', null, 'Начните с одного дела'), 'День, время и напоминание возьмёт на себя календарь.',
          h('button', { type: 'button', class: 'btn primary', onclick: function () { openEvent(null); } }, 'Добавить дело'),
          h('button', { type: 'button', class: 'first-how', onclick: function () { if (window.CalGuide) window.CalGuide.tour('add'); } }, 'Показать, как это работает')));
    var adBox = ad.length ? h('div', { class: 'tl-ad' }, ad.map(adChip)) : null;
    // на телефоне стрелки по бокам листают недели (раньше было только скрытое смахивание по дню)
    // смахнуть полоску с днями — соседняя неделя (смахивание по самому дню листает дни)
    var sx = null, sy = 0;
    strip.addEventListener('touchstart', function (e) { e.stopPropagation(); sx = e.touches.length === 1 ? e.touches[0].clientX : null; sy = e.touches[0].clientY; }, { passive: true });
    strip.addEventListener('touchend', function (e) {
      e.stopPropagation();
      if (sx === null) return;
      var t = e.changedTouches[0], dx = t.clientX - sx; sx = null;
      if (Math.abs(dx) > 50 && Math.abs(t.clientY - sy) < 45) setAnchor(addDays(anchor, dx < 0 ? 7 : -7));
    }, { passive: true });
    return h('div', { class: 'ag-wrap' }, h('div', { class: 'ag-side' }, strip), h('div', { class: 'ag-main' }, adBox, tl));
  }

  /* месяц с клавиатуры: выбранная дата переживает перерисовку при смене месяца */
  var moFocus = null;
  function moKey(ev, d, grid) {
    var k = ev.key, t = null, ws = S.settings.weekStart, col = (d.getDay() - ws + 7) % 7;
    if (k === 'ArrowLeft') t = addDays(d, -1);
    else if (k === 'ArrowRight') t = addDays(d, 1);
    else if (k === 'ArrowUp') t = addDays(d, -7);
    else if (k === 'ArrowDown') t = addDays(d, 7);
    else if (k === 'Home') t = addDays(d, -col);
    else if (k === 'End') t = addDays(d, 6 - col);
    else if (k === 'PageUp' || k === 'PageDown') {
      var m = d.getMonth() + (k === 'PageUp' ? -1 : 1), last = new Date(d.getFullYear(), m + 1, 0).getDate();
      t = new Date(d.getFullYear(), m, Math.min(d.getDate(), last));
    }
    else if (k === 'Enter' || k === ' ') { ev.preventDefault(); ev.stopPropagation(); S.settings.view = 'day'; save(); setAnchor(d); return; }
    else if (k === 'n' || k === 'т') { ev.preventDefault(); ev.stopPropagation(); openEvent(null, slotFor(ymd(d))); return; }
    else return;
    ev.preventDefault(); ev.stopPropagation();
    moFocus = ymd(t);
    var el = grid.querySelector('.mo-cell[data-date="' + moFocus + '"]');
    if (el && t.getMonth() === anchor.getMonth()) {
      Array.prototype.forEach.call(grid.querySelectorAll('.mo-cell[tabindex="0"]'), function (c) { c.tabIndex = -1; });
      el.tabIndex = 0; el.focus();
      return;
    }
    setAnchor(t);   // другой месяц: перерисовать и вернуть фокус на ту же дату
    var again = document.querySelector('.mo-cell[data-date="' + moFocus + '"]');
    if (again) again.focus();
  }
  function renderMonth() {
    var first = startOfWeek(new Date(anchor.getFullYear(), anchor.getMonth(), 1)), td = today();
    var head = h('div', { class: 'mo-head' });
    for (var i = 0; i < 7; i++) head.append(h('div', null, DOW_SHORT[(S.settings.weekStart + i) % 7]));
    var grid = h('div', { class: 'mo-grid', role: 'group', 'aria-label': MON_NOM[anchor.getMonth()] + ' ' + anchor.getFullYear() + '. Стрелки — выбор дня, Enter — открыть день, N — новое событие' }), mob = isMobile();
    if (mob) grid.classList.add('mob');
    var moStop = moFocus && moFocus.slice(0, 7) === ymd(anchor).slice(0, 7) ? moFocus : ymd(anchor);
    for (var j = 0; j < 42; j++) {
      (function (d) {
        var key = ymd(d), evs = eventsOn(key), cls = 'mo-cell';
        if (d.getMonth() !== anchor.getMonth()) cls += ' out';
        if (sameDay(d, td)) cls += ' today';
        if (mob) {
          // телефон: точки вместо обрезанных плашек, по нажатию — список дня под сеткой
          if (sameDay(d, anchor)) cls += ' sel';
          var dots = h('div', { class: 'mo-dots' }, evs.slice(0, 4).map(function (e) { return h('i', { class: isKey(e) ? 'key' : '', style: '--c:' + catById(e.cat).color }); }));
          grid.append(h('button', { type: 'button', class: cls, 'data-date': key, 'aria-label': d.getDate() + ' ' + MON_GEN[d.getMonth()] + ', событий: ' + evs.length,
            onclick: function () { setAnchor(d); } }, h('span', { class: 'n' }, d.getDate()), dots));
          return;
        }
        // клавиатура: одна ячейка в порядке Tab, стрелки двигают выбор, Enter — открыть день, N — событие на эту дату
        var cell = h('div', { class: cls, 'data-date': key, tabindex: key === moStop ? '0' : '-1',
          'aria-label': d.getDate() + ' ' + MON_GEN[d.getMonth()] + ', ' + DOW_LONG[d.getDay()] + ', ' + (evs.length ? 'событий: ' + evs.length : 'событий нет'),
          onkeydown: function (ev) { if (ev.target === cell) moKey(ev, d, grid); },
          onclick: function () { openEvent(null, slotFor(key)); } },
          h('button', { type: 'button', class: 'n', onclick: function (e) { e.stopPropagation(); S.settings.view = 'day'; save(); setAnchor(d); } }, d.getDate()));
        evs.slice(0, 3).forEach(function (e) {
          var chip = h('button', { type: 'button', class: 'mo-ev' + (isKey(e) ? ' key' : ''), style: '--c:' + catById(e.cat).color,
            onpointerdown: function (evt) { startChipDrag(evt, chip, e); },
            onclick: function (evt) { evt.stopPropagation(); if (evt.detail === 0) openEvent(e); } },
            (e.allDay ? '' : hm(e.start) + ' ') + evLabel(e) + (e._m.rep ? ' ↻' : ''));
          cell.append(chip);
        });
        // «ещё N» — кнопка со всеми событиями дня, а не провал в «Новое событие»
        if (evs.length > 3) cell.append(h('button', { type: 'button', class: 'more', 'aria-label': 'Все события дня: ' + evs.length,
          onclick: function (ev) { ev.stopPropagation(); pickEvent(evs, d); } }, 'ещё ' + (evs.length - 3)));
        grid.append(cell);
      })(addDays(first, j));
    }
    if (!mob) return h('div', { class: 'mo' }, h('div', { class: 'mo-cal' }, head, grid));
    var ak = ymd(anchor), list = eventsOn(ak);
    var day = h('div', { class: 'mo-day' },
      h('div', { class: 'mo-day-h' }, h('b', null, cap(DOW_LONG[anchor.getDay()]) + ', ' + anchor.getDate() + ' ' + MON_GEN[anchor.getMonth()]),
        h('button', { type: 'button', class: 'btn', 'aria-label': 'Открыть день', onclick: function () { S.settings.view = 'day'; save(); render(); } }, isLand() ? 'Открыть' : 'Открыть день')),
      list.length ? list.map(function (e) {
        return h('button', { type: 'button', class: 'mo-row' + (isKey(e) ? ' key' : ''), style: '--c:' + catById(e.cat).color, onclick: function () { openEvent(e); } },
          h('span', { class: 'tm' }, e.allDay ? 'весь день' : hm(e.start) + '–' + hm(e.end)), h('span', { class: 'tt' }, evLabel(e) + (e._m.rep ? ' ↻' : '')));
      }) : h('div', { class: 'empty one' }, 'Событий нет'),
      h('button', { type: 'button', class: 'btn wide mo-add', onclick: function () { openEvent(null, slotFor(ak)); } }, '+ Событие на этот день'));
    return h('div', { class: 'mo' }, h('div', { class: 'mo-cal' }, head, grid), day);
  }

  function renderDeadlines() {
    var root = $('#deadlines'), list = [], td = today(), nm = nowMin(), tdk = ymd(td);
    for (var i = 0; i < 45 && list.length < 8; i++) {
      (function (i) {
        var d = addDays(td, i);
        eventsOn(ymd(d)).forEach(function (e) {
          if (!isKey(e) || e._cont) return;
          if (i === 0 && !e.allDay && e.end <= nm) return;
          list.push({ d: d, e: e, n: i });
        });
      })(i);
    }
    // задачи со сроком: просроченные и на ближайшие 45 дней
    S.tasks.forEach(function (t) {
      if (t.done || !t.due) return;
      var n = dayDiff(t.due, tdk);
      if (n > 45) return;
      list.push({ d: parseYmd(t.due), t: t, n: n });
    });
    list.sort(function (a, b) { return a.n - b.n || (a.e ? (a.e.allDay ? 0 : a.e.start) : 1441) - (b.e ? (b.e.allDay ? 0 : b.e.start) : 1441); });
    list = list.slice(0, 8);
    root.classList.toggle('is-empty', !list.length);
    if (!list.length) { root.replaceChildren(h('div', { class: 'empty one' }, 'Ближайших дедлайнов нет')); return; }
    root.replaceChildren.apply(root, list.map(function (x) {
      var when = x.n < 0 ? 'просрочено' : x.n === 0 ? 'сегодня' : x.n === 1 ? 'завтра' : 'через ' + x.n + ' дн.';
      var meta = DOW_SHORT[x.d.getDay()] + ' ' + x.d.getDate() + ' ' + MON_SHORT[x.d.getMonth()];
      if (x.t) {
        return h('button', { type: 'button', class: 'dl-row dl-task', style: '--c:var(--accent)', onclick: function () { S.settings.view = 'day'; save(); setAnchor(x.d); } },
          h('span', { class: 'dl-when' + (x.n < 0 ? ' late' : x.n <= 1 ? ' soon' : '') }, when),
          h('span', { class: 'dl-body' }, h('b', null, x.t.title), h('span', { class: 'mute small' }, meta + ' · задача')));
      }
      return h('button', { type: 'button', class: 'dl-row', style: '--c:' + catById(x.e.cat).color, onclick: function () { S.settings.view = 'day'; save(); setAnchor(x.d); } },
        h('span', { class: 'dl-when' + (x.n <= 1 ? ' soon' : '') }, when),
        h('span', { class: 'dl-body' }, h('b', null, x.e.title),
          h('span', { class: 'mute small' }, meta + (x.e.allDay ? '' : ', ' + hm(x.e.start)))));
    }));
  }

  /* две строки о сегодняшнем дне для заставки: дедлайн → пары или события → окно → задачи → «Свободный день» */
  function plural(n, one, few, many) { var a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many; }
  function daySummary() {
    var tdk = ymd(today()), nm = nowMin(), out = [];
    var evs = eventsOn(tdk).filter(function (e) { return !e._cont; });
    var dl = evs.filter(function (e) { return isKey(e) && (e.allDay || e.end > nm); })[0];
    var dt = S.tasks.filter(function (t) { return !t.done && t.due === tdk; })[0];
    if (dl) out.push(['dl', 'Дедлайн: ' + dl.title + (dl.allDay ? '' : ' в ' + hm(dl.start))]);
    else if (dt) out.push(['dl', 'Срок сегодня: ' + dt.title]);
    var timed = evs.filter(function (e) { return !e.allDay && !isKey(e); });
    var left = timed.filter(function (e) { return e.end > nm; });
    if (left.length) {
      var study = left.every(function (e) { return e.cat === 'study'; }), n = left.length;
      var noun = study ? plural(n, 'пара', 'пары', 'пар') : plural(n, 'событие', 'события', 'событий');
      var nx = left.filter(function (e) { return e.start > nm; })[0];
      if (left.length === timed.length && left[0].start > nm) out.push(['ev', n + ' ' + noun + ', ' + (study ? 'первая' : 'первое') + ' в ' + hm(left[0].start)]);
      else out.push(['ev', 'Ещё ' + n + ' ' + noun + (nx ? ', ' + (study ? 'следующая' : 'следующее') + ' в ' + hm(nx.start) : '')]);
      for (var i = 0, end = left[0].end; i + 1 < left.length; i++) {
        var b = left[i + 1];
        if (b.start - Math.max(end, nm) >= 30) { out.push(['win', 'Окно ' + hm(Math.max(end, nm)) + '–' + hm(b.start)]); break; }
        end = Math.max(end, b.end);
      }
    } else if (!out.length) out.push(['free', timed.length ? 'На сегодня всё' : 'Свободный день']);
    var open = S.tasks.filter(function (t) { return !t.done && t.due && t.due <= tdk; }).length;
    if (open) out.push(['task', open + ' ' + plural(open, 'задача', 'задачи', 'задач') + ' на сегодня']);
    return out.slice(0, 2);
  }

  /* «Запланировать»: ставит задачу в ближайшее свободное окно до срока */
  function scheduleTask(t) {
    var CP = window.CalPrep, len = t.dur || 60, td = ymd(today());
    if (!CP) return;
    var last = t.due && t.due >= td ? t.due : shiftDate(td, 13), slot = null;
    for (var k = td; k <= last && !slot; k = shiftDate(k, 1)) slot = CP.pick(k, len, len, CP.nowFrom(k));
    if (!slot) { toast('До срока нет свободного окна на ' + durLabel(len) + '. Поставьте задачу вручную или сократите время.'); return; }
    var snap = snapshot();
    var cat = S.cats.some(function (c) { return c.id === 'study'; }) && KW_STUDY.test(t.title) ? 'study' : S.settings.defaultCat || S.cats[0].id;
    var made = mark({ id: uid(), title: t.title, date: slot.date, start: slot.start, end: slot.end, cat: cat, notes: '', rep: null, ex: [], task: t.id });
    S.events.push(made);
    t.planned = slot.date;
    save(); render();
    var d = parseYmd(slot.date);
    offerUndo(snap, 'Запланировано: ' + DOW_SHORT[d.getDay()] + ' ' + d.getDate() + ' ' + MON_SHORT[d.getMonth()] + ', ' + hm(slot.start) + '–' + hm(slot.end), { ev: made, date: slot.date, label: 'Запланировано', edit: true });
  }
  var KW_STUDY = /пара|лекци|лаб|матан|линал|физик|англ|коллок|экзамен|семинар|учёб|учеб|курсов|презент|слайд/i;

  function checkBtn(on, label, round, fn) {
    return h('button', { type: 'button', class: 'chk' + (round ? ' round' : '') + (on ? ' on' : ''), 'aria-pressed': on ? 'true' : 'false', 'aria-label': label, onclick: fn }, on ? '✓' : '');
  }

  var TASK_DURS = [[0, 'Не указано'], [15, '15 мин'], [30, '30 мин'], [45, '45 мин'], [60, '1 ч'], [90, '1,5 ч'], [120, '2 ч'], [180, '3 ч']];
  function durOptions(sel, cur) {
    sel.replaceChildren.apply(sel, TASK_DURS.map(function (d) { return h('option', { value: String(d[0]) }, d[1]); }));
    sel.value = String(TASK_DURS.some(function (d) { return d[0] === cur; }) ? cur : 0);
  }
  function durLabel(m) { var d = TASK_DURS.filter(function (x) { return x[0] === m; })[0]; return d ? d[1] : fmtDur(m); }
  /* задача для окна: по сроку; если время указано, она должна поместиться, из подходящих берём самую крупную */
  function taskForWindow(gap) {
    var open = S.tasks.filter(function (t) { return !t.done && (!t.dur || t.dur <= gap); });
    open.sort(function (a, b) { return String(a.due || '9').localeCompare(String(b.due || '9')) || (b.dur || 0) - (a.dur || 0); });
    return open[0] || null;
  }
  function renderTasks() {
    var root = $('#tasks'), td = ymd(today());
    var list = S.tasks.slice().sort(function (a, b) { return (a.done - b.done) || String(a.due || '9').localeCompare(String(b.due || '9')); });
    $('#taskCount').textContent = S.tasks.length ? S.tasks.filter(function (t) { return t.done; }).length + ' из ' + S.tasks.length : '';
    if (!list.length) { root.replaceChildren(h('div', { class: 'empty' }, 'Задач пока нет. Нажмите «+» и впишите, что нужно сделать.')); return; }
    // в строке только нужное; срок, длительность, «в календарь» и удаление — в окне по нажатию
    root.replaceChildren.apply(root, list.map(function (t) {
      var late = !t.done && t.due && t.due < td, meta = [];
      if (t.due) { var d = parseYmd(t.due); meta.push(h('span', null, DOW_SHORT[d.getDay()] + ' ' + d.getDate() + ' ' + MON_SHORT[d.getMonth()])); }
      if (late) meta.push(h('span', { class: 'late' }, 'просрочено'));
      if (t.dur) meta.push(h('span', null, durLabel(t.dur)));
      if (!t.done && S.events.some(function (e) { return e.task === t.id; })) meta.push(h('span', { class: 'planned' }, 'в календаре'));
      return h('div', { class: 'item' },
        checkBtn(t.done, 'Выполнено: ' + t.title, false, function () { t.done = !t.done; t.doneAt = t.done ? ymd(new Date()) : undefined; save(); render(); }),
        h('button', { type: 'button', class: 'body it-open', title: 'Открыть задачу', onclick: function () { openTask(t); } },
          h('span', { class: 't' + (t.done ? ' done' : '') }, t.title), meta.length ? h('span', { class: 'mute small tmeta' }, meta) : null));
    }));
  }

  function streak(id) {
    var log = S.log[id] || [], d = today(), n = 0;
    if (log.indexOf(ymd(d)) < 0) d = addDays(d, -1);
    while (log.indexOf(ymd(d)) >= 0) { n++; d = addDays(d, -1); }
    return n;
  }
  function toggleHabit(hb, key) {
    var l = S.log[hb.id] || (S.log[hb.id] = []), i = l.indexOf(key);
    if (i >= 0) l.splice(i, 1); else l.push(key);
    save(); render();
  }
  /* неделя привычки: 7 кружков, последний — сегодня; по нажатию отмечается день */
  function habitWeek(hb) {
    var td = today(), log = S.log[hb.id] || [], box = h('div', { class: 'hweek', role: 'group', 'aria-label': 'Последние 7 дней: ' + hb.title });
    for (var i = 6; i >= 0; i--) {
      (function (d) {
        var k = ymd(d), on = log.indexOf(k) >= 0;
        box.append(h('button', { type: 'button', class: 'hd' + (on ? ' on' : '') + (i === 0 ? ' td' : ''), 'aria-pressed': on ? 'true' : 'false',
          title: DOW_SHORT[d.getDay()] + ' ' + d.getDate() + ' ' + MON_SHORT[d.getMonth()], 'aria-label': (on ? 'Сделано ' : 'Не сделано ') + DOW_SHORT[d.getDay()] + ' ' + d.getDate(),
          onclick: function () { toggleHabit(hb, k); } }, h('i', null), h('span', null, DOW_SHORT[d.getDay()].slice(0, 2))));
      })(addDays(td, -i));
    }
    return box;
  }
  function renderHabits() {
    var root = $('#habits'), td = ymd(today());
    $('#habitCount').textContent = S.habits.length ? 'сегодня ' + S.habits.filter(function (x) { return (S.log[x.id] || []).indexOf(td) >= 0; }).length + ' из ' + S.habits.length : '';
    if (!S.habits.length) {
      root.replaceChildren(h('div', { class: 'empty' }, 'Что хотите делать каждый день? Например:'),
        h('div', { class: 'hb-ideas' }, ['Зарядка', 'Чтение 20 минут', 'Прогулка'].map(function (t) { return h('button', { type: 'button', class: 'btn', onclick: function () { openHabit(null, { title: t }); } }, t); })));
      return;
    }
    root.replaceChildren.apply(root, S.habits.map(function (hb) {
      var on = (S.log[hb.id] || []).indexOf(td) >= 0, st = streak(hb.id);
      return h('div', { class: 'habit' + (on ? ' on' : '') },
        checkBtn(on, 'Сегодня сделано: ' + hb.title, true, function () { toggleHabit(hb, td); }),
        h('div', { class: 'hb-body' },
          h('button', { type: 'button', class: 'hb-top it-open', title: 'Открыть привычку', onclick: function () { openHabit(hb); } }, h('span', { class: 't' }, hb.title),
            hb.at != null ? h('span', { class: 'mute small' }, hm(hb.at)) : null, st > 1 ? h('span', { class: 'hb-st', title: 'Серия дней подряд' }, '🔥 ' + st) : null),
          h('div', { class: 'hb-bot' }, habitWeek(hb))));
    }));
  }

  /* ---------- окно задачи и привычки: одно на двоих, такое же, как у события ---------- */
  var itDlg = $('#itemDialog'), itKind = 'task', itCur = null, itSaved = false, itOther = null;
  function itErr(on) { $('#itTitleErr').hidden = !on; if (on) $('#itTitle').setAttribute('aria-invalid', 'true'); else $('#itTitle').removeAttribute('aria-invalid'); }
  function openItem(kind, it, draft) {
    var task = kind === 'task', d = it || draft || {};
    itKind = kind; itCur = it || null; itSaved = false;
    $('#itType').hidden = !!it;                             // у готовой записи вид не меняется
    Array.prototype.forEach.call($('#itType').querySelectorAll('button'), function (b) { b.setAttribute('aria-checked', b.dataset.v === kind ? 'true' : 'false'); });
    $('#itHeading').textContent = task ? (it ? 'Задача' : 'Новая задача') : (it ? 'Привычка' : 'Новая привычка');
    $('#itTitle').value = d.title || ''; itErr(false);
    $('#itTitle').placeholder = task ? 'Что нужно сделать' : 'Что делать каждый день';
    $('#itTaskRow').hidden = !task; $('#itHabitRow').hidden = task;
    $('#itDue').value = d.due || ''; $('#itDue').placeholder = 'Без срока';
    durOptions($('#itDur'), d.dur || 0);
    $('#itAt').value = d.at != null ? hm(d.at) : ''; $('#itAt').placeholder = 'Без времени';
    var planned = !!it && S.events.some(function (e) { return e.task === it.id; });
    $('#itPlan').hidden = !task || !!(it && it.done);
    $('#itPlanText').textContent = planned ? 'Уже в календаре. Найти ещё время' : 'Найти свободное время';
    $('#itDelete').style.display = it ? '' : 'none';
    if (itDlg.open) return;                                 // переключили «Задача / Привычка» в открытом окне
    itDlg.showModal();
    if (!(window.matchMedia && window.matchMedia('(pointer:coarse)').matches)) $('#itTitle').focus();
  }
  $('#itType').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b || b.dataset.v === itKind || itCur) return;
    var d = itRead();
    openItem(b.dataset.v, null, Object.assign({}, itOther, { title: d.title })); itOther = d;   // введённое в другом виде вернётся, если переключить обратно
  });
  function openTask(t, draft) { itOther = null; openItem('task', t, draft); }
  function openHabit(hb, draft) { itOther = null; openItem('habit', hb, draft); }
  function itRead() {
    var at = /^(\d{1,2}):(\d{2})$/.exec($('#itAt').value), d = { title: $('#itTitle').value.trim() };
    if (itKind === 'task') { d.due = $('#itDue').value || ''; d.dur = +$('#itDur').value || undefined; }
    else d.at = at ? +at[1] * 60 + +at[2] : undefined;
    return d;
  }
  function itSave(plan) {
    var d = itRead(), it = itCur, snap = snapshot();
    if (!d.title) { itErr(true); $('#itTitle').focus(); return; }
    itSaved = true; itDlg.close();
    if (it) { Object.assign(it, d); delete it.demo; }
    else {
      it = Object.assign({ id: uid() }, d);
      if (itKind === 'task') { it.done = false; S.tasks.push(it); } else S.habits.push(it);
    }
    save(); render();
    if (plan) scheduleTask(it);
    else if (!itCur) offerUndo(snap, '«' + it.title + '» ' + (itKind === 'task' ? 'в задачах' : 'в привычках'));
  }
  $('#itForm').addEventListener('submit', function (e) { e.preventDefault(); itSave(); });
  $('#itPlan').addEventListener('click', function () { itSave(true); });
  $('#itTitle').addEventListener('input', function () { itErr(false); });
  $('#itBack').addEventListener('click', function () { itDlg.close(); });
  $('#itCancel').addEventListener('click', function () { itDlg.close(); });
  $('#itDelete').addEventListener('click', function () {
    var it = itCur, snap = snapshot();
    if (!it) return;
    itSaved = true; itDlg.close();
    if (itKind === 'task') S.tasks = S.tasks.filter(function (x) { return x !== it; });
    else { S.habits = S.habits.filter(function (x) { return x !== it; }); delete S.log[it.id]; }
    save(); render(); offerUndo(snap, itKind === 'task' ? 'Задача удалена' : 'Привычка «' + it.title + '» удалена');
  });
  // новую закрыли без сохранения — набранное не пропадает, как у события
  itDlg.addEventListener('close', function () {
    if (itSaved || itCur || touring) return;
    var d = itRead(), kind = itKind;
    if (d.title) toast('Не сохранено: «' + d.title + '»', { ms: 8000, action: ['Вернуть', function () { openItem(kind, null, d); }] });
  });

  /* нагрузка недели: столбики для «Итогов недели» */
  function weekLoad(day) {
    var s = startOfWeek(day), days = [], max = 0, total = 0;
    for (var i = 0; i < 7; i++) {
      var d = addDays(s, i);
      var mins = eventsOn(ymd(d)).filter(function (e) { return !e.allDay; }).reduce(function (a, e) { return a + (Math.min(e.end, 1440) - e.start); }, 0);
      days.push({ d: d, m: mins }); max = Math.max(max, mins); total += mins;
    }
    var top = Math.max(240, max);
    function hrs(m) { var v = Math.round(m / 6) / 10; return String(v).replace('.', ','); }
    var kids = days.map(function (x) {
      return h('div', { title: hrs(x.m) + ' ч' },
        h('em', null, x.m ? hrs(x.m) : ''),
        h('i', { class: (sameDay(x.d, today()) ? 'cur' : '') + (x.m ? '' : ' zero'), style: 'height:' + (x.m ? Math.max(4, Math.round(x.m / top * 44)) : 2) + 'px' }),
        h('span', null, DOW_SHORT[x.d.getDay()]));
    });
    return h('div', null, h('div', { class: 'bars' }, kids), h('div', { class: 'mute small load-sum' }, total ? 'Всего ' + hrs(total) + ' ч, в среднем ' + hrs(total / 7) + ' ч в день' : 'На этой неделе событий нет'));
  }

  /* ---------- изменение событий и повторов ---------- */
  var FIELDS = ['title', 'start', 'end', 'cat', 'notes', 'allDay', 'days', 'rem', 'obs', 'place', 'travel', 'teacher', 'kind', 'imp', 'lesson', 'key'];
  function baseFields(m) {
    return { title: m.title, start: m.start, end: m.end, cat: m.cat, notes: m.notes || '', allDay: m.allDay, days: m.days, rem: m.rem, obs: m.obs,
      place: m.place, travel: m.travel, teacher: m.teacher, kind: m.kind, imp: m.imp, lesson: m.lesson, key: m.key };
  }

  /* ---------- «Отменить» ---------- */
  var undoToast = null;
  function snapshot() { return JSON.stringify({ events: S.events, tasks: S.tasks, tomb: S.tomb, habits: S.habits, log: S.log }); }
  /* Подтверждение в стиле приложения вместо системного confirm(): ask(текст, {ok, cancel, danger, title})
     → Promise<true|false>; choose(заголовок, текст, [[значение, подпись, 'primary'|'danger'], …]) → Promise<значение|null> */
  function choose(title, text, buttons) {
    return new Promise(function (resolve) {
      var val = null, dlg = h('dialog', { class: 'ask-dlg', 'aria-labelledby': 'askT', 'aria-describedby': 'askD' });
      dlg.append(
        h('h2', { id: 'askT' }, title),
        text ? h('p', { id: 'askD', class: 'mute' }, text) : null,
        h('div', { class: 'ask-act' }, buttons.map(function (b) {
          return h('button', { type: 'button', class: 'btn' + (b[2] ? ' ' + b[2] : ''), onclick: function () { val = b[0]; dlg.close(); } }, b[1]);
        })));
      dlg.addEventListener('close', function () { dlg.remove(); resolve(val); });
      document.body.append(dlg);
      dlg.showModal();
      var first = dlg.querySelector('.ask-act .btn:not(.danger)');     // фокус на безопасной кнопке
      if (first) first.focus();
    });
  }
  function ask(text, o) {
    o = o || {};
    return choose(o.title || 'Подтвердите', text, [[false, o.cancel || 'Отмена'], [true, o.ok || 'Да', o.danger ? 'danger solid' : 'primary']]).then(function (v) { return v === true; });
  }
  // card — {ev, date, label, edit}: в стеклянной теме сообщение о событии показываем карточкой
  function offerUndo(snap, msg, card) {
    if (undoToast) undoToast.remove();
    var t = undoToast = toast(msg, { ms: 8000, card: card, action: ['Отменить', function () {
      var old = JSON.parse(snap), cur = {};
      S.events.forEach(function (e) { cur[e.id] = JSON.stringify(e); });
      old.events.forEach(function (e) { if (!e.demo && cur[e.id] !== JSON.stringify(e)) mark(e); });
      S.events = old.events; S.tasks = old.tasks; S.tomb = old.tomb;
      if (old.habits) { S.habits = old.habits; S.log = old.log || S.log; }
      save(); render(); undoToast = null;
    }] });
    return t;
  }

  function applyChange(occ, scope, patch, msg) {
    var snap = snapshot();
    var m = occ._m, od = occ.date, res = m;
    function copyFields(t) { FIELDS.forEach(function (k) { if (k in patch) t[k] = patch[k]; }); }
    if (!m.rep || scope === 'all' || (scope === 'following' && od === m.date)) {
      var delta = patch.date ? dayDiff(patch.date, od) : 0;
      copyFields(m);
      if (delta) { m.date = shiftDate(m.date, delta); retagPrep(m.id, m.id, function (d) { return shiftDate(d, delta); }); }
      if ('rep' in patch) { m.rep = patch.rep; if (!patch.rep) m.ex = []; }
      mark(m);
    } else if (scope === 'one') {
      m.ex = (m.ex || []).concat(od); mark(m);
      var one = Object.assign(baseFields(m), { id: uid(), date: patch.date || od, rep: null, ex: [] });
      copyFields(one); S.events.push(mark(one)); res = one;
      retagPrep(m.id, one.id, function (d) { return d === od ? one.date : null; });
    } else {
      var oldEx = m.ex || [];
      var next = Object.assign(baseFields(m), { id: uid(), date: patch.date || od, rep: normRep(m.rep), ex: oldEx.filter(function (d) { return d >= od; }) });
      copyFields(next);
      if ('rep' in patch) next.rep = patch.rep;
      var old = normRep(m.rep); old.until = shiftDate(od, -1);
      m.rep = old; m.ex = oldEx.filter(function (d) { return d < od; }); mark(m);
      S.events.push(mark(next)); res = next;
      var shift = patch.date ? dayDiff(patch.date, od) : 0;
      retagPrep(m.id, next.id, function (d) { return d >= od ? shiftDate(d, shift) : null; });
    }
    save(); render();
    offerUndo(snap, msg || ('title' in patch ? 'Изменения сохранены' : 'end' in patch && !('date' in patch) ? 'Длительность изменена' : 'Событие перемещено'),
      { ev: res, date: patch.date || od, edit: true, label: 'title' in patch ? 'Изменено' : 'end' in patch && !('date' in patch) ? 'Длительность изменена' : 'Перенесено' });
  }
  function dropMaster(m) {
    if (m.gid) S.tomb.push(m.gid);
    S.events = S.events.filter(function (x) { return x !== m; });
  }
  /* Блоки подготовки помнят своё событие как «id@дата». Когда событие удаляют, удаляем и их;
     когда переносят — переносим метку, чтобы блоки остались привязаны. */
  function prepOf(id, test) {
    return S.events.filter(function (e) {
      if (!e.prepFor) return false;
      var p = e.prepFor.split('@');
      return p[0] === id && (!test || test(p[1]));
    });
  }
  function retagPrep(fromId, toId, mapDate) {
    prepOf(fromId).forEach(function (e) {
      var d = mapDate(e.prepFor.split('@')[1]);
      if (d) { e.prepFor = toId + '@' + d; mark(e); }
    });
  }
  // подготовка к событиям, которых больше нет (например, удалённым до этого исправления)
  function cleanPrep() {
    var ids = {};
    S.events.forEach(function (e) { ids[e.id] = 1; });
    var gone = S.events.filter(function (e) { return e.prepFor && !ids[e.prepFor.split('@')[0]]; });
    gone.forEach(dropMaster);
    if (gone.length) save();
  }
  function deleteOcc(occ, scope) {
    var snap = snapshot();
    var m = occ._m, od = occ.date, prep;
    if (!m.rep || scope === 'all' || (scope === 'following' && od === m.date)) { dropMaster(m); prep = prepOf(m.id); }
    else if (scope === 'one') { m.ex = (m.ex || []).concat(od); mark(m); prep = prepOf(m.id, function (d) { return d === od; }); }
    else { var r = normRep(m.rep); r.until = shiftDate(od, -1); m.rep = r; mark(m); prep = prepOf(m.id, function (d) { return d >= od; }); }
    prep.forEach(dropMaster);
    save(); render();
    offerUndo(snap, '«' + m.title + '» удалено', { ev: m, date: od, label: 'Удалено' });
  }

  var scopeDlg = $('#scopeDialog');
  function askScope(verb, onPick, onCancel) {
    var chosen = false;
    $('#scopeHeading').textContent = verb + ': повторяющееся событие';
    var box = $('#scopeList');
    box.replaceChildren.apply(box, [['one', 'Только это событие'], ['following', 'Это и все следующие'], ['all', 'Все события серии']].map(function (o) {
      return h('button', { type: 'button', class: 'btn wide', onclick: function () { chosen = true; scopeDlg.close(); onPick(o[0]); } }, o[1]);
    }));
    scopeDlg.addEventListener('close', function once() {
      scopeDlg.removeEventListener('close', once);
      if (!chosen && onCancel) onCancel();
    });
    scopeDlg.showModal();
  }
  $('#scopeCancel').addEventListener('click', function () { scopeDlg.close(); });

  function applyEdit(occ, patch, verb) {
    if (occ._m.rep) askScope(verb, function (scope) { applyChange(occ, scope, patch); }, render);
    else applyChange(occ, 'all', patch);
  }

  /* ---------- перетаскивание ---------- */
  var dragging = false;
  function snap(min) { return Math.round(min / 15) * 15; }
  function colsInfo() {
    return Array.prototype.map.call(document.querySelectorAll('.wk-body .col'), function (c) {
      var r = c.getBoundingClientRect();
      return { date: c.getAttribute('data-date'), left: r.left, right: r.right };
    });
  }
  function colAt(cols, x) {
    var best = x >= cols[cols.length - 1].right ? cols[cols.length - 1] : cols[0];
    cols.forEach(function (c) { if (x >= c.left && x < c.right) best = c; });
    return best;
  }
  function track(el, pid, move, end) {
    try { el.setPointerCapture(pid); } catch (x) { /* не критично */ }
    function stop(ev, ok) {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', cancel);
      try { el.releasePointerCapture(pid); } catch (x) { /* не критично */ }
      end(ev, ok);
    }
    function up(ev) { stop(ev, true); }
    function cancel(ev) { stop(ev, false); }
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', cancel);
  }

  function tapOnly(evt, el, fn) {
    var tx = evt.clientX, ty = evt.clientY;
    el.addEventListener('pointerup', function up(u) {
      el.removeEventListener('pointerup', up);
      if (Math.abs(u.clientX - tx) + Math.abs(u.clientY - ty) < 10) {
        /* браузер после касания шлёт ещё и click: он попал бы в открывшееся окно, поэтому гасим его */
        var swallow = function (c) { c.stopPropagation(); c.preventDefault(); };
        document.addEventListener('click', swallow, true);
        setTimeout(function () { document.removeEventListener('click', swallow, true); }, 450);
        fn();
      }
    });
  }
  function startMove(evt, node, e) {
    if (evt.button !== 0) return;
    evt.stopPropagation();
    if (e._cont) { node.addEventListener('pointerup', function () { openEvent(e); }, { once: true }); return; }   // хвост ночного события не тащим
    if (evt.pointerType === 'touch') { tapOnly(evt, node, function () { openEvent(e); }); return; }
    var hh = HH(), hs = S.settings.hourStart, he = S.settings.hourEnd, cols = colsInfo();
    var src = colAt(cols, evt.clientX), sx = evt.clientX, sy = evt.clientY, dur = e.end - e.start;
    var started = false, ns = e.start, nd = e.date, timeEl = node.querySelector('span');
    track(node, evt.pointerId, function (ev) {
      var dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (!started && Math.abs(dx) + Math.abs(dy) < 5) return;
      if (!started) { started = true; dragging = true; node.classList.add('dragging'); }
      var target = colAt(cols, ev.clientX);
      ns = Math.max(hs * 60, Math.min(Math.max(he * 60 - dur, hs * 60), snap(e.start + dy / hh * 60)));
      nd = target.date;
      node.style.transform = 'translate(' + (target.left - src.left) + 'px,' + (ns - e.start) / 60 * hh + 'px)';
      timeEl.textContent = hm(ns) + '–' + hm(ns + dur) + (e._m.rep ? ' ↻' : '');
    }, function (ev, ok) {
      dragging = false;
      if (!ok) { render(); return; }
      if (!started) { openEvent(e); return; }
      if (nd === e.date && ns === e.start) { render(); return; }
      applyEdit(e, { date: nd, start: ns, end: ns + dur }, 'Переместить');
    });
  }

  function startResize(evt, node, e) {
    if (evt.button !== 0 || evt.pointerType === 'touch' || e._cont || e.end > 1440) return;
    evt.stopPropagation(); evt.preventDefault();
    var hh = HH(), he = S.settings.hourEnd, sy = evt.clientY, ne = e.end, started = false, timeEl = node.querySelector('span');
    track(evt.target, evt.pointerId, function (ev) {
      var dy = ev.clientY - sy;
      if (!started && Math.abs(dy) < 4) return;
      if (!started) { started = true; dragging = true; node.classList.add('dragging'); }
      ne = Math.max(e.start + 15, Math.min(he * 60, snap(e.end + dy / hh * 60)));
      node.style.height = Math.max(18, (ne - e.start) / 60 * hh - 2) + 'px';
      timeEl.textContent = hm(e.start) + '–' + hm(ne) + (e._m.rep ? ' ↻' : '');
    }, function (ev, ok) {
      dragging = false;
      if (!ok || !started || ne === e.end) { render(); return; }
      applyEdit(e, { end: ne }, 'Изменить');
    });
  }

  function startCreate(ev, col, key) {
    if (ev.button !== 0 || ev.target !== col || ev.pointerType === 'touch') return;
    var hh = HH(), hs = S.settings.hourStart, he = S.settings.hourEnd, top = col.getBoundingClientRect().top, y0 = ev.clientY;
    function minAt(y) { return snap(hs * 60 + (y - top) / hh * 60); }
    var m0 = Math.max(hs * 60, Math.min(he * 60 - 15, minAt(y0))), a = m0, b = m0 + 60, started = false, ghost = null, gl = null;
    track(col, ev.pointerId, function (e2) {
      if (!started && Math.abs(e2.clientY - y0) < 5) return;
      if (!started) {
        started = true; dragging = true;
        gl = h('span', null, '');
        ghost = h('div', { class: 'ev new' }, h('b', null, 'Новое событие'), gl);
        col.append(ghost);
      }
      var m1 = Math.max(hs * 60, Math.min(he * 60, minAt(e2.clientY)));
      a = Math.min(m0, m1); b = Math.max(Math.max(m0, m1), a + 15);
      b = Math.min(b, he * 60);
      ghost.style.top = (a - hs * 60) / 60 * hh + 1 + 'px';
      ghost.style.height = Math.max(18, (b - a) / 60 * hh - 2) + 'px';
      gl.textContent = hm(a) + '–' + hm(b);
    }, function (e2, ok) {
      dragging = false;
      if (ghost) ghost.remove();
      if (!ok) return;
      if (!started) openEvent(null, { date: key, start: m0, end: Math.min(m0 + 60, 24 * 60) });
      else openEvent(null, { date: key, start: a, end: b });
    });
  }

  function startChipDrag(evt, chip, e) {
    if (evt.button !== 0) return;
    evt.stopPropagation();
    if (evt.pointerType === 'touch') { tapOnly(evt, chip, function () { openEvent(e); }); return; }
    var sx = evt.clientX, sy = evt.clientY, started = false, target = null, lastCell = null;
    track(chip, evt.pointerId, function (ev) {
      if (!started && Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) < 5) return;
      if (!started) { started = true; dragging = true; chip.classList.add('dragging'); chip.style.pointerEvents = 'none'; }
      var el = document.elementFromPoint(ev.clientX, ev.clientY), cell = el && el.closest ? el.closest('.mo-cell') : null;
      if (lastCell) lastCell.classList.remove('drop');
      lastCell = cell;
      if (cell) cell.classList.add('drop');
      target = cell ? cell.getAttribute('data-date') : null;
    }, function (ev, ok) {
      dragging = false;
      if (lastCell) lastCell.classList.remove('drop');
      chip.style.pointerEvents = '';
      if (!ok) { render(); return; }
      if (!started) { openEvent(e); return; }
      if (target && target !== e.date) applyEdit(e, { date: target, start: e.start, end: e.end }, 'Переместить');
      else render();
    });
  }

  /* ---------- диалог события ---------- */
  var editing = null;
  var evDlg = $('#evDialog');
  var REPS = [['none', 'Не повторять'], ['daily', 'Каждый день'], ['weekdays', 'По будням'], ['weekly', 'Каждую неделю'], ['biweekly', 'Раз в две недели'],
    ['custom', 'По дням недели…'], ['monthly', 'Каждый месяц'], ['yearly', 'Каждый год']];
  var REMS = [['def', 'По умолчанию'], ['none', 'Не напоминать'], ['0', 'В момент начала'], ['5', 'За 5 минут'], ['10', 'За 10 минут'], ['15', 'За 15 минут'],
    ['30', 'За 30 минут'], ['60', 'За 1 час'], ['120', 'За 2 часа'], ['1440', 'За 1 день']];
  var DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
  $('#evRem').replaceChildren.apply($('#evRem'), REMS.map(function (r) { return h('option', { value: r[0] }, r[1]); }));
  $('#evDays').replaceChildren.apply($('#evDays'), DAY_ORDER.map(function (d) {
    return h('label', { class: 'daytog' }, h('input', { type: 'checkbox', value: String(d) }), DOW_SHORT[d]);
  }));
  function syncRep() {
    var v = $('#evRep').value;
    $('#evUntilWrap').style.display = v === 'none' ? 'none' : '';
    $('#evDays').hidden = v !== 'custom';
  }
  function syncAllDay() {
    var on = $('#evAllDay').checked;
    $('#evStartWrap').style.display = on ? 'none' : '';
    $('#evEndWrap').style.display = on ? 'none' : '';
    $('#evStart').required = !on; $('#evEnd').required = !on;
  }
  $('#evRep').addEventListener('change', syncRep);
  $('#evAllDay').addEventListener('change', syncAllDay);

  function remToValue(r) { return r === undefined ? 'def' : r === null ? 'none' : String(r); }
  function valueToRem(v) { return v === 'def' ? undefined : v === 'none' ? null : +v; }

  var KINDS = ['', 'лекция', 'практика', 'семинар', 'лабораторная', 'консультация', 'коллоквиум', 'зачёт', 'экзамен'];
  function setEvType(les) {
    var box = $('#evType');
    box.dataset.v = les ? '1' : '0';
    Array.prototype.forEach.call(box.children, function (b) { b.setAttribute('aria-checked', b.dataset.v === box.dataset.v ? 'true' : 'false'); });
    $('#evLessonRow').hidden = !les;
    $('#evPlaceWrap').hidden = les;          // у занятия место — это аудитория в строке выше
  }
  /* «Нужна подготовка» видна у дедлайнов и занятий, а ещё там, где она уже включена: иначе её было бы не снять.
     Пока галочку не трогали, она идёт за календарём и названием, как при вводе одной строкой. */
  var keyWas, keyCat = '', keyShown = false, keyTouched = false;   // отметка из события, его календарь, показывать ли всегда, меняли ли руками
  function keyHint() { return $('#evCat').value === keyCat ? keyWas : undefined; }
  function paintKey() {
    var cat = $('#evCat').value, was = keyHint();
    if (!keyTouched) $('#evKey').checked = !(editing && editing._m.prepFor) && (was !== undefined ? was : autoKey({ title: $('#evTitle').value, cat: cat }));
    $('#evKeyWrap').hidden = !(cat === 'deadline' || $('#evType').dataset.v === '1' || keyShown || !S.cats.some(function (c) { return c.id === 'deadline'; }));
    paintPrepBtn();
  }
  /* календарь выбирают кнопками на первом экране; сам список #evCat скрыт и хранит значение */
  function paintCats(ro) {
    var sel = $('#evCat'), box = $('#evCats');
    box.replaceChildren.apply(box, S.cats.map(function (c) {
      var on = c.id === sel.value;
      return h('button', { type: 'button', role: 'radio', 'aria-checked': on ? 'true' : 'false', tabindex: on ? 0 : -1, disabled: !!ro, 'data-id': c.id, style: '--c:' + c.color,
        onclick: function () { pickCat(c.id); } }, h('i', { 'aria-hidden': 'true' }), c.name);
    }));
  }
  function pickCat(id) {
    var sel = $('#evCat'); if (sel.value === id) return;
    sel.value = id; sel.dispatchEvent(new Event('change', { bubbles: true }));
  }
  $('#evCats').addEventListener('keydown', function (e) {
    var d = /^Arrow(Right|Down)$/.test(e.key) ? 1 : /^Arrow(Left|Up)$/.test(e.key) ? -1 : 0; if (!d) return;
    e.preventDefault();
    var l = S.cats.map(function (c) { return c.id; }), i = l.indexOf($('#evCat').value);
    pickCat(l[(i + d + l.length) % l.length]);
    var f = $('#evCats [aria-checked=true]'); if (f) f.focus();
  });
  $('#evCat').addEventListener('change', function () { paintKey(); paintCats(); });
  $('#evTitle').addEventListener('input', paintKey);
  $('#evType').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-v]');
    if (!b) return;
    var les = b.dataset.v === '1', was = $('#evType').dataset.v === '1';
    if (les === was) return;
    // новое занятие — в «Учёбу», обратно — в календарь по умолчанию; выбранный вручную другой календарь не трогаем
    var cs = $('#evCat'), dc = S.settings.defaultCat;
    if (!editing && S.cats.some(function (c) { return c.id === 'study'; }) && cs.value === (les ? dc : 'study')) { cs.value = les ? 'study' : dc; cs.dispatchEvent(new Event('change')); }
    // место переезжает между «Место» и «Аудитория», чтобы не потерялось
    if (les && !$('#evRoom').value) { $('#evRoom').value = $('#evPlace').value; $('#evPlace').value = ''; }
    if (!les && !$('#evPlace').value) { $('#evPlace').value = $('#evRoom').value; $('#evRoom').value = ''; }
    setEvType(les); paintKey();
  });
  /* Конец едет вместе с началом: длительность сохраняется (10:00–11:00 → 15:00–16:00) */
  var lastStart = null;
  function onStartChange() {
    var ns = fromInput($('#evStart').value), en = fromInput($('#evEnd').value);
    if (ns == null || isNaN(ns)) return;
    if (lastStart != null && en != null && !isNaN(en)) {
      var dur = (en - lastStart + 1440) % 1440 || 60;             // через полночь (23:00–2:00) тоже считается верно
      $('#evEnd').value = toInput((ns + dur) % 1440);
    }
    lastStart = ns;
  }
  $('#evStart').addEventListener('input', onStartChange);
  $('#evStart').addEventListener('change', onStartChange);

  /* конец ≤ начала: то же правило, что при сохранении (через полночь, но не длиннее 16 ч, иначе 30 мин) */
  function effEnd(s0, en) { return en > s0 ? en : en + 1440 - s0 <= 16 * 60 ? en + 1440 : Math.min(s0 + 30, 24 * 60); }
  /* пересечения с другими событиями дня и ближайшее свободное время той же длительности */
  function conflictsOn(date, s0, en, skip) {
    return eventsOn(date).filter(function (x) { return !x.allDay && x._m !== skip && x.start < en && x.end > s0; });
  }
  function nextFree(date, s0, dur, skip) {
    var busy = eventsOn(date).filter(function (x) { return !x.allDay && x._m !== skip; }), t = s0, moved = true;
    while (moved) {
      moved = false;
      busy.forEach(function (b) { if (b.start < t + dur && b.end > t) { t = b.end; moved = true; } });
    }
    return t + dur <= 24 * 60 && t !== s0 ? t : null;
  }
  function conflictText(list) {
    var names = list.slice(0, 2).map(function (x) { return x.title + ' ' + hm(x.start) + '–' + hm(x.end); }).join(', ');
    return 'Пересекается: ' + names + (list.length > 2 ? ' и ещё ' + (list.length - 2) : '');
  }
  // начало сегодняшнего (или прошлого) дня уже позади
  function isPast(date, start) {
    var now = new Date(), key = ymd(now);
    return date < key || (date === key && start < now.getHours() * 60 + now.getMinutes());
  }
  function paintTimeHint() {
    var box = $('#evTimeHint'), date = $('#evDate').value;
    var s0 = fromInput($('#evStart').value || ''), en = fromInput($('#evEnd').value || '');
    if ($('#evAllDay').checked || !date || isNaN(s0) || isNaN(en) || (editing && editing._m.ro)) { box.hidden = true; return; }
    var end = effEnd(s0, en), parts = [], warn = false;
    if (en === s0) { parts.push(h('div', null, 'Конец совпадает с началом: событие будет 30 мин, до ' + hm(end) + '.')); warn = true; }
    else if (en < s0 && end > 1440) parts.push(h('div', null, 'Закончится на следующий день в ' + hm(end) + '.'));
    else if (en < s0) { parts.push(h('div', null, 'Конец раньше начала: событие будет 30 мин, до ' + hm(end) + '.')); warn = true; }
    if (!editing && isPast(date, s0)) { parts.push(h('div', null, 'Это время уже прошло — напоминание не придёт.')); warn = true; }
    var skip = editing ? editing._m : null, cs = conflictsOn(date, s0, end, skip);
    if (cs.length) {
      warn = true;
      var dur = end - s0, t = nextFree(date, s0, dur, skip);
      parts.push(h('div', null, conflictText(cs) + '.'));
      if (t != null) parts.push(h('button', { type: 'button', class: 'ev-hint-btn', onclick: function () {
        $('#evStart').value = toInput(t); $('#evEnd').value = toInput((t + dur) % 1440); lastStart = t; paintTimeHint();
      } }, 'Сдвинуть на ' + hm(t) + '–' + hm(t + dur)));
    }
    box.replaceChildren.apply(box, parts);
    box.classList.toggle('warn', warn);
    box.hidden = !parts.length;
  }
  ['#evStart', '#evEnd', '#evDate', '#evAllDay'].forEach(function (sel) {
    $(sel).addEventListener('input', paintTimeHint);
    $(sel).addEventListener('change', paintTimeHint);
  });
  // новое событие без времени: не в прошедшие 9:00 сегодня (ближайший час или завтра утром) — см. parse.js
  function slotFor(key) {
    var now = new Date(), r = P.defaultStart(key, new Date(now.getFullYear(), now.getMonth(), now.getDate()), now.getHours() * 60 + now.getMinutes(), true);
    return { date: r.date, start: r.start, end: Math.min(r.start + 60, 24 * 60 - 1) };
  }
  var evSaved = false, evTouched = false;
  function openEvent(ev, preset) {
    if (ev && ev._cont) ev = Object.assign({}, ev._m, { date: ev._from, _m: ev._m });
    editing = ev; evSaved = false; evTouched = !!(preset && preset._draft);
    var d = ev || Object.assign({ title: '', cat: S.settings.defaultCat, notes: '' }, slotFor((preset && preset.date) || ymd(anchor)), preset || {});
    var rep = ev ? ev._m.rep : preset && preset.rep, ro = !!(ev && ev._m.ro);
    $('#evHeading').textContent = ev ? (rep ? 'Редактировать повторяющееся событие' : 'Редактировать событие') : 'Новое событие';
    $('#evTitle').value = d.title; $('#evDate').value = d.date;
    $('#evAllDay').checked = !!d.allDay; syncAllDay();
    $('#evStart').value = toInput(d.start); $('#evEnd').value = toInput(d.end % 1440);
    lastStart = d.start;
    var sel = $('#evCat');
    sel.replaceChildren.apply(sel, S.cats.map(function (c) { return h('option', { value: c.id, 'data-color': c.color }, c.name); }));
    sel.value = catById(d.cat).id; paintCats(ro);
    $('#evRem').value = remToValue(d.rem);
    $('#evNotes').value = d.notes || '';
    $('#evObsSync').hidden = !(d.obs || '').trim();
    var les = isLesson(d);
    setEvType(les);
    $('#evPlace').value = les ? '' : d.place || '';
    $('#evRoom').value = les ? d.place || '' : '';
    $('#evTeacher').value = d.teacher || '';
    var ks = $('#evKind'), kv = d.kind || '';
    ks.replaceChildren.apply(ks, KINDS.concat(KINDS.indexOf(kv) < 0 && kv ? [kv] : []).map(function (k) { return h('option', { value: k }, k || 'пара'); }));
    ks.value = kv;
    var tset = {};
    S.events.forEach(function (x) { if (x.teacher) tset[x.teacher] = 1; });
    $('#evTeacherList').replaceChildren.apply($('#evTeacherList'), Object.keys(tset).sort().map(function (t) { return h('option', { value: t }); }));
    var tsel = $('#evTravel'); tsel.value = String(TRAVELS.some(function (t) { return t[0] === d.travel; }) ? d.travel : 0);
    $('#evObs').value = d.obs || '';
    // «Ещё» свёрнуто, а в его строке видно, что там выбрано. Сразу раскрыто у нового занятия: там есть что дополнить
    $('#evMore').open = !ev && !!preset && (preset.lesson === true || preset.cat === 'study');
    var obsOn = OBSIDIAN && (obsEnabled() || !!(d.obs || '').trim());
    $('#evObsWrap').hidden = !obsOn;
    var rp = repPreset(rep);
    var rs = $('#evRep');
    rs.replaceChildren.apply(rs, REMOVE_KEEP(REPS, rp === 'keep').map(function (r) { return h('option', { value: r[0] }, r[1]); }));
    rs.value = rp;
    $('#evUntil').value = rep && rep.until ? rep.until : '';
    var days = rep && rep.days ? rep.days.map(String) : [];
    Array.prototype.forEach.call($('#evDays').querySelectorAll('input'), function (i) { i.checked = days.indexOf(i.value) >= 0; });
    syncRep();
    $('#evDelete').style.display = ev && !ro ? '' : 'none';
    var dm = d._m || d; keyWas = typeof dm.key === 'boolean' ? dm.key : undefined; keyCat = $('#evCat').value; keyTouched = false;
    keyShown = isKey(d);
    $('#evKey').disabled = ro || !!(ev && ev._m.prepFor);
    paintKey();
    $('#evSave').style.display = ro ? 'none' : '';
    $('#evRo').hidden = !ro;
    Array.prototype.forEach.call($('#evForm').querySelectorAll('input,select,textarea'), function (i) { i.disabled = ro; });
    paintTimeHint(); paintMore(); titleErr(false);
    evDlg.showModal();
    /* на телефоне не открываем клавиатуру сразу: название вводится по нажатию */
    if (!(window.matchMedia && window.matchMedia('(pointer:coarse)').matches)) $('#evTitle').focus();
  }
  /* строка «Ещё»: что выбрано внутри */
  function paintMore() {
    var les = $('#evType').dataset.v === '1', out = [], txt = function (id) { var s = $(id); return s.selectedIndex >= 0 ? s.options[s.selectedIndex].text : ''; };
    if (les) out.push(txt('#evKind') === 'пара' ? 'Занятие' : txt('#evKind'));
    if ($('#evAllDay').checked) out.push('весь день');
    if ($('#evRep').selectedIndex > 0) out.push(txt('#evRep').toLowerCase());
    var pl = (les ? $('#evRoom') : $('#evPlace')).value.trim();
    if (pl) out.push(pl);
    if (+$('#evTravel').value) out.push('дорога');
    if ($('#evRem').value !== 'def') out.push('напоминание');
    if ($('#evNotes').value.trim()) out.push('заметка');
    if (!out.length) out.push('повтор', 'напоминание', 'место');
    var hint = out.join(' · ');
    $('#evMoreHint').textContent = hint.charAt(0).toUpperCase() + hint.slice(1);
  }
  ['input', 'change'].forEach(function (n) { evDlg.addEventListener(n, paintMore); });
  $('#evType').addEventListener('click', paintMore);
  function REMOVE_KEEP(list, needKeep) { return needKeep ? list.concat([['keep', 'Как в Google (без изменений)']]) : list; }

  // кнопки Obsidian — только у тех, кто им пользуется (включено в настройках, задано хранилище или уже есть ссылки)
  // Пока выключено для всех: вернём после переездов, когда доработаем. Ссылки на заметки и настройки в данных сохраняются
  var OBSIDIAN = false;
  function obsEnabled() {
    if (!OBSIDIAN) return false;
    if (S.settings.obsOn !== undefined) return !!S.settings.obsOn;
    return !!(S.settings.vault || S.settings.obsWeekNote || S.events.some(function (e) { return e.obs; }));
  }
  function obsUri(action, params) {
    var q = [];
    if (S.settings.vault) q.push('vault=' + encodeURIComponent(S.settings.vault));
    Object.keys(params).forEach(function (k) { q.push(k + '=' + encodeURIComponent(params[k])); });
    return 'obsidian://' + action + '?' + q.join('&');
  }
  function go(uri) { var a = h('a', { href: uri }); document.body.append(a); a.click(); a.remove(); }
  (function () {
    var sel = $('#evTravel');
    sel.replaceChildren.apply(sel, TRAVELS.map(function (t) { return h('option', { value: String(t[0]) }, t[1]); }));
    $('#evPlace').addEventListener('change', function () {
      var k = $('#evPlace').value.trim().toLowerCase(), known = S.settings.places && S.settings.places[k];
      if (known && !+sel.value) sel.value = String(known);
    });
  })();
  $('#evObsOpen').addEventListener('click', function () {
    var v = $('#evObs').value.trim();
    if (v) go(obsUri('open', { file: v }));
  });
  function obsSyncShow() { $('#evObsSync').hidden = !$('#evObs').value.trim(); }
  $('#evObs').addEventListener('input', obsSyncShow);
  $('#evObsSync').addEventListener('click', function () {
    var file = $('#evObs').value.trim(), date = $('#evDate').value, cat = catById($('#evCat').value), place = $('#evPlace').value.trim();
    var when = $('#evAllDay').checked ? 'весь день' : $('#evStart').value + '–' + $('#evEnd').value, n = new Date();
    var line = date + ' · ' + when + ' · ' + cat.name + (place ? ' · ' + place : '');
    go(obsUri('new', { file: file, content: '\n> [!info] Данные из календаря на ' + ymd(n) + ' ' + hm(n.getHours() * 60 + n.getMinutes()) + '\n> ' + $('#evTitle').value.trim() + ': ' + line + '\n', append: 'true' }));
  });
  $('#evObsNew').addEventListener('click', function () {
    var title = $('#evTitle').value.trim() || 'Событие', date = $('#evDate').value;
    var name = (date ? date + ' ' : '') + title.replace(/[\\/:*?"<>|#^\[\]]/g, ' ').replace(/\s+/g, ' ').trim();
    var file = (S.settings.obsFolder ? S.settings.obsFolder.replace(/^\/+|\/+$/g, '') + '/' : '') + name;
    var cat = catById($('#evCat').value);
    var when = $('#evAllDay').checked ? 'весь день' : $('#evStart').value + '–' + $('#evEnd').value;
    var place = $('#evPlace').value.trim();
    var content = '---\nсобытие: ' + title + '\nдата: ' + date + '\nвремя: ' + when + '\nкалендарь: ' + cat.name + (place ? '\nместо: ' + place : '') + '\n---\n# ' + title + '\n\n- Дата: ' + date + '\n- Время: ' + when + '\n- Календарь: ' + cat.name + (place ? '\n- Место: ' + place : '') + '\n\n## Заметки\n\n';
    $('#evObs').value = file; obsSyncShow();
    go(obsUri('new', { file: file, content: content }));
  });

  // явная отметка хранится, только если она расходится с догадкой: «Скинуть бдз» без флажка остаётся без поля
  function keyField(title, cat) {
    if (!keyTouched || $('#evKeyWrap').hidden) return keyHint();
    var on = $('#evKey').checked; return on === autoKey({ title: title, cat: cat }) ? undefined : on;
  }
  function paintPrepBtn() {
    var ev = editing;
    $('#evPrep').style.display = ev && !ev._m.ro && !ev._m.prepFor && $('#evKey').checked && ev.date >= ymd(new Date()) && window.CalPrep ? '' : 'none';
  }
  $('#evKey').addEventListener('change', function () { keyTouched = true; paintPrepBtn(); });
  $('#evPrep').addEventListener('click', function () {
    if (!editing || !window.CalPrep) return;
    var occ = editing, m = occ._m, k = keyField(m.title, m.cat);
    if (m.key !== k) { if (k === undefined) delete m.key; else m.key = k; mark(m); save(); render(); }   // отметку «нужна подготовка» сохраняем сразу
    evDlg.close(); window.CalPrep.open(occ);
  });
  /* новое событие закрыли без сохранения (Esc, фон, «Отмена», «Назад» на телефоне) — набранное не пропадает:
     подсказка «Вернуть» открывает форму с теми же данными */
  evDlg.addEventListener('input', function () { evTouched = true; });
  evDlg.addEventListener('close', function () {
    if (evSaved || editing || !evTouched) return;
    var les = $('#evType').dataset.v === '1', allDay = $('#evAllDay').checked;
    var draft = { _draft: true, title: $('#evTitle').value, date: $('#evDate').value || ymd(anchor), cat: $('#evCat').value, notes: $('#evNotes').value,
      allDay: allDay || undefined, start: fromInput($('#evStart').value), end: fromInput($('#evEnd').value), rem: valueToRem($('#evRem').value),
      lesson: les, place: (les ? $('#evRoom').value : $('#evPlace').value) || undefined, teacher: $('#evTeacher').value || undefined,
      kind: $('#evKind').value || undefined, travel: +$('#evTravel').value || undefined, obs: $('#evObs').value || undefined, key: keyField($('#evTitle').value, $('#evCat').value) };
    if (isNaN(draft.start)) delete draft.start;
    if (isNaN(draft.end)) delete draft.end;
    if (!draft.title.trim() && !draft.notes.trim() && !draft.place) return;
    toast('Не сохранено' + (draft.title.trim() ? ': «' + draft.title.trim() + '»' : ''), { ms: 8000, action: ['Вернуть', function () { openEvent(null, draft); }] });
  });
  $('#evBack').addEventListener('click', function () { evDlg.close(); });
  $('#evCancel').addEventListener('click', function () { evDlg.close(); });
  $('#evDelete').addEventListener('click', function () {
    if (!editing) return;
    var occ = editing;
    evDlg.close();
    if (occ._m.rep) askScope('Удалить', function (scope) { deleteOcc(occ, scope); });
    else deleteOcc(occ, 'all');
  });
  // пустое название: своя строка под полем вместо подсказки браузера
  function titleErr(on) { $('#evTitleErr').hidden = !on; if (on) $('#evTitle').setAttribute('aria-invalid', 'true'); else $('#evTitle').removeAttribute('aria-invalid'); }
  $('#evTitle').addEventListener('invalid', function (e) { e.preventDefault(); titleErr(true); this.focus(); this.scrollIntoView({ block: 'center' }); });
  $('#evTitle').addEventListener('input', function () { titleErr(false); });
  $('#evForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var allDay = $('#evAllDay').checked;
    var s0 = allDay ? 0 : fromInput($('#evStart').value), en = allDay ? 24 * 60 : fromInput($('#evEnd').value);
    // конец раньше начала — событие через полночь (23:00–2:00), но не длиннее 16 ч
    if (!allDay) en = effEnd(s0, en);
    var pv = $('#evRep').value, rep;
    if (pv === 'keep') rep = editing ? normRep(editing._m.rep) : null;
    else {
      var checked = Array.prototype.filter.call($('#evDays').querySelectorAll('input'), function (i) { return i.checked; }).map(function (i) { return +i.value; });
      rep = presetRep(pv, checked, $('#evUntil').value);
    }
    var data = { title: $('#evTitle').value.trim() || 'Событие', date: $('#evDate').value, start: s0, end: en, cat: $('#evCat').value, notes: $('#evNotes').value,
      allDay: allDay || undefined, rem: valueToRem($('#evRem').value), obs: $('#evObs').value.trim() || undefined,
      travel: (!allDay && +$('#evTravel').value) || undefined };
    var les = $('#evType').dataset.v === '1';
    data.lesson = les;
    data.place = (les ? $('#evRoom').value : $('#evPlace').value).trim() || undefined;
    data.teacher = les ? $('#evTeacher').value.trim() || undefined : undefined;
    data.kind = les ? $('#evKind').value || undefined : undefined;
    data.key = keyField(data.title, data.cat);
    if (data.place && data.travel) { (S.settings.places || (S.settings.places = {}))[data.place.toLowerCase()] = data.travel; }
    if (!allDay) data.days = undefined; else if (editing && editing._m.days) data.days = editing._m.days;
    var occ = editing;
    evSaved = true;
    evDlg.close();
    if (!occ) {
      // как у быстрого ввода: подтверждение и «Отменить»
      var snap = snapshot();
      var made = mark(Object.assign({ id: uid(), rep: rep, ex: [] }, data));
      S.events.push(made);
      save(); setAnchor(parseYmd(data.date));
      offerUndo(snap, '«' + data.title + '» добавлено', { ev: made, date: data.date, label: 'Добавлено', edit: true });
      return;
    }
    var patch = Object.assign({ rep: rep }, data);
    var done = function (scope) { applyChange(occ, scope, patch); if (data.date) setAnchor(parseYmd(data.date)); };
    if (occ._m.rep) askScope('Изменить', done); else done('all');
  });
  $('#newEvent').addEventListener('click', function () { $('#app').classList.remove('menu'); openEvent(null); });
  /* «+» создаёт то, что на открытой вкладке: событие, а в «Делах» задачу или привычку (выбор в самом окне) */
  $('#fab').addEventListener('click', function () {
    var tab = $('#app').getAttribute('data-tab');
    if (tab === 'tasks') openTask(null); else openEvent(null);
  });

  /* ---------- поиск ---------- */
  var srDlg = $('#searchDialog');
  function renderSearch() {
    var q = $('#srIn').value.trim().toLowerCase(), box = $('#srList'), td = ymd(today());
    // ё = е, и каждое слово ищется по основе: «физика» найдёт «по физике», «отчет» — «отчёт»
    var norm = function (x) { return String(x || '').toLowerCase().replace(/ё/g, 'е'); };
    var stems = norm(q).split(/\s+/).filter(Boolean).map(function (w) {
      var b = w.replace(/(ами|ями|ого|его|ому|ему|ов|ев|ей|ой|ий|ый|ая|яя|ое|ее|ые|ие|ам|ям|ах|ях|ом|ем|ую|юю|а|я|о|е|ы|и|у|ю|ь)$/, '');
      return b.length >= 3 ? b : w;
    });
    var hit = function (text) { text = norm(text); return stems.every(function (w) { return text.indexOf(w) >= 0; }); };
    // ищем по названию, заметке, месту или аудитории, преподавателю и виду занятия
    var hay = function (m) { return [m.title, m.notes, m.place, m.teacher, m.kind].filter(Boolean).join(' '); };
    var list = S.events.filter(function (m) { return !q || hit(hay(m)); }).slice(0, 300);
    var tasks = q ? S.tasks.filter(function (t) { return hit(t.title); }).slice(0, 20) : [];
    var rows = list.map(function (m) {
      var d = m.date;
      if (m.rep) for (var i = 0; i < 400; i++) { var k = shiftDate(td, i); if (occursOn(m, k)) { d = k; break; } }
      return { m: m, date: d };
    });
    rows.sort(function (a, b) { return Math.abs(dayDiff(a.date, td)) - Math.abs(dayDiff(b.date, td)); });
    if (!rows.length && !tasks.length) {
      var raw = $('#srIn').value.trim();
      box.replaceChildren(h('div', { class: 'empty' }, 'Ничего не найдено.',
        raw ? h('div', { style: 'margin-top:10px' }, h('button', { type: 'button', class: 'btn', onclick: function () { srDlg.close(); openEvent(null, { title: raw.charAt(0).toUpperCase() + raw.slice(1) }); } }, 'Создать событие «' + raw + '»')) : null));
      return;
    }
    var taskRows = tasks.map(function (t) {
      return h('button', { type: 'button', class: 'sr-row', onclick: function () {
        srDlg.close(); $('#app').setAttribute('data-tab', 'tasks'); syncNav();
        var sec = $('#secTasks'); if (sec) sec.scrollIntoView({ block: 'start', behavior: 'smooth' });
      } }, h('span', { class: 'sr-task', 'aria-hidden': 'true' }, t.done ? '✓' : '○'), h('span', { class: 'grow' }, h('b', null, t.title), h('span', { class: 'mute small' }, ' · задача')),
        t.due ? h('span', { class: 'mute small' }, (function (d) { return DOW_SHORT[d.getDay()] + ' ' + d.getDate() + ' ' + MON_SHORT[d.getMonth()]; })(parseYmd(t.due))) : null);
    });
    box.replaceChildren.apply(box, taskRows.concat(rows.slice(0, 40).map(function (r) {
      var d = parseYmd(r.date), m = r.m;
      return h('button', { type: 'button', class: 'sr-row', style: '--c:' + catById(m.cat).color, onclick: function () {
        srDlg.close(); S.settings.view = 'day'; save(); setAnchor(d);
      } }, h('span', { class: 'swatch' }), h('span', { class: 'grow' }, h('b', null, m.title), h('span', { class: 'mute small' }, ' ' + (m.allDay ? 'весь день' : hm(m.start) + '–' + hm(m.end)) + (m.rep ? ' · ↻' : ''))),
        h('span', { class: 'mute small' }, DOW_SHORT[d.getDay()] + ' ' + d.getDate() + ' ' + MON_SHORT[d.getMonth()] + ' ' + d.getFullYear()));
    })));
  }
  function openSearch() { $('#srIn').value = ''; renderSearch(); srDlg.showModal(); $('#srIn').focus(); }
  $('#srIn').addEventListener('input', renderSearch);
  // Esc закрывает поиск сразу (поле type=search иначе сначала только очищается)
  $('#srIn').addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); srDlg.close(); } });
  $('#srClose').addEventListener('click', function () { srDlg.close(); });
  $('#searchBtn').addEventListener('click', openSearch);

  /* ---------- быстрый ввод ---------- */
  var q = $('#quick'), pop = $('#quickPop');
  var DOW_PL = ['воскресеньям', 'понедельникам', 'вторникам', 'средам', 'четвергам', 'пятницам', 'субботам'];
  function repText(r) {
    if (r.type === 'daily') return 'каждый день';
    if (r.type === 'monthly') return 'каждый месяц';
    if (r.type === 'yearly') return 'каждый год';
    if (r.days && r.days.join() === '1,2,3,4,5') return 'по будням';
    if (r.days && r.days.length) return 'по ' + r.days.map(function (d) { return DOW_PL[d]; }).join(', ');
    return 'каждую неделю';
  }
  // на телефоне — кнопка «Добавить» (клавиатурные подсказки там ни к чему), на ПК — подсказка про Enter
  function quickHint(tail) {
    if (!touch()) return h('div', { class: 'mute small' }, 'Enter — добавить, Esc — отмена.' + tail);
    return h('div', { class: 'qp-act' }, h('span', { class: 'mute small grow' }, tail.trim()),
      h('button', { type: 'button', class: 'btn primary', onpointerdown: function (e) { e.preventDefault(); }, onclick: submitQuick }, 'Добавить'));
  }
  function touch() { return !!(window.matchMedia && window.matchMedia('(pointer:coarse)').matches); }
  function quickParse() { return P.parseQuick(q.value, new Date(), S.cats, S.settings.defaultCat); }
  function updateQuick() {
    if (!q.value.trim()) { pop.hidden = true; return; }
    var N = window.CalNotes, nt = N && N.isNote(q.value) ? N.parseText(q.value) : null;
    if (nt) {                                           // «заметка на пятницу …» — плашка на день без времени
      var nd = parseYmd(nt.date);
      pop.replaceChildren(
        h('div', { class: 'mute small' }, 'Будет добавлена заметка'),
        h('div', { style: 'font-weight:600' }, nt.text),
        h('div', { class: 'chips' }, h('span', { class: 'chip' }, DOW_SHORT[nd.getDay()] + ', ' + nd.getDate() + ' ' + MON_GEN[nd.getMonth()]), h('span', { class: 'chip' }, 'весь день, без напоминания')),
        quickHint(''));
      pop.hidden = false;
      return;
    }
    var r = quickParse(), c = catById(r.cat), d = parseYmd(r.date);
    var cs = r.hasTime && !r.deadline ? conflictsOn(r.date, r.start, r.end, null) : [];
    pop.replaceChildren(
      h('div', { class: 'mute small' }, 'Будет добавлено'),
      h('div', { style: 'font-weight:600' }, r.title),
      h('div', { class: 'chips' },
        h('span', { class: 'chip' + (r.hasDate ? '' : ' dim') }, DOW_SHORT[d.getDay()] + ', ' + d.getDate() + ' ' + MON_GEN[d.getMonth()] + (r.hasDate ? '' : ' (по умолчанию)')),
        h('span', { class: 'chip' + (r.hasTime ? '' : ' dim') }, r.deadline ? 'срок ' + hm(r.start) : hm(r.start) + '–' + hm(r.end) + (r.hasTime ? '' : ' (по умолчанию)')),
        r.rep ? h('span', { class: 'chip' }, '↻ ' + repText(r.rep)) : null,
        r.place ? h('span', { class: 'chip' }, r.place) : null,
        h('span', { class: 'chip', style: '--c:' + c.color }, c.name)),
      r.hasTime && !r.rep && isPast(r.date, r.start) ? h('div', { class: 'qp-warn' }, 'Это время сегодня уже прошло. Добавьте «завтра» или день недели.') : '',
      cs.length ? h('div', { class: 'qp-warn' }, conflictText(cs)) : '',
      quickHint(' Календарь можно указать через #: «#спорт».'),
      isMobile() ? '' : h('div', { class: 'mute small' }, 'Все клавиши — «?» вне поля ввода.'));
    pop.hidden = false;
  }
  q.addEventListener('input', updateQuick);
  q.addEventListener('focus', updateQuick);
  // подсказка шире поля: у правого края панели открывается влево
  function popSide() {
    pop.classList.remove('flip');
    if (!pop.hidden && pop.getBoundingClientRect().right > $('#center').getBoundingClientRect().right - 8) pop.classList.add('flip');
  }
  q.addEventListener('input', popSide); q.addEventListener('focus', popSide);
  $('.quick').addEventListener('transitionend', popSide);
  q.addEventListener('blur', function () { pop.hidden = true; });
  function submitQuick() {
    if (!q.value.trim()) return;
    if (window.CalNotes && window.CalNotes.isNote(q.value)) {
      if (window.CalNotes.addFromText(q.value)) { q.value = ''; pop.hidden = true; }
      return;
    }
    var r = quickParse(), snap = snapshot();
    var made = mark({ id: uid(), title: r.title, date: r.date, start: r.start, end: r.end, cat: r.cat, notes: '', rep: r.rep, ex: [], place: r.place });
    S.events.push(made);
    save(); q.value = ''; pop.hidden = true; setAnchor(parseYmd(r.date));
    // называем дату: фраза могла попасть не на тот день, который человек имел в виду
    var dd = dayDiff(r.date, ymd(today())), pd = parseYmd(r.date);
    var when = dd === 0 ? 'сегодня' : dd === 1 ? 'завтра' : DOW_SHORT[pd.getDay()].toLowerCase() + ' ' + pd.getDate() + ' ' + MON_SHORT[pd.getMonth()];
    offerUndo(snap, '«' + r.title + '» добавлено на ' + when + (r.start != null && r.start !== '' ? ', ' + hm(r.start) : ''), { ev: made, date: r.date, label: 'Добавлено', edit: true });
  }
  q.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { q.value = ''; q.blur(); }
    if (e.key === 'Enter' && q.value.trim()) submitQuick();
  });
  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); q.focus(); }
  });

  // на ПК «+» нет: кнопка стоит в заголовке раздела
  $('#taskAdd').addEventListener('click', function () { openTask(null); });
  $('#habitAdd').addEventListener('click', function () { openHabit(null); });

  /* ---------- навигация ---------- */
  $('#prev').addEventListener('click', function () { shift(-1); });
  $('#next').addEventListener('click', function () { shift(1); });
  $('#today').addEventListener('click', function () { setAnchor(today()); });
  function miniStep(d) { mini = miniMonths ? new Date(mini.getFullYear() + d, mini.getMonth(), 1) : new Date(mini.getFullYear(), mini.getMonth() + d, 1); renderMini(); }
  $('#miniPrev').addEventListener('click', function () { miniStep(-1); });
  $('#miniNext').addEventListener('click', function () { miniStep(1); });
  $('#miniTitle').addEventListener('click', function () { miniMonths = !miniMonths; renderMini(); });
  $('#miniToday').addEventListener('click', function () { miniMonths = false; setAnchor(today()); });

  /* ---------- настройки ---------- */
  var setDlg = $('#setDialog'), setBody = $('#setBody');
  var colorInputs = {}, catBox;

  function commit() { save(); render(); }

  function selectField(label, opts, value, onchange) {
    var s = h('select', { onchange: function () { onchange(s.value); } }, opts.map(function (o) { return h('option', { value: o[0] }, o[1]); }));
    s.value = String(value);
    return h('label', null, label, s);
  }

  function demoEvents() {
    return S.cats.slice(0, 4).map(function (c) {
      return h('div', { class: 'ev', style: '--c:' + c.color }, h('b', null, c.name), h('span', null, '9:00–10:30'));
    });
  }
  var demoBox;
  function refreshDemo() { demoBox.replaceChildren.apply(demoBox, demoEvents()); }

  function renderCatEditor() {
    catBox.replaceChildren.apply(catBox, S.cats.map(function (c) {
      var name = h('input', { type: 'text', value: c.name, 'aria-label': 'Название календаря', oninput: function () { c.name = name.value; save(); renderCats(); renderView(); refreshDemo(); } });
      var col = h('input', { type: 'color', value: c.color, 'aria-label': 'Цвет календаря ' + c.name, oninput: function () { c.color = col.value; save(); renderCats(); renderView(); refreshDemo(); } });
      var del = h('button', { type: 'button', class: 'btn danger', disabled: S.cats.length <= 1, onclick: function () {
        ask('Его события перейдут в «' + S.cats.filter(function (x) { return x !== c; })[0].name + '».', { title: 'Удалить календарь «' + c.name + '»?', ok: 'Удалить', danger: true }).then(function (ok) {
          if (!ok) return;
          var rest = S.cats.filter(function (x) { return x !== c; });
          S.events.forEach(function (e) { if (e.cat === c.id) { e.cat = rest[0].id; mark(e); } });
          S.cats = rest; if (S.settings.defaultCat === c.id) S.settings.defaultCat = rest[0].id;
          delete S.hidden[c.id]; commit(); renderCatEditor(); refreshDemo();
        });
      } }, 'Удалить');
      var rsel = h('select', { 'aria-label': 'Напоминание для календаря ' + c.name, onchange: function () {
        c.rem = rsel.value === 'def' ? undefined : rsel.value === 'none' ? null : +rsel.value; save();
      } }, [['def', 'Напоминание: общее'], ['none', 'Без напоминаний'], ['5', 'За 5 мин'], ['10', 'За 10 мин'], ['30', 'За 30 мин'], ['60', 'За 1 час'], ['1440', 'За 1 день']]
        .map(function (r) { return h('option', { value: r[0] }, r[1]); }));
      rsel.value = c.rem === undefined ? 'def' : c.rem === null ? 'none' : String(c.rem);
      var vis = h('input', { type: 'checkbox', checked: !S.hidden[c.id], onchange: function () { S.hidden[c.id] = !vis.checked; save(); render(); } });
      return h('div', { class: 'cat-edit' }, col, name, rsel, del, h('label', { class: 'cat-vis' }, vis, 'Показывать в календаре'));
    }));
  }

  function setColors(c, scene) {
    S.settings.colors = Object.assign({}, c);
    setScene(scene);
    COLOR_LABELS.forEach(function (p) { colorInputs[p[0]].value = c[p[0]]; });
    commit();
  }

  function buildSettings() {
    colorInputs = {};
    // тема: 5 акцентов + день/ночь, остальное — под «Другие темы»
    var ACC = [['night', 'dayMint', 'Мята'], ['amber', 'dayAmber', 'Янтарь'], ['indigo', 'dayIndigo', 'Индиго'], ['lime', 'dayLime', 'Лайм'], ['rose', 'dayRose', 'Роза']];
    function isDay() { return lum(S.settings.colors.bg) >= 0.25; }
    var accRow = h('div', { class: 'acc-row' }), modeSeg = h('div', { class: 'seg mode-seg' });
    function paintTheme() {
      paintScenes();
      var k = presetKey();
      accRow.replaceChildren.apply(accRow, ACC.map(function (a) {
        var on = k === a[0] || k === a[1];
        return h('button', { type: 'button', class: 'acc' + (on ? ' on' : ''), 'aria-pressed': on ? 'true' : 'false', style: '--a:' + PRESETS[a[0]].c.accent + ';--b:' + PRESETS[a[0]].c.a2,
          onclick: function () { setColors(PRESETS[isDay() ? a[1] : a[0]].c); paintTheme(); } }, h('i'), a[2]);
      }));
      modeSeg.replaceChildren.apply(modeSeg, [[false, '☾ Ночь'], [true, '☀ День']].map(function (m) {
        return h('button', { type: 'button', 'aria-pressed': isDay() === m[0] ? 'true' : 'false', onclick: function () {
          if (isDay() === m[0]) return;
          var k2 = presetKey(), to = THEME_PAIR[k2] || (m[0] ? 'dayMint' : 'night');
          if (window.CalBg && window.CalBg.flip(m[0], PRESETS[to].c)) { commit(); window.CalBg.changed(); return; }
          setColors(PRESETS[to].c, PRESETS[to].scene); paintTheme();
        } }, m[1]);
      }));
    }
    /* новогодние темы и стекло */
    var nyRow = h('div', { class: 'ny-row' }), glassChk = h('input', { type: 'checkbox', onchange: function () { S.settings.glassOn = glassChk.checked; commit(); } });
    function paintScenes() {
      glassChk.checked = !!S.settings.glassOn;
      nyRow.replaceChildren.apply(nyRow, Object.keys(PRESETS).filter(function (k) { return PRESETS[k].scene; }).map(function (k) {
        var p = PRESETS[k], on = S.settings.scene === p.scene;
        return h('button', { type: 'button', class: 'ny' + (on ? ' on' : ''), 'aria-pressed': on ? 'true' : 'false', 'data-k': k, style: '--a:' + p.c.accent,
          onclick: function () { setColors(p.c, p.scene); paintTheme(); var b = nyRow.querySelector('[data-k=' + k + ']'); if (b) b.focus({ preventScroll: true }); } },
          h('span', { class: 'ny-pic', 'data-s': p.scene, 'aria-hidden': 'true' }, h('i'), h('b')), h('span', { class: 'ny-name' }, p.name));
      }));
    }
    paintTheme();
    // свой фон сменил цвета: обновить кнопки тем и поля «свои цвета»
    if (window.CalBg) window.CalBg.changed = function () { paintTheme(); COLOR_LABELS.forEach(function (p) { if (colorInputs[p[0]]) colorInputs[p[0]].value = S.settings.colors[p[0]]; }); refreshDemo(); };
    var presetRow = h('div', { class: 'presets' }, ['light', 'dark', 'warm', 'graphite', 'mint'].map(function (k) {
      var p = PRESETS[k];
      return h('button', { type: 'button', class: 'preset', onclick: function () { setColors(p.c); paintTheme(); } },
        h('span', { class: 'dots' }, [p.c.bg, p.c.panel, p.c.accent].map(function (x) { return h('i', { style: 'background:' + x }); })), p.name);
    }));
    presetRow.append(h('button', { type: 'button', class: 'preset', onclick: function () {
      setColors(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? PRESETS.dark.c : PRESETS.light.c); paintTheme();
    } }, 'Как в системе'));

    var colors = h('div', { class: 'colors' }, COLOR_LABELS.map(function (p) {
      var inp = h('input', { type: 'color', value: S.settings.colors[p[0]], 'aria-label': p[1], oninput: function () { S.settings.colors[p[0]] = inp.value; if (S.settings.bg) S.settings.bg.pick = 'manual'; commit(); } });
      colorInputs[p[0]] = inp;
      return h('label', { class: 'colorf' }, p[1], inp);
    }));

    demoBox = h('div', { class: 'demo' });
    catBox = h('div', null);

    var hoursStart = [], hoursEnd = [];
    for (var i = 0; i <= 12; i++) hoursStart.push([i, i + ':00']);
    for (var j = 13; j <= 24; j++) hoursEnd.push([j, j + ':00']);

    var view = h('div', { class: 'opts' },
      selectField('Размер шрифта', [[12, 'Мелкий (12)'], [13, 'Обычный (13)'], [14, 'Крупный (14)'], [16, 'Очень крупный (16)']], S.settings.font, function (v) { S.settings.font = +v; commit(); }),
      selectField('Плотность сетки', [['compact', 'Компактная'], ['normal', 'Обычная'], ['comfy', 'Просторная']], S.settings.density, function (v) { S.settings.density = v; commit(); }),
      selectField('Неделя начинается с', [[1, 'Понедельника'], [0, 'Воскресенья']], S.settings.weekStart, function (v) { S.settings.weekStart = +v; commit(); }),
      selectField('Сетка начинается с', hoursStart, S.settings.hourStart, function (v) { S.settings.hourStart = Math.min(+v, S.settings.hourEnd - 1); commit(); }),
      selectField('Сетка заканчивается в', hoursEnd, S.settings.hourEnd, function (v) { S.settings.hourEnd = Math.max(+v, S.settings.hourStart + 1); commit(); }));
    var semester = h('label', null, 'Начало семестра',
        (function () { var inp = h('input', { type: 'date', value: S.settings.semStart || '', onchange: function () { S.settings.semStart = inp.value; commit(); } }); return inp; })());
    var defCat = selectField('Календарь по умолчанию', S.cats.map(function (c) { return [c.id, c.name]; }), S.settings.defaultCat, function (v) { S.settings.defaultCat = v; save(); });

    var data = h('div', { style: 'display:flex;flex-wrap:wrap;gap:8px' },
      h('button', { type: 'button', class: 'btn danger', onclick: function () {
        ask('Настройки сохранятся. События из Google вернутся при следующей синхронизации. Перед очисткой я сохраню копию — её можно вернуть в «Резервной копии».', { title: 'Удалить все события, задачи и привычки?', ok: 'Очистить', danger: true }).then(function (ok) {
          if (!ok) return;
          if (window.CalBackup) window.CalBackup.snapshot('перед очисткой');
          S.events = []; S.tasks = []; S.habits = []; S.log = {}; S.tomb = []; commit();
        });
      } }, 'Очистить данные'),
      h('button', { type: 'button', class: 'btn danger', onclick: function () {
        ask('Удалятся данные, цвета и календари. Копию перед сбросом я сохраню.', { title: 'Сбросить всё?', ok: 'Сбросить', danger: true }).then(function (ok) {
          if (!ok) return;
          if (window.CalBackup) window.CalBackup.snapshot('перед сбросом');
          S = defaults(); S.seeded = true; save(); applyTheme(); buildSettings(); render();
        });
      } }, 'Сбросить всё'));

    setBody.replaceChildren(
      h('div', { style: 'display:flex;align-items:center;margin-bottom:6px' }, h('h2', { style: 'margin:0;flex:1' }, 'Настройки'),
        h('button', { type: 'button', class: 'btn primary', onclick: function () { setDlg.close(); } }, 'Готово')),
      h('div', { class: 'set-sec' }, h('h3', null, 'Цвет'), h('div', { class: 'theme-pick' }, accRow, modeSeg), demoBox,
        h('details', { class: 'more-themes' }, h('summary', null, 'Другие темы и свои цвета'), presetRow, colors)),
      h('div', { class: 'set-sec' }, h('h3', null, 'Фон'),
        h('div', { class: 'bg-sec' }, h('h4', null, 'Темы с картинкой'), nyRow,
          h('label', { class: 'check glass-check' }, glassChk, 'Стеклянные панели: фон виден сквозь кнопки и меню'), window.CalTilt ? window.CalTilt.row() : ''),
        window.CalBg ? h('div', { class: 'bg-sec' }, h('h4', null, 'Свой фон'), window.CalBg.block()) : null),
      h('div', { class: 'set-sec' }, h('h3', null, 'Шрифт и сетка'), view),
      h('div', { class: 'set-sec' }, h('h3', null, 'Семестр'), h('p', { class: 'mute small', style: 'margin-top:0' }, 'От этой даты считаются номер недели, числитель и знаменатель.'), h('div', { class: 'opts' }, semester)),
      h('div', { class: 'set-sec' }, h('h3', null, 'Календари'), catBox,
        h('button', { type: 'button', class: 'btn', onclick: function () {
          S.cats.push({ id: 'c' + uid(), name: 'Новый календарь', color: '#845EF7' }); commit(); renderCatEditor(); refreshDemo();
        } }, '+ Добавить календарь'), h('div', { class: 'opts', style: 'margin-top:16px' }, defCat)),
      h('div', { class: 'set-sec' }, h('h3', null, 'Очистить и сбросить'),
        h('p', { class: 'mute small', style: 'margin-top:0' }, 'Всё хранится только на этом устройстве. Файл с копией можно сделать в разделе выше.'), data));
    var dataSec = setBody.lastElementChild;
    var vaultIn = h('input', { type: 'text', value: S.settings.vault || '', placeholder: 'например, Мои заметки', oninput: function () { S.settings.vault = vaultIn.value.trim(); save(); } });
    var folderIn = h('input', { type: 'text', value: S.settings.obsFolder || '', placeholder: 'Календарь', oninput: function () { S.settings.obsFolder = folderIn.value.trim(); save(); } });
    var obsChk = h('input', { type: 'checkbox', checked: obsEnabled(), onchange: function () { S.settings.obsOn = obsChk.checked; save(); } });
    var obs = h('div', { class: 'set-sec' }, h('h3', null, 'Obsidian'),
      h('label', { class: 'check' }, obsChk, 'Пользуюсь Obsidian: показывать его кнопки в событиях и итогах недели'),
      h('p', { class: 'mute small', style: 'margin-top:0' }, 'В карточке события кнопки «Открыть» и «Создать» вызывают Obsidian по ссылке obsidian://. Если хранилище одно, имя можно не указывать.'),
      h('div', { class: 'opts' }, h('label', null, 'Имя хранилища', vaultIn), h('label', null, 'Папка для новых заметок', folderIn)));
    if (OBSIDIAN) setBody.insertBefore(obs, dataSec);
    extra.forEach(function (f) { try { setBody.insertBefore(f(), dataSec); } catch (e) { /* секция модуля недоступна */ } });
    renderCatEditor(); refreshDemo();
    sectionNav();
  }
  /* Настройки: шесть разделов, в каждом — свёрнутые строки, раскрыта всегда одна. На телефоне сначала список разделов,
     раздел открывается отдельной страницей со стрелкой «назад»; на ПК и на телефоне боком разделы стоят слева.
     Справа в строке — что выбрано сейчас, чтобы не раскрывать её ради проверки. */
  var SET_GROUPS = [
    ['Вид', ['Цвет', 'Фон', 'Шрифт и сетка', 'Календари'], 'Цвет, фон, календари', '<path d="M12 3.5a8.5 8.5 0 100 17c1.6 0 2-1 1.6-2.2-.5-1.4.3-2.6 1.8-2.6h1.9c1.9 0 3.2-1.4 3.2-3.4 0-4.9-3.8-8.8-8.5-8.8z"/><circle cx="8" cy="11" r=".9"/><circle cx="11.5" cy="7.8" r=".9"/><circle cx="15.7" cy="9.6" r=".9"/>'],
    ['Уведомления', ['Напоминания', 'Сообщения от календаря', 'Итоги недели'], 'Напоминания и сообщения', '<path d="M6.5 16.5V11a5.5 5.5 0 0111 0v5.5l1.5 1.5H5zM10 20.5h4"/>'],
    ['Сервер', ['Доступ к серверу', 'Синхронизация устройств', 'Push-уведомления', 'Google Calendar'], window.CalNative ? 'Вход и синхронизация' : 'Вход, синхронизация, push', '<rect x="4" y="4" width="16" height="7" rx="2"/><rect x="4" y="13" width="16" height="7" rx="2"/><path d="M7.5 7.5v.1M7.5 16.5v.1M12 7.5h4.5M12 16.5h4.5"/>'],
    ['Данные', ['Obsidian', 'Резервная копия', 'Очистить и сбросить'], 'Копия, перенос, сброс', '<path d="M12 3.5l7 2.5v5.5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/><path d="M9 12l2.2 2.2L15.2 10"/>'],
    ['Учёба', ['Расписание занятий', 'Семестр', 'Заметки по дням'], 'Расписание и семестр', '<path d="M2.5 9.5L12 5l9.5 4.5L12 14zM6.5 11.5V16c3 2.5 8 2.5 11 0v-4.5"/>'],
    ['О приложении', ['Приложение', 'Работа без интернета', 'Документы'], 'Версия и документы', '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 7.8v.1"/>']
  ];
  function firstCheck(sec) { var c = sec.querySelector('input[type=checkbox]'); return !!(c && c.checked); }
  var SET_VALUES = {
    'Цвет': function () { var k = presetKey(); return !k ? (window.CalBg && window.CalBg.tinted() ? 'По картинке' : 'Свой') : PRESETS[k].scene ? 'По картинке' : k === 'night' ? 'Мята' : PRESETS[k].name; },
    'Фон': function () {
      if (S.settings.bg && S.settings.bg.on) return 'Своё фото';
      var k = Object.keys(PRESETS).filter(function (x) { return PRESETS[x].scene && PRESETS[x].scene === S.settings.scene; })[0];
      return k ? PRESETS[k].name : 'Без картинки';
    },
    'Шрифт и сетка': function () { return { 12: 'Мелкий', 13: 'Обычный', 14: 'Крупный', 16: 'Очень крупный' }[S.settings.font] || ''; },
    'Календари': function () { return String(S.cats.length); },
    'Напоминания': function (sec) { var s = sec.querySelector('select'); return window.CalNative && !firstCheck(sec) ? 'Выкл' : s && s.selectedIndex >= 0 ? s.options[s.selectedIndex].text : ''; },
    'Сообщения от календаря': function (sec) { return firstCheck(sec) ? 'Вкл' : 'Выкл'; },
    'Push-уведомления': function () { return window.CalPush && window.CalPush.isOn() ? 'Вкл' : 'Выкл'; },
    'Итоги недели': function (sec) { return firstCheck(sec) ? 'По воскресеньям' : 'Выкл'; },
    'Семестр': function () { var d = S.settings.semStart ? parseYmd(S.settings.semStart) : null; return d ? 'С ' + d.getDate() + ' ' + MON_GEN[d.getMonth()] : 'Не указан'; },
    'Синхронизация устройств': function () { return window.CalCloud && window.CalCloud._on() ? 'Вкл' : 'Выкл'; },
    'Доступ к серверу': function () { return srvToken() ? 'Есть' : 'Нет'; },
    'Google Calendar': function (sec) { return sec.querySelector('.chip') ? 'Скоро' : ''; },
    'Obsidian': function () { return obsEnabled() ? 'Вкл' : 'Выкл'; }
  };
  var setPages = null;   // { show(i), open(name) } открытого окна настроек
  function sectionNav() {
    var svg = function (p, n) { var e = h('span', { class: 'set-ic', 'aria-hidden': 'true' }); e.innerHTML = '<svg viewBox="0 0 24 24" width="' + n + '" height="' + n + '" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + p + '</svg>'; return e; };
    var head = setBody.firstElementChild, secs = Array.prototype.slice.call(setBody.querySelectorAll(':scope > .set-sec'));
    var main = h('div', { class: 'set-main' }), nav = h('nav', { class: 'set-nav', 'aria-label': 'Разделы настроек' }), home = h('nav', { class: 'set-home', 'aria-label': 'Разделы настроек' });
    var titleOf = function (sec) { return sec._name || ((sec.querySelector('h3') || {}).textContent || ''); };
    // [раздел, место в нём]; незнакомая секция уходит в «О приложении»
    var place = function (sec) {
      var name = titleOf(sec);
      for (var g = 0; g < SET_GROUPS.length; g++) for (var k = 0; k < SET_GROUPS[g][1].length; k++) if (name.indexOf(SET_GROUPS[g][1][k]) === 0) return [g, k];
      return [SET_GROUPS.length - 1, 99];
    };
    var boxes = SET_GROUPS.map(function (g, i) { return h('section', { class: 'set-group', id: 'setg-' + i, 'aria-label': g[0] }, h('div', { class: 'set-gtitle', 'aria-hidden': 'true' }, g[0])); });
    secs.map(function (sec) { return [sec, place(sec)]; }).sort(function (a, b) { return a[1][0] - b[1][0] || a[1][1] - b[1][1]; }).forEach(function (x) { fold(x[0]); boxes[x[1][0]].append(x[0]); });

    function values() { secs.forEach(function (sec) { var f = SET_VALUES[sec._name]; try { sec._val.textContent = f ? f(sec) : ''; } catch (e) { sec._val.textContent = ''; } }); }
    /* заголовок секции становится кнопкой-строкой, содержимое прячется под неё */
    function fold(sec) {
      var t = sec.querySelector('h3'), body = h('div', { class: 'set-in', hidden: true });
      sec._name = t.textContent; sec._val = h('span', { class: 'set-val' }); sec._in = body;
      while (t.nextSibling) body.append(t.nextSibling);
      sec._row = h('button', { type: 'button', class: 'set-row', 'aria-expanded': 'false', onclick: function () { unfold(sec, body.hidden); } }, h('span', { class: 'set-name' }, sec._name), sec._val, svg('<path d="M6 9l6 6 6-6"/>', 18));
      t.replaceChildren(sec._row); sec.append(body);
    }
    function unfold(sec, on, quick) {
      secs.forEach(function (x) { if (x.parentNode !== sec.parentNode) return; var v = on && x === sec; x._in.hidden = !v; x.classList.toggle('open', v); x._row.setAttribute('aria-expanded', v ? 'true' : 'false'); });
      if (!on) return;
      // раскрытое не помещается или уехало под шапку — ставим строку сразу под шапку
      var r = sec.getBoundingClientRect(), d = setDlg.getBoundingClientRect(), top = head.getBoundingClientRect().bottom;
      if (r.bottom > d.bottom - 8 || r.top < top) sec.scrollIntoView({ block: 'start', behavior: quick || (window.matchMedia && window.matchMedia('(prefers-reduced-motion:reduce)').matches) ? 'auto' : 'smooth' });
    }
    function show(i, inside) {
      boxes.forEach(function (b, j) { b.hidden = j !== i; });
      Array.prototype.forEach.call(nav.children, function (b, j) { b.classList.toggle('on', j === i); b.setAttribute('aria-current', j === i ? 'true' : 'false'); });
      sub.textContent = SET_GROUPS[i][0];
      setBody.classList.toggle('in', inside);
      setDlg.scrollTop = 0;
    }
    // в «Сервере» всё начинается со входа: пока его нет, строка с кодом сразу раскрыта
    function srvFirst(i) {
      var s = boxes[i].querySelector('.set-sec'), sec = secs.filter(function (x) { return x === s; })[0];
      if (SET_GROUPS[i][0] === 'Сервер' && sec && !srvToken()) unfold(sec, true, true);
    }
    function goHome() {
      var i = boxes.filter(function (b) { return !b.hidden; })[0], n = boxes.indexOf(i);
      secs.forEach(function (x) { x._in.hidden = true; x.classList.remove('open'); x._row.setAttribute('aria-expanded', 'false'); });
      show(n < 0 ? 0 : n, false);
      if (home.children[n]) home.children[n].focus({ preventScroll: true });
    }
    SET_GROUPS.forEach(function (g, i) {
      nav.append(h('button', { type: 'button', onclick: function () { show(i, true); srvFirst(i); } }, g[0]));
      home.append(h('button', { type: 'button', class: 'gd-card', onclick: function () { show(i, true); srvFirst(i); back.focus({ preventScroll: true }); } }, svg(g[3], 22), h('span', { class: 'gd-ct' }, h('b', null, g[0]), h('span', { class: 'mute' }, g[2])), svg('<path d="M9 5l7 7-7 7"/>', 18)));
      main.append(boxes[i]);
    });
    var back = h('button', { type: 'button', class: 'set-back', 'aria-label': 'Назад к разделам', onclick: goHome }, svg('<path d="M15 5l-7 7 7 7"/>', 22)), sub = h('span', { class: 'set-sub' });
    var h2 = head.querySelector('h2');
    h2.replaceChildren(h('span', { class: 'set-all' }, h2.textContent), sub);
    head.insertBefore(back, h2);
    head.classList.add('set-head');
    show(0, false); values();
    setBody.replaceChildren.apply(setBody, [head, window.CalGuide ? window.CalGuide.help(function () { setDlg.close(); }) : null, home, h('div', { class: 'set-layout' }, nav, main)].filter(Boolean));
    setBody.onclick = setBody.onchange = setBody.oninput = function () { clearTimeout(setPages.t); setPages.t = setTimeout(values, 60); };
    setPages = {
      back: function () { if (!back.offsetWidth) return false; goHome(); return true; },
      open: function (name) {
        var sec = secs.filter(function (x) { return x._name.indexOf(name) === 0; })[0];
        if (!sec) return;
        show(boxes.indexOf(sec.parentNode), true); unfold(sec, true, true);
      }
    };
  }
  // «Назад» на телефоне (и Escape в узком окне) внутри раздела возвращает к списку разделов; нажатие мимо окна закрывает его совсем
  setDlg.addEventListener('cancel', function (e) {
    if (e.target !== setDlg || e.detail === 'outside') return;
    if (setPages && setPages.back()) e.preventDefault();
  });

  $('#openSettings').addEventListener('click', function () { buildSettings(); setDlg.showModal(); });

  /* ---------- уведомления на странице ---------- */
  /* Карточка события: дата крупно, что произошло, время и «Отменить» / «Изменить».
     Пока на ней курсор, палец или фокус, она не исчезает; пальцем её можно смахнуть. */
  function eventCard(box, opts) {
    var c = opts.card, ev = c.ev, timer = 0;
    // повтор мог не попасть на выбранный день: берём ближайшее настоящее событие
    function find() {
      for (var i = 0, k = c.date; i < 60; i++, k = shiftDate(k, 1)) {
        var o = eventsOn(k, true).filter(function (x) { return x.id === ev.id && !x._cont; })[0];
        if (o) return o;
      }
    }
    var occ = c.edit && find(), d = parseYmd(occ ? occ.date : c.date), cat = catById(ev.cat);
    function close() { clearTimeout(timer); t.remove(); }
    function away() { clearTimeout(timer); t.classList.add('out'); setTimeout(close, 220); }
    function wait() { clearTimeout(timer); timer = setTimeout(away, opts.ms || 9000); }
    var t = h('div', { class: 'toast evcard' + (c.edit ? '' : ' gone'), role: 'status' },
      h('span', { class: 'ec-date' }, h('small', null, MON_SHORT[d.getMonth()]), h('b', null, String(d.getDate())), h('small', null, DOW_SHORT[d.getDay()].toLowerCase())),
      h('div', { class: 'grow' },
        h('em', null, c.label),
        h('b', null, ev.title),
        h('div', { class: 'ec-when' }, h('i', { style: 'background:' + cat.color }), (ev.allDay ? 'Весь день' : hm(ev.start) + '–' + hm(ev.end)) + ', ' + cat.name),
        c.note ? h('div', { class: 'ec-note' }, c.note) : null),
      h('button', { type: 'button', class: 'x', 'aria-label': 'Закрыть', onclick: away }, icon(IC_X, 16)),
      h('div', { class: 'ec-act' },
        h('button', { type: 'button', class: 'btn toast-act', onclick: function () { close(); opts.action[1](); } }, opts.action[0]),
        occ ? h('button', { type: 'button', class: 'btn', onclick: function () { var o = find(); close(); if (o) openEvent(o); } }, 'Изменить') : null));
    t.addEventListener('pointerenter', function () { clearTimeout(timer); });
    t.addEventListener('pointerleave', wait);
    t.addEventListener('focusin', function () { clearTimeout(timer); });
    t.addEventListener('focusout', wait);
    // смахнуть вниз или вбок
    var x0 = null, y0 = 0, dx = 0, dy = 0, moved = false;
    t.addEventListener('pointerdown', function (e) { if (e.pointerType === 'mouse') return; x0 = e.clientX; y0 = e.clientY; dx = dy = 0; moved = false; });
    t.addEventListener('pointermove', function (e) {
      if (x0 == null) return;
      dx = e.clientX - x0; dy = Math.max(0, e.clientY - y0);
      if (Math.abs(dx) + dy > 8) moved = true;
      if (moved) { t.style.transition = 'none'; t.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'; }
    });
    function up() {
      if (x0 == null) return;
      x0 = null; t.style.transition = '';
      if (Math.abs(dx) > 80 || dy > 44) away(); else { t.style.transform = ''; wait(); }
    }
    t.addEventListener('pointerup', up); t.addEventListener('pointercancel', up);
    t.addEventListener('click', function (e) { if (moved) { moved = false; e.stopPropagation(); e.preventDefault(); } }, true);
    box.append(t); wait();
    return t;
  }

  function toast(msg, opts) {
    opts = opts || {};
    var box = $('#toasts');
    if (opts.card && document.documentElement.hasAttribute('data-glass')) return eventCard(box, opts);
    var t = h('div', { class: 'toast', role: 'status' },
      h('div', { class: 'grow' }, opts.title ? h('b', null, opts.title) : null, h('div', null, msg)),
      opts.action ? h('button', { type: 'button', class: 'btn toast-act', onclick: function () { t.remove(); opts.action[1](); } }, opts.action[0]) : null,
      h('button', { type: 'button', class: 'x', 'aria-label': 'Закрыть', onclick: function () { t.remove(); } }, '✕'));
    box.append(t);
    // на телефоне видно не больше двух, остальные ждут очереди (style.css): время идёт, только пока уведомление на экране
    if (!opts.sticky) {
      var left = opts.ms || 9000, tick = setInterval(function () {
        if (!t.isConnected) return clearInterval(tick);
        if (getComputedStyle(t).display !== 'none') left -= 250;
        if (left <= 0) { clearInterval(tick); t.remove(); }
      }, 250);
    }
    return t;
  }

  /* ---------- мобильная навигация, поиск, клавиши ---------- */
  $('#menuBtn').addEventListener('click', function () { $('#app').classList.toggle('menu'); });
  $('#scrim').addEventListener('click', function () { $('#app').classList.remove('menu'); });
  $('#sheetSearch').addEventListener('click', function () { $('#app').classList.remove('menu'); openSearch(); });
  /* шторку можно утащить вниз за верхнюю часть (ползунок и заголовок) */
  (function () {
    var head = $('.sheet-head'), side = $('#side'), y0 = null, dy = 0, t0 = 0;
    head.addEventListener('pointerdown', function (e) {
      if (e.target.closest('button')) return;
      y0 = e.clientY; dy = 0; t0 = Date.now();
      side.style.transition = 'none';
      try { head.setPointerCapture(e.pointerId); } catch (err) { /* не критично */ }
    });
    head.addEventListener('pointermove', function (e) {
      if (y0 == null) return;
      dy = Math.max(0, e.clientY - y0);
      side.style.transform = 'translateY(' + dy + 'px)';
    });
    function end() {
      if (y0 == null) return;
      var fast = dy / (Date.now() - t0 + 1) > 0.5;
      y0 = null;
      side.style.transition = ''; side.style.transform = '';
      if (dy > 90 || (fast && dy > 30)) $('#app').classList.remove('menu');
    }
    head.addEventListener('pointerup', end);
    head.addEventListener('pointercancel', end);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') $('#app').classList.remove('menu'); });
  })();
  $('#openSettings').addEventListener('click', function () { $('#app').classList.remove('menu'); });
  Array.prototype.forEach.call(document.querySelectorAll('#bottomNav [data-tab], #tabSwitch [data-tab]'), function (b) {
    b.addEventListener('click', function () {
      $('#app').setAttribute('data-tab', b.getAttribute('data-tab'));
      var v = b.getAttribute('data-view');
      if (v) { S.settings.view = v; save(); render(); }
      syncNav();
    });
  });
  function syncNav() {
    var tab = $('#app').getAttribute('data-tab');
    Array.prototype.forEach.call(document.querySelectorAll('#bottomNav [data-tab]'), function (b) {
      var t = b.getAttribute('data-tab'), v = b.getAttribute('data-view');
      b.setAttribute('aria-current', t === tab && (!v || v === S.settings.view) ? 'page' : 'false');
    });
    Array.prototype.forEach.call(document.querySelectorAll('#tabSwitch [data-tab]'), function (b) {
      b.setAttribute('aria-current', b.getAttribute('data-tab') === tab ? 'page' : 'false');
    });
    $('#fab').setAttribute('aria-label', tab === 'tasks' ? 'Новая задача или привычка' : 'Новое событие');
  }
  hooks.save.push(syncNav);
  /* свайп по дню: влево — следующий день, вправо — предыдущий */
  (function () {
    var x0 = 0, y0 = 0, on = false;
    var v = $('#view');
    v.addEventListener('touchstart', function (e) { var t = e.touches[0]; x0 = t.clientX; y0 = t.clientY; on = e.touches.length === 1 && isMobile() && S.settings.view === 'day'; }, { passive: true });
    v.addEventListener('touchend', function (e) {
      if (!on) return; on = false;
      var t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0;
      if (Math.abs(dx) > 70 && Math.abs(dy) < 45) shift(dx < 0 ? 1 : -1);
    }, { passive: true });
  })();
  syncNav();
  window.addEventListener('scroll', function () { $('#app').classList.toggle('scrolled', window.scrollY > 6); }, { passive: true });
  if (window.matchMedia) window.matchMedia(PHONE).addEventListener('change', function () { render(); });
  var landH = 0;
  window.addEventListener('resize', function () {
    var n = isLand() ? window.innerHeight : 0, el = document.activeElement;
    if (n === landH || n && landH && el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;   // открылась клавиатура — не перерисовываем под рукой
    landH = n; render();
  });
  if (window.matchMedia) window.matchMedia('(max-width: 900px)').addEventListener('change', function () { renderView(); });

  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var t = e.target && e.target.tagName;
    if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT' || document.querySelector('dialog[open]')) return;
    var k = e.key;
    if (k === 'ArrowLeft') { shift(-1); e.preventDefault(); }
    else if (k === 'ArrowRight') { shift(1); e.preventDefault(); }
    else if (k === 't' || k === 'е') setAnchor(today());
    else if (k === 'n' || k === 'т') { e.preventDefault(); openEvent(null); }
    else if (k === 'd' || k === 'в') { S.settings.view = 'day'; save(); render(); }
    else if (k === 'w' || k === 'ц') { S.settings.view = 'week'; save(); render(); }
    else if (k === 'm' || k === 'ь') { S.settings.view = 'month'; save(); render(); }
    else if (k === '/' || e.code === 'Slash') { e.preventDefault(); openSearch(); }
    else if (k === '?') { e.preventDefault(); openKeys(); }
  });

  /* ---------- шпаргалка по клавишам: «?» ---------- */
  var KEYS = [
    ['Ctrl K', 'Быстрый ввод: «завтра 15:00 линал»'],
    ['N', 'Новое событие'],
    ['/', 'Поиск по событиям'],
    ['T', 'Сегодня'],
    ['← →', 'Назад и вперёд'],
    ['D · W · M', 'День, неделя, месяц'],
    ['Стрелки, Enter', 'В месяце: выбрать дату и открыть день'],
    ['Esc', 'Закрыть окно или отменить ввод'],
    ['?', 'Эта шпаргалка']
  ];
  function openKeys() {
    if (document.querySelector('dialog[open]')) return;
    var dlg = h('dialog', { class: 'keys-dlg', 'aria-labelledby': 'keysTtl' });
    function close() { dlg.close(); }
    dlg.addEventListener('close', function () { dlg.remove(); });
    dlg.addEventListener('click', function (ev) { if (ev.target === dlg) close(); });
    dlg.append(h('h2', { id: 'keysTtl' }, 'Клавиши'),
      h('dl', { class: 'keys-list' }, KEYS.map(function (r) {
        return h('div', { class: 'keys-row' }, h('dt', null, r[0].split(' · ').map(function (k) { return h('kbd', null, k); })), h('dd', null, r[1]));
      })),
      h('p', { class: 'mute small', style: 'margin:4px 0 12px' }, 'Буквы работают и в русской раскладке. Клавиши не срабатывают, пока курсор в поле ввода.'),
      h('div', { class: 'dlg-actions' }, h('button', { type: 'button', class: 'btn', onclick: close }, 'Закрыть')));
    document.body.append(dlg); dlg.showModal();
  }

  /* ---------- API для модулей (напоминания, Google) ---------- */
  /* код доступа к своему серверу (push и синхронизация): хранится только на этом устройстве */
  var SRV_KEY = 'calendar.srvtoken';
  function srvToken(v) {
    if (v !== undefined) { try { if (v) localStorage.setItem(SRV_KEY, v); else localStorage.removeItem(SRV_KEY); } catch (e) { /* нет места */ } }
    try { return localStorage.getItem(SRV_KEY) || ''; } catch (e) { return ''; }
  }
  function srvHeaders(extra) { var hd = Object.assign({ 'Content-Type': 'text/plain' }, extra || {}), t = srvToken(); if (t) hd['X-Cal-Token'] = t; return hd; }

  window.Cal = {
    srvToken: srvToken, srvHeaders: srvHeaders, plural: plural, ask: ask, choose: choose, obsEnabled: obsEnabled, snapshot: snapshot, catRule: catRule, hasDemo: hasDemo, clearDemo: clearDemo, offerUndo: offerUndo, startOfWeek: startOfWeek,
    get S() { return S; }, set S(v) { S = v; },
    save: save, render: render, uid: uid, ymd: ymd, parseYmd: parseYmd, shiftDate: shiftDate, dayDiff: dayDiff, addDays: addDays,
    remNote: remNote, occursOn: occursOn, eventsOn: eventsOn, catById: catById, hm: hm, toast: toast, mark: mark, normRep: normRep, remMinutes: remMinutes,
    isKey: isKey, hooks: hooks, extra: extra, DOW_SHORT: DOW_SHORT, MON_GEN: MON_GEN, MON_SHORT: MON_SHORT, setAnchor: setAnchor,
    openSettings: function (name) {
      buildSettings(); if (!setDlg.open) setDlg.showModal();
      if (name) setPages.open(name);                // сразу к нужной строке: «Доступ к серверу» из импорта и т. п.
    }, h: h, dropMaster: dropMaster, editing: function () { return editing; }, openEvent: openEvent, openTask: openTask, openHabit: openHabit, weekLoad: weekLoad, demoOn: demoOn, demoOff: demoOff, leaveBuf: leaveBuf, obsUri: obsUri, go: go
  };

  /* нажатие на затемнённый фон закрывает окно — на ПК и на телефоне (как Escape).
     Если внутри было открыто всплывающее (колесо времени, календарь, список) — закрывается только оно.
     В окне с несохранённым вводом (новое событие и т. п.) на телефоне окно не закрывается, а качает головой:
     случайный тап мимо не должен стирать набранное — для этого есть «Отмена». */
  var downOnBackdrop = null;
  function onBackdrop(e) {
    var d = e.target;
    if (!d || d.tagName !== 'DIALOG' || !d.open) return false;
    var r = d.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  }
  var LIVE_DLG = { setDialog: 1, searchDialog: 1 };   // настройки и поиск применяются сразу — терять нечего
  document.addEventListener('input', function (e) {
    var d = e.target && e.target.closest && e.target.closest('dialog[open]');
    if (d && !LIVE_DLG[d.id]) d.dataset.dirty = '1';
  }, true);
  document.addEventListener('close', function (e) { if (e.target.tagName === 'DIALOG') delete e.target.dataset.dirty; }, true);
  // capture и подписка при запуске — раньше, чем всплывающие окна успеют закрыться от этого же нажатия
  document.addEventListener('pointerdown', function (e) {
    downOnBackdrop = onBackdrop(e) && !e.target.querySelector('[popover], .csel-pop') ? e.target : null;
  }, true);
  document.addEventListener('click', function (e) {
    var d = downOnBackdrop; downOnBackdrop = null;
    if (!d || e.target !== d || !onBackdrop(e)) return;
    if (d.dataset.dirty && window.matchMedia && window.matchMedia('(pointer:coarse)').matches) {
      d.classList.remove('nope'); void d.offsetWidth; d.classList.add('nope');
      clearTimeout(d._nope); d._nope = setTimeout(function () { d.classList.remove('nope'); }, 600);
      return;
    }
    if (d.dispatchEvent(new CustomEvent('cancel', { cancelable: true, detail: 'outside' }))) d.close();
  });

  /* ---------- запуск ---------- */
  S.seeded = true;
  try { if (localStorage.getItem(TOUR_KEY)) { touring = true; } } catch (e) { /* хранилище недоступно */ }
  if (touring) demoOff();
  cleanPrep();
  // высота шапки — чтобы строка дат недели прилипала прямо под ней
  (function () {
    var tb = $('#topbar'), set = function () { document.documentElement.style.setProperty('--tbh', tb.offsetHeight + 'px'); };
    if (tb && window.ResizeObserver) new ResizeObserver(set).observe(tb);
    if (tb) set();
  })();
  render();
  if (window.CalSplash) { try { window.CalSplash.day(daySummary()); } catch (e) { /* заставка покажет только дату */ } }
  setInterval(function () { if (!dragging) { renderView(); paintToday(); } }, 60000);
  // в приложении (native.js) файлы уже лежат внутри APK — кэш сервис-воркера там только мешал бы обновлениям
  if ('serviceWorker' in navigator && /^https?:/.test(location.protocol) && !window.CalNative) navigator.serviceWorker.register('sw.js', { scope: './app/' }).catch(function (e) { window.__swErr = e && e.message || String(e); });
})();
