/* Переезд на новый адрес. Браузер хранит данные отдельно для каждого адреса, поэтому
   старый сайт показывает баннер и передаёт записи новому через часть ссылки после «#»
   (она не уходит на сервер). Новый адрес принимает их до запуска календаря.
   Сменили адрес ещё раз (свой домен) — поменяйте HOME: баннер появится на всех старых. */
(function () {
  'use strict';
  var HOME = 'https://prosto-skazhite-kogda.ru/app/';
  var KEYS = ['calendar.v1', 'calendar.cloud', 'calendar.cloud.base', 'calendar.srvtoken', 'calendar.gtoken', 'calendar.remindOff', 'calendar.pdConsent'];
  var OUT = 'calendar.movedOut', IN = 'calendar.movedIn', LATER = 'calendar.moveLater';
  // Перенос принимается только при переходе со старых адресов. Ссылку #move=… может собрать кто угодно
  // и вложить в неё свой ключ сервера и синхронизации: открытая из чата, она не должна ничего менять.
  var OLD = ['https://romainromich.github.io', 'https://romainromich-calendar-7779.twc1.net'];
  var ls; try { ls = window.localStorage; } catch (e) { return; }
  var home = new URL(HOME);

  function enc(s) { return btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function dec(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return decodeURIComponent(escape(atob(s))); }
  function hasReal(raw) {
    try {
      var d = JSON.parse(raw || 'null'), real = function (a) { return (a || []).some(function (x) { return !x.demo; }); };
      return !!d && (real(d.events) || real(d.tasks) || real(d.habits));
    } catch (e) { return false; }
  }

  /* ---------- приём: выполняется в <head>, до app.js ---------- */
  var m = /[#&]move=([A-Za-z0-9_-]+)/.exec(location.hash);
  if (m) {
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* старый браузер */ }
    try {
      var from = ''; try { from = new URL(document.referrer).origin; } catch (e) { /* перехода не было */ }
      if (OLD.indexOf(from) < 0) throw new Error('foreign');
      var pack = JSON.parse(dec(m[1]));
      if (pack.from && OLD.indexOf(pack.from) < 0) throw new Error('foreign');
      if (!pack || pack.app !== 'calendar' || !pack.keys) throw new Error('bad');
      var go = !hasReal(ls.getItem('calendar.v1')) ||
        confirm('На этом адресе уже есть записи. Заменить их данными со старого сайта?\n\nОтмена — оставить как есть.');
      if (go) {
        Object.keys(pack.keys).forEach(function (k) {
          if (KEYS.indexOf(k) < 0) return;
          var v = pack.keys[k];
          if (v === null) ls.removeItem(k); else ls.setItem(k, v);
        });
        ls.setItem(IN, String(Date.now()));
        try { sessionStorage.setItem(IN, '1'); } catch (e) { /* нет */ }
      }
    } catch (e) {
      try { sessionStorage.setItem(IN, e && e.message === 'foreign' ? 'foreign' : 'err'); } catch (e2) { /* нет */ }
    }
  }

  function onReady(fn) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn); else fn(); }

  onReady(function () {
    var flag; try { flag = sessionStorage.getItem(IN); sessionStorage.removeItem(IN); } catch (e) { flag = null; }
    if (flag) setTimeout(function () {
      var C = window.Cal;
      if (C && C.toast) C.toast(flag === 'foreign' ? 'Ссылка переноса открыта не со старого сайта календаря, поэтому записи не тронуты.' : flag === 'err' ? 'Не получилось перенести данные. Скачайте резервную копию на старом сайте и загрузите её здесь.' : 'Данные перенесены. Добавьте этот адрес на главный экран вместо старого.');
    }, 600);
    banner();
  });

  /* ---------- отправка: баннер на старом адресе ---------- */
  function banner() {
    var host = location.hostname;
    if (location.protocol !== 'https:' || host === home.hostname || host === 'www.' + home.hostname || host === 'localhost' || /^127\.|^\[?::1/.test(host)) return;
    var done = ls.getItem(OUT);
    try { if (!done && sessionStorage.getItem(LATER)) return; } catch (e) { /* нет */ }

    var box = document.createElement('div');
    box.id = 'moveBanner';
    box.setAttribute('role', 'region');
    box.setAttribute('aria-label', 'Календарь переехал');
    var t = document.createElement('div');
    t.innerHTML = '<b>Календарь переехал на новый адрес</b><span>' + home.hostname + '</span>' +
      (done ? '<span>Данные уже перенесены. Открывайте календарь там и добавьте его на главный экран.</span>'
            : '<span>Здесь он больше не обновляется. Нажмите «Перенести» — откроется новый адрес вместе с вашими записями.</span>');
    var act = document.createElement('div');
    act.className = 'mv-act';
    var go = btn(done ? 'Открыть новый адрес' : 'Перенести данные', 'btn primary', function () { done ? open(HOME) : send(); });
    act.append(go);
    if (done) act.append(btn('Перенести ещё раз', 'btn', send));
    else act.append(btn('Позже', 'btn', function () { try { sessionStorage.setItem(LATER, '1'); } catch (e) { /* нет */ } box.remove(); }));
    box.append(t, act);
    document.body.append(box);
  }
  function btn(text, cls, fn) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = cls; b.textContent = text; b.onclick = fn;
    return b;
  }
  function open(url) { location.href = url; }
  function send() {
    var C = window.Cal;
    try { if (C && C.save) C.save(); } catch (e) { /* сохраним что есть */ }
    var keys = {};
    KEYS.forEach(function (k) { keys[k] = ls.getItem(k); });
    ls.setItem(OUT, String(Date.now()));
    open(HOME + '#move=' + enc(JSON.stringify({ app: 'calendar', v: 1, at: Date.now(), from: location.origin, keys: keys })));
  }

  window.CalMove = { HOME: HOME, enc: enc, dec: dec };
})();
