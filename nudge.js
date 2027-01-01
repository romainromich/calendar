/* Сообщения от календаря: привычка в её время, вечером — что завтра, обратный отсчёт до экзаменов, итоги недели,
   серия под угрозой, зависшая задача, «давно не виделись» и подколы.
   Модуль только составляет список «когда и что написать». Доставляют его те же, кто и напоминания о событиях:
   push.js (сайт закрыт), native.js (приложение на Android) и notify.js (календарь открыт).
   Ключ сообщения k начинается с «n|вид|…»: сервер его хранит и возвращает как есть, поэтому по нему же
   понятно, что открыть по нажатию, и сервер переделывать не нужно.
   Свёрнутое уведомление на телефоне показывает одну строку: заголовок держим до ~36 знаков, первую строку
   текста — до ~44, подробности идут после переноса и видны, когда уведомление раскрыли.
   Тексты зависят только от даты и данных: одинаковый список каждый раз — иначе расписание зря
   отправлялось бы на сервер, а у обновлений есть дневной лимит. */
(function () {
  'use strict';
  var C = window.Cal;
  if (!C) return;
  var h = C.h, MAX = 40;
  function S() { return C.S; }
  function words(n, a) { var m = n % 100, k = n % 10; return a[(m > 10 && m < 20) ? 2 : k === 1 ? 0 : (k > 1 && k < 5) ? 1 : 2]; }
  function count(n, a) { return n + ' ' + words(n, a); }
  var DAYS = ['день', 'дня', 'дней'];
  function clip(s, n) { s = String(s || '').trim(); return s.length > n ? s.slice(0, n - 1).trim() + '…' : s; }
  function dur(min) { var a = Math.floor(min / 60), b = min % 60; return (a ? a + ' ч' : '') + (a && b ? ' ' : '') + (b ? b + ' мин' : ''); }
  function stamp(key, min) { var d = C.parseYmd(key); return new Date(d.getFullYear(), d.getMonth(), d.getDate(), Math.floor(min / 60), min % 60).getTime(); }
  // номер дня: соседние дни дают соседние номера, поэтому одна фраза не выпадет два дня подряд
  function dayNo(key) { var d = C.parseYmd(key); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000); }
  function hash(s) { var x = 0; s = String(s); for (var i = 0; i < s.length; i++) x = (x * 31 + s.charCodeAt(i)) | 0; return Math.abs(x); }
  function pick(list, key, salt) { return list[(dayNo(key) + hash(salt || '')) % list.length]; }

  /* ---------- настройки ---------- */
  // Всё включено сразу: кто не прочитал про обновление, иначе о сообщениях и не узнает. Лишнее выключают в настройках.
  var DEF = { on: true, habit: true, eve: true, eveAt: 21 * 60, exam: true, examAt: 17 * 60, week: true, weekAt: 18 * 60,
    run: true, runAt: 20 * 60 + 30, stale: true, staleAt: 12 * 60, miss: true, missAt: 12 * 60, joke: true };
  function opt() {
    var s = S().settings.nudge, o = {};
    if (!s || typeof s !== 'object') s = {};
    Object.keys(DEF).forEach(function (k) {
      var v = s[k];
      o[k] = typeof DEF[k] === 'boolean' ? (typeof v === 'boolean' ? v : DEF[k]) : (typeof v === 'number' && v >= 540 && v <= 1320 ? Math.round(v) : DEF[k]);
    });
    return o;
  }
  function set(k, v) { var o = opt(); o[k] = v; S().settings.nudge = o; C.save(); }

  /* ---------- 1. привычка в своё время ---------- */
  var HABIT = [
    'Самое время. Я засёк, вы начинаете.',
    'Вы просили напомнить. Напоминаю.',
    'Начать проще, чем придумать отговорку.',
    'Пять минут тоже считаются.',
    'Я на месте. Очередь за вами.',
    'Сделать и забыть до завтра.',
    'Маленькое дело с большими планами.',
    'Можно без настроения, оно догонит.',
    'Сначала это, потом всё остальное.',
    'Хватит и половины. Главное начать.',
    'Отметить потом приятнее, чем пропустить.'
  ];
  var HABIT_RUN = [
    function (n) { return 'Уже ' + count(n, DAYS) + ' подряд. Прибавим ещё один?'; },
    function (n) { return 'Серия: ' + count(n, DAYS) + '. Продолжаем?'; },
    function (n) { return count(n, DAYS) + ' подряд. Вы делаете, я веду счёт.'; },
    function (n) { return 'Ещё раз, и серия дорастёт до ' + (n + 1) + '.'; }
  ];
  var ROUND = { 7: 'Сегодня будет ровно неделя подряд.', 14: 'Сегодня будет две недели подряд.', 30: 'Сегодня будет 30 дней. Это уже привычка.',
    50: 'Сегодня будет 50 дней подряд. Полсотни!', 100: 'Сегодня будет 100 дней. Снимаю шляпу.', 365: 'Сегодня будет год. Целый год подряд.' };
  function runBefore(log, key) { var n = 0, k = C.shiftDate(key, -1); while (log.indexOf(k) >= 0) { n++; k = C.shiftDate(k, -1); } return n; }
  function habitItems(key, today, out) {
    S().habits.forEach(function (hb) {
      if (hb.demo || typeof hb.at !== 'number') return;
      var log = S().log[hb.id] || [];
      if (log.indexOf(key) >= 0) return;                               // уже отмечено — напоминать не о чем
      // серию называем, только если она точно дожила до этого дня: на послезавтра её ещё не знаем
      var run = runBefore(log, key), body;
      if (run >= 2) body = ROUND[run + 1] || pick(HABIT_RUN, key, hb.id)(run);
      else {
        var lost = !run && key === today ? runBefore(log, C.shiftDate(key, -1)) : 0;
        body = lost >= 3 ? 'Серия прервалась на ' + lost + '. Начнём новую?' : pick(HABIT, key, hb.id);
      }
      out.push({ k: 'n|habit|' + clip(hb.id, 60) + '|' + key + '|' + hb.at, at: stamp(key, hb.at), title: clip(hb.title, 60), body: body, date: key, kind: 'habit' });
    });
  }

  /* ---------- 2. вечером: что завтра ---------- */
  var EVE = ['Остальное помню я.', 'Вечер ваш, утро я держу.', 'Можно выдохнуть: всё записано.', 'Больше ничего не забыли? Самое время дописать.', 'План готов, можно закрывать день.', 'На сегодня хватит, остальное завтра.', 'Загляну завтра, а пока отдыхайте.'];
  var EVE_EARLY = ['Будильник сам себя не поставит.', 'Лечь пораньше было бы мудро.', 'Утро будет ранним, я предупредил.', 'Соберите сумку сейчас, утром будет не до неё.', 'Одежду лучше выбрать сейчас, а не в темноте.', 'Ещё одна серия сериала будет стоить дорого.'];
  // первая фраза — в строку уведомления, остальное — под ней
  function lines(a) { return a.length > 1 ? a[0] + '\n' + a.slice(1).join(' ') : a[0] || ''; }
  function dayPlan(key) {
    var prev = C.shiftDate(key, -1), timed = [], whole = [];
    C.eventsOn(key, true).forEach(function (e) {
      if (e._cont || e._m.demo) return;
      if (!e.allDay) timed.push(e);
      else if (!C.occursOn(e._m, prev)) whole.push(e);                 // каникулы на две недели — не новость каждый вечер
    });
    var tasks = S().tasks.filter(function (t) { return !t.done && !t.demo && t.due === key; });
    return { timed: timed, whole: whole, tasks: tasks };
  }
  // сколько названий помещается в строку: «Матанализ, Физика и ещё 2»
  function fit(list, max) {
    var s = '', i = 0, rest = function (n) { return n ? ' и ещё ' + n : ''; };
    for (; i < list.length; i++) {
      var t = (s ? s + ', ' : '') + clip(list[i].title, i ? 20 : 28);
      if (i && (t + rest(list.length - i - 1)).length > max) break;
      s = t;
    }
    return s + rest(list.length - i);
  }
  function names(list, n) {
    var a = list.slice(0, n).map(function (x) { return clip(x.title, 32); });
    return a.join(', ') + (list.length > n ? ' и ещё ' + (list.length - n) : '');
  }
  function eveItem(key, at, out, told) {
    var next = C.shiftDate(key, 1), p = dayPlan(next), f = p.timed[0], title, facts = [];
    if (!f && !p.whole.length && !p.tasks.length) return;              // завтра пусто — молчим
    // завтра только экзамен, и о нём сегодня уже написали — второй раз незачем
    if (told && !p.tasks.length && p.timed.length + p.whole.length === 1 && (f || p.whole[0])._m.id === told) return;
    if (f) {
      title = 'Завтра ' + count(p.timed.length, ['дело', 'дела', 'дел']) + (p.timed.length > 1 ? ', первое в ' : ', в ') + C.hm(f.start);
      facts.push(fit(p.timed, 42));
      if (f.travel) facts.push('Выйти в ' + C.hm(Math.max(0, f.start - f.travel - C.leaveBuf())) + '.');
      if (p.whole.length) facts.push('На день: ' + names(p.whole, 2) + '.');
    } else if (p.whole.length) { title = 'Завтра: ' + fit(p.whole, 28); }
    else title = p.tasks.length > 1 ? 'Завтра срок у ' + p.tasks.length + ' задач' : 'Завтра срок: ' + clip(p.tasks[0].title, 24);
    if (p.tasks.length && (f || p.whole.length || p.tasks.length > 1)) facts.push(f || p.whole.length ? 'Срок у задач: ' + names(p.tasks, 2) + '.' : fit(p.tasks, 42));
    var dry = facts.slice();                                           // без фразы на «вы»: к подколу добавим только факты
    facts.push(pick(f && f.start < 10 * 60 ? EVE_EARLY : EVE, key));
    out.push({ k: 'n|eve|' + key, at: stamp(key, at), title: title, body: lines(facts), date: next, kind: 'eve', facts: dry });
  }

  /* ---------- 3. обратный отсчёт ---------- */
  // к экзамену готовятся заранее, а обычному дедлайну хватит трёх дней; повторяющиеся события не считаем
  var BIG = /экзам|коллок|зач[её]т|защит|контрольн/i;
  var LEFT = { 14: 'через две недели', 7: 'через неделю', 3: 'через 3 дня', 1: 'завтра' };
  function prepOf(m, fromKey) {
    var tag = m.id + '@' + m.date, all = S().events.filter(function (e) { return e.prepFor === tag; }), l = all.filter(function (e) { return e.date >= fromKey; });
    l.sort(function (a, b) { return a.date.localeCompare(b.date) || a.start - b.start; });
    return { any: all.length, n: l.length, min: l.reduce(function (s, e) { return s + e.end - e.start; }, 0), first: l[0] };
  }
  function near(key, from) {
    var n = C.dayDiff(key, from), d = C.parseYmd(key);
    return n === 0 ? 'сегодня' : n === 1 ? 'завтра' : d.getDate() + ' ' + C.MON_GEN[d.getMonth()];
  }
  function examItem(key, at, out) {
    var seen = {}, list = [];
    [1, 3, 7, 14].forEach(function (n) {
      var target = C.shiftDate(key, n);
      C.eventsOn(target, true).forEach(function (e) {
        var m = e._m, big = BIG.test(e.title || '');
        if (e._cont || m.demo || m.rep || m.date !== target || !C.isKey(e) || (n > 3 && !big)) return;
        var id = target + '|' + String(e.title).trim().toLowerCase();  // одно и то же из расписания и из заметки
        if (seen[id]) return; seen[id] = 1;
        list.push({ e: e, m: m, n: n, big: big });
      });
    });
    if (!list.length) return;
    list.sort(function (a, b) { return a.n - b.n || b.big - a.big; });
    var x = list[0], e = x.e, p = prepOf(x.m, key), body = [];
    var title = '⚑ ' + clip(e.title, 32), left = LEFT[x.n].charAt(0).toUpperCase() + LEFT[x.n].slice(1);
    if (x.n === 1) {
      body.push(left + (e.allDay ? '' : ' в ' + C.hm(e.start)) + (e.place ? ', ' + clip(e.place, 24) : '') + '.');
      body.push(x.big ? pick(['Повторить главное, собрать вещи и лечь пораньше.', 'Новое учить поздно, выспаться ещё можно.', 'Всё, что успели, уже с вами. Остальное сделает сон.'], key)
        : 'Если осталась мелочь, сегодня её время.');
    } else if (p.n) {
      body.push(left + '. Впереди ' + dur(p.min) + ' подготовки.');
      body.push('Ближайший блок ' + near(p.first.date, key) + (p.first.allDay ? '' : ' в ' + C.hm(p.first.start)) + '.');
      body.push(pick(['Идёте по плану.', 'План есть, осталось его придерживаться.', 'Спокойно успеваете.'], key));
    } else if (p.any) body.push(left + '. Добавить ещё подготовки?');
    else if (x.big) {
      body.push(left + (x.n === 3 ? ', а подготовки нет. Найти окна?' : pick(['. Подготовки ноль. Начнём?', '. Разложим подготовку?', '. Найти окна для подготовки?'], key)));
    } else body.push(left + '. Поставить на это время?');
    var tail = list.length > 1 ? 'Ещё: ' + list.slice(1, 3).map(function (y) { return clip(y.e.title, 30) + ' ' + LEFT[y.n]; }).join(', ') + '.' : '';
    if (tail) body.push(tail);
    out.push({ k: 'n|exam|' + clip(x.m.id, 60) + '|' + x.m.date + '|' + x.n, at: stamp(key, at), title: title, body: lines(body), date: x.m.date, kind: 'exam', left: left, tail: tail, bare: x.big && x.n > 1 && !p.any });
    return x.n === 1 ? x.m.id : '';
  }

  /* ---------- 4. итоги недели ---------- */
  function lastDay(key) { return (C.parseYmd(key).getDay() - S().settings.weekStart + 7) % 7 === 6; }
  function weekItem(key, at, out) {
    var from = C.shiftDate(key, -6), study = 0, other = 0, i, k;
    for (i = 0; i < 7; i++) {
      k = C.shiftDate(from, i);
      C.eventsOn(k, true).forEach(function (e) {
        if (e._cont || e._m.demo || e.allDay || (k === key && e.end > at)) return;
        if (e.cat === 'study' && !e.prepFor) study++; else other++;
      });
    }
    var tasks = S().tasks.filter(function (t) { return t.done && !t.demo && t.doneAt && t.doneAt >= from && t.doneAt <= key; }).length;
    var best = null;
    S().habits.forEach(function (hb) {
      if (hb.demo) return;
      var log = S().log[hb.id] || [], n = 0;
      for (var j = 0; j < 7; j++) if (log.indexOf(C.shiftDate(from, j)) >= 0) n++;
      if (n >= 3 && (!best || n > best.n)) best = { t: hb.title, n: n };
    });
    if (!study && !other && !tasks && !best) return false;             // неделя пустая — подводить нечего
    var sum = [];
    if (study) sum.push(count(study, ['занятие', 'занятия', 'занятий']));
    else if (other) sum.push(count(other, ['дело', 'дела', 'дел']));
    if (tasks) sum.push(count(tasks, ['задача', 'задачи', 'задач']));
    var body = [];
    body.push((best ? clip(best.t, 18) + ': ' + best.n + ' из 7. ' : '') + pick(['Показать итоги?', 'Подвести черту?', 'Есть чем гордиться.'], key));
    // в этот вечер отдельного «что завтра» не будет, поэтому завтрашнее начало говорим здесь
    var t1 = dayPlan(C.shiftDate(key, 1)).timed, f = t1[0];
    if (f) body.push((t1.length > 1 ? 'Завтра первое в ' : 'Завтра в ') + C.hm(f.start) + ': ' + clip(f.title, 40) + '.');
    out.push({ k: 'n|week|' + key, at: stamp(key, at), title: sum.length ? 'Неделя: ' + sum.join(', ') : 'Неделя закрыта', body: lines(body), date: key, kind: 'week' });
    return true;
  }

  /* ---------- 5. серия под угрозой, зависшая задача, давно не виделись ---------- */
  // в день прощания с человеком не зовём ни к сериям, ни к задачам, ни в календарь
  var LOSS = /похорон|поминк|панихид|кладбищ|хоспис|реанимац/i;
  function mourning(key) { return C.eventsOn(key, true).some(function (e) { return !e._m.demo && LOSS.test((e.title || '') + ' ' + (e.notes || '')); }); }

  var RUN = ['Сегодня ещё не отмечено. Успеете?', 'До полуночи время есть.', 'Осталось отметить сегодняшний день.', 'Вечер длинный, серия тоже.'];
  function runItem(key, at, out) {
    var list = [];
    S().habits.forEach(function (hb) {
      if (hb.demo || (typeof hb.at === 'number' && hb.at > at - 60)) return;   // её собственное сообщение только что было или ещё впереди
      var log = S().log[hb.id] || [], n = log.indexOf(key) >= 0 ? 0 : runBefore(log, key);
      if (n >= 3) list.push({ title: hb.title, n: n, id: hb.id });
    });
    if (!list.length) return;
    list.sort(function (a, b) { return b.n - a.n; });
    var x = list[0], days = count(x.n, DAYS);
    if (out.length >= 2) {                                             // два сообщения уже есть — дописываем строку в вечернее
      var e = out.filter(function (y) { return y.kind === 'eve' || y.kind === 'week'; })[0], add = 'Не отмечено сегодня: ' + clip(x.title, 28) + ', серия ' + days + '.';
      if (e) { e.body += (e.body.indexOf('\n') < 0 ? '\n' : ' ') + add; if (e.facts) e.facts.push(add); }
      return;
    }
    out.push({ k: 'n|run|' + key, at: stamp(key, at), title: list.length > 1 ? '🔥 Серий под угрозой: ' + list.length : '🔥 ' + clip(x.title, 16) + ': ' + days + ' подряд',
      body: list.length > 1 ? fit(list, 44) + '\nСамая длинная: ' + clip(x.title, 28) + ', ' + days + '.' : ROUND[x.n + 1] || pick(RUN, key, x.id), date: key, kind: 'run' });
  }

  // раз в неделю, в субботу, одна задача; через 40 дней после срока оставляем её в покое
  function staleTasks(key) {
    return S().tasks.filter(function (t) { var n = t.due ? C.dayDiff(key, t.due) : 0; return !t.done && !t.demo && n >= 5 && n <= 40 && !LOSS.test(t.title); })
      .sort(function (a, b) { return a.due.localeCompare(b.due) || String(a.id).localeCompare(String(b.id)); });
  }
  function staleItem(key, at, out) {
    var list = out.length < 2 && C.parseYmd(key).getDay() === 6 ? staleTasks(key) : [];
    if (!list.length) return;
    var t = list[Math.floor((dayNo(key) + 3) / 7) % list.length];      // каждую неделю следующая по кругу
    var all = S().tasks.filter(function (y) { return !y.done && !y.demo && y.due && y.due < key; }).length;
    out.push({ k: 'n|stale|' + clip(t.id, 60) + '|' + key, at: stamp(key, at), title: '⏳ ' + clip(t.title, 34),
      body: 'Ждёт ' + count(C.dayDiff(key, t.due), DAYS) + '. Сделать или перенести?' + (all > 1 ? '\nВсего просрочено: ' + all + '.' : ''), date: key, kind: 'stale' });
  }

  // Последний раз, когда календарь действительно открывали: вкладка, забытая в фоне, посещением не считается.
  // Слушатель «на захвате»: push.js на том же событии пересобирает расписание, дата к этому времени уже нужна новая.
  var VKEY = 'calendar.visit', AWAY = [3, 7, 14];
  function visit() { var v = ''; try { v = localStorage.getItem(VKEY) || ''; } catch (e) { /* хранилище недоступно */ } return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : ''; }
  function here() {
    if (document.hidden) return;
    var d = C.ymd(new Date());
    if (visit() !== d) try { localStorage.setItem(VKEY, d); } catch (e) { /* нет места */ }
  }
  here();
  document.addEventListener('visibilitychange', here, true);
  ['pointerdown', 'keydown'].forEach(function (n) { document.addEventListener(n, here, { capture: true, passive: true }); });
  // Через 3, 7 и 14 дней без захода, потом тишина. На сайте расписание к третьему дню заканчивается, в приложении — к восьмому:
  // об этом и говорим, иначе человек ждёт напоминаний, которых не будет.
  function missItem(key, at) {
    var n = visit() ? C.dayDiff(key, visit()) : 0, app = !!window.CalNative;
    var own = function (a) { return a.some(function (x) { return !x.demo; }); };
    if (AWAY.indexOf(n) < 0 || mourning(key) || !(own(S().events) || own(S().tasks) || own(S().habits))) return null;
    var t = { 3: ['Три дня не виделись 👋', app ? 'Напоминаю, как обычно. Заглянете?' : 'Напоминания кончились. Зайдите за новыми'],
      7: ['Неделя без вас 🍂', app ? 'Напоминания заканчиваются. Заглянете?' : 'Напомнить не могу, пока вы не зайдёте'],
      14: ['Две недели тишины 🤫', 'Больше не зову. Записи на месте'] }[n];
    var ahead7 = 0;
    for (var i = 0; i < 7; i++) ahead7 += C.eventsOn(C.shiftDate(key, i), true).filter(function (e) { return !e._cont && !e._m.demo; }).length;
    return { k: 'n|miss|' + visit() + '|' + n, at: stamp(key, at), title: t[0], body: t[1] + (ahead7 ? '\nНа ближайшие 7 дней записано: ' + count(ahead7, ['дело', 'дела', 'дел']) + '.' : ''), date: key, kind: 'miss' };
  }

  /* ---------- 6. дружеские подколы ---------- */
  // На «ты», 2–3 раза в неделю. Включены сразу, выключаются в настройках. Подкол про завтра и про экзамен
  // приходит вместо обычного текста того же сообщения (факты остаются), остальные — отдельно, если в этот день
  // ещё нет двух сообщений. Одна фраза возвращается не раньше чем через месяц.
  var JKEY = 'calendar.jokes', REST = 30;
  var JDAYS = [[0, 2, 4], [1, 3, 5], [0, 3, 5], [1, 4, 6], [2, 4, 6], [0, 2, 5]];       // дни недели от понедельника
  // рядом с такими событиями не шутим вовсе, а такие дела и привычки не поддеваем
  var GRAVE = /похорон|поминк|панихид|кладбищ|хоспис|больниц|госпитал|операци|врач|онколог|химиотерап|скорая|реанимац|диагноз|психолог|психиатр|психотерап|лекарств|таблет|укол|диет|похуд|взвес|развод|алимент|(^|[^а-яё])(анализы|узи|мрт|кт|суд|вес)([^а-яё]|$)/i;
  function fine(x) { return !GRAVE.test((x.title || '') + ' ' + (x.notes || '')); }
  function q(s, n) { return '«' + clip(s, n || 40) + '»'; }
  // [ключ, тема, место, фраза]. Место: own — отдельно, eve — вместо вечернего, exam — вместо отсчёта, free — вечер перед пустым днём
  var JOKES = [
    ['late1', 'late', 'own', function (c) { return c.late && [q(c.late.title, 30), 'Висит ' + count(c.lateDays, DAYS) + '. Пора брать аренду 🏠', 'tasks']; }],
    ['late2', 'late', 'own', function (c) { return c.late && ['Давай честно 🫣', q(c.late.title, 18) + ': делаем или удаляем?', 'tasks']; }],
    ['late3', 'late', 'own', function (c) { return c.late && ['Опять я. Опять про это 🙈', q(c.late.title, 20) + '. Мне тоже неловко', 'tasks']; }],
    ['late4', 'late', 'own', function (c) { return c.late && c.lateDays >= 4 && [q(c.late.title, 30), 'Ждёт ' + count(c.lateDays, DAYS) + '. Доставка и та быстрее 🛵', 'tasks']; }],
    ['late5', 'late', 'own', function (c) { return c.late && [q(c.late.title, 30), 'Срок ушёл. Задача сидит 🗿', 'tasks']; }],
    ['late6', 'late', 'own', function (c) { return c.late && ['Срок прошёл, а мы остались 🫶', q(c.late.title, 18) + ': новая дата?', 'tasks']; }],
    ['late7', 'late', 'own', function (c) { return c.late && c.lateDays >= 7 && c.lateDays < 14 && [q(c.late.title, 30), 'Вторая неделя пошла. Торт заказать? 🎂', 'tasks']; }],
    ['late8', 'late', 'own', function (c) { return c.late && ['Напоминаю шёпотом 🐭', q(c.late.title, 24), 'tasks']; }],
    ['many1', 'many', 'own', function (c) { return c.open >= 10 && ['В списке ' + count(c.open, TASKS) + ' 📜', 'Это план или мемуары?', 'tasks']; }],
    ['many2', 'many', 'own', function (c) { return c.open >= 10 && [count(c.open, TASKS) + ' в списке 🤫', 'Вычеркни одну, я никому не скажу', 'tasks']; }],
    ['many3', 'many', 'own', function (c) { return c.open >= 10 && [count(c.open, TASKS) + ' в списке 🗻', 'Начни с самой маленькой, горе не скажу', 'tasks']; }],
    ['many4', 'many', 'own', function (c) { return c.open >= 10 && ['Твой список задач вырос 🌱', 'Поливаем или пропалываем?', 'tasks']; }],
    ['many5', 'many', 'own', function (c) { return c.open >= 15 && [count(c.open, TASKS) + ' 🧺', 'Половину можно удалить. Я не осуждаю', 'tasks']; }],
    ['busy1', 'many', 'own', function (c) { return c.busy >= 7 && [count(c.busy, THINGS) + ' на сегодня 🫡', 'Смело. Я бы поставил на три', 'day']; }],
    ['busy2', 'many', 'own', function (c) { return c.busy >= 7 && ['Сегодня ' + count(c.busy, THINGS) + ' 🏃', 'Перерыв тоже дело. Впиши и его', 'day']; }],
    ['busy3', 'many', 'own', function (c) { return c.busy >= 5 && ['Плотный денёк, я видел 🎢', 'Вода, еда, дышать. Потом дела', 'day']; }],
    ['idle1', 'habit', 'own', function (c) { return c.idle && [clip(c.idle.title, 32), 'Пять минут. Сериал выбирать и то дольше 🍿', 'habits']; }],
    ['idle2', 'habit', 'own', function (c) { return c.idle && [clip(c.idle.title, 32), 'Привычка не обиделась. Просто запомнила 🐘', 'habits']; }],
    ['idle3', 'habit', 'own', function (c) { return c.idle && [clip(c.idle.title, 32), 'Не виделись ' + count(c.idleDays, DAYS) + '. Привычка скучает 🥲', 'habits']; }],
    ['idle4', 'habit', 'own', function (c) { return c.idle && [clip(c.idle.title, 32), 'Держу ей место в расписании 🪑', 'habits']; }],
    ['idle5', 'habit', 'own', function (c) { return c.idle && [clip(c.idle.title, 32), 'Сделаем вид, что перерыва не было 🤝', 'habits']; }],
    ['idle6', 'habit', 'own', function (c) { return c.idle && c.idleDays >= 7 && [clip(c.idle.title, 32), 'Привычка думает, что вы расстались 💔', 'habits']; }],
    ['night', 'habit', 'own', function (c) { return c.night && [clip(c.night.title, 24) + ' в ' + C.hm(c.night.at), 'Мы оба знаем, чем это кончится 😏', 'habits']; }],
    ['night2', 'habit', 'own', function (c) { return c.night && [clip(c.night.title, 24) + ' в ' + C.hm(c.night.at), 'Подушка в этом споре пока ведёт 🛏️', 'habits']; }],
    ['good1', 'good', 'own', function (c) { return c.run >= 7 && [count(c.run, DAYS) + ' подряд 🤨', clip(c.star.title, 20) + ': тебя подменили?', 'habits']; }],
    ['good2', 'good', 'own', function (c) { return c.run >= 7 && [clip(c.star.title, 16) + ': ' + count(c.run, DAYS) + ' подряд', 'Подозрительно хорошо. Продолжай 🕵️', 'habits']; }],
    ['good3', 'good', 'own', function (c) { return c.run >= 5 && ['Серия: ' + count(c.run, DAYS) + ' 🔥', clip(c.star.title, 18) + ': только бы не спугнуть', 'habits']; }],
    ['good4', 'good', 'own', function (c) { return c.run >= 14 && [clip(c.star.title, 16) + ': ' + count(c.run, DAYS) + ' подряд', 'Ладно, признаю. Впечатляет 🫡', 'habits']; }],
    ['good5', 'good', 'own', function (c) { return c.run >= 10 && [count(c.run, DAYS) + ' подряд 🏅', clip(c.star.title, 18) + ': горжусь, но молча', 'habits']; }],
    ['clean', 'good', 'own', function (c) { return !c.open && c.justDone && ['Все задачи закрыты 😳', 'А мне теперь чем заниматься?', 'tasks']; }],
    ['clean2', 'good', 'own', function (c) { return !c.open && c.justDone && ['Задач ноль 🧘', 'Сделай скриншот, никто не поверит', 'tasks']; }],
    ['clean3', 'good', 'own', function (c) { return !c.open && c.justDone && ['Список задач пуст ✨', 'Подожди, я протру глаза', 'tasks']; }],
    ['exam1', 'exam', 'exam', function () { return ['', 'План «авось» отклонён 🙅']; }],
    ['exam2', 'exam', 'exam', function () { return ['', 'Там уже готовы. А ты? 👀']; }],
    ['exam3', 'exam', 'exam', function () { return ['', 'Конспект ждёт 🥺']; }],
    ['exam4', 'exam', 'exam', function () { return ['', 'Само не выучится 📚']; }],
    ['exam5', 'exam', 'exam', function () { return ['', 'Шпаргалка не план 🤓']; }],
    ['exam6', 'exam', 'exam', function () { return ['', 'Сериал подождёт 🍿']; }],
    ['exam7', 'exam', 'exam', function () { return ['', 'Начнём с одной темы? 🧩']; }],
    ['early1', 'eve', 'eve', function (c) { return c.first && c.first.start < 9 * 60 && ['Завтра в ' + C.hm(c.first.start) + '. Соболезную 😴', '']; }],
    ['early2', 'eve', 'eve', function (c) { return c.first && c.first.start < 9.5 * 60 && c.first.cat === 'study' && !c.first.prepFor && ['Первая пара в ' + C.hm(c.first.start) + ' ⏰', '«Ещё 5 минут» в расписание не влезли']; }],
    ['early3', 'eve', 'eve', function (c) { return c.first && c.first.start < 9 * 60 && ['Завтра подъём, первое в ' + C.hm(c.first.start) + ' 🐓', 'Кнопка «отложить» уже волнуется']; }],
    ['early4', 'eve', 'eve', function (c) { return c.first && c.first.start < 8 * 60 && ['Завтра в ' + C.hm(c.first.start) + '. Кто так решил? 🫥', '']; }],
    ['early5', 'eve', 'eve', function (c) { return c.first && c.first.start < 10 * 60 && c.next.length >= 2 && c.next.every(function (e) { return e.cat === 'study' && !e.prepFor; }) && ['Завтра пары, первая в ' + C.hm(c.first.start) + ' 🎒', 'Ручку положи. Ту, которая пишет']; }],
    ['full1', 'eve', 'eve', function (c) { return c.next.length >= 5 && !c.gap && ['Завтра ' + count(c.next.length, THINGS) + ', окон нет 🫠', 'Обед считаем мифом?']; }],
    ['full2', 'eve', 'eve', function (c) { return c.next.length >= 5 && ['Завтра ' + count(c.next.length, THINGS) + ', первое в ' + C.hm(c.first.start) + ' ☕', 'Кофе я не вписал, но ты подумай']; }],
    ['full3', 'eve', 'eve', function (c) { return c.next.length >= 5 && ['Завтра ' + count(c.next.length, THINGS) + ', первое в ' + C.hm(c.first.start) + ' 🧗', 'Сон я тоже вписал бы, но некуда']; }],
    ['full4', 'eve', 'eve', function (c) { return c.next.length >= 4 && c.gap && ['Завтра ' + count(c.next.length, THINGS) + ', первое в ' + C.hm(c.first.start) + ' 🧀', 'Дырки в плане есть. Не заделывай все']; }],
    ['one1', 'eve', 'eve', function (c) { return c.next.length === 1 && c.first.start >= 12 * 60 && ['Завтра одно дело, в ' + C.hm(c.first.start) + ' 😎', 'Справишься, я в тебя верю']; }],
    ['free1', 'eve', 'free', function () { return ['Завтра пусто 🛋️', 'Отдыхай, я никому не скажу', 'next']; }],
    ['free2', 'eve', 'free', function () { return ['На завтра ничего 🦥', 'Это не ошибка, проверено дважды', 'next']; }],
    ['free3', 'eve', 'free', function () { return ['Завтра ничего нет 🎈', 'Можно не делать это весь день', 'next']; }],
    ['free4', 'eve', 'free', function () { return ['Завтра свободный день 🫧', 'Спать до обеда разрешаю', 'next']; }],
    ['fri', 'any', 'own', function (c) { return c.friday && ['Пятница 🎉', 'План на вечер: ничего. Отличный план', 'day']; }],
    ['fri2', 'any', 'own', function (c) { return c.friday && ['Пятница, выдыхай 🥳', 'Понедельник я пока спрячу', 'day']; }],
    ['mon', 'any', 'own', function (c) { return c.monday && ['Понедельник 🫠', 'Я тоже не в восторге. Держимся', 'day']; }],
    ['rest', 'any', 'own', function (c) { return c.weekend && ['Выходной 🦦', 'Лежать тоже можно по плану', 'day']; }],
    ['quiet', 'any', 'own', function (c) { return c.silent && ['Весь день молчу 🤐', 'Цени', 'day']; }],
    ['any1', 'any', 'own', function () { return ['Ничего не случилось 👋', 'Проверяю, дружим ли мы ещё', 'day']; }],
    ['any2', 'any', 'own', function () { return ['Помню твоё расписание наизусть 🧠', 'Кто-то же должен', 'day']; }],
    ['any3', 'any', 'own', function () { return ['Минутка заботы 💧', 'Попей воды. Верю на слово', 'day']; }],
    ['any5', 'any', 'own', function () { return ['Разомнёмся? 🦒', 'Шея просила передать привет', 'day']; }],
    ['any6', 'any', 'own', function () { return ['Проверка связи 📡', 'Если читаешь это, ты молодец', 'day']; }],
    ['any7', 'any', 'own', function () { return ['Экран подождёт 🪟', 'Посмотри в окно, там графика лучше', 'day']; }],
    ['any8', 'any', 'own', function () { return ['Факт обо мне 📅', 'Я ни разу не проспал. Ни разу', 'day']; }],
    ['any9', 'any', 'own', function () { return ['Тут подозрительно тихо 🕵️', 'Всё записано? Вообще всё?', 'day']; }],
    ['any4', 'any', 'own', function () { return ['Опять откладываешь? 🐌', 'Давай хотя бы с датой', 'tasks']; }]
  ];
  var TASKS = ['задача', 'задачи', 'задач'], THINGS = ['дело', 'дела', 'дел'];
  var mem = null;                                                      // { дата: { p: фраза, at: когда } } — что уже шутили и что обещано
  function plan() {
    if (mem) return mem;
    try { mem = JSON.parse(localStorage.getItem(JKEY)); } catch (e) { mem = null; }
    if (!mem || typeof mem !== 'object' || Array.isArray(mem)) mem = {};
    Object.keys(mem).forEach(function (d) { if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !mem[d] || typeof mem[d].at !== 'number') delete mem[d]; });
    return mem;
  }
  function jokeDay(key) { var n = dayNo(key) + 3, w = Math.floor(n / 7); return JDAYS[w % JDAYS.length].indexOf(n % 7) >= 0; }
  function noJoke(key) {                                               // экзамен сегодня или завтра, тяжёлое событие рядом, серия только что прервалась
    var days = [key, C.shiftDate(key, 1)];
    if (days.some(function (d) {
      return C.eventsOn(d, true).some(function (e) { return !e._m.demo && (!fine(e) || (BIG.test(e.title || '') && C.isKey(e))); }) ||
        S().tasks.some(function (t) { return !t.done && !t.demo && t.due === d && !fine(t); });
    })) return true;
    var y = C.shiftDate(key, -1);
    return S().habits.some(function (hb) { var log = S().log[hb.id] || []; return !hb.demo && log.indexOf(y) < 0 && log.indexOf(key) < 0 && runBefore(log, y) >= 3; });
  }
  function context(key, others) {
    var c = { run: 0, idleDays: 0, lateDays: 0 }, next = dayPlan(C.shiftDate(key, 1)), day = dayPlan(key), own = S().tasks.filter(function (t) { return !t.demo; }), i;
    var open = own.filter(function (t) { return !t.done; });
    c.open = open.length;
    c.justDone = own.some(function (t) { return t.done && t.doneAt && C.dayDiff(key, t.doneAt) <= 2; });
    c.late = open.filter(function (t) { return t.due && C.dayDiff(key, t.due) >= 2 && fine(t); }).sort(function (a, b) { return a.due.localeCompare(b.due); })[0];
    if (c.late) c.lateDays = C.dayDiff(key, c.late.due);
    c.busy = day.timed.length + day.tasks.length;
    S().habits.forEach(function (hb) {
      if (hb.demo || !fine(hb)) return;
      var log = S().log[hb.id] || [], run = runBefore(log, key), last = log.filter(function (d) { return d < key; }).sort().pop();
      if (run > c.run) { c.run = run; c.star = hb; }
      if (log.indexOf(key) >= 0) return;
      var idle = last ? C.dayDiff(key, last) : 0;
      if (idle >= 4 && idle <= 30 && idle > c.idleDays) { c.idle = hb; c.idleDays = idle; }
      if (hb.at >= 22.5 * 60 && run < 2) c.night = hb;
    });
    c.next = next.timed; c.first = next.timed[0]; c.gap = false;
    var end = c.first ? c.first.end : 0;
    for (i = 1; i < c.next.length; i++) { if (c.next[i].start - end >= 30) c.gap = true; end = Math.max(end, c.next[i].end); }
    c.free = !next.timed.length && !next.whole.length && !next.tasks.length && day.timed.length > 0;
    c.friday = C.parseYmd(key).getDay() === 5 && !day.timed.some(function (e) { return e.end > 18 * 60; });
    c.monday = C.parseYmd(key).getDay() === 1;
    c.weekend = C.parseYmd(key).getDay() % 6 === 0 && !day.timed.length;
    c.silent = !others.length && !day.timed.length;
    c.timed = day.timed;
    return c;
  }
  // время отдельного подкола: 12:00–19:45, не во время событий и не ближе часа к другим сообщениям
  function jokeAt(key, c, others) {
    var free = [];
    for (var m = 12 * 60; m < 20 * 60; m += 15) {
      var t = stamp(key, m);
      if (c.timed.some(function (e) { return m >= e.start - 10 && m < e.end; }) || others.some(function (x) { return Math.abs(x.at - t) < 3600000; })) continue;
      free.push(m);
    }
    return free.length ? free[hash('t' + key) % free.length] : null;
  }
  function addJoke(key, o, day, habits, closed, used, nowTs) {
    var was = plan()[key], fixed = was && was.at <= nowTs;             // сегодняшний уже пришёл — второго не будет
    if (!fixed && (!jokeDay(key) || noJoke(key))) return;
    var c = context(key, day.concat(habits)), eve = day.filter(function (x) { return x.kind === 'eve'; })[0], exam = day.filter(function (x) { return x.kind === 'exam'; })[0];
    var at = jokeAt(key, c, day.concat(habits)), n = dayNo(key), list = [], lastCat = '', lastDay0 = -1e9;
    var busy = {}, wd = C.parseYmd(key).getDay(), nagged = (wd === 5 || wd === 6 || wd === 0) && staleTasks(C.shiftDate(key, wd === 5 ? 1 : wd === 0 ? -1 : 0)).length > 0;
    Object.keys(used).forEach(function (d) {
      if (d === key) return;
      var k = dayNo(d);
      if (Math.abs(k - n) < REST) busy[used[d].p] = 1;
      if (k < n && k > lastDay0) { lastDay0 = k; lastCat = (JOKES.filter(function (j) { return j[0] === used[d].p; })[0] || [])[1] || ''; }
    });
    JOKES.forEach(function (j) {
      var slot = j[2];
      if (j[1] === 'late' && o.stale && nagged) return;                // о зависшей задаче в эти выходные и так напишем
      if (busy[j[0]] && !(fixed && was.p === j[0])) return;
      if (slot === 'eve' && !eve) return;
      if (slot === 'exam' && !(exam && exam.bare)) return;
      if (slot === 'free' && !(c.free && o.eve && !closed && day.length < 2)) return;
      if (slot === 'own' && (day.length >= 2 || (at === null && !fixed))) return;
      var r = j[3](c);
      if (r) list.push({ id: j[0], cat: j[1], slot: slot, r: r });
    });
    var x = was && list.filter(function (y) { return y.id === was.p; })[0];   // уже выбранную фразу не меняем
    if (!x) {
      if (fixed) return;
      var main = list.filter(function (y) { return y.cat !== 'any'; }), other = main.filter(function (y) { return y.cat !== lastCat; });
      list = other.length ? other : main.length ? main : list;
      if (!list.length) return;
      x = list[hash(key) % list.length];
    }
    var item;
    if (x.slot === 'eve') { item = eve; item.title = x.r[0]; item.body = lines((x.r[1] ? [x.r[1]] : []).concat(item.facts)); }
    else if (x.slot === 'exam') { item = exam; item.body = lines([item.left + '. ' + x.r[1], 'Найти окна для подготовки?'].concat(item.tail || [])); }
    else {
      var go = x.r[2] === 'day' ? key : x.r[2] === 'next' ? C.shiftDate(key, 1) : x.r[2];
      item = { k: 'n|joke|' + key + '|' + go, at: fixed ? was.at : stamp(key, x.slot === 'free' ? o.eveAt : at), title: x.r[0], body: x.r[1], date: key, kind: 'joke' };
      day.push(item);
    }
    item.joke = x.id;
    used[key] = { p: x.id, at: item.at };
  }
  // запоминаем обещанное: фразы не прыгают при каждом пересчёте и не повторяются месяц
  function remember(list, days, nowTs) {
    if (!opt().joke) return;
    var p = plan(), before = JSON.stringify(p), today = C.ymd(new Date(nowTs)), lim = dayNo(today), made = {};
    list.forEach(function (x) { if (x.joke) made[C.ymd(new Date(x.at))] = { p: x.joke, at: x.at }; });
    for (var i = 0; i <= days; i++) {
      var d = C.shiftDate(today, i);
      if (p[d] && p[d].at <= nowTs) continue;
      if (made[d] && made[d].at > nowTs - 10 * 60000) p[d] = made[d]; else delete p[d];
    }
    Object.keys(p).forEach(function (d) { if (Math.abs(dayNo(d) - lim) > REST + 10) delete p[d]; });
    var s = JSON.stringify(p);
    if (s !== before) try { localStorage.setItem(JKEY, s); } catch (e) { /* нет места */ }
  }

  /* ---------- список на days дней вперёд, начиная с сегодня ---------- */
  // Не больше двух таких сообщений в день (привычки не в счёт): отсчёт до экзамена и одно вечернее.
  // В последний день недели вечернее — это итоги, «что завтра» уже внутри них.
  // plain — без подколов: для примеров в настройках, чтобы не раскрывать шутку заранее
  function items(days, now, plain) {
    var o = opt(), out = [], used = Object.assign({}, plan()), nowTs = now || Date.now();
    if (!o.on) return out;
    var today = C.ymd(now ? new Date(now) : new Date());
    for (var i = 0; i <= days; i++) {
      var key = C.shiftDate(today, i), habits = [], day = [];
      if (o.habit) habitItems(key, today, habits);
      var told = o.exam ? examItem(key, o.examAt, day) : '';
      var closed = o.week && lastDay(key) && weekItem(key, o.weekAt, day);
      if (o.eve && !closed) eveItem(key, o.eveAt, day, told);
      var sad = mourning(key), miss = o.miss && day.length < 2 && missItem(key, o.missAt);
      if (o.run && !sad) runItem(key, o.runAt, day);
      if (miss && day.length < 2) day.push(miss);
      if (o.stale && !sad) staleItem(key, o.staleAt, day);
      if (o.joke && !plain) addJoke(key, o, day, habits, closed, used, nowTs);
      out = out.concat(habits, day);
    }
    out.forEach(function (x) { x.title = clip(x.title, 110); x.body = clip(x.body, 190); delete x.facts; delete x.tail; delete x.bare; delete x.left; });
    return out.sort(function (a, b) { return a.at - b.at; });
  }
  // только будущие (или опоздавшие не больше чем на grace) — для сервера и для телефона
  function ahead(days, grace) {
    var now = Date.now(), t = now - (grace || 0), l = items(days, now);
    remember(l, days, now);
    l = l.filter(function (x) { return x.at > t; });
    // «давно не виделись» ставим сразу на две недели вперёд: потом пересобрать расписание будет некому
    var o = opt(), v = visit(), today = C.ymd(new Date(now)), miss = l.filter(function (x) { return x.kind === 'miss'; });
    if (o.on && o.miss && v) AWAY.forEach(function (n) {
      var key = C.shiftDate(v, n), x = C.dayDiff(key, today) > days ? missItem(key, o.missAt) : null;
      if (x) miss.push(x);
    });
    return l.filter(function (x) { return x.kind !== 'miss'; }).slice(0, MAX - miss.length).concat(miss).sort(function (a, b) { return a.at - b.at; });
  }
  // сегодняшние — для открытого календаря (notify.js)
  function forToday(now) { var l = items(0, now); remember(l, 0, now); return l; }

  /* ---------- нажатие на сообщение ---------- */
  var RE = /(?:^|\|)n\|(habit|eve|exam|week|run|stale|miss|joke)\|([^#]*)/;               // «snz|n|…» — отложенное
  function parse(k) { var m = RE.exec(String(k || '')); return m ? { kind: m[1], p: m[2].split('|') } : null; }
  // задачи и привычки живут в одной вкладке «Дела»
  function tab(name) {
    var b = document.querySelector('#bottomNav [data-tab="tasks"], #tabSwitch [data-tab="tasks"]'); if (b) b.click();
    var s = name === 'habits' && document.getElementById('secHabits'); if (s) s.scrollIntoView({ block: 'center' });
  }
  // в списке задач срок поменять нельзя, поэтому по нажатию сразу предлагаем, что с ней сделать
  function staleAsk(id) {
    var t = S().tasks.filter(function (y) { return clip(y.id, 60) === id && !y.done; })[0];
    var today = C.ymd(new Date());
    if (!t || !t.due || t.due >= today) return;                        // задачу уже перенесли или удалили
    C.choose('Что делаем с задачей?', '«' + t.title + '» ждёт ' + count(C.dayDiff(today, t.due), DAYS) + '.',
      [['done', 'Уже сделано', 'primary'], ['1', 'Перенести на завтра'], ['7', 'Перенести на неделю'], ['del', 'Удалить', 'danger']]).then(function (v) {
      if (!v || S().tasks.indexOf(t) < 0) return;
      var snap = C.snapshot();
      if (v === 'done') { t.done = true; t.doneAt = today; }
      else if (v === 'del') S().tasks = S().tasks.filter(function (y) { return y !== t; });
      else t.due = C.shiftDate(today, +v);
      C.save(); C.render();
      C.offerUndo(snap, v === 'done' ? 'Готово: «' + t.title + '»' : v === 'del' ? 'Задача удалена' : 'Новый срок: ' + near(t.due, today));
    });
  }
  function open(k) {
    var x = parse(k), DATE = /^\d{4}-\d{2}-\d{2}$/;
    if (!x) return false;
    if (document.querySelector('dialog[open]')) return true;           // человек чем-то занят в окне — не перебиваем
    if (x.kind === 'habit' || x.kind === 'run') { tab('habits'); return true; }
    if (x.kind === 'joke' && /^(tasks|habits)$/.test(x.p[1] || '')) { tab(x.p[1]); return true; }
    if (x.kind === 'week') { if (window.CalReview) window.CalReview.open(); return true; }
    if (x.kind === 'stale') { tab('tasks'); staleAsk(x.p[0]); return true; }
    if (x.kind === 'miss') { C.setAnchor(new Date()); return true; }
    var date = x.kind === 'eve' ? (DATE.test(x.p[0]) ? C.shiftDate(x.p[0], 1) : '') : x.p[1];
    if (!DATE.test(date || '')) return true;
    C.setAnchor(C.parseYmd(date));
    if (x.kind !== 'exam') return true;
    var occ = C.eventsOn(date, true).filter(function (e) { return clip(e._m.id, 60) === x.p[0] && !e._cont; })[0];
    if (!occ) return true;
    // подготовки ещё нет и время есть — сразу подбор окон, иначе само событие
    if (+x.p[2] > 1 && window.CalPrep && !prepOf(occ._m, C.ymd(new Date())).n && date > C.ymd(new Date())) window.CalPrep.open(occ);
    else C.openEvent(occ);
    return true;
  }
  if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', function (e) { if (e.data && e.data.type === 'nudge') open(e.data.k); });
  // календарь был закрыт: сервис-воркер передаёт сообщение в адресе, приложение — в CalNative.openK
  function fromStart() {
    var k = '', m = /[#&]nudge=([^&]+)/.exec(location.hash);
    if (m) {
      try { k = decodeURIComponent(m[1]); } catch (e) { k = ''; }
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* старый браузер */ }
    } else if (window.CalNative && window.CalNative.openK) { k = window.CalNative.openK; window.CalNative.openK = ''; }
    if (k) open(k);
  }

  /* ---------- настройки ---------- */
  function times(from, to, step) { var a = []; for (var m = from; m <= to; m += step) a.push(m); return a; }
  function whenLabel(ts) {
    var d = new Date(ts), n = dayNo(C.ymd(d)) - dayNo(C.ymd(new Date())), t = C.hm(d.getHours() * 60 + d.getMinutes());
    return (n === 0 ? 'Сегодня' : n === 1 ? 'Завтра' : C.DOW_SHORT[d.getDay()] + ', ' + d.getDate() + ' ' + C.MON_GEN[d.getMonth()]) + ' в ' + t;
  }
  C.extra.push(function () {
    var rows = {}, box = h('div', { class: 'ndg-list' }), state = h('p', { class: 'mute small', style: 'margin:10px 0 0' });
    function row(kind, label, hint, atKey, list) {
      var chk = h('input', { type: 'checkbox', onchange: function () { set(kind, chk.checked); paint(); } });
      var sel = atKey ? h('select', { 'aria-label': 'Во сколько: ' + label, onchange: function () { set(atKey, +sel.value); paint(); } }, list.map(function (m) { return h('option', { value: String(m) }, C.hm(m)); })) : null;
      var next = h('p', { class: 'mute small ndg-next' });
      rows[kind] = { chk: chk, sel: sel, next: next, atKey: atKey, hint: hint };
      box.append(h('div', { class: 'ndg-row' }, h('div', { class: 'ndg-top' }, h('label', { class: 'check' }, chk, label), sel), next));
    }
    var last = C.DOW_SHORT[(S().settings.weekStart + 6) % 7];
    row('habit', 'Привычки в своё время', function () {
      var own = S().habits.filter(function (x) { return !x.demo; });
      return !own.length ? 'Привычек пока нет.' : own.some(function (x) { return typeof x.at === 'number'; }) ? 'На сегодня всё отмечено.' : 'Ни у одной привычки не указано время. Нажмите «+ во сколько» рядом с привычкой.';
    });
    row('eve', 'Вечером: что завтра', function () { return 'На ближайшие дни ничего не запланировано, поэтому промолчу.'; }, 'eveAt', times(18 * 60, 22 * 60, 30));
    row('exam', 'Отсчёт до экзаменов', function () { return 'За 14, 7, 3 и 1 день до экзамена, за 3 и 1 день до дедлайна. Ближайшие две недели свободны.'; }, 'examAt', times(9 * 60, 21 * 60, 60));
    row('week', 'Итоги недели', function () { return 'Раз в неделю (' + last + '), если на неделе что-то было.'; }, 'weekAt', times(12 * 60, 21 * 60, 60));
    row('run', 'Серия под угрозой', function () { return 'Если привычку делали три дня подряд и больше, а сегодня ещё не отметили.'; }, 'runAt', times(19 * 60, 22 * 60, 30));
    row('stale', 'Зависшие задачи', function () { return 'По субботам, об одной задаче, просроченной на пять дней и больше. Сейчас таких нет.'; }, 'staleAt', times(10 * 60, 20 * 60, 60));
    row('miss', 'Давно не виделись', function () { return 'Если не открывать календарь 3, 7 и 14 дней. Потом замолчу.'; }, 'missAt', times(10 * 60, 20 * 60, 60));
    row('joke', 'Дружеские подколы', function () { return 'Два-три раза в неделю и на «ты». Например: «В списке 14 задач. Это план или мемуары?» Перед экзаменом и в тяжёлые дни молчу.'; });
    var all = h('input', { type: 'checkbox', onchange: function () { set('on', all.checked); paint(); } });
    var agree = h('button', { type: 'button', class: 'btn', style: 'margin-top:8px', onclick: consent }, 'Дать согласие');
    function paint() {
      var o = opt(), soon = items(21, 0, true).filter(function (x) { return x.at > Date.now(); });
      all.checked = o.on; box.hidden = !o.on;
      Object.keys(rows).forEach(function (kind) {
        var r = rows[kind], x = soon.filter(function (y) { return y.kind === kind; })[0];
        r.chk.checked = o[kind];
        if (r.sel) { r.sel.value = String(o[r.atKey]); r.sel.disabled = !o[kind]; }
        r.next.textContent = kind === 'joke' || (kind === 'miss' && o.miss) ? r.hint() : !o[kind] ? 'Выключено.' : x ? whenLabel(x.at) + ': «' + x.title + '. ' + x.body.replace(/([.?!])?\n/, function (m, e) { return (e || '.') + ' '; }) + '»' : r.hint();
      });
      var NT = window.CalNative, reach = NT ? NT.isOn() : (window.CalPush && window.CalPush.nudges());
      state.textContent = !o.on ? 'Останутся только напоминания о событиях.' : reach ? 'Придут и при закрытом календаре.'
        : needConsent() ? 'Push включён, но эти сообщения придут, только пока календарь открыт. Чтобы отправлять их тексты на сервер, нужно ваше согласие.'
        : NT ? 'Сейчас уведомления выключены выше, в «Напоминаниях», поэтому сообщения не придут.' : 'Сейчас придут, только пока календарь открыт. Чтобы приходили всегда, включите push-уведомления ниже.';
      agree.hidden = !needConsent();
    }
    repaint = paint;
    paint();
    return h('div', { class: 'set-sec' }, h('h3', null, 'Сообщения от календаря'),
      h('p', { class: 'mute small', style: 'margin-top:0' }, 'Календарь сам пишет по делу: не больше двух сообщений в день, не считая привычек.'),
      h('label', { class: 'check' }, all, 'Получать сообщения'), box, state, agree);
  });

  /* Согласие по второй редакции. Кто вошёл раньше, соглашался только на названия и время событий, поэтому до ответа
     push.js отправляет на сервер лишь напоминания о событиях, а сообщения показывает открытый календарь (notify.js).
     Карточка — один раз на устройстве; потом согласиться можно в настройках. */
  var CKEY = 'calendar.pdAsked', repaint = function () {};
  function needConsent() { return !window.CalNative && opt().on && !!(window.CalPush && window.CalPush.isOn() && window.CalConsent && !window.CalConsent.ok()); }
  function consentText() {
    var L = window.CalConsent.link;
    return h('span', null, 'Чтобы сообщения приходили при закрытом календаре, их тексты должны храниться на сервере. В них бывают названия привычек и задач, итоги недели и дата последнего захода. Подробно — в ',
      L('consent/', 'согласии'), ' и ', L('privacy/', 'политике'), '. Без согласия на сервер идут только напоминания о событиях.');
  }
  function agreed() {
    window.CalConsent.mark();
    window.CalPush.sync(false);
    repaint();
    C.toast('Спасибо. Сообщения придут и при закрытом календаре.');
  }
  // по действию человека: включил push или нажал кнопку в настройках
  function consent() {
    if (!needConsent()) return repaint();
    try { localStorage.setItem(CKEY, '1'); } catch (e) { /* спросим ещё раз */ }
    C.choose('Согласие на обработку данных', consentText(), [[false, 'Не сейчас'], [true, 'Согласен', 'primary']]).then(function (ok) { if (ok === true) agreed(); else repaint(); });
  }
  // при открытии календаря
  function renew() {
    if (!needConsent() || document.hidden || document.querySelector('dialog[open]')) return false;
    try { if (localStorage.getItem(CKEY)) return false; localStorage.setItem(CKEY, '1'); } catch (e) { return false; }
    C.toast(consentText(), { title: 'Можно писать вам о привычках и задачах?', sticky: true, action: ['Согласен', agreed] });
    return true;
  }

  /* Сообщения включены сразу, но показать уведомление без разрешения сайт не может, а спрашивать его браузер
     велит только по нажатию. Поэтому один раз на устройстве — карточка с кнопкой. В приложении на Android
     разрешение спрашивает native.js при первом запуске, там карточка не нужна. */
  var AKEY = 'calendar.nudgeAsked';
  function canAsk() {
    if (window.CalNative || !('Notification' in window) || Notification.permission === 'denied' || !opt().on) return false;
    if ((window.CalPush && window.CalPush.isOn()) || (S().settings.notify && Notification.permission === 'granted')) return false;
    try { return !localStorage.getItem(AKEY); } catch (e) { return false; }
  }
  function allow() {
    var fail = function () { C.toast('Браузер не дал разрешения. Сообщения будут появляться здесь, пока календарь открыт.'); };
    // есть вход на сервер — включаем push: сообщения придут и при закрытом календаре
    if (C.srvToken() && window.CalPush && 'PushManager' in window) {
      return window.CalPush.enable().then(function () { if (window.CalPush.nudges()) C.toast('Готово. Сообщения придут и при закрытом календаре.'); }, function () {
        if (Notification.permission !== 'granted') return fail();
        S().settings.notify = true; C.save();
        C.toast('Включить push не получилось. Пока сообщения будут приходить, когда календарь открыт.', { action: ['Настройки', function () { C.openSettings('Push-уведомления'); }] });
      });
    }
    return Promise.resolve(Notification.requestPermission()).then(function (p) {
      if (p !== 'granted') return fail();
      S().settings.notify = true; C.save();
      C.toast('Готово. Сообщения придут, пока календарь открыт. Чтобы приходили и при закрытом, нужен код доступа.', { ms: 15000, action: ['Ввести код', function () { C.openSettings('Доступ к серверу'); }] });
    });
  }
  function offer() {
    var own = function (a) { return a.filter(function (x) { return !x.demo; }).length; };
    if (!canAsk() || document.hidden || document.querySelector('dialog[open]')) return false;
    if (own(S().events) + own(S().tasks) + own(S().habits) < 3) return false;   // совсем пустому календарю писать не о чем
    try { localStorage.setItem(AKEY, '1'); } catch (e) { return false; }
    C.toast('Напомню о привычках, вечером расскажу про завтра, предупрежу об экзамене, а иногда и пошучу. Лишнее выключается в настройках.', { title: 'Теперь я пишу первым', sticky: true, action: ['Разрешить', allow] });
    return true;
  }
  setTimeout(function () { if (!told && !renew()) offer(); }, 25000);             // не две карточки за один заход

  /* ---------- 7. новинки: news.json меняем вместе с версией, если есть чем похвастаться ----------
     Календарь открыт — одна карточка. Закрыт: на сайте покажет сервис-воркер (sw.js) вместе с ближайшим пушем,
     в приложении — native.js, если новую версию на следующий день ещё не поставили. */
  var NKEY = 'calendar.newsSeen', told = false;
  function newsText(n) {
    var o = opt();
    if (!n || typeof n.v !== 'number' || !n.title || !o.on) return null;
    var j = o.joke && n.jokeTitle;
    return { v: n.v, title: clip(j ? n.jokeTitle : n.title, 60), body: clip((j ? n.jokeBody : n.body) || '', 120) };
  }
  function seen() { try { return +localStorage.getItem(NKEY) || 0; } catch (e) { return 1e9; } }
  // сервис-воркер не видит настроек страницы — оставляем ему записку
  function note() {
    if (!window.caches || window.CalNative) return;
    var o = opt(), url = new URL('news-cfg.json', location.href).href;
    caches.open('push-cfg').then(function (c) {
      return c.match(url).then(function (r) { return r ? r.json() : {}; }).then(function (old) {
        // seen и at мог обновить сам сервис-воркер — не откатываем
        var next = JSON.stringify({ seen: Math.max(seen(), old.seen || 0), on: o.on, joke: o.joke, at: old.at || 0 });
        return next === JSON.stringify(old) ? null : c.put(url, new Response(next));
      });
    }).catch(function () { /* не критично */ });
  }
  function news() {
    if (document.hidden || document.querySelector('dialog[open]')) return note();
    fetch('news.json').then(function (r) { return r.ok ? r.json() : null; }).then(function (n) {
      if (!n || typeof n.v !== 'number' || n.v <= seen()) return;
      var t = newsText(n), old = S().events.concat(S().tasks, S().habits).some(function (x) { return !x.demo; });
      try { localStorage.setItem(NKEY, String(n.v)); } catch (e) { return; }
      if (!t || !old) return;                                          // новичку всё в новинку — ему не показываем
      told = true;
      // новинка про сами сообщения (nudge: true): вместо рекламы сразу просим разрешение, а у кого оно есть — ведём в настройки
      if (n.nudge && (renew() || offer())) return;
      C.toast(t.body, { title: t.title, ms: 12000, action: n.nudge ? ['Настроить', function () { C.openSettings('Сообщения от календаря'); }] : null });
    }).catch(function () { /* нет сети или файла */ }).then(note);
  }
  setTimeout(news, 7000);
  C.hooks.save.push(note);

  window.CalNudge = { consent: consent, renew: renew, repaint: function () { repaint(); }, today: forToday, offer: offer, news: news, newsText: newsText, items: items, ahead: ahead, open: open, is: function (k) { return !!parse(k); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(fromStart, 0); });
  else setTimeout(fromStart, 0);
})();
