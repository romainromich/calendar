/* Заметки по дням: плашка на весь день без времени и напоминаний, в отдельном календаре «Заметки».
   Откуда берутся:
   1) таблица-календарь (Excel/CSV): строка с числами дней, под ней — что сделать в этот день;
      месяцы считаются сами (после 30/31 снова 1 — следующий месяц), год и месяц — по шапке пн…вс;
      плюс список слева вида «физика / 13 января экзамен» → «Физика: экзамен» на 13 января;
   2) голосом или в быстром вводе: «заметка на пятницу взять зачётку». */
(function () {
  'use strict';
  var C = window.Cal, P = window.CalParse;
  if (!C) return;
  var h = C.h;
  function S() { return C.S; }

  var NOTE_CAT = { id: 'notes', name: 'Заметки', color: '#AE3EC9' }, TITLE_MAX = 60;
  var MONTHS = ['янв', 'фев', 'мар', 'апр', 'ма', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
  var WD = { 'вс': 0, 'пн': 1, 'вт': 2, 'ср': 3, 'чт': 4, 'пт': 5, 'сб': 6 };

  function clean(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }
  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
  function dayNum(v) { var t = clean(v); return /^\d{1,2}(\.0+)?$/.test(t) && +t >= 1 && +t <= 31 ? Math.round(+t) : 0; }
  function monthOf(word) {
    var w = String(word || '').toLowerCase();
    if (/^ма[йяе]/.test(w)) return 4;
    for (var i = 0; i < MONTHS.length; i++) if (i !== 4 && w.indexOf(MONTHS[i]) === 0) return i;
    return -1;
  }
  function ymd(y, m, d) { return C.ymd(new Date(y, m, d)); }

  /* ---------- таблица → заметки ---------- */
  // rows — массив строк, строка — массив ячеек (как отдаёт разбор xlsx/csv)
  function fromRows(rows, now) {
    now = now || new Date();
    var used = {}, key = function (r, c) { return r + ':' + c; };
    var numRows = [];
    rows.forEach(function (row, r) {
      var cells = [];
      (row || []).forEach(function (v, c) { var d = dayNum(v); if (d) cells.push({ c: c, d: d }); });
      if (cells.length >= 4) numRows.push({ r: r, cells: cells });
    });
    var notes = [];
    if (numRows.length) {
      // шапка с днями недели над первой строкой чисел
      var wdCol = {};
      for (var r0 = numRows[0].r - 1; r0 >= Math.max(0, numRows[0].r - 3); r0--) {
        (rows[r0] || []).forEach(function (v, c) { var t = clean(v).toLowerCase().slice(0, 2); if (t in WD) { wdCol[c] = WD[t]; used[key(r0, c)] = 1; } });
        if (Object.keys(wdCol).length >= 4) break;
      }
      // порядковый месяц для каждой клетки: число стало меньше предыдущего — пошёл следующий месяц
      var seq = [], prev = 0, off = 0;
      numRows.forEach(function (nr) {
        nr.cells.sort(function (a, b) { return a.c - b.c; }).forEach(function (x) {
          if (prev && x.d < prev) off++;
          prev = x.d; x.off = off; seq.push(x);
        });
      });
      var first = seq[0], start = pickStart(first, seq, wdCol, now);
      numRows.forEach(function (nr, i) {
        var stop = i + 1 < numRows.length ? numRows[i + 1].r : Math.min(rows.length, nr.r + 6);
        nr.cells.forEach(function (x) {
          used[key(nr.r, x.c)] = 1;
          var parts = [];
          for (var r = nr.r + 1; r < stop; r++) {
            var t = clean((rows[r] || [])[x.c]);
            used[key(r, x.c)] = 1;
            if (t && !dayNum(t)) parts.push(t);
          }
          if (!parts.length) return;
          var d = new Date(start.y, start.m + x.off, x.d);
          notes.push({ on: true, date: C.ymd(d), text: parts.join(' · ') });
        });
      });
    }
    // список «предмет / 13 января экзамен» в остальных клетках
    var subj = {}, span = notes.length ? [notes[0].date, notes[notes.length - 1].date] : null;
    rows.forEach(function (row, r) {
      (row || []).forEach(function (v, c) {
        if (used[key(r, c)]) return;
        var t = clean(v);
        if (!t) return;
        var m = /^(\d{1,2})\s+([а-яё]+)\.?\s*(.*)$/i.exec(t), mon = m ? monthOf(m[2]) : -1;
        if (!m || mon < 0) { if (t.length <= 40 && !/^\d+$/.test(t)) subj[c] = t; return; }
        var what = clean(m[3]), who = subj[c] || '';
        var txt = who && what ? cap(who) + ': ' + what : cap(what || who || t);
        notes.push({ on: true, date: guessYear(+m[1], mon, span, now), text: txt });
      });
    });
    notes.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    return notes;
  }
  // год и месяц первой клетки: по шапке пн…вс — ближайший к сегодняшнему вариант, где совпадают дни недели
  function pickStart(first, seq, wdCol, now) {
    var best = null, cands = [];
    for (var k = -14; k <= 14; k++) cands.push(new Date(now.getFullYear(), now.getMonth() + k, 1));
    var hasWd = Object.keys(wdCol).length >= 4;
    cands.forEach(function (c0) {
      var y = c0.getFullYear(), m = c0.getMonth();
      if (first.d > new Date(y, m + 1, 0).getDate()) return;
      if (hasWd) {
        var bad = seq.slice(0, 10).some(function (x) {
          if (!(x.c in wdCol)) return false;
          var d = new Date(y, m + x.off, x.d);
          return d.getDate() !== x.d || d.getDay() !== wdCol[x.c];
        });
        if (bad) return;
      }
      var dist = Math.abs(new Date(y, m, first.d) - now);
      // без шапки: не уводим в прошлое дальше пары месяцев
      if (!hasWd && new Date(y, m + (seq[seq.length - 1].off), seq[seq.length - 1].d) < new Date(now.getFullYear(), now.getMonth() - 1, 1)) return;
      if (!best || dist < best.dist) best = { y: y, m: m, dist: dist };
    });
    return best || { y: now.getFullYear(), m: now.getMonth() };
  }
  // «13 января» без года: внутри или рядом с периодом таблицы, иначе ближайшее не в прошлом
  function guessYear(d, m, span, now) {
    var y0 = now.getFullYear(), opts = [y0 - 1, y0, y0 + 1].map(function (y) { return ymd(y, m, d); });
    if (span) {
      var lo = C.ymd(C.addDays(C.parseYmd(span[0]), -60)), hi = C.ymd(C.addDays(C.parseYmd(span[1]), 120));
      var inside = opts.filter(function (x) { return x >= lo && x <= hi; });
      if (inside.length) return inside[0];
    }
    var floor = C.ymd(C.addDays(now, -30));
    return opts.filter(function (x) { return x >= floor; })[0] || opts[1];
  }
  function fromSheets(sheets) {
    for (var i = 0; i < sheets.length; i++) { var n = fromRows(sheets[i].rows); if (n.length) return n; }
    return [];
  }

  /* ---------- запись ---------- */
  function noteCat() {
    var cats = S().cats, c = cats.filter(function (x) { return x.id === NOTE_CAT.id; })[0] || cats.filter(function (x) { return /заметк/i.test(x.name); })[0];
    if (!c) { c = Object.assign({}, NOTE_CAT); cats.push(c); }
    return c.id;
  }
  function makeNote(date, text, cat, batch) {
    text = clean(text);
    var title = text, notes = '';
    if (text.length > TITLE_MAX) {
      var cut = text.slice(0, TITLE_MAX), sp = cut.lastIndexOf(' ');
      title = (sp > 30 ? cut.slice(0, sp) : cut).replace(/[\s,.;:·—-]+$/, '') + '…';
      notes = text;
    }
    return C.mark({ id: C.uid(), title: title, date: date, start: 0, end: 1440, allDay: true, cat: cat, notes: notes, rep: null, ex: [], note: 1, nimp: batch || undefined });
  }
  function addNotes(list, o) {
    var snap = C.snapshot(), made = 0, cat = o.cat === 'new' ? noteCat() : o.cat;
    if (o.replace) S().events.filter(function (e) { return e.nimp; }).forEach(function (e) { C.dropMaster(e); });
    var batch = 'n' + Date.now().toString(36), evCat = S().settings.defaultCat || (S().cats[0] && S().cats[0].id);
    list.forEach(function (n) {
      if (!n.on || !n.date || !clean(n.text)) return;
      if (n.ev) {                                       // событие из шаблона: со временем или на весь день
        var timed = n.start != null;
        S().events.push(C.mark({ id: C.uid(), title: clean(n.text), date: n.date, start: timed ? n.start : 0, end: timed ? n.end : 1440, allDay: timed ? undefined : true,
          cat: evCat, notes: n.note || '', place: n.place || undefined, rep: null, ex: [], nimp: batch }));
      } else S().events.push(makeNote(n.date, n.text, cat, batch));
      made++;
    });
    C.save(); C.render();
    C.offerUndo(snap, (list.some(function (n) { return n.ev; }) ? 'Добавлено записей: ' : 'Добавлено заметок: ') + made);
  }

  /* ---------- «заметка на пятницу …» голосом или в быстром вводе ---------- */
  // \b в JS не видит границу русских слов, поэтому граница — пробел, знак или конец строки
  var PREFIX = /^\s*(?:заметк[аиуе]|запиши|запомни|напоминалк[аи])(?=[\s:,.—–-]|$)[\s:,.—–-]*/i;
  function isNote(text) { return PREFIX.test(String(text || '')); }
  function parseText(text, spoken) {
    var rest = String(text || '').replace(PREFIX, '');
    if (spoken) rest = rest.replace(/^(?:мне|меня|себе|что)\s+/i, '');
    if (!clean(rest)) return null;
    var r = P ? P.parseQuick(rest, new Date(), S().cats, S().settings.defaultCat, spoken ? { spoken: true, keep: true } : undefined) : null;
    var date = r ? r.date : C.ymd(new Date()), body = cap(r ? clean(r.title) : clean(rest)) || cap(clean(rest));
    if (r && r.hasTime) body = C.hm(r.start) + ' — ' + body.charAt(0).toLowerCase() + body.slice(1);
    return { date: date, text: body };
  }
  function addFromText(text, spoken) {
    var n = parseText(text, spoken);
    if (!n) { C.toast('Скажите, что записать: «заметка на завтра взять зачётку».'); return false; }
    var snap = C.snapshot(), ev = makeNote(n.date, n.text, noteCat());
    S().events.push(ev); C.save(); C.setAnchor(C.parseYmd(n.date));
    var d = C.parseYmd(n.date);
    C.offerUndo(snap, 'Заметка на ' + C.DOW_SHORT[d.getDay()] + ', ' + d.getDate() + ' ' + C.MON_GEN[d.getMonth()] + ': «' + ev.title + '»', { ev: ev, date: n.date, label: 'Заметка добавлена', edit: true });
    return true;
  }

  /* ---------- окно проверки ---------- */
  var dlg = null;
  function closeDlg() { if (dlg) { dlg.close(); dlg.remove(); dlg = null; } }
  function pl(n, f) { var a = n % 10, b = n % 100; return f[a === 1 && b !== 11 ? 0 : a >= 2 && a <= 4 && (b < 12 || b > 14) ? 1 : 2]; }
  function plural(n) { return pl(n, ['заметку', 'заметки', 'заметок']); }
  function fmt(date) { var d = C.parseYmd(date); return d.getDate() + ' ' + C.MON_GEN[d.getMonth()]; }
  function preview(list) {
    closeDlg();
    dlg = h('dialog', { class: 'wide-dlg imp-dlg', 'aria-labelledby': 'dnT' });
    dlg.addEventListener('cancel', function () { setTimeout(closeDlg, 0); });
    var cats = S().cats, have = cats.filter(function (x) { return x.id === NOTE_CAT.id || /заметк/i.test(x.name); })[0];
    var cat = h('select', null, (have ? [] : [h('option', { value: 'new' }, 'Заметки (новый)')]).concat(cats.map(function (c) { return h('option', { value: c.id }, c.name); })));
    cat.value = have ? have.id : 'new';
    var prev = S().events.filter(function (e) { return e.nimp; }), replace = h('input', { type: 'checkbox' });
    replace.checked = prev.length > 0;
    var go = h('button', { type: 'button', class: 'btn primary' }), mixed = list.some(function (x) { return x.ev; });
    var word = function (n) { return mixed ? pl(n, ['запись', 'записи', 'записей']) : plural(n); };
    function count() { var n = list.filter(function (x) { return x.on; }).length; go.textContent = 'Добавить ' + n + ' ' + word(n); go.disabled = !n; }
    var tbody = h('tbody');
    list.forEach(function (n) {
      var chk = h('input', { type: 'checkbox', 'aria-label': 'Добавлять' }); chk.checked = n.on;
      var tr = h('tr', null);
      chk.addEventListener('change', function () { n.on = chk.checked; tr.classList.toggle('off', !n.on); count(); });
      var di = h('input', { type: 'date', value: n.date }); di.addEventListener('change', function () { n.date = di.value; });
      var ti = h('textarea', { rows: 2, class: 'dn-text' }); ti.value = n.text; ti.addEventListener('change', function () { n.text = ti.value; });
      var when = n.ev ? h('div', { class: 'mute small', style: 'margin-top:4px' }, n.start != null ? C.hm(n.start) + '–' + C.hm(n.end) : 'весь день') : h('div', { class: 'mute small', style: 'margin-top:4px' }, 'заметка');
      tr.append(h('td', null, chk), h('td', null, di, when), h('td', { style: 'width:100%' }, ti));
      tbody.append(tr);
    });
    go.addEventListener('click', function () { closeDlg(); addNotes(list, { cat: cat.value, replace: replace.checked && prev.length }); });
    count();
    dlg.append(
      h('div', { class: 'imp-head' }, h('h2', { id: 'dnT' }, mixed ? 'События и заметки по датам' : 'Заметки по дням'),
        h('p', { class: 'mute small' }, 'Нашёл ' + list.length + ' ' + (mixed ? pl(list.length, ['запись', 'записи', 'записей']) : pl(list.length, ['заметка', 'заметки', 'заметок'])) +
          (list.length ? ': с ' + fmt(list[0].date) + ' по ' + fmt(list[list.length - 1].date) : '') +
          (mixed ? '. События встанут в календарь «' + (C.catById ? C.catById(S().settings.defaultCat).name : 'по умолчанию') + '», заметки — плашками на свой день, без времени.' : '. Каждая станет плашкой на свой день — без времени и без напоминаний.') +
          ' Проверьте даты, лишнее снимите галочкой.')),
      h('div', { class: 'imp-opts' }, h('label', null, mixed ? 'Календарь для заметок' : 'Календарь', cat)),
      prev.length ? h('label', { class: 'imp-replace' }, replace, ' Заменить заметки из прошлой загрузки (' + prev.length + ')') : '',
      h('div', { class: 'imp-table' }, h('table', null, h('thead', null, h('tr', null, h('th', null, ''), h('th', null, 'Дата'), h('th', null, 'Что записать'))), tbody)),
      h('div', { class: 'dlg-actions' }, go, h('button', { type: 'button', class: 'btn', onclick: closeDlg }, 'Отмена')));
    document.body.append(dlg);
    dlg.showModal();
  }
  // выбрать таблицу и сразу показать заметки
  function pickFile() {
    var file = h('input', { type: 'file', accept: '.xlsx,.csv,text/csv', hidden: true });
    file.addEventListener('change', function () {
      var f = file.files[0]; file.remove();
      if (f) readFile(f).then(function (list) {
        if (!list.length) { C.toast('В таблице не нашёл строк с числами дней и текста под ними.'); return; }
        preview(list);
      }, function (e) { C.toast('Не получилось прочитать таблицу: ' + (e && e.message || e)); });
    });
    document.body.append(file);
    file.click();
  }
  function readFile(f) {
    var I = window.CalImport;
    if (/\.xlsx$/i.test(f.name)) return f.arrayBuffer().then(I._xlsx).then(fromSheets);
    return f.text().then(function (t) { return fromRows(I._csv(t)); });
  }

  /* ---------- раздел в настройках ---------- */
  C.extra.push(function () {
    var n = S().events.filter(function (e) { return e.nimp; }).length;
    return h('div', { class: 'set-sec' }, h('h3', null, 'Заметки по дням'),
      h('p', { class: 'mute small', style: 'margin-top:0' }, 'Плашка на день без времени. Загрузите таблицу-календарь (строка с числами, под ней дела на день) или скажите в микрофон: «заметка на пятницу взять зачётку». То же можно написать в строке быстрого ввода.'),
      h('div', { class: 'cs-row' },
        h('button', { type: 'button', class: 'btn primary', onclick: pickFile }, 'Загрузить заметки из таблицы…'),
        n ? h('button', { type: 'button', class: 'btn danger', onclick: function () {
          var snap = C.snapshot();                   // без вопроса: удаление отменяется кнопкой в подсказке
          S().events.filter(function (e) { return e.nimp; }).forEach(function (e) { C.dropMaster(e); });
          C.save(); C.render(); C.offerUndo(snap, 'Заметки из таблиц удалены (' + n + ')');
          C.openSettings('Заметки по дням');
        } }, 'Удалить загруженные') : null));
  });

  window.CalNotes = { fromRows: fromRows, fromSheets: fromSheets, preview: preview, pickFile: pickFile, isNote: isNote, parseText: parseText, addFromText: addFromText };
})();
