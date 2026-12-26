/* Свой фон и стеклянная тема.
   Картинка хранится только на этом устройстве (в кэше браузера), а не в данных календаря:
   так она не раздувает синхронизацию и резервные копии. В настройках лежат только флажки. */
(function () {
  'use strict';
  var C = window.Cal;
  if (!C) return;
  var h = C.h;
  var KEY = new URL('user-bg', location.href).href, url = null;
  var layer = document.createElement('div'), dim = document.createElement('div');
  layer.id = 'bgLayer'; dim.id = 'bgDim';
  layer.setAttribute('aria-hidden', 'true'); dim.setAttribute('aria-hidden', 'true');
  document.body.prepend(dim); document.body.prepend(layer);

  function st() { var s = C.S.settings; s.bg = s.bg || { on: false, dim: 0.3 }; return s.bg; }

  // уменьшаем до разумного размера: большой снимок с телефона весит 5–10 МБ
  function shrink(file) {
    return new Promise(function (res, rej) {
      var img = new Image(), u = URL.createObjectURL(file);
      img.onload = function () {
        var k = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight));
        var c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(u);
        c.toBlob(function (b) { b ? res(b) : rej(new Error('Не удалось обработать картинку')); }, 'image/jpeg', 0.86);
      };
      img.onerror = function () { URL.revokeObjectURL(u); rej(new Error('Этот файл не открылся как картинка')); };
      img.src = u;
    });
  }
  function load() {
    if (!('caches' in window)) return Promise.resolve(null);
    return caches.open('calendar-user').then(function (c) { return c.match(KEY); }).then(function (r) { return r ? r.blob() : null; });
  }
  /* ---------- цвета с картинки ----------
     Считаем в OKLCH (светлота, насыщенность, оттенок): там одинаковая светлота и правда выглядит одинаково,
     поэтому любой оттенок с картинки можно сделать кнопкой, которую видно. В настройках лежат только числа. */
  function lab(r, g, b) {
    function f(v) { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
    r = f(r); g = f(g); b = f(b);
    var l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
  }
  function hex(L, c, hue) {
    var a = Math.cos(hue * Math.PI / 180), b = Math.sin(hue * Math.PI / 180);
    // насыщенность, которой на экране нет, понемногу убавляем
    for (;; c -= 0.005) {
      var x = Math.max(0, c), l = Math.pow(L + (0.3963377774 * a + 0.2158037573 * b) * x, 3), m = Math.pow(L - (0.1055613458 * a + 0.0638541728 * b) * x, 3), s = Math.pow(L - (0.0894841775 * a + 1.291485548 * b) * x, 3);
      var v = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
      if (x === 0 || v.every(function (q) { return q > -0.002 && q < 1.002; }))
        return '#' + v.map(function (q) { q = Math.min(1, Math.max(0, q)); q = q <= 0.0031308 ? q * 12.92 : 1.055 * Math.pow(q, 1 / 2.4) - 0.055; return ('0' + Math.round(q * 255).toString(16)).slice(-2); }).join('');
    }
  }
  function apart(a, b) { var d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; }
  function analyse(blob) {
    return new Promise(function (res) {
      var img = new Image(), u = URL.createObjectURL(blob);
      img.onerror = function () { URL.revokeObjectURL(u); res(null); };
      img.onload = function () {
        var W = 90, H = 90, c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
        c.width = W; c.height = H; x.drawImage(img, 0, 0, W, H); URL.revokeObjectURL(u);
        var d = x.getImageData(0, 0, W, H).data, bins = [], avg = [0, 0, 0], low = [0, 0, 0], nLow = 0, n = W * H, i, k;
        for (i = 0; i < 36; i++) bins.push([]);
        for (i = 0; i < n; i++) {
          var p = lab(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]), ch = Math.sqrt(p[1] * p[1] + p[2] * p[2]);
          for (k = 0; k < 3; k++) avg[k] += p[k] / n;
          if (i >= n * 0.82) { nLow++; for (k = 0; k < 3; k++) low[k] += p[k]; }
          if (ch > 0.04 && p[0] > 0.2) { var hu = (Math.atan2(p[2], p[1]) * 180 / Math.PI + 360) % 360; bins[Math.floor(hu / 10) % 36].push([hu, ch]); }
        }
        low = low.map(function (v) { return v / nLow; });
        // оттенки, которых на картинке заметно больше соседних
        var size = bins.map(function (b, j) { return bins[(j + 35) % 36].length * 0.6 + b.length + bins[(j + 1) % 36].length * 0.6; }), hues = [];
        size.map(function (v, j) { return [v, j]; }).sort(function (a, b) { return b[0] - a[0]; }).forEach(function (q) {
          var near = bins[(q[1] + 35) % 36].concat(bins[q[1]], bins[(q[1] + 1) % 36]);
          if (near.length < n * 0.006) return;
          var sx = 0, sy = 0; near.forEach(function (e) { sx += Math.cos(e[0] * Math.PI / 180) * e[1]; sy += Math.sin(e[0] * Math.PI / 180) * e[1]; });
          var hue = (Math.atan2(sy, sx) * 180 / Math.PI + 360) % 360;
          if (hues.some(function (z) { return apart(z.h, hue) < 34; })) return;
          near.sort(function (a, b) { return a[1] - b[1]; });
          hues.push({ h: hue, c: near[Math.floor(near.length * 0.85)][1], part: near.length / n });
        });
        // яркое пятно на спокойном фоне важнее, чем сам фон: мандарины на ёлке, закат над морем
        var main = hues[0];
        hues.forEach(function (z) { z.w = Math.pow(z.part, 0.4) * Math.pow(z.c, 1.8) * (0.5 + apart(z.h, main.h) / 180); });
        hues.sort(function (a, b) { return b.w - a.w; });
        var pal = hues.slice(0, 4).map(function (z) { return [Math.round(z.h), +z.c.toFixed(3), 0]; });
        if (main) [180, 120, 240].forEach(function (s) {
          var hue = Math.round(main.h + s) % 360;
          if ((s === 180 || pal.length < 3) && !pal.some(function (z) { return apart(z[0], hue) < 34; })) pal.push([hue, 0.14, 1]);
        });
        // почти без цвета: у снега берём лёгкий оттенок и контрастный к нему, к чёрно-белой картинке подойдёт любой
        if (!main) {
          var ac = Math.sqrt(avg[1] * avg[1] + avg[2] * avg[2]), ah = Math.round(Math.atan2(avg[2], avg[1]) * 180 / Math.PI + 360) % 360;
          pal = ac > 0.012 ? [[(ah + 180) % 360, 0.14, 1], [ah, 0.12, 0], [(ah + 120) % 360, 0.14, 1]] : [[70, 0.14, 2], [240, 0.12, 2], [22, 0.15, 2], [160, 0.12, 2]];
        }
        var r3 = function (v) { return +v.toFixed(3); };
        res({ pal: pal, avg: avg.map(r3), low: low.map(r3) });
      };
      img.src = u;
    });
  }
  // светлота кнопки по оттенку: жёлтый хорош светлым, синий и красный — темнее
  var LN = [[0, .72], [25, .68], [55, .77], [90, .85], [140, .83], [185, .84], [230, .79], [270, .74], [310, .74], [360, .72]];
  var LD = [[0, .52], [25, .51], [55, .57], [90, .57], [140, .52], [185, .52], [230, .52], [270, .5], [310, .5], [360, .52]];
  function at(t, x) { for (var i = 1; i < t.length; i++) if (x <= t[i][0]) { var a = t[i - 1], b = t[i]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); } return t[0][1]; }
  function tone(z, day) { return [at(day ? LD : LN, +z[0] || 0), Math.min(0.18, Math.max(0.13, (+z[1] || 0) * 1.25)), +z[0] || 0]; }
  function paletteOk(b) { return b.on && Array.isArray(b.pal) && Array.isArray(b.avg) && Array.isArray(b.low); }
  function tinted(b) { return b.on && (b.pick === 'auto' || typeof b.pick === 'number'); }
  // какой цвет взять самому: первый, который не сольётся ни с картинкой в целом, ни с низом, где стоит плюс
  function best(b, day) {
    var veil = [day ? 0.95 : 0.15, 0, 0], k = b.dim == null ? 0.3 : b.dim;
    for (var i = 0; i < b.pal.length; i++) {
      var t = tone(b.pal[i], day), v = [t[0], t[1] * Math.cos(t[2] * Math.PI / 180), t[1] * Math.sin(t[2] * Math.PI / 180)];
      var seen = [b.avg, b.low].every(function (p) { var s = 0; p.forEach(function (q, j) { var e = q + (veil[j] - q) * k - v[j]; s += e * e; }); return Math.sqrt(s) > 0.2; });
      if (seen) return i;
    }
    return 0;
  }
  function colorsFor(b, day) {
    var i = b.pick === 'auto' ? best(b, day) : Math.min(b.pick, b.pal.length - 1), t = tone(b.pal[i], day), n = tone(b.pal[i ? 0 : 1] || [t[2] + 60, 0.14], day);
    // панели — в спокойный общий оттенок картинки; у серой картинки они серые
    var hue = (Math.atan2(b.avg[2], b.avg[1]) * 180 / Math.PI + 360) % 360, m = Math.min(1, Math.sqrt(b.avg[1] * b.avg[1] + b.avg[2] * b.avg[2]) / 0.04);
    return day ? { bg: hex(0.95, 0.015 * m, hue), panel: '#ffffff', ink: hex(0.25, 0.03 * m, hue), line: hex(0.87, 0.02 * m, hue), accent: hex(t[0], t[1], t[2]), a2: hex(n[0], n[1], n[2]) } :
      { bg: hex(0.155, 0.018 * m, hue), panel: hex(0.21, 0.026 * m, hue), ink: hex(0.97, 0.007 * m, hue), line: hex(0.33, 0.032 * m, hue), accent: hex(t[0], t[1], t[2]), a2: hex(n[0], n[1], n[2]) };
  }
  function plain(b) { return b.pal.length > 0 && b.pal[0][2] === 2; }   // чёрно-белая: сами цвет не меняем, только предлагаем
  // светлую картинку ночью притемняем, тёмную днём высветляем — иначе мелкий текст на ней не прочесть
  function autoDim(b, day) {
    var L = b.avg[0], k = day ? (0.78 - L) / (0.95 - L) : (L - 0.42) / (L - 0.155);
    b.dim = Math.round(Math.min(0.7, Math.max(day ? 0.2 : 0.3, k || 0)) * 20) / 20; b.dimAuto = true;
  }
  function isDay() { return document.documentElement.hasAttribute('data-day'); }
  // цвета темы запоминаем, чтобы «Как в теме» и «Убрать фон» вернули их
  function setPick(pick, day) {
    var b = st(), s = C.S.settings;
    if (!tinted(b)) b.prev = Object.assign({}, s.colors);
    b.pick = pick;
    if (tinted(b) && paletteOk(b) && b.pal.length) s.colors = colorsFor(b, day);
    else if (b.prev) s.colors = Object.assign({}, b.prev);
  }
  function redraw() { C.save(); C.render(); if (api.changed) api.changed(); }
  // день/ночь при своём фоне: оттенки те же, светлота другая
  function flip(day, theme) {
    var b = st();
    if (!tinted(b) || !paletteOk(b) || !b.pal.length) return false;
    if (b.dimAuto) autoDim(b, day);
    b.prev = Object.assign({}, theme); C.S.settings.colors = colorsFor(b, day);
    return true;
  }
  var NAMES = [[15, 'розовый'], [42, 'красный'], [78, 'оранжевый'], [115, 'жёлтый'], [165, 'зелёный'], [210, 'бирюзовый'], [240, 'голубой'], [282, 'синий'], [325, 'фиолетовый'], [361, 'розовый']];
  function nameOf(hue) { return NAMES.filter(function (x) { return hue < x[0]; })[0][1]; }

  /* ---------- новогодние фоны ----------
     Картинки: wp-<имя>-p.webp для телефона, wp-<имя>-d.webp для компьютера. shade — затемнение поверх картинки:
     под расписанием темнее, у края светлее. */
  var VER = (/[?&]v=(\w+)/.exec((document.currentScript || {}).src || '') || [])[1] || '1';
  var wide = window.matchMedia ? window.matchMedia('(min-width: 761px)') : { matches: false };
  function g(rgb, st) { return 'linear-gradient(' + st.map(function (x) { return 'rgba(' + rgb + ',' + x[0] + ') ' + x[1] + '%'; }).join(',') + ')'; }
  var SCENES = {
    fir: { pic: 1, shade: g('5,16,12', [[.1, 0], [.25, 55], [.5, 72], [.32, 86], [.05, 100]]) },
    aurora: { pic: 1, shade: g('6,10,20', [[.05, 0], [.2, 50], [.5, 72], [.36, 84], [0, 100]]) },
    velvet: { pic: 1, shade: g('20,6,10', [[0, 0], [.1, 60], [.3, 80], [0, 100]]) },
    cabin: { pic: 1, shade: g('6,10,20', [[.45, 0], [.7, 35], [.76, 62], [.72, 80], [.2, 88], [.05, 100]]), shadeWide: g('6,10,20', [[.3, 0], [.15, 100]]) },
    city: { pic: 1, shade: g('6,10,20', [[0, 0], [.1, 55], [.45, 72], [.35, 84], [0, 100]]) },
    snow: { pic: 1, shade: g('6,13,28', [[0, 0], [.1, 45], [.42, 72], [.3, 86], [0, 100]]), shadeWide: g('6,13,28', [[0, 0], [.2, 100]]) },
    berry: { pic: 1, shade: g('8,16,30', [[.62, 0], [.62, 45], [.64, 72], [.45, 86], [.15, 100]]), shadeWide: g('8,16,30', [[.58, 0], [.55, 100]]) },
    frost: { pic: 1, shade: g('244,248,253', [[.4, 0], [.54, 22], [.5, 75], [.15, 100]]), shadeWide: g('244,248,253', [[.4, 0], [.5, 100]]) },
    linen: { pic: 1, shade: g('250,245,236', [[.5, 0], [.45, 25], [.3, 75], [.1, 100]]), shadeWide: g('250,245,236', [[.4, 0], [.4, 100]]) },
    pearl: { pic: 1, shade: g('250,247,241', [[.35, 0], [.35, 75], [.1, 100]]) },
    spring: { pic: 1, shade: g('244,249,253', [[.45, 0], [.4, 25], [.3, 75], [.1, 100]]) }
  };
  var shown = '';
  function scene(id) {
    var s = SCENES[id], key = s ? id + (s.pic && wide.matches ? '-d' : '-p') : '';
    var root = document.documentElement;
    if (s) { root.setAttribute('data-scene', id); root.setAttribute('data-bg', ''); dim.style.opacity = '0'; } else root.removeAttribute('data-scene');
    if (key === shown) return;
    shown = key;
    layer.style.backgroundImage = !s ? (url ? 'url("' + url + '")' : '') : s.css ||
      (wide.matches && s.shadeWide || s.shade) + ',url("' + new URL('wp-' + key + '.webp?v=' + VER, document.baseURI).href + '")';
  }
  if (wide.addEventListener) wide.addEventListener('change', function () { apply(); });

  function apply() {
    var b = st(), on = b.on;
    if (!on && SCENES[C.S.settings.scene]) { scene(C.S.settings.scene); return; }
    scene('');
    document.documentElement.toggleAttribute('data-bg', !!(on && url));
    dim.style.opacity = String(b.dim == null ? 0.3 : b.dim);
    if (on && !url) {
      load().then(function (blob) {
        if (!blob) { if (tinted(b) && b.prev) C.S.settings.colors = Object.assign({}, b.prev); b.pick = ''; b.on = false; redraw(); return; }
        url = URL.createObjectURL(blob);
        layer.style.backgroundImage = 'url("' + url + '")';
        document.documentElement.setAttribute('data-bg', '');
        // картинку поставили до того, как календарь научился брать с неё цвета
        if (!paletteOk(b)) analyse(blob).then(function (a) { if (a && b.on) { Object.assign(b, a); if (!b.pick) setPick(plain(b) ? 'theme' : 'auto', isDay()); redraw(); } });
      });
    }
  }
  function setImage(file) {
    var found;
    return shrink(file).then(function (blob) { return analyse(blob).then(function (a) { found = a; return blob; }); }).then(function (blob) {
      return caches.open('calendar-user').then(function (c) { return c.put(KEY, new Response(blob, { headers: { 'Content-Type': 'image/jpeg' } })); }).then(function () {
        if (url) URL.revokeObjectURL(url);
        url = URL.createObjectURL(blob);
        layer.style.backgroundImage = 'url("' + url + '")';
        C.S.settings.scene = ''; shown = '';
        document.documentElement.removeAttribute('data-scene');
        var b = st(), day = isDay(), keep = b.on && b.pick === 'theme' && !(paletteOk(b) && plain(b));
        if (!b.on) b.pick = '';
        b.on = true;
        Object.assign(b, found || { pal: [] });
        if (found) autoDim(b, day);
        setPick(keep || !found || plain(b) ? 'theme' : 'auto', day);
        redraw();
      });
    });
  }
  function clear() {
    var b = st();
    if (tinted(b) && b.prev) C.S.settings.colors = Object.assign({}, b.prev);
    b.on = false; b.pick = ''; delete b.pal; delete b.prev;
    if (url) { URL.revokeObjectURL(url); url = null; }
    layer.style.backgroundImage = '';
    if ('caches' in window) caches.open('calendar-user').then(function (c) { return c.delete(KEY); });
    redraw();
  }

  /* блок в настройках темы */
  function block() {
    var b = st();
    var file = h('input', { type: 'file', accept: 'image/*', hidden: true });
    var status = h('span', { class: 'mute small' });
    var pick = h('button', { type: 'button', class: 'btn', onclick: function () { file.click(); } });
    var del = h('button', { type: 'button', class: 'btn' }, 'Убрать фон');
    var thumb = h('span', { class: 'bg-thumb' });
    var range = h('input', { type: 'range', min: 0, max: 80, step: 5, value: Math.round((b.dim == null ? 0.3 : b.dim) * 100), 'aria-label': 'Затемнение фона' });
    var rangeVal = h('span', { class: 'mute small' });
    function paint() {
      var has = !!(st().on && url);
      pick.textContent = has ? 'Сменить картинку…' : 'Выбрать картинку…';
      del.hidden = !has;
      thumb.style.backgroundImage = has ? 'url("' + url + '")' : '';
      thumb.hidden = !has;
      dimRow.hidden = !has;
      paintHues(has);
      range.value = Math.round((st().dim == null ? 0.3 : st().dim) * 100);
      rangeVal.textContent = range.value + '%';
    }
    file.addEventListener('change', function () {
      var f = file.files[0];
      file.value = '';
      if (!f) return;
      status.textContent = 'Обрабатываю картинку…';
      setImage(f).then(function () { status.textContent = ''; paint(); }, function (e) { status.textContent = e.message; });
    });
    del.addEventListener('click', function () { clear(); paint(); });
    range.addEventListener('input', function () { st().dim = +range.value / 100; st().dimAuto = false; apply(); paint(); });
    range.addEventListener('change', function () { C.save(); });
    var dimRow = h('label', { class: 'bg-dim' }, 'Затемнение фона', range, rangeVal);
    /* цвет кнопок: сам, один из цветов картинки, контрастный или из темы */
    var hueRow = h('div', { class: 'bg-hues', role: 'group', 'aria-label': 'Цвет кнопок' });
    function paintHues(has) {
      var b = st();
      hueRow.hidden = !has || !paletteOk(b);
      if (hueRow.hidden) return;
      var day = isDay(), auto = b.pal.length && !plain(b) ? tone(b.pal[best(b, day)], day) : 0;
      function choice(pick, cls, kids, more) {
        return h('button', Object.assign({ type: 'button', class: cls + (b.pick === pick ? ' on' : ''), 'aria-pressed': b.pick === pick ? 'true' : 'false',
          onclick: function () { setPick(pick, isDay()); redraw(); paint(); var on = hueRow.querySelector('[aria-pressed=true]'); if (on) on.focus({ preventScroll: true }); } }, more || {}), kids);
      }
      hueRow.replaceChildren(h('b', null, 'Цвет кнопок'),
        h('div', { class: 'bg-hue-list' },
          auto ? choice('auto', 'btn', [h('i', { style: 'background:' + hex(auto[0], auto[1], auto[2]) }), 'Авто']) : null,
          b.pal.map(function (z, i) {
            var t = tone(z, day), n = (z[2] === 2 ? 'Подойдёт: ' : z[2] ? 'Контрастный: ' : 'С картинки: ') + nameOf(t[2]);
            return choice(i, 'bg-hue', null, { style: '--h:' + hex(t[0], t[1], t[2]), title: n, 'aria-label': n });
          }),
          choice('theme', 'btn', 'Как в теме')),
        h('p', { class: 'mute small' }, !auto ? 'Картинка почти без цвета, поэтому к ней подойдёт любой из этих.' : 'Цвета взяты с картинки, к ним добавлены контрастные. Панели подстраиваются сами.'));
    }
    var wrap = h('div', { class: 'bg-block' },
      h('div', { class: 'cs-row' }, thumb, pick, del, file, status),
      hueRow, dimRow,
      h('p', { class: 'mute small', style: 'margin:4px 0 0' }, 'Картинка хранится только на этом устройстве.'));
    if (!url && st().on) load().then(function (blob) { if (blob && !url) { url = URL.createObjectURL(blob); if (!shown) layer.style.backgroundImage = 'url("' + url + '")'; } paint(); });
    paint();
    return wrap;
  }

  var api = window.CalBg = { apply: apply, block: block, set: setImage, clear: clear, flip: flip, tinted: function () { return tinted(st()); } };
  apply();
})();
