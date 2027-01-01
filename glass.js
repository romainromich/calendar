/* Стеклянная тема. Прозрачные кнопки и панели лежат поверх фона. У стекла толстый скруглённый край:
   он сильно гнёт и отражает картинку, как настоящая линза, а середина остаётся чистой.
   Объём края (тонкие грани, блики на углах, внутренний контур) рисует rimImg — он виден во всех браузерах.
   Преломление — SVG-фильтр внутри backdrop-filter: так умеет только Chromium (Chrome, Edge, Android).
   В Safari и Firefox остаётся то же стекло без изгиба по краям — размытие и блик.
   Нижнее меню: одни значки, у выбранного раздела раскрывается подпись, соседи раздвигаются. */
(function () {
  'use strict';
  var root = document.documentElement, NS = 'http://www.w3.org/2000/svg';
  var LENS = /Chrom(e|ium)\//.test(navigator.userAgent) && window.CSS && CSS.supports('backdrop-filter', 'blur(1px)');
  var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  // что преломляет: только то, что плавает над фоном; списки и окна остаются просто матовыми
  var SEL = '#bottomNav,.toast,.strip2,#menuBtn,#searchBtn,#today,#prev,#next,.quick input,#demoPill,#side,#center,#right section,.tw-band';
  // только объёмный край, без изгиба: эти лежат на другом стекле или цветные
  var RIM = SEL + ',#fab,#navDrop,#quickPop,.seg,.typeseg,dialog[open],.tw-pop,.dp-pop,.csel-pop'
    // мелкие кнопки: им хватает края и блика, изгиб на десятках кнопок сразу тормозил бы телефон
    + ',.btn,.slideDrop,.durchip,.preset,.acc,.daytog,dialog .check,#evBack,#itBack,.dlg-x,.set-nav button.on,.tl-hab,.tl-card.now,.demo-bar,dialog select,dialog .dpick,dialog .tpick,.icon-btn.sm,.mini-sec';
  // кнопки, которые лежат прямо на фоне: гнут его так же сильно, как нижняя панель
  var FLOAT = '.toast,#menuBtn,#searchBtn,#today,#prev,#next,.quick input';
  var QUIET = FLOAT + ',.btn,.durchip,.preset,.acc,.daytog,dialog .check,#evBack,#itBack,.dlg-x,.set-nav button.on,.tl-hab,.demo-bar,dialog select,dialog .dpick,dialog .tpick,.icon-btn.sm';
  var svg = null, made = {}, order = [], raf = 0;

  function on() { return root.hasAttribute('data-glass'); }

  /* точка (X,Y) от центра скруглённого прямоугольника: глубина от края и направление наружу.
     Направление считаем по большему радиусу, чтобы на углах изгиб шёл плавной дугой */
  function edge(X, Y, w, h, r, R, out) {
    var ax = Math.abs(X), ay = Math.abs(Y), qx = ax - (w / 2 - r), qy = ay - (h / 2 - r), l;
    out.d = qx > 0 && qy > 0 ? r - Math.sqrt(qx * qx + qy * qy) : r - Math.max(qx, qy);
    qx = ax - (w / 2 - R); qy = ay - (h / 2 - R);
    if (qx > 0 && qy > 0) { l = Math.sqrt(qx * qx + qy * qy) || 1; out.x = qx / l; out.y = qy / l; }
    else if (qx > qy) { out.x = 1; out.y = 0; } else { out.x = 0; out.y = 1; }
    if (X < 0) out.x = -out.x;
    if (Y < 0) out.y = -out.y;
  }
  /* фаска — ширина изогнутого края: у панелей и окон узкая, у кнопок — почти до середины */
  function bandOf(w, h, e) { if (e && e.dataset.band) return +e.dataset.band; var s = Math.min(w, h); return Math.min(s * 0.36, 18); }

  /* карта смещений: у края пиксели берутся из глубины, поэтому фон там сжимается и зеркалится; внутри — без изменений */
  function lensMap(w, h, r, band) {
    var k = Math.min(1, 560 / Math.max(w, h)), W = Math.max(2, Math.round(w * k)), H = Math.max(2, Math.round(h * k));
    var c = document.createElement('canvas'), x = c.getContext('2d'), im = x.createImageData(W, H), d = im.data, i = 0, o = {};
    var R = Math.min(Math.max(r, band * 1.25), w / 2, h / 2);
    c.width = W; c.height = H;
    for (var py = 0; py < H; py++) for (var px = 0; px < W; px++) {
      edge((px + 0.5) / W * w - w / 2, (py + 0.5) / H * h - h / 2, w, h, r, R, o);
      var t = Math.min(1, Math.max(0, 1 - o.d / band)), m = 1 - Math.sqrt(1 - t * t);
      d[i++] = Math.round(127.5 - o.x * m * 127.5);
      d[i++] = Math.round(127.5 - o.y * m * 127.5);
      d[i++] = 128; d[i++] = 255;
    }
    x.putImageData(im, 0, 0);
    return c.toDataURL('image/png');
  }

  /* объём края: картинка из четырёх углов, CSS растягивает её по сторонам (border-image).
     Свет падает справа сверху и выходит слева снизу, поэтому ярче всего эти два угла */
  var rims = {};
  function rimImg(r, band, day, bright, quiet) {
    var key = r + '-' + Math.round(band) + '-' + day + (bright ? '-b' : quiet ? '-s' : '');
    if (rims[key]) return rims[key];
    var S = Math.max(r, Math.ceil(band)) + 1, N = 2, side = 2 * S + 2, W = side * N;
    var c = document.createElement('canvas'), x = c.getContext('2d'), im = x.createImageData(W, W), d = im.data, i = 0, o = {};
    c.width = c.height = W;
    function bell(v, at, wd) { v = (v - at) / wd; return Math.exp(-v * v); }
    // резкая граница снаружи и плавный спад внутрь — так выглядит блик на гнутом стекле
    function streak(v, at, a, b) { return v < at ? bell(v, at, a) : bell(v, at, b); }
    for (var py = 0; py < W; py++) for (var px = 0; px < W; px++) {
      edge((px + 0.5) / N - side / 2, (py + 0.5) / N - side / 2, side, side, r, Math.max(r, 1), o);
      var L = (o.x - o.y) * 0.7071, s = Math.abs(L), up = L > 0 ? 1 : 0.75;
      var sharp = Math.pow(s, 14) * up, soft = Math.pow(s, 4) * up, big = bright || band > 17 ? 1 : 0.45;
      var white = bell(o.d, 0.6, 0.7) * (0.26 + 0.74 * soft)                          // грань по самому краю
        + streak(o.d, band * 0.16, 0.9, band * 0.16) * 0.55 * sharp * big              // чёткий блик на углах
        + streak(o.d, band * 0.52, 0.7, band * 0.07) * 0.2 * Math.pow(s, 24) * up * big // второй, тоньше, глубже
        + bell(o.d, band * 0.2, band * 0.28) * 0.07;                                   // мягкий свет в толще
      var dark = bell(o.d, 2.1, 1) * (day ? 0.14 : 0.26) + bell(o.d, band * 0.55, band * 0.22) * (day ? 0.03 : 0.07);
      // у кнопок остаётся одна тонкая грань, без бликов внутри: иначе они похожи на пузыри
      if (quiet) { white = bell(o.d, 0.6, 0.7) * (0.13 + 0.42 * soft); dark = bell(o.d, 2.1, 1) * (day ? 0.08 : 0.16); }
      if (day) white *= 1.5;
      white = Math.min(1, white); dark = Math.min(1, dark) * (1 - white);
      var al = white + dark, v = al ? white / al : 0;
      d[i++] = Math.round(v * 255 + (1 - v) * (day ? 60 : 0)); d[i++] = Math.round(v * 255 + (1 - v) * (day ? 84 : 0)); d[i++] = Math.round(v * 255 + (1 - v) * (day ? 120 : 0));
      d[i++] = Math.round(al * 255 * Math.min(1, Math.max(0, o.d + 0.5)));
    }
    x.putImageData(im, 0, 0);
    return (rims[key] = 'url(' + c.toDataURL('image/png') + ') ' + S * N + ' / ' + S + 'px stretch');
  }
  function el(n, a) { var e = document.createElementNS(NS, n); Object.keys(a).forEach(function (k) { e.setAttribute(k, a[k]); }); return e; }
  /* линза у верхнего и нижнего края окна: строки, уезжая за край, растягиваются, как под лупой.
     Сдвиг только по вертикали, поэтому сбоку у полосы нет видимой границы */
  var EDGE = 30, STRIP = 84;
  function stripMap(w, r, low) {
    var W = Math.max(2, Math.round(Math.min(w, 560))), H = STRIP, c = document.createElement('canvas'), x = c.getContext('2d'), im = x.createImageData(W, H), d = im.data, i = 0;
    c.width = W; c.height = H;
    for (var py = 0; py < H; py++) for (var px = 0; px < W; px++) {
      var X = (px + 0.5) / W * w, y = (low ? H - py - 0.5 : py + 0.5), q = Math.max(0, r - Math.min(X, w - X));
      var t = Math.min(1, Math.max(0, 1 - (y - (r - Math.sqrt(Math.max(0, r * r - q * q)))) / EDGE)), m = t * t;
      d[i++] = 128; d[i++] = Math.round(127.5 + (low ? -m : m) * 127.5); d[i++] = 128; d[i++] = 255;
    }
    x.putImageData(im, 0, 0);
    return c.toDataURL('image/png');
  }
  function stripFilter(w, r, low) {
    var id = 'edge-' + w + '-' + r + (low ? '-b' : '-t');
    if (made[id]) return id;
    if (!svg) { svg = el('svg', { width: 0, height: 0, 'aria-hidden': 'true', style: 'position:absolute' }); document.body.append(svg); }
    var f = el('filter', { id: id, x: 0, y: 0, width: w, height: STRIP, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' });
    f.append(el('feImage', { href: stripMap(w, r, low), x: 0, y: 0, width: w, height: STRIP, preserveAspectRatio: 'none', result: 'm' }),
      el('feDisplacementMap', { 'in': 'SourceGraphic', in2: 'm', scale: EDGE * 0.84, xChannelSelector: 'R', yChannelSelector: 'G' }));
    svg.append(f); made[id] = f; order.push(id);
    return id;
  }
  function edges(d) {
    var w = d.clientWidth, h = d.clientHeight, b = d._edge;
    if (!w || !h) return;
    if (!b || b.parentNode !== d) {
      if (!b) { b = d._edge = document.createElement('div'); b.className = 'dlg-lens'; b.setAttribute('aria-hidden', 'true'); b.append(document.createElement('i'), document.createElement('i'), document.createElement('i')); }
      d.prepend(b);
    }
    if (!d._ends) {
      // листать некуда — линза у этого края не нужна: заголовок и кнопки в покое должны быть ровными
      d._ends = function () { var e = d._edge.classList; e.toggle('at-top', d.scrollTop < 2); e.toggle('at-end', d.scrollTop + d.clientHeight > d.scrollHeight - 2); };
      d.addEventListener('scroll', d._ends, { passive: true });
    }
    d._ends();
    var cs = getComputedStyle(d), r = Math.max(0, Math.round(parseFloat(cs.borderTopLeftRadius) || 0) - 1), key = [w, h, r, cs.paddingTop, cs.paddingLeft].join();
    if (b._k === key && (!LENS || made['edge-' + w + '-' + r + '-t'])) return;
    b._k = key;
    var pt = parseFloat(cs.paddingTop) || 0, bh = parseFloat(cs.height) || h;
    // точная высота с долями пикселя: округлённая вверх давала окну лишнюю прокрутку и полосу справа
    bh = cs.boxSizing === 'border-box' ? bh - parseFloat(cs.borderTopWidth) - parseFloat(cs.borderBottomWidth) : bh + pt + parseFloat(cs.paddingBottom);
    if (Math.abs(bh - h) < 1) h = bh;
    b.style.cssText = 'top:' + -pt + 'px;margin:' + -pt + 'px ' + -parseFloat(cs.paddingRight) + 'px ' + (pt - 1) + 'px ' + -parseFloat(cs.paddingLeft) + 'px;--h:' + h + 'px;--r:' + r + 'px';
    b.classList.toggle('flat', !LENS || h < STRIP * 2);
    if (LENS) { b.children[0].style.backdropFilter = 'url(#' + stripFilter(w, r, 0) + ')'; b.children[1].style.backdropFilter = 'url(#' + stripFilter(w, r, 1) + ')'; }
  }
  function filterFor(w, h, r, own, liquid) {
    var id = 'lens-' + w + '-' + h + '-' + r + (own ? '-' + own : '') + (liquid ? '-q' : '');
    if (made[id]) return id;
    if (!svg) { svg = el('svg', { width: 0, height: 0, 'aria-hidden': 'true', style: 'position:absolute' }); document.body.append(svg); }
    var band = own || bandOf(w, h), pull = band * (own ? 1.1 : liquid ? 2 : 1.7);
    var f = el('filter', { id: id, x: 0, y: 0, width: w, height: h, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' });
    f.append(el('feImage', { href: lensMap(w, h, r, band), x: 0, y: 0, width: w, height: h, preserveAspectRatio: 'none', result: 'm' }));
    function bend(k, name) { f.append(el('feDisplacementMap', { 'in': 'SourceGraphic', in2: 'm', scale: pull * 2 * k, xChannelSelector: 'R', yChannelSelector: 'G', result: name })); }
    if (!liquid) bend(1, 'all');
    else {
      [['r', 1.09, '1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0'], ['g', 1, '0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0'], ['b', 0.91, '0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0']].forEach(function (c) {
        bend(c[1], c[0] + '0');
        f.append(el('feColorMatrix', { 'in': c[0] + '0', type: 'matrix', values: c[2], result: c[0] }));
      });
      f.append(el('feBlend', { 'in': 'r', in2: 'g', mode: 'screen', result: 'rg' }), el('feBlend', { 'in': 'rg', in2: 'b', mode: 'screen' }));
    }
    svg.append(f); made[id] = f; order.push(id);
    // размеры меняются при повороте и изменении окна: старые фильтры не копим
    while (order.length > 40) { var old = order.shift(); made[old].remove(); delete made[old]; }
    return id;
  }
  function lens(e) { var put = measure(e); if (put) put(); }
  // сначала меряем, потом пишем стили: иначе браузер пересчитывал бы страницу на каждой кнопке
  function measure(e) {
    var w = e.offsetWidth, h = e.offsetHeight;
    if (!w || !h) return;
    var r = Math.round(Math.min(parseFloat(getComputedStyle(e).borderTopLeftRadius) || 0, w / 2, h / 2));
    var day = root.hasAttribute('data-day') ? 1 : 0, own = +e.dataset.band || 0, liquid = e.id === 'bottomNav' || e.matches(FLOAT), key = w + '-' + h + '-' + r + (own ? '-' + own : '') + (liquid ? '-q' : ''), bends = LENS && e.matches(SEL);
    if (e._lens === key + day && (!bends || made['lens-' + key])) return;
    e._lens = key + day;
    var rim = rimImg(r, Math.min(bandOf(w, h, e), Math.min(w, h) / 2 - 1), day, e.id === 'bottomNav' || e.id === 'navDrop' || e.classList.contains('slideDrop'), e.matches(QUIET));
    var bend = bends ? 'url(#' + filterFor(w, h, r, own, liquid) + ')' : '';
    return function () { e.style.setProperty('--rimg', rim); if (bend) e.style.setProperty('--lens', bend); };
  }
  var ro = window.ResizeObserver ? new ResizeObserver(function (l) { if (on()) l.forEach(function (x) { lens(x.target); if (x.target.open) edges(x.target); }); }) : null;
  function scan() {
    raf = 0;
    if (!on()) return;
    moveDrop();
    slideDrops();
    Array.prototype.forEach.call(document.querySelectorAll('dialog'), function (d) {
      if (!d._watch) {
        d._watch = true;
        new MutationObserver(plan).observe(d, { childList: true, subtree: true, attributes: true, attributeFilter: ['open', 'aria-pressed', 'aria-checked'] });
        if (ro) ro.observe(d);
      }
      if (d.open) edges(d);
    });
    var puts = [], fresh = [];
    Array.prototype.forEach.call(document.querySelectorAll(RIM), function (e) {
      var put = measure(e); if (put) puts.push(put);
      if (!e._seen) { e._seen = true; fresh.push(e); }
    });
    puts.forEach(function (f) { f(); });
    if (ro) fresh.forEach(function (e) { ro.observe(e); });
  }
  /* капля в переключателях и в полосе дней: едет от прежнего выбора к новому.
     Кнопки календарь создаёт заново, поэтому прежнее место помним отдельно */
  var SLIDE = [['.seg,.typeseg', 'button[aria-pressed=true],button[aria-checked=true]'], ['.strip2', '.sd.sel']], last = {};
  function slideDrops() {
    SLIDE.forEach(function (s) {
      Array.prototype.forEach.call(document.querySelectorAll(s[0]), function (box) {
        if (!box.offsetWidth) return;
        var sel = box.querySelector(s[1]), d = box.querySelector('.slideDrop');
        if (!sel) { if (d) d.remove(); return; }
        if (!d) { d = document.createElement('i'); d.className = 'slideDrop'; d.setAttribute('aria-hidden', 'true'); box.prepend(d); }
        var key = box.id || box.className, was = last[key], n = { i: Array.prototype.indexOf.call(box.querySelectorAll('button'), sel), x: sel.offsetLeft, y: sel.offsetTop, w: sel.offsetWidth, h: sel.offsetHeight };
        if (d._at && d._at.x === n.x && d._at.y === n.y && d._at.w === n.w && d._at.h === n.h) return;
        d._at = last[key] = n;
        d.style.width = n.w + 'px'; d.style.height = n.h + 'px'; d.style.transform = 'translate(' + n.x + 'px,' + n.y + 'px)';
        if (was && was.i !== n.i && !calm && d.animate) d.animate([
          { transform: 'translate(' + was.x + 'px,' + was.y + 'px)', width: was.w + 'px', scale: '1 1' },
          { scale: '1.04 .9', offset: 0.4 },
          { transform: 'translate(' + n.x + 'px,' + n.y + 'px)', width: n.w + 'px', scale: '1 1' }], { duration: 420, easing: 'cubic-bezier(.3,1.28,.4,1)' });
      });
    });
  }
  function plan() { if (!raf) raf = requestAnimationFrame(scan); }

  /* ---------- нижнее меню: значки, подпись раскрывается у выбранного ---------- */
  var nav = document.getElementById('bottomNav'), drop = null, shown = -1, hold = -1;
  function btns() { return Array.prototype.slice.call(nav.querySelectorAll('button')); }
  function picked() { var n = -1; btns().forEach(function (b, i) { if (b.getAttribute('aria-current') === 'page') n = i; }); return n; }
  // ширины считаем сразу конечные: кнопки, подпись и капля едут к ним одной и той же анимацией CSS
  function upright() { return getComputedStyle(nav).flexDirection === 'column'; }
  // ширина самого текста подписи. scrollWidth здесь нельзя: у раскрытой подписи он не меньше её нынешней ширины,
  // и с каждой перерисовкой кнопка вырастала на точку, пока не прижимала остальные
  function textWidth(e) {
    var g = document.createRange(), k = nav.getBoundingClientRect().width / nav.offsetWidth || 1;
    g.selectNodeContents(e);
    return g.getBoundingClientRect().width / k;
  }
  function layout(open) {
    if (upright()) {
      var ls = btns(), H = nav.clientHeight - 10, y = 5, bg = open < 0 ? H / ls.length : Math.min(64, H / ls.length + 10), sm = open < 0 ? bg : (H - bg) / (ls.length - 1);
      return ls.map(function (b, i) { var w = i === open ? bg : sm, o = { b: b, x: y, w: w, lw: 0 }; y += w; return o; });
    }
    var list = btns(), cs = getComputedStyle(nav), W = nav.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), x = parseFloat(cs.paddingLeft);
    var lw = open < 0 ? 0 : Math.ceil(textWidth(list[open].querySelector('span'))) + 1;
    var big = open < 0 ? W / list.length : Math.min(W - (list.length - 1) * 26, Math.max(64, 22 + 7 + lw + 30)), small = open < 0 ? big : (W - big) / (list.length - 1);
    return list.map(function (b, i) { var w = i === open ? big : small, o = { b: b, x: x, w: w, lw: i === open ? Math.min(lw, big - 22 - 7 - 14) : 0 }; x += w; return o; });
  }
  function moveDrop() {
    if (!nav || !on() || !nav.offsetWidth) return;
    if (!drop) { drop = document.createElement('i'); drop.id = 'navDrop'; drop.setAttribute('aria-hidden', 'true'); nav.prepend(drop); }
    var open = hold >= 0 ? hold : picked(), l = layout(open);
    l.forEach(function (o, i) {
      o.b.style.setProperty('--w', o.w.toFixed(1) + 'px'); o.b.style.setProperty('--lw', o.lw + 'px');
      o.b.classList.toggle('open', i === open);
    });
    drop.hidden = open < 0;
    if (open < 0) { shown = -1; return; }
    var up = upright();
    drop.style.width = up ? '' : l[open].w.toFixed(1) + 'px'; drop.style.height = up ? l[open].w.toFixed(1) + 'px' : '';
    drop.style.transform = 'translate' + (up ? 'Y(' : 'X(') + l[open].x.toFixed(1) + 'px)';
    if (shown < 0) requestAnimationFrame(function () { requestAnimationFrame(function () { nav.classList.add('ready'); }); });   // первый показ без разбега
    else if (shown !== open && !calm && drop.animate) {
      // в пути капля сплющивается, на месте чуть пружинит
      drop.animate([{ scale: '1 1' }, { scale: '1.05 .84', offset: 0.35 }, { scale: '.98 1.05', offset: 0.72 }, { scale: '1 1' }], { duration: 460, easing: 'ease-out' });
    }
    shown = open;
  }
  if (nav) {
    new MutationObserver(plan).observe(nav, { subtree: true, attributes: true, attributeFilter: ['aria-current'] });
    var x0 = null, dragging = false, skip = false;
    // под каким разделом палец: границы берём от итоговой раскладки, а не от кнопок на полпути
    var at = function (e) { return upright() ? e.clientY : e.clientX; };
    var under = function (cx) {
      var nr = nav.getBoundingClientRect(), x = cx - (upright() ? nr.top : nr.left), l = layout(shown), n = 0;
      l.forEach(function (o, i) { if (x >= o.x) n = i; });
      return n;
    };
    nav.addEventListener('pointerdown', function (e) {
      if (!on() || !drop || e.button) return;
      x0 = at(e); dragging = false; skip = false;
      nav.classList.add('press');
    });
    window.addEventListener('pointermove', function (e) {
      if (x0 == null) return;
      if (!dragging && Math.abs(at(e) - x0) < 8) return;
      dragging = true;
      var n = under(at(e));
      if (n !== hold) { hold = n; moveDrop(); }
    }, { passive: true });
    var up = function (e) {
      if (x0 == null) return;
      x0 = null; nav.classList.remove('press');
      if (!dragging) return;
      dragging = false; skip = true; setTimeout(function () { skip = false; }, 60);
      var hit = hold; hold = -1;
      if (e.type !== 'pointercancel' && hit >= 0 && hit !== picked()) { skip = false; btns()[hit].click(); skip = true; }
      moveDrop();
    };
    window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    // мышью: раздел раскрывается при наведении и сворачивается, когда курсор ушёл
    nav.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse' || x0 != null || !on() || !drop) return;
      var n = under(at(e));
      if (n !== shown) { hold = n; moveDrop(); }
    });
    nav.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse' && x0 == null && hold >= 0) { hold = -1; moveDrop(); } });
    // отпустили палец после перетаскивания: обычное нажатие по кнопке под ним уже не нужно
    nav.addEventListener('click', function (e) { if (skip) { e.stopPropagation(); e.preventDefault(); return; } hold = -1; plan(); }, true);
  }

  // календарь перерисовывает список дня целиком: новым кнопкам нужна своя линза до первого кадра
  var view = document.getElementById('view');
  if (view) new MutationObserver(scan).observe(view, { childList: true });
  var toasts = document.getElementById('toasts');
  if (toasts) new MutationObserver(scan).observe(toasts, { childList: true });
  new MutationObserver(plan).observe(root, { attributes: true, attributeFilter: ['data-glass', 'data-scene', 'data-day'] });
  // кнопки в панелях и окнах появляются и меняются по ходу дела
  Array.prototype.forEach.call(document.querySelectorAll('#topbar,#side,#right,#demoBar'), function (e) { new MutationObserver(plan).observe(e, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-pressed', 'aria-checked'] }); });
  // окна, которые создаются на ходу («Итоги недели»), тоже получают край
  new MutationObserver(plan).observe(document.body, { childList: true });
  window.addEventListener('resize', function () { nav && nav.classList.remove('ready'); shown = -1; plan(); });
  plan();
  window.CalGlass = { scan: scan };   // окна выбора зовут после открытия
})();
