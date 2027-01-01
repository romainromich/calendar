/* Первые шаги: один вопрос на экран, одно действие на шаг.
   Открывается сам один раз — у того, у кого своих записей ещё нет. Повторить: Настройки → «Как пользоваться».
   Пути: другой календарь (.ics или .zip от Google) · таблица или скриншот через нейросеть · с нуля.
   Дальше — инструкция из пяти частей: подсказки прямо на живых экранах календаря (PARTS ниже). */
(function () {
  'use strict';
  var C = window.Cal, P = window.CalParse;
  if (!C || !P) return;
  var h = C.h, KEY = 'calendar.guide', BOT = 'https://t.me/MyCalendarHelp_bot';
  var dlg = null, stack = [], wait = 0;
  var phone = function () { return !!(window.matchMedia && window.matchMedia('(pointer:coarse)').matches); };
  function seen() { try { return !!localStorage.getItem(KEY); } catch (e) { return true; } }
  function remember() { if (!seen()) store({ done: [] }); }
  function own(a) { return (a || []).filter(function (x) { return !x.demo; }).length; }
  function plural(n, a, b, c) { var x = n % 10, y = n % 100; return x === 1 && y !== 11 ? a : x >= 2 && x <= 4 && (y < 12 || y > 14) ? b : c; }
  function evs(n) { return n + ' ' + plural(n, 'событие', 'события', 'событий'); }

  var IC = {
    cal: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/>',
    pic: '<rect x="3.5" y="5" width="17" height="14" rx="3"/><path d="M4 16l4.5-4 3.5 3 3-2.5 5 4.5"/><circle cx="15.5" cy="9.5" r="1.3"/>',
    pen: '<path d="M12 5v14M5 12h14"/>',
    back: '<path d="M15 5l-7 7 7 7"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', go: '<path d="M9 5l7 7-7 7"/>',
    mic: '<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0013 0M12 18v3"/>', rep: '<path d="M17 3l3 3-3 3M20 6H8a4 4 0 00-4 4M7 21l-3-3 3-3M4 18h12a4 4 0 004-4"/>',
    cap: '<path d="M2.5 9.5L12 5l9.5 4.5L12 14zM6.5 11.5V16c3 2.5 8 2.5 11 0v-4.5"/>', tap: '<path d="M9 12V5.5a1.8 1.8 0 013.6 0V11l5 1.2c1 .3 1.6 1.1 1.4 2.2l-.8 4.1a2.5 2.5 0 01-2.5 2H12c-1 0-1.8-.4-2.4-1.2L5.5 14.5c1-1.2 2.3-1 3.5 0"/>',
    find: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>', fire: '<path d="M12 3c1 4 5.5 5.5 5.5 11a5.5 5.5 0 01-11 0c0-2 1-3.5 2-4.5.3 1.5 1 2.3 2 2.5C10 9 10.5 5.5 12 3z"/>',
    bell: '<path d="M6.5 16.5V11a5.5 5.5 0 0111 0v5.5l1.5 1.5H5zM10 20.5h4"/>', pin: '<path d="M12 21c4-4.5 6.5-7.5 6.5-11a6.5 6.5 0 00-13 0c0 3.5 2.5 6.5 6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
    flag: '<path d="M6 21V4M6 5h11l-2.5 4L17 13H6"/>', grid: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="16" height="7" rx="2"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4"/>', sync: '<path d="M4 11a8 8 0 0114-4.5L20 8.5M20 4v4.5h-4.5M20 13a8 8 0 01-14 4.5L4 15.5M4 20v-4.5h4.5"/>',
    safe: '<path d="M12 3.5l7 2.5v5.5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/><path d="M9 12l2.2 2.2L15.2 10"/>',
    ok: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', help: '<circle cx="12" cy="12" r="9"/><path d="M9.7 9.5a2.4 2.4 0 114 1.8c-.9.7-1.7 1.2-1.7 2.2M12 16.7v.1"/>',
    chat: '<path d="M20 12a7.5 7.5 0 01-11 6.6L4 20l1.4-4.5A7.5 7.5 0 1120 12z"/>'
  };
  function ic(k, s) { var e = h('span', { class: 'gd-ic', 'aria-hidden': 'true' }); e.innerHTML = '<svg viewBox="0 0 24 24" width="' + (s || 22) + '" height="' + (s || 22) + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + IC[k] + '</svg>'; return e; }
  function card(k, title, sub, fn) {
    return h('button', { type: 'button', class: 'gd-card', onclick: fn }, ic(k), h('span', { class: 'gd-ct' }, h('b', null, title), sub ? h('span', { class: 'mute' }, sub) : null), ic('go', 18));
  }
  function btn(t, fn, cls) { return h('button', { type: 'button', class: 'btn ' + (cls || ''), onclick: fn }, t); }
  function link(t, fn) { return h('button', { type: 'button', class: 'gd-link', onclick: fn }, t); }
  function steps(list) { return h('ol', { class: 'gd-steps' }, list.map(function (x) { return h('li', null, h('div', null, x)); })); }

  /* ---------- окно ---------- */
  function shut() { clearInterval(wait); if (dlg) { var d = dlg; dlg = null; stack = []; d.close(); d.remove(); } }
  function skip() { shut(); C.toast('Инструкция всегда под рукой: Настройки → «Как пользоваться».'); }
  function back() { if (stack.length > 1) { stack.pop(); paint(); } else if (stack[0] === sHub) shut(); else skip(); }
  function step(fn) { stack.push(fn); paint(); }
  function paint(err) {
    if (!dlg) {
      dlg = h('dialog', { class: 'guide', 'aria-labelledby': 'gdT' });
      dlg.addEventListener('cancel', function (e) { if (e.target !== this) return; e.preventDefault(); back(); });   // отмена выбора файла всплывает сюда же — это не «назад»
      dlg.addEventListener('close', function () { if (dlg === this) shut(); });   // событие приходит с опозданием: к этому времени может быть открыто уже новое окно
      document.body.append(dlg);
    }
    var v = stack[stack.length - 1]();
    dlg.classList.toggle('hub', !!v.hub);
    dlg.replaceChildren(
      h('div', { class: 'gd-top' },
        stack.length > 1 && !v.last ? h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Назад', onclick: back }, ic('back')) : h('span'),
        v.last ? h('span') : h('button', { type: 'button', class: 'gd-skip', onclick: skip }, v.hub ? 'Закрыть' : 'Пропустить')),
      h('div', { class: 'gd-body' },
        h('h2', { id: 'gdT', tabindex: '-1' }, v.title), v.sub ? h('p', { class: 'gd-sub' }, v.sub) : '',
        err ? h('p', { class: 'gd-err', role: 'alert' }, err) : '', h('div', { class: 'gd-main' }, v.body)),
      h('div', { class: 'gd-foot' }, v.foot || ''));
    if (!dlg.open) dlg.showModal();
    dlg.scrollTop = 0; dlg.querySelector('#gdT').focus({ preventScroll: true });
  }
  function open() { shut(); remember(); step(sStart); }

  /* ---------- шаги ---------- */
  function sStart() {
    return { title: 'С чего начнём?', sub: 'Перенесём ваши дела или добавим первое. Это пара минут.', body: [
      card('cal', 'Из другого календаря', 'Google, Apple и другие', function () { step(sWhich); }),
      card('pic', 'Из таблицы или скриншота', 'Поможет нейросеть', function () { step(sAi); }),
      card('pen', 'Начну с нуля', 'Добавим первое дело вместе', function () { step(sFirst); })],
      foot: [btn('Сначала посмотреть, как всё устроено', function () { shut(); tour(PARTS[0]); }), link('Уже есть записи в My Calendar?', function () { step(sMove); })] };
  }
  function sWhich() {
    return { title: 'Какой у вас календарь?', body: [
      card('cal', 'Google Календарь', '', function () { step(function () { return sFile('g'); }); }),
      card('cal', 'Календарь Apple', '', function () { step(function () { return sFile('a'); }); }),
      card('cal', 'Другой', '', function () { step(function () { return sFile('o'); }); })] };
  }
  function b(t) { return h('b', null, t); }
  function sFile(k) {
    var pickHere = phone() ? 'Пришлите скачанный файл себе на телефон, например в Telegram, и выберите его здесь.' : 'Выберите скачанный файл здесь.';
    var how = k === 'g' ? [['На компьютере откройте ', b('calendar.google.com')], ['Шестерёнка → ', b('Настройки'), ' → ', b('Импорт и экспорт'), ' → ', b('Экспортировать')], [pickHere]] :
      k === 'a' ? [['На Mac откройте ', b('Календарь')], ['Вверху экрана: ', b('Файл'), ' → ', b('Экспорт'), ' → ', b('Экспорт…')], [pickHere]] :
      [['Найдите в своём календаре ', b('Экспорт'), ', обычно он в настройках'], ['Сохраните файл, его имя кончается на ', b('.ics')], [pickHere]];
    var inp = h('input', { type: 'file', accept: phone() ? null : '.ics,.zip,text/calendar,application/zip', hidden: true });
    inp.addEventListener('change', function () { if (inp.files[0]) readFile(inp.files[0]); });
    return { title: k === 'g' ? 'Перенос из Google' : k === 'a' ? 'Перенос из Apple' : 'Перенос из календаря', body: [steps(how), inp],
      foot: [btn('Выбрать файл', function () { inp.click(); }, 'primary'), link(k === 'a' ? 'Нет Mac? Перенесите по скриншоту' : 'Не получается? Перенесите по скриншоту', function () { step(sAi); })] };
  }
  function readFile(f) {
    var I = window.CalImport, name = f.name.toLowerCase();
    Promise.resolve().then(function () {
      if (/\.zip$/.test(name) || /zip/.test(f.type)) return f.arrayBuffer().then(function (buf) {
        var read = I._unzip(buf), list = read.names.filter(function (n) { return /\.ics$/i.test(n); });
        if (!list.length) throw new Error('В архиве нет файла календаря (.ics). Проверьте, тот ли файл скачался.');
        return Promise.all(list.map(read));
      });
      return f.text().then(function (t) { return [t]; });
    }).then(function (texts) {
      var all = [];
      texts.forEach(function (t) { if (!/BEGIN:VCALENDAR/.test(t || '')) throw new Error('Это не файл календаря. Нужен файл .ics или архив .zip из Google.'); all = all.concat(I._ics(t)); });
      if (!all.length) throw new Error('Файл прочитался, но событий в нём нет.');
      step(function () { return sFound(all); });
    }).catch(function (e) { paint(e && /[а-яё]/i.test(e.message || '') ? e.message : 'Не получилось прочитать файл. Попробуйте скачать его ещё раз.'); });
  }
  var catId = function (id, re) { var l = C.S.cats, c = l.filter(function (x) { return x.id === id; })[0] || l.filter(function (x) { return re.test(x.name || ''); })[0]; return c ? c.id : C.S.settings.defaultCat || l[0].id; };
  function sFound(all) {
    var now = C.ymd(new Date()), live = function (r) { return r.rep ? !r.rep.until || r.rep.until >= now : r.date >= now; };
    var next = all.filter(live), old = all.length - next.length, chk = h('input', { type: 'checkbox' });
    chk.checked = !next.length;
    var go = btn('', function () { addAll(chk.checked ? all : next); }, 'primary');
    var name = function () { go.textContent = 'Добавить ' + evs(chk.checked ? all.length : next.length); go.disabled = !(chk.checked ? all.length : next.length); };
    chk.addEventListener('change', name); name();
    var show = (next.length ? next : all).slice().sort(function (x, y) { return x.date < y.date ? -1 : 1; });
    show = show.filter(function (r) { return !r.rep; }).concat(show.filter(function (r) { return r.rep; })).slice(0, 4);
    return { title: 'Нашёл ' + evs(all.length), sub: 'Вот несколько из них. Всё верно?', body: [
      h('ul', { class: 'gd-list' }, show.map(function (r) {
        var d = C.parseYmd(r.date);
        return h('li', null, h('b', null, r.title), h('span', { class: 'mute' }, (r.rep ? 'повторяется' : d.getDate() + ' ' + C.MON_GEN[d.getMonth()] + (d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : '')) + (r.allDay ? ', весь день' : ', ' + C.hm(r.start))));
      })),
      old && next.length ? h('label', { class: 'check gd-old' }, chk, 'Добавить и прошедшие (' + old + ')') : ''],
      foot: go };
  }
  function addAll(list) {
    var snap = C.snapshot(), have = {}, n = 0, batch = 'imp' + Date.now().toString(36);
    C.clearDemo(true);
    C.S.events.forEach(function (e) { have[e.title + '|' + e.date + '|' + e.start] = 1; });
    list.forEach(function (r) {
      var k = r.title + '|' + r.date + '|' + r.start;
      if (have[k]) return; have[k] = 1;                 // тот же файл второй раз не задваивает
      var st = P.studyKind(r.title);
      C.S.events.push(C.mark({ id: C.uid(), title: r.title, date: r.date, start: r.start, end: r.end, allDay: r.allDay || undefined, cat: st ? catId('study', /уч[её]б/i) : catId('personal', /личн/i),
        notes: r.note || '', place: r.room || undefined, rep: r.rep ? C.normRep(r.rep) : null, ex: r.ex || [], imp: batch, lesson: st === 2 })); n++;
    });
    C.save(); C.render();
    stack = []; step(function () { return sDone(n ? 'Готово, перенёс ' + evs(n) : 'Эти события уже в календаре', snap); });
  }

  function sAi() {
    var I = window.CalImport, inp = h('input', { type: 'file', accept: '.xlsx,.csv,text/csv', hidden: true });
    inp.addEventListener('change', function () { if (inp.files[0]) outside(function () { I.open({ guide: true, file: inp.files[0] }); }); });
    var copy = btn('Скопировать запрос', function () {
      var t = I._prompt(), ok = function () { copy.textContent = 'Скопировано ✓'; copy.classList.remove('primary'); paste.classList.add('primary'); };
      var hand = function () {                           // буфер закрыт: старый способ через поле
        var ta = h('textarea', { style: 'position:fixed;opacity:0' }, t); dlg.append(ta); ta.select();
        var done = false; try { done = document.execCommand('copy'); } catch (e) { /* не вышло */ } ta.remove();
        if (done) ok(); else C.toast('Телефон не дал скопировать. Запрос есть и в «Импорте расписания» в настройках.');
      };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, hand); else hand();
    }, 'primary');
    var paste = btn('Вставить ответ', function () { outside(function () { I.open({ guide: true, paste: true }); }); });
    return { title: 'Перенесёт нейросеть', sub: 'Подойдёт ChatGPT, Gemini или другая, которая понимает картинки.', body: [
      steps([[h('span', null, 'Скопируйте готовый запрос'), copy], [h('span', null, 'Отправьте его нейросети вместе со скриншотом или таблицей')], [h('span', null, 'Скопируйте её ответ и вставьте сюда'), paste]]), inp],
      foot: link('Уже есть таблица Excel или CSV', function () { inp.click(); }) };
  }
  /* импорт открывает свои окна: прячемся и ждём. Добавилось — показываем «Готово», нет — возвращаемся на тот же шаг */
  function outside(fn) {
    var keep = stack.slice(), n0 = own(C.S.events), was = {}, quiet = 0;
    C.S.events.forEach(function (e) { was[e.id] = 1; });
    shut(); fn();
    wait = setInterval(function () {
      if (document.querySelector('dialog[open]')) { quiet = 0; return; }
      if (++quiet < 3) return;                           // между окнами импорта бывает пауза
      clearInterval(wait);
      var n = own(C.S.events) - n0;
      if (n > 0) {
        C.S.events.forEach(function (e) {                // импорт кладёт всё в календарь по умолчанию: не учёбу переносим в «Личное»
          if (!e.demo && !was[e.id] && !e.lesson && !e.kind && !e.teacher && e.cat === catId('study', /уч[её]б/i) && !P.studyKind(e.title)) { e.cat = catId('personal', /личн/i); C.mark(e); }
        });
        C.clearDemo(true); C.save(); C.render(); step(function () { return sDone('Готово, добавил ' + evs(n)); }); }
      else { stack = keep; paint(failed); failed = ''; }
    }, 250);
  }
  var failed = '';

  function sFirst() {
    var inp = h('input', { type: 'text', autocomplete: 'off', enterkeyhint: 'done', placeholder: 'В субботу в 10 пробежка', 'aria-label': 'Первое дело' }), out = h('div', { class: 'gd-out', 'aria-live': 'polite' });
    var go = btn('Добавить', add, 'primary'), r = null;
    function read() {
      r = inp.value.trim() ? P.parseQuick(inp.value, new Date(), C.S.cats, C.S.settings.defaultCat, { spoken: true }) : null;
      go.disabled = !r;
      if (!r) { out.replaceChildren(h('span', { class: 'mute' }, 'Пишите как говорите: день, время и что сделать.')); return; }
      var d = C.parseYmd(r.date);
      out.replaceChildren(h('b', null, r.title), h('span', { class: 'mute' }, C.DOW_SHORT[d.getDay()] + ', ' + d.getDate() + ' ' + C.MON_GEN[d.getMonth()] + ', ' + C.hm(r.start) + '–' + C.hm(r.end)));
    }
    function add() {
      if (!r) return;
      var snap = C.snapshot(); C.clearDemo(true);
      C.S.events.push(C.mark({ id: C.uid(), title: r.title, date: r.date, start: r.start, end: r.end, cat: r.cat, notes: '', rep: r.rep, ex: [], place: r.place }));
      C.save(); C.setAnchor(C.parseYmd(r.date)); C.render();
      stack = []; step(function () { return sDone('Первое дело в календаре', snap); });
    }
    inp.addEventListener('input', read); inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); add(); } });
    var ex = ['В субботу в 10 пробежка', 'В пятницу в 19 кино', 'Каждый вторник в 18 английский'];
    read();
    return { title: 'Что у вас ближайшее?', body: [inp, h('div', { class: 'gd-chips' }, ex.map(function (t) { return h('button', { type: 'button', class: 'btn', onclick: function () { inp.value = t; read(); } }, t); })), out],
      foot: [go, link('Пока просто пустой календарь', function () { C.clearDemo(true); stack = []; step(function () { return sDone('Календарь пуст и готов'); }); })] };
  }
  function sMove() {
    var app = !!window.CalNative;
    return { title: 'Вернём ваши записи', sub: app ? 'У приложения своё хранилище, поэтому записи с сайта сами сюда не попадают.' : '', body: [
      card('cal', 'Есть ключ синхронизации', 'Введите тот же ключ, записи подтянутся', function () { shut(); C.openSettings('Синхронизация'); }),
      card('pic', 'Есть файл копии', 'Сделать его: старый календарь → Настройки → Резервная копия', function () { shut(); C.openSettings('Резервная копия'); })] };
  }
  function sDone(title, snap) {
    return { last: true, title: title, sub: 'Показать, как всё устроено? Остановиться можно в любой момент.', body: [h('div', { class: 'gd-ok' }, ic('ok', 44))],
      foot: [btn('Показать', function () { shut(); tour(PARTS[0], undo); }, 'primary'), btn('Не сейчас', function () { shut(); undo(); })] };
    function undo() { if (snap) C.offerUndo(snap, title); }          // обычное уведомление с кнопкой «Отменить»
  }

  /* ---------- инструкция: пять частей, подсказки на живых экранах ----------
     Порядок — от нужного сразу к тонкостям: добавить → посмотреть → задачи и привычки → не забыть → под себя.
     Шаг: где (at), что подсветить (el), значок, заголовок, текст. Экран подсказка открывает сама и потом возвращает как было.
     Нет элемента на этом устройстве — карточка встаёт по центру (или шаг пропускается, если only не подходит). */
  var app = document.getElementById('app'), evD = document.getElementById('evDialog'), setD = document.getElementById('setDialog'), itD = document.getElementById('itemDialog');
  var native = !!window.CalNative, sr = !!document.getElementById('micBtn') || !!document.querySelector('.quick .mic, .quick [aria-label*="олос"]');
  function touch() { return phone(); }
  var PARTS = [
    { id: 'add', ic: 'pen', name: 'Добавить дело', sub: 'Текстом, голосом или кнопкой', steps: [
      { at: 'day', el: ['.quick'], ic: 'pen', t: 'Напишите одной строкой', x: '«В субботу в 10 пробежка». День и время календарь поймёт сам.' },
      { at: 'day', el: ['.quick button', '.quick'], ic: 'mic', t: 'Или просто скажите', x: 'Нажмите микрофон и говорите как обычно: «В пятницу в семь кино».', only: function () { return sr; } },
      { at: 'day', el: ['.quick'], ic: 'rep', t: 'Повторы тоже словами', x: '«Каждый вторник в 18 английский» встанет сразу на все вторники.' },
      { at: 'day', el: ['#fab', '#newEvent'], ic: 'pen', t: 'Или нажмите плюс', x: 'Откроется окошко: название, календарь, дата и время. Этого достаточно.' },
      { at: 'event', el: ['#evMore'], ic: 'gear', t: 'Остальное — под «Ещё»', x: 'Повтор, напоминание и место. Там же занятие с аудиторией и преподавателем.' },
      { at: 'day', el: ['#view .tl-row:not(.win):not(.hab)', '#view .ev'], ic: 'tap', t: 'Поправить — одно нажатие', x: 'Нажмите на событие, чтобы изменить его или удалить. Удалили случайно? Появится кнопка «Отменить».' }] },
    { id: 'look', ic: 'cal', name: 'Смотреть планы', sub: 'День, неделя, месяц и поиск', steps: [
      { at: 'day', el: ['.strip2', '[data-view=day]'], ic: 'cal', t: 'Ваш день', x: function () { return touch() ? 'Смахните экран вбок — другой день, полоску с числами — другая неделя. Черта под числом: насколько день занят.' : 'Все дела по порядку, а между ними видно свободное время.'; } },
      { at: 'week', el: ['#bottomNav [data-view=week]', '#seg'], ic: 'cal', t: 'Неделя целиком', x: function () { return touch() ? 'Видно, где тесно, а где свободно. Стрелки у дат листают недели.' : 'Событие можно перетащить на другое время, а за нижний край растянуть.'; } },
      { at: 'month', el: ['#bottomNav [data-view=month]', '#seg'], ic: 'cal', t: 'Месяц', x: 'Удобно искать дату далеко вперёд. Нажмите на день, чтобы увидеть его дела.' },
      { at: 'day', el: ['#today'], ic: 'back', t: 'Быстро назад к сегодня', x: 'Ушли далеко по датам? Эта кнопка вернёт.' },
      { at: 'day', el: ['#searchBtn'], ic: 'find', t: 'Поиск', x: 'Найдёт дело, задачу, аудиторию или преподавателя.' }] },
    { id: 'do', ic: 'ok', name: 'Задачи и привычки', sub: 'Дела без времени и каждый день', steps: [
      { at: 'tasks', el: ['#taskAdd', '#fab'], ic: 'ok', t: 'Задача — дело без времени', x: 'Нажмите плюс и впишите: купить подарок, сдать отчёт. Срок добавляйте, если он есть.' },
      { at: 'task', el: ['#itPlan'], ic: 'cal', t: 'Время найдёт календарь', x: 'Эта кнопка поставит задачу в свободное окно до срока. Готовую задачу откройте нажатием на неё.' },
      { at: 'habits', el: ['#habitAdd', '#fab'], ic: 'rep', t: 'Привычка — каждый день', x: 'Тот же плюс, вверху окошка выберите «Привычка». Укажете время — встанет в расписание дня.' },
      { at: 'habits', el: ['#habits .habit', '#habits'], ic: 'fire', t: 'Отмечайте и держите серию', x: 'Сделали — отметьте. Календарь посчитает, сколько дней подряд.' }] },
    { id: 'remind', ic: 'bell', name: 'Ничего не забыть', sub: 'Напоминания и подсказки', steps: [
      { at: 'set:Напоминания', ic: 'bell', t: 'Напоминания', x: 'Здесь выбирают, за сколько предупреждать о каждом деле.', act: remindAct },
      { at: 'set:Сообщения от календаря', ic: 'chat', t: 'Календарь пишет сам', x: 'Что завтра, сколько до экзамена, не прервалась ли серия. Лишнее отключается галочкой.' },
      { at: 'more', el: ['#evGo'], ic: 'pin', t: 'Пора выходить', x: 'Укажите место и дорогу, и календарь подскажет, когда выйти из дома.' },
      { at: 'deadline', el: ['#evKeyWrap label'], ic: 'flag', t: 'Экзамен или дедлайн', x: 'У календаря «Дедлайны» и у занятий есть «Нужна подготовка». Её можно разложить по дням.' },
      { at: 'menu', el: ['#openReview'], ic: 'ok', t: 'Итоги недели', x: 'Что сделано, что впереди и какие дни загружены. В воскресенье откроются сами.' },
      { at: 'day', el: [], ic: 'grid', t: 'Виджет на главный экран', x: 'Задержите палец на пустом месте главного экрана телефона, выберите «Виджеты» и найдите календарь.', only: function () { return native && widgets(); } }] },
    { id: 'own', ic: 'gear', name: 'Настроить под себя', sub: 'Вид, перенос и защита записей', steps: [
      { at: 'menu', el: ['#openSettings'], ic: 'gear', t: 'Настройки — здесь', x: 'Всё разложено по разделам. Покажу главное, остальное можно не трогать.' },
      { at: 'set:Цвет', ic: 'sun', t: 'Цвета и картинки', x: 'Выберите цвет, ночь или день. Ниже, в «Фоне», картинки и своё фото.' },
      { at: 'set:Расписание занятий', ic: 'cap', t: 'Расписание на семестр', x: 'Загрузите таблицу или файл календаря, и пары встанут на все недели сразу.' },
      { at: 'set:Синхронизация', ic: 'sync', t: 'Телефон и компьютер вместе', x: 'Войдите в «Доступе к серверу», включите синхронизацию, а на другом устройстве введите тот же ключ.' },
      { at: 'set:Резервная копия', ic: 'safe', t: 'Копия на всякий случай', x: 'Сохраните файл, и записи не пропадут, даже если телефон потеряется.' },
      { at: 'set:', el: ['.set-help'], ic: 'help', t: 'Не получается? Напишите', x: '«Поддержка» откроет чат в Telegram. Эта инструкция рядом, в «Как пользоваться».' }] }];
  function widgets() { return !!(window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.CalWidget); }

  function load() { try { var v = JSON.parse(localStorage.getItem(KEY)); return v && v.done ? v : { done: [] }; } catch (e) { return { done: [] }; } }
  function store(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* хранилище недоступно */ } }
  function finished(id) { var v = load(); if (v.done.indexOf(id) < 0) { v.done.push(id); store(v); } }
  function stepsOf(p) { return p.steps.filter(function (s) { return !s.only || s.only(); }); }
  function nextPart() { var d = load().done; return PARTS.filter(function (p) { return d.indexOf(p.id) < 0; })[0]; }

  /* разрешение просим там, где человек понимает зачем */
  function remindAct(say) {
    var NT = window.CalNative, W = window.Notification;
    if (NT ? NT.granted : !W || W.permission !== 'default') return null;
    return ['Разрешить', function (b) {
      b.disabled = true;
      (NT ? NT.enableNotify(true).then(function () { return NT.notifyStatus(); }) : W.requestPermission().then(function (p) {
        if (p === 'granted') { C.S.settings.notify = true; C.save(); }
        return p === 'granted' ? 'Готово, напоминания включены.' : 'Напоминания не разрешены. Включить их можно здесь же позже.';
      })).then(say, function () { say('Не получилось. Попробуйте позже здесь же, в настройках.'); });
    }];
  }

  /* список частей: сюда ведёт кнопка «Как пользоваться» */
  function sHub() {
    var d = load().done, nx = nextPart();
    return { title: 'Как пользоваться', hub: true, sub: !d.length ? 'Пять коротких частей. Каждая меньше минуты.' : nx ? 'Пройдено ' + d.length + ' из ' + PARTS.length + '. Любую часть можно повторить.' : 'Всё пройдено. Любую часть можно повторить.', body: PARTS.map(function (p, i) {
      var c = card(d.indexOf(p.id) >= 0 ? 'ok' : p.ic, (i + 1) + '. ' + p.name, p.sub, function () { shut(); tour(p); });
      if (d.indexOf(p.id) >= 0) { c.classList.add('done'); c.setAttribute('aria-label', p.name + ', пройдено'); }
      return c;
    }), foot: [btn(d.length && nx ? 'Продолжить' : 'Начать', function () { shut(); tour(nx || PARTS[0]); }, 'primary'), link('Перенести дела из другого календаря', function () { step(sStart); })] };
  }
  function hub() { shut(); if (!seen()) store({ done: [] }); step(sHub); }

  function visible(sel) { return (sel || []).map(function (s) { return Array.prototype.filter.call(document.querySelectorAll(s), function (e) { var r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4 && getComputedStyle(e).visibility !== 'hidden'; })[0]; }).filter(Boolean)[0]; }

  var stop = null;                                        // идущая инструкция: вторая поверх первой не нужна
  function tour(part, after) {
    if (stop) stop();
    var home = { tab: app.getAttribute('data-tab'), view: C.S.settings.view }, i = 0; C.demoOn(); var list = stepsOf(part), stage = '', timers = [], alive = true, target = null, ended = false;
    var hole = h('div', { class: 'gt-hole' }), box = h('div', { class: 'gt-box', role: 'group' }), d = h('dialog', { class: 'gtour', 'aria-label': 'Инструкция' }, hole, box);
    var spot = [innerWidth / 2, innerHeight / 2], fresh = true;
    document.body.append(d);
    // Подсказка открывается один раз и остаётся верхним слоем до конца. Если закрывать и открывать её заново, телефон не успевает
    // прорисовать затемнение и мелькает светлый кадр. Поэтому окна календаря на время показа открываются обычными, под ней.
    var wins = [evD, setD, itD];
    wins.forEach(function (x) { x.setAttribute('closedby', 'closerequest'); x.showModal = function () { if (!this.open) this.show(); }; });
    function top() { if (!d.open) { d.showModal(); void hole.offsetWidth; void box.offsetWidth; } }
    function clear() { timers.forEach(clearTimeout); timers = []; }
    function tab(t, v) {
      var b = document.querySelector('#bottomNav [data-tab=' + t + ']' + (v ? '[data-view=' + v + ']' : ''));
      if (b && (app.getAttribute('data-tab') !== t || v && C.S.settings.view !== v)) b.click();
    }
    function leave() {
      if (evD.open) evD.close();
      if (setD.open) setD.close();
      if (itD.open) itD.close();
      app.classList.remove('menu');
    }
    function enter(at) {
      if (at === stage) return;
      var was = evD.open || setD.open || itD.open;
      var ev = at === 'event' || at === 'more' || at === 'deadline', set = at.indexOf('set:') === 0;
      if (!(ev && evD.open && at !== 'deadline' && stage !== 'deadline') && !(set && setD.open)) leave();
      var kept = evD.open || setD.open || itD.open;
      if (set) { C.openSettings(at.slice(4) || undefined); if (at === 'set:') setD.scrollTop = 0; }
      else if (ev) { if (!evD.open) C.openEvent(null, at === 'deadline' ? { title: 'Экзамен', cat: 'deadline' } : { title: 'Пробежка', cat: 'personal' }); document.getElementById('evMore').open = at === 'more'; }
      else if (at === 'task') { tab('tasks'); C.openTask(null, { title: 'Подготовить доклад', dur: 60 }); }
      else if (at === 'menu') { tab('cal', 'day'); if (getComputedStyle(document.getElementById('bottomNav')).display !== 'none') app.classList.add('menu'); }
      else if (at === 'tasks' || at === 'habits') tab('tasks');
      else tab('cal', at);
      stage = at;
      // окно сменило окно — показываем сразу, без проявления: иначе между ними на миг виден пустой экран
      if (!kept) wins.forEach(function (x) { x.classList.toggle('gt-still', !!(x.open && was)); });
      top();
    }
    function end(quiet) {
      if (!alive) return; alive = false; clear(); stop = null;
      window.removeEventListener('resize', put); d.close(); d.remove(); app.classList.remove('gt-today'); leave(); C.demoOff();
      wins.forEach(function (x) { x.classList.remove('gt-still'); x.removeAttribute('closedby'); delete x.showModal; });
      window.removeEventListener('keydown', onKey, true); window.removeEventListener('cancel', onCancel, true);
      tab(home.tab || 'cal', home.tab === 'cal' ? home.view : null);
      if (home.tab === 'cal' && C.S.settings.view !== home.view) { C.S.settings.view = home.view; C.save(); C.render(); }
      if (after) after(); else if (!quiet && !ended) C.toast('Продолжить можно в любой момент: Настройки → «Как пользоваться».');
    }
    stop = function () { end(true); };
    // Esc и жест «Назад» — шаг назад. Ловим раньше всех: браузер отдаёт их окну, открытому последним, а оно лежит под подсказкой
    function prev() { if (ended || i === 0) end(); else { i--; show(); } }
    function onKey(e) { if (e.key !== 'Escape') return; e.preventDefault(); e.stopPropagation(); if (!e.repeat) prev(); }
    function onCancel(e) {
      if (e.target !== d && wins.indexOf(e.target) < 0) return;
      e.stopImmediatePropagation(); if (!e.cancelable) { end(); return; }   // второй раз подряд браузер закрывает, не спрашивая
      e.preventDefault(); prev();
    }
    window.addEventListener('keydown', onKey, true); window.addEventListener('cancel', onCancel, true);
    // подсказку закрыли мимо наших кнопок — примеры всё равно убираем
    d.addEventListener('close', function () { if (alive && !d.open) end(); });
    function find(s) {
      if (s.at.indexOf('set:') === 0 && !s.el) {
        var n = s.at.slice(4);
        return Array.prototype.filter.call(setD.querySelectorAll('.set-sec'), function (x) { var t = x.querySelector('h3'); return t && t.textContent.indexOf(n) === 0; })[0];
      }
      return visible(s.el);
    }
    function draw(s) {
      var txt = h('p', { 'aria-live': 'polite' }, typeof s.x === 'function' ? s.x() : s.x), act = s.act && s.act(function (t) { txt.textContent = t; if (extra) extra.remove(); put(); });
      var extra = act ? btn(act[0], function () { act[1](extra); }, 'gt-extra') : null;
      box.replaceChildren(
        h('div', { class: 'gt-row' }, h('div', { class: 'gt-gem', 'aria-hidden': 'true' }, ic(s.ic, 26)),
          h('div', { class: 'gt-txt' }, h('em', null, s.em || part.name + ' · ' + (i + 1) + ' из ' + list.length), h('b', null, s.t), txt),
          h('button', { type: 'button', class: 'gt-x', 'aria-label': 'Закрыть инструкцию', onclick: function () { end(); } }, '✕')),
        s.foot || h('div', { class: 'gt-act' }, i > 0 ? btn('Назад', function () { i--; show(); }) : null, extra, btn(i < list.length - 1 ? 'Дальше' : 'Готово', function () { i++; if (i < list.length) show(); else last(); }, 'primary')));
    }
    function show() {
      clear();
      var s = list[i], moved = s.at !== stage;
      app.classList.toggle('gt-today', !!s.el && s.el[0] === '#today');   // сегодня и так открыто: кнопку показываем только на время подсказки
      enter(s.at); target = find(s);
      if (target) {
        var inDlg = target.closest('dialog');
        if (inDlg && s.el && s.at !== 'set:') target.scrollIntoView({ block: 'center' });
        else if (!inDlg) { window.scrollTo(0, 0); if (s.at === 'habits' && target.id !== 'fab') target.scrollIntoView({ block: 'center' }); }
      }
      draw(s);
      put(); focus();
      if (fresh) { fresh = false; if (d.animate && !matchMedia('(prefers-reduced-motion:reduce)').matches) d.animate([{ opacity: 0 }, { opacity: 1 }], 220); }
      if (moved) timers.push(setTimeout(function () { target = find(s); put(); }, 380));   // экран мог доехать: поправляем место
      timers.push(setTimeout(put, 800));
    }
    function focus() { var p = box.querySelector('.primary'); if (p) p.focus({ preventScroll: true }); }
    function put() {
      if (!alive) return;
      var W = innerWidth, H = innerHeight, g = 6, m = 14, bw = Math.min(H < 500 ? 320 : 380, W - 2 * m);
      box.style.width = bw + 'px';
      var bh = box.offsetHeight, r = target && target.isConnected ? target.getBoundingClientRect() : null;
      if (!r || r.height < 4 || r.bottom < 0 || r.top > H) {
        hole.style.cssText = 'left:' + spot[0] + 'px;top:' + spot[1] + 'px;width:0;height:0;border-radius:28px'; hole.classList.add('none');   // показывать нечего: круг сжимается на месте
        box.style.left = (W - bw) / 2 + 'px'; box.style.top = Math.max(10, (H - bh) / 2) + 'px'; return;
      }
      hole.classList.remove('none'); spot = [(r.left + r.right) / 2, Math.max(0, Math.min(H, (r.top + r.bottom) / 2))];
      var t = Math.max(r.top - g, 6), b = Math.min(r.bottom + g, H - 6), l = Math.max(r.left - g, 4), rt = Math.min(r.right + g, W - 4);
      // телефон на боку: сверху и снизу карточка не помещается — ставим её сбоку, если там есть место
      if (H - b < bh + 24 && t < bh + 24) {
        var room = Math.max(l, W - rt) - 24;
        if (room < bw && room >= 250) { bw = room; box.style.width = bw + 'px'; bh = box.offsetHeight; }
        var right = W - rt >= bw + 24, side = right || l >= bw + 24;
        if (!side && W > H && W > bw + 260) { if (r.width > W - bw - 40) rt = W - bw - 28; right = W - rt >= bw + 24; side = right; }
        if (side) {
          hole.style.cssText = 'left:' + l + 'px;top:' + t + 'px;width:' + (rt - l) + 'px;height:' + (b - t) + 'px;border-radius:' + Math.min(28, (b - t) / 2) + 'px';
          box.style.left = (right ? rt + 14 : l - 14 - bw) + 'px'; box.style.top = Math.max(10, Math.min(H - bh - 10, (t + b) / 2 - bh / 2)) + 'px';
          return;
        }
      }
      // высокий раздел не оставляет места карточке — подсвечиваем его верхнюю часть
      if (H - b < bh + 24 && t < bh + 24) b = Math.max(t + 60, H - bh - 28);
      hole.style.cssText = 'left:' + l + 'px;top:' + t + 'px;width:' + (rt - l) + 'px;height:' + (b - t) + 'px;border-radius:' + Math.min(28, (b - t) / 2) + 'px';
      box.style.left = Math.max(m, Math.min(W - bw - m, (l + rt) / 2 - bw / 2)) + 'px';
      box.style.top = Math.max(10, Math.min(H - bh - 10, H - b >= bh + 24 ? b + 14 : t - 14 - bh)) + 'px';
    }
    function last() {
      clear(); finished(part.id); ended = true; leave(); stage = ''; target = null;
      var nx = nextPart(), n = load().done.length;
      top();
      draw({ ic: 'ok', em: 'Пройдено ' + n + ' из ' + PARTS.length, t: nx ? 'Готово! Дальше — «' + nx.name + '»' : 'Теперь вы знаете всё главное',
        x: nx ? nx.sub + '. Продолжить можно сейчас или позже из настроек.' : 'Повторить любую часть можно в настройках, «Как пользоваться».',
        foot: h('div', { class: 'gt-act' }, nx ? btn('Потом', function () { end(true); }) : null, btn(nx ? 'Продолжить' : 'К календарю', function () {
          if (!nx) { end(true); return; }
          part = nx; list = stepsOf(part); i = 0; ended = false; show();     // следующая часть идёт в том же слое: затемнение не прерывается
        }, 'primary')) });
      put(); focus();
    }
    window.addEventListener('resize', put);
    show();
  }

  /* ---------- строка вверху настроек ---------- */
  function help(close) {
    return h('div', { class: 'set-help' },
      h('button', { type: 'button', class: 'btn', onclick: function () { close(); hub(); } }, ic('help', 20), 'Как пользоваться'),
      h('a', { class: 'btn', href: BOT, target: '_blank', rel: 'noopener' }, ic('chat', 20), 'Поддержка'));
  }

  window.CalGuide = { open: open, hub: hub, tour: function (id) { tour(PARTS.filter(function (p) { return p.id === id; })[0] || PARTS[0]); }, help: help, back: function (err) { failed = err || ''; }, _parts: PARTS };

  // сам — один раз, после заставки и только если своих записей ещё нет
  var tries = 0, t = setInterval(function () {
    if (seen() || own(C.S.events) || own(C.S.tasks) || own(C.S.habits) || ++tries > 120) { clearInterval(t); return; }
    if (document.getElementById('splash') || document.querySelector('dialog[open]')) return;
    clearInterval(t); open();
  }, 250);
})();
