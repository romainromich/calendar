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
  function apply() {
    var b = st(), on = b.on;
    document.documentElement.toggleAttribute('data-bg', !!(on && url));
    dim.style.opacity = String(b.dim == null ? 0.3 : b.dim);
    if (on && !url) {
      load().then(function (blob) {
        if (!blob) { b.on = false; C.save(); return; }
        url = URL.createObjectURL(blob);
        layer.style.backgroundImage = 'url("' + url + '")';
        document.documentElement.setAttribute('data-bg', '');
      });
    }
  }
  function setImage(file) {
    return shrink(file).then(function (blob) {
      return caches.open('calendar-user').then(function (c) { return c.put(KEY, new Response(blob, { headers: { 'Content-Type': 'image/jpeg' } })); }).then(function () {
        if (url) URL.revokeObjectURL(url);
        url = URL.createObjectURL(blob);
        layer.style.backgroundImage = 'url("' + url + '")';
        st().on = true;
        C.save(); apply();
      });
    });
  }
  function clear() {
    st().on = false;
    if (url) { URL.revokeObjectURL(url); url = null; }
    layer.style.backgroundImage = '';
    if ('caches' in window) caches.open('calendar-user').then(function (c) { return c.delete(KEY); });
    C.save(); apply();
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
    var glass = h('input', { type: 'checkbox', checked: !!C.S.settings.glass });
    function paint() {
      var has = !!(st().on && url);
      pick.textContent = has ? 'Сменить картинку…' : 'Выбрать картинку…';
      del.hidden = !has;
      thumb.style.backgroundImage = has ? 'url("' + url + '")' : '';
      thumb.hidden = !has;
      dimRow.hidden = !has;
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
    range.addEventListener('input', function () { st().dim = +range.value / 100; apply(); paint(); });
    range.addEventListener('change', function () { C.save(); });
    glass.addEventListener('change', function () { C.S.settings.glass = glass.checked; C.save(); C.render(); });
    var dimRow = h('label', { class: 'bg-dim' }, 'Затемнение фона', range, rangeVal);
    var wrap = h('div', { class: 'bg-block' },
      h('div', { class: 'cs-row' }, thumb, pick, del, file, status),
      dimRow,
      h('label', { class: 'check', title: 'Панели становятся полупрозрачными, сквозь них виден размытый фон' }, glass, ' Стеклянные панели'),
      h('p', { class: 'mute small', style: 'margin:4px 0 0' }, 'Картинка хранится только на этом устройстве. Стекло лучше всего смотрится со своим фоном.'));
    if (!url && st().on) load().then(function (blob) { if (blob && !url) { url = URL.createObjectURL(blob); layer.style.backgroundImage = 'url("' + url + '")'; } paint(); });
    paint();
    return wrap;
  }

  apply();
  window.CalBg = { apply: apply, block: block, set: setImage, clear: clear };
})();
