/* Выбор времени без системных окон.
   — Время пары и события (начало, конец, таблица импорта) — барабан как на iPhone: часы и минуты.
   — Календарь, повтор, напоминание, дорога и вид пары — такой же барабан, только со словами.
   — Время привычки — такой же выпадающий список, как «+ время» у задач.
   Поле остаётся обычным <input> со значением «ЧЧ:ММ», поэтому остальной код не меняется. */
(function () {
  'use strict';
  if (!HTMLElement.prototype.showPopover) return;          // без Popover API остаются системные поля
  var ITEM = 36, VIS = 5;                                   // высота строки барабана и сколько строк видно
  var cur = null;                                           // открытое окно { el, close }

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function parse(v) { var m = /^(\d{1,2})[:.](\d{2})/.exec(String(v || '')); return m ? (+m[1] % 24) * 60 + Math.min(59, +m[2]) : null; }
  function fmt(min) { return pad(Math.floor(min / 60) % 24) + ':' + pad(min % 60); }
  function fire(inp) {
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    inp.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function labelOf(el) {
    var l = el.closest('label');
    if (l) { for (var n = l.firstChild; n; n = n.nextSibling) if (n.nodeType === 3 && n.textContent.trim()) return n.textContent.trim(); }
    return el.getAttribute('aria-label') || '';
  }

  /* общее всплывающее окно: поверх всего, внутри открытого диалога, если он есть */
  function popover(anchor, cls, onClose) {
    if (cur) cur.close();
    var el = document.createElement('div');
    el.className = cls;
    el.setAttribute('popover', 'manual');
    el.tabIndex = -1;
    (anchor.closest('dialog[open]') || document.body).append(el);
    function outside(e) { if (!el.contains(e.target) && e.target !== anchor) close(); }
    function scroll(e) { if (!el.contains(e.target)) close(); }
    function close() {
      if (!el.isConnected) return;
      try { el.hidePopover(); } catch (e) { /* уже скрыто */ }
      el.remove();
      document.removeEventListener('pointerdown', outside, true);
      removeEventListener('scroll', scroll, true);
      removeEventListener('resize', close);
      if (cur && cur.el === el) cur = null;
      if (onClose) onClose();
    }
    setTimeout(function () {
      document.addEventListener('pointerdown', outside, true);
      addEventListener('scroll', scroll, true);
      addEventListener('resize', close);
    }, 0);
    cur = { el: el, close: close, anchor: anchor };
    return cur;
  }
  function place(el, anchor) {
    el.showPopover();
    if (window.CalGlass) window.CalGlass.scan();
    var r = anchor.getBoundingClientRect(), ph = el.offsetHeight, pw = el.offsetWidth;
    var below = innerHeight - r.bottom - 8, up = ph > below && r.top - 8 > below;
    el.style.top = Math.round(Math.max(8, up ? r.top - ph - 4 : Math.min(r.bottom + 4, innerHeight - ph - 8))) + 'px';
    el.style.left = Math.round(Math.max(8, Math.min(r.left, innerWidth - pw - 8))) + 'px';
  }

  /* ---------- барабан ---------- */
  /* один столбец: крутится пальцем, колесом и стрелками; onPick(номер строки) — когда остановился.
     --d — расстояние строки от середины: по нему стеклянная тема загибает строки, как на цилиндре */
  function column(texts, aria, onPick, find, opts) {
    opts = opts || {};
    var c = document.createElement('div'), rows = [], t = null, raf = 0, n = texts.length;
    c.className = 'tw-col';
    c.tabIndex = 0;
    c.setAttribute('role', 'listbox');
    c.setAttribute('aria-label', aria);
    var pre = document.createElement('div'); pre.style.height = ITEM * (((opts.vis || VIS) - 1) / 2) + 'px';
    c.append(pre);
    texts.forEach(function (text, k) {
      var it = document.createElement('div');
      it.className = 'tw-item';
      it.setAttribute('role', 'option');
      if (opts.color && opts.color(k)) { var dot = document.createElement('i'); dot.className = 'tw-dot'; dot.style.background = opts.color(k); it.append(dot); }
      it.append(text);
      it.addEventListener('click', function () { c.scrollTo({ top: k * ITEM, behavior: 'smooth' }); if (opts.onTap) opts.onTap(k); });
      c.append(it); rows.push(it);
    });
    c.append(pre.cloneNode());
    function at() { return Math.max(0, Math.min(n - 1, Math.round(c.scrollTop / ITEM))); }
    function bend() {
      raf = 0;
      var p = c.scrollTop / ITEM, k = at();
      for (var i = Math.max(0, k - 4); i < Math.min(n, k + 5); i++) {
        var d = Math.max(-3, Math.min(3, i - p));
        rows[i].style.setProperty('--d', d.toFixed(3)); rows[i].style.setProperty('--a', Math.abs(d).toFixed(3));
        rows[i].classList.toggle('on', i === k);
      }
    }
    function sync() {
      var k = at();
      rows.forEach(function (x, i) { x.classList.toggle('on', i === k); x.setAttribute('aria-selected', i === k ? 'true' : 'false'); });
      if (c.parentNode) c.parentNode.classList.remove('spin');
      onPick(k);
    }
    c.addEventListener('scroll', function () {
      if (c.parentNode && c._live) c.parentNode.classList.add('spin');
      if (!raf) raf = requestAnimationFrame(bend);
      clearTimeout(t); t = setTimeout(sync, 90);
    });
    c.addEventListener('keydown', function (e) {
      var k = at();
      if (e.key === 'ArrowDown') k++; else if (e.key === 'ArrowUp') k--; else if (e.key === 'Home') k = 0; else if (e.key === 'End') k = n - 1; else return;
      e.preventDefault();
      c.scrollTo({ top: Math.max(0, Math.min(n - 1, k)) * ITEM });
    });
    c._set = function (v) { var k = find(v); c.scrollTop = (k < 0 ? 0 : k) * ITEM; bend(); sync(); requestAnimationFrame(function () { requestAnimationFrame(function () { c._live = true; }); }); };
    c._flush = function () { clearTimeout(t); sync(); };
    return c;
  }
  function band() { var b = document.createElement('div'); b.className = 'tw-band'; b.dataset.band = '8'; return b; }
  function header(title, onOk) {
    var head = document.createElement('div'), ttl = document.createElement('span'), ok = document.createElement('button');
    head.className = 'tw-head'; ttl.textContent = title;
    ok.type = 'button'; ok.className = 'btn primary tw-ok'; ok.textContent = 'Готово';
    ok.addEventListener('click', onOk);
    head.append(ttl, ok); head._ok = ok;
    return head;
  }

  /* барабан со словами вместо выпадающего списка: значение берётся из обычного <select> */
  function options(sel) {
    var opts = Array.prototype.filter.call(sel.options, function (o) { return !o.hidden && !o.disabled; });
    if (!opts.length) return;
    var vis = opts.length < 5 ? 3 : VIS;                    // короткому списку пять строк ни к чему: сверху была бы пустота
    var had = sel.value, title = labelOf(sel) || 'Выбор', done = false, c;
    var p = popover(sel, 'tw-pop tw-words', function () { if (!done) sel.focus({ preventScroll: true }); }), el = p.el;
    function put(v) { if (sel.value !== v) { sel.value = v; fire(sel); } }
    function finish() { c._flush(); done = true; p.close(); sel.focus({ preventScroll: true }); }
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', title);
    c = column(opts.map(function (o) { return o.textContent; }), title, function (k) { put(opts[k].value); },
      function (v) { for (var i = 0; i < opts.length; i++) if (opts[i].value === v) return i; return -1; }, {
        vis: vis,
        color: function (k) { return opts[k].dataset.color; },
        // нажали на строку — она доехала до середины, и окно закрылось: лишнее «Готово» не нужно
        onTap: function (k) { setTimeout(function () { if (!el.isConnected) return; put(opts[k].value); done = true; p.close(); sel.focus({ preventScroll: true }); }, 320); }
      });
    var cols = document.createElement('div'); cols.className = 'tw-cols';
    cols.style.height = ITEM * vis + 'px';
    cols.append(c, band());
    var head = header(title, finish);
    el.append(head, cols);
    var typed = '', typedAt = 0;
    el.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); put(had); p.close(); }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); finish(); }
      else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        // первые буквы: «с» — «Спорт»
        var now = Date.now(); typed = (now - typedAt < 700 ? typed : '') + e.key.toLowerCase(); typedAt = now;
        for (var i = 0; i < opts.length; i++) if (opts[i].textContent.trim().toLowerCase().indexOf(typed) === 0) { c.scrollTo({ top: i * ITEM }); break; }
        e.preventDefault(); e.stopPropagation();
      }
    });
    el.style.width = Math.round(Math.max(236, Math.min(320, sel.getBoundingClientRect().width))) + 'px';
    place(el, sel);
    c._set(had);
    c.focus({ preventScroll: true });
  }
  // нажатие ловим на подписи поля, а сам <select> для пальца прозрачен: тогда системный список не всплывает
  function words(sel) {
    var box = sel && sel.closest('label.field');
    if (!box || sel.dataset.wheel) return;
    sel.dataset.wheel = '1';
    var was = false;
    // на document и заранее: иначе «нажали мимо» закроет барабан раньше, чем мы узнаем, что он был открыт
    document.addEventListener('pointerdown', function (e) { was = !!(cur && cur.anchor === sel && box.contains(e.target)); }, true);
    box.addEventListener('click', function (e) {
      if (e.target.closest('[popover]')) return;
      e.preventDefault();
      if (!was && !sel.disabled) options(sel);
    });
    sel.addEventListener('keydown', function (e) {
      if (cur || !(e.key === 'Enter' || e.key === ' ' || e.key === 'F4' || (e.altKey && (e.key === 'ArrowDown' || e.key === 'ArrowUp')))) return;
      e.preventDefault(); e.stopPropagation(); options(sel);
    });
  }

  function wheel(inp) {
    var start = parse(inp.value), had = inp.value;
    var base = start == null ? Math.min(23 * 60 + 55, Math.ceil((new Date().getHours() * 60 + new Date().getMinutes()) / 5) * 5) : start;
    var hours = [], mins = [];
    for (var i = 0; i < 24; i++) hours.push(i);
    for (var j = 0; j < 60; j += 5) mins.push(j);
    if (mins.indexOf(base % 60) < 0) { mins.push(base % 60); mins.sort(function (a, b) { return a - b; }); }   // 10:22 из расписания не теряем
    var val = { h: Math.floor(base / 60), m: base % 60 }, done = false;
    var p = popover(inp, 'tw-pop', function () { if (!done) inp.focus({ preventScroll: true }); });
    var el = p.el;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'Выбор времени' + (labelOf(inp) ? ': ' + labelOf(inp) : ''));

    function col(list, key, aria) {
      return column(list.map(pad), aria, function (k) { if (val[key] !== list[k]) { val[key] = list[k]; apply(); } }, function (v) { return list.indexOf(v); });
    }
    function apply() { var v = fmt(val.h * 60 + val.m); if (inp.value !== v) { inp.value = v; fire(inp); } }

    var hc = col(hours, 'h', 'Часы'), mc = col(mins, 'm', 'Минуты');
    var cols = document.createElement('div');
    cols.className = 'tw-cols';
    var sep = document.createElement('div'); sep.className = 'tw-sep'; sep.textContent = ':';
    cols.append(hc, sep, mc, band());
    var head = header(labelOf(inp) || 'Время', function () { hc._flush(); mc._flush(); done = true; p.close(); inp.focus({ preventScroll: true }); }), ok = head._ok;
    el.append(head, cols);
    el.addEventListener('keydown', function (e) {
      // начали набирать цифры при открытом барабане — закрываем его и печатаем прямо в поле
      if (typable(inp) && /^\d$/.test(e.key)) {
        e.preventDefault(); e.stopPropagation(); done = true; p.close();
        inp.focus({ preventScroll: true }); inp.value = e.key; inp.setSelectionRange(1, 1);
        return;
      }
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (inp.value !== had) { inp.value = had; fire(inp); } p.close(); }
      else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); ok.click(); }
      else if (e.key === 'ArrowRight' && document.activeElement === hc) { e.preventDefault(); mc.focus(); }
      else if (e.key === 'ArrowLeft' && document.activeElement === mc) { e.preventDefault(); hc.focus(); }
    });
    place(el, inp);
    hc._set(val.h); mc._set(val.m);
    if (start == null) apply();                     // пустое поле сразу получает показанное время
    hc.focus({ preventScroll: true });
  }

  /* ---------- список, как у «+ время» ---------- */
  function list(anchor, value, onPick, opts) {
    opts = opts || {};
    var p = popover(anchor, 'csel-pop tl-pop');
    var el = p.el, items = [], active = -1;
    el.setAttribute('role', 'listbox');
    el.setAttribute('aria-label', opts.label || 'Время');
    function add(v, text) {
      var b = document.createElement('div');
      b.className = 'csel-opt';
      b.setAttribute('role', 'option');
      b.textContent = text;
      b.setAttribute('aria-selected', v === value ? 'true' : 'false');
      var i = items.length;
      items.push({ v: v, el: b });
      b.addEventListener('pointerenter', function () { setActive(i); });
      b.addEventListener('click', function () { pick(i); });
      el.append(b);
    }
    function setActive(i, scroll) {
      if (items[active]) items[active].el.classList.remove('active');
      active = Math.max(0, Math.min(items.length - 1, i));
      items[active].el.classList.add('active');
      if (scroll) items[active].el.scrollIntoView({ block: 'center' });
    }
    function pick(i) { var v = items[i].v; p.close(); onPick(v); if (anchor.focus) anchor.focus({ preventScroll: true }); }
    var vals = [];
    for (var m = (opts.from == null ? 5 * 60 : opts.from); m <= (opts.to == null ? 23 * 60 + 45 : opts.to); m += (opts.step || 15)) vals.push(m);
    if (value != null && vals.indexOf(value) < 0) { vals.push(value); vals.sort(function (x, y) { return x - y; }); }   // нестандартное время (7:10) — на своём месте
    add(null, opts.empty || 'Без времени');
    vals.forEach(function (v) { add(v, fmt(v)); });
    el.style.minWidth = Math.max(120, anchor.getBoundingClientRect().width) + 'px';
    el.style.maxHeight = '300px';
    place(el, anchor);
    var now = new Date().getHours() * 60 + new Date().getMinutes(), target = value != null ? value : now, best = 1;
    items.forEach(function (x, n) { if (x.v != null && x.v <= target) best = n; });
    setActive(value === null && opts.highlightEmpty ? 0 : best, true);
    el.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') setActive(active + 1, true);
      else if (e.key === 'ArrowUp') setActive(active - 1, true);
      else if (e.key === 'Enter' || e.key === ' ') pick(active);
      else if (e.key === 'Escape') { p.close(); if (anchor.focus) anchor.focus({ preventScroll: true }); }
      else return;
      e.preventDefault(); e.stopPropagation();
    });
    el.focus({ preventScroll: true });
  }

  /* ---------- поля ---------- */
  // превращаем системное поле времени в текстовое «ЧЧ:ММ», которое открывает наш выбор
  // мышь и клавиатура (ПК): время барабана можно набрать — «1430», «14.30», «9», «930»
  var FINE = !!(window.matchMedia && window.matchMedia('(pointer:fine)').matches);
  function typedTime(v) {
    var m = /^\s*(\d{1,2})(?:\s*[:.,\s]\s*|)(\d{2})?\s*$/.exec(String(v || ''));
    if (!m || +m[1] > 23 || (m[2] && +m[2] > 59)) return null;
    return pad(+m[1]) + ':' + (m[2] || '00');
  }
  function typable(inp) { return FINE && inp.dataset.tpick === 'wheel'; }
  function enhance(inp, kind) {
    if (!inp || inp.dataset.tpick) return;
    inp.dataset.tpick = kind;
    if (inp.type === 'time') inp.type = 'text';
    inp.classList.add('tpick');
    if (!inp.placeholder) inp.placeholder = '--:--';
    if (typable(inp)) {
      inp.setAttribute('inputmode', 'numeric');
      inp.setAttribute('maxlength', '5');
      inp.title = 'Наберите время, например 1430, или нажмите ↓ для выбора';
      var before = '';
      inp.addEventListener('focus', function () { before = inp.value; });
      // набор приводим к «ЧЧ:ММ» при уходе из поля; непонятное — возвращаем как было
      inp.addEventListener('blur', function () {
        if (inp.value === before) return;
        var t = typedTime(inp.value);
        inp.value = t || before;
        if (!t) { inp.classList.add('tpick-bad'); setTimeout(function () { inp.classList.remove('tpick-bad'); }, 900); }
        fire(inp); before = inp.value;
      });
      return;
    }
    inp.readOnly = true;
    inp.setAttribute('inputmode', 'none');
  }
  function openFor(inp) {
    if (cur && cur.anchor === inp) { cur.close(); return; }
    if (inp.dataset.tpick === 'list') list(inp, parse(inp.value), function (v) { inp.value = v == null ? '' : fmt(v); fire(inp); }, { label: labelOf(inp) });
    else wheel(inp);
  }
  document.addEventListener('click', function (e) {
    var inp = e.target.closest && e.target.closest('input[data-tpick]');
    if (inp && !inp.disabled) openFor(inp);
  });
  document.addEventListener('keydown', function (e) {
    var inp = e.target;
    if (!inp.dataset || !inp.dataset.tpick || cur) return;
    if (typable(inp)) {
      // в набираемом поле Enter не открывает барабан: приводим время и даём форме сохраниться
      if (e.key === 'Enter') { var t = typedTime(inp.value); if (t && t !== inp.value) { inp.value = t; fire(inp); } return; }
      if (e.key === 'ArrowDown' || e.key === 'F4') { e.preventDefault(); openFor(inp); }
      return;
    }
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown' || e.key === 'F4') { e.preventDefault(); openFor(inp); }
    else if ((e.key === 'Backspace' || e.key === 'Delete') && inp.dataset.tpick === 'list') { inp.value = ''; fire(inp); }
  }, true);

  ['evStart', 'evEnd'].forEach(function (id) { enhance(document.getElementById(id), 'wheel'); });
  enhance(document.getElementById('itAt'), 'list');
  ['evKind', 'evCat', 'evRep', 'evRem', 'evTravel', 'itDur'].forEach(function (id) { words(document.getElementById(id)); });

  window.CalTime = { wheel: wheel, words: words, list: list, enhance: enhance, parse: parse, fmt: fmt, popover: popover, place: place, isOpen: function (a) { return !!(cur && cur.anchor === a); } };
})();
