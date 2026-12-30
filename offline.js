/* Офлайн-индикатор: показывает плашку, когда нет сети. Данные лежат на устройстве, приложение работает без интернета.
   На сайте сеть видна по navigator.onLine. В Android-приложении WebView всегда считает себя «онлайн»,
   поэтому там состояние берётся из модуля Network (Capacitor). */
(function () {
  'use strict';
  var pill = document.createElement('div');
  pill.id = 'offlinePill';
  pill.setAttribute('role', 'status');
  pill.hidden = true;
  pill.innerHTML = '<i aria-hidden="true"></i><span>Нет сети — работаю офлайн</span>';
  document.body.appendChild(pill);
  var was = true;
  function set(on) {
    pill.hidden = on;
    document.documentElement.classList.toggle('offline', !on);
    if (on && !was && window.Cal && Cal.toast) Cal.toast('Сеть снова есть');
    was = on;
  }
  var Cap = window.Capacitor, Net = Cap && Cap.isNativePlatform && Cap.isNativePlatform() && Cap.Plugins && Cap.Plugins.Network;
  if (Net) {
    /* Android говорит «связь есть», только если достучался до серверов Google. Бывает, что мобильный интернет
       работает, а Google закрыт или не отвечает. Поэтому, когда сеть вроде подключена, спрашиваем свой сайт. */
    var PING = 'https://prosto-skazhite-kogda.ru/news.json', text = pill.querySelector('span'), turn = 0, timer = 0;
    var ping = function () {
      var ctl = new AbortController(), t = setTimeout(function () { ctl.abort(); }, 6000);
      return fetch(PING + '?ping=' + Date.now(), { mode: 'no-cors', cache: 'no-store', signal: ctl.signal })
        .then(function () { clearTimeout(t); return true; }, function () { clearTimeout(t); return false; });
    };
    var check = function (s) {
      var my = ++turn;
      clearTimeout(timer);
      if (s.connected) return set(true);
      if (!s.connectionType || s.connectionType === 'none') { text.textContent = 'Нет сети — работаю офлайн'; return set(false); }
      ping().then(function (ok) {
        if (my !== turn) return;                       // пока спрашивали, сеть успела поменяться
        text.textContent = 'Интернет не отвечает — работаю офлайн';
        set(ok);
        if (!document.hidden) timer = setTimeout(ask, 30000);
      });
    };
    var ask = function () { Net.getStatus().then(check).catch(function () {}); };
    ask();
    Net.addListener('networkStatusChange', check);
    document.addEventListener('visibilitychange', function () { if (document.hidden) clearTimeout(timer); else ask(); });
    return;
  }
  function sync() { set(navigator.onLine); }
  window.addEventListener('online', sync);
  window.addEventListener('offline', sync);
  sync();

  /* Настройки → «Работа без интернета»: готов ли сайт открыться без сети */
  var C = window.Cal;
  if (!C || !C.extra) return;
  function status() {
    if (!('serviceWorker' in navigator) || !window.caches) return Promise.resolve('Этот браузер не умеет сохранять сайт для работы без сети.');
    if (location.protocol === 'file:') return Promise.resolve('Открыто из файла: без сети работает только по адресу https.');
    return navigator.serviceWorker.getRegistration().then(function (reg) {
      if (!reg) return 'Не готов: браузер не дал включить офлайн-режим' + (window.__swErr ? ' (' + window.__swErr + ')' : '') + '. Обновите страницу с интернетом.';
      return caches.keys().then(function (ks) {
        var k = ks.filter(function (x) { return /^calendar-v/.test(x); }).sort().pop();
        return k ? caches.open(k).then(function (c) { return c.keys(); }).then(function (list) {
          var ok = list.length >= 20 && navigator.serviceWorker.controller;
          return ok ? 'Готово: сайт откроется и без интернета (сохранено файлов: ' + list.length + ').' : 'Почти готово: сохранено файлов: ' + list.length + '. Обновите страницу с интернетом и подождите пару секунд.';
        }) : 'Сохраняю сайт для работы без сети… Обновите страницу через пару секунд.';
      });
    }).catch(function (e) { return 'Не удалось проверить: ' + (e && e.message || e); });
  }
  C.extra.push(function () {
    var line = C.h('div', { class: 'small', style: 'margin:6px 0 0' }, 'Проверяю…');
    status().then(function (t) { line.textContent = t; });
    return C.h('div', { class: 'set-sec' }, C.h('h3', null, 'Работа без интернета'),
      C.h('p', { class: 'mute small', style: 'margin-top:0' }, 'Календарь сохраняется в браузере при первом открытии с интернетом. Потом он открывается и без сети; не работают только синхронизация с Google и облаком — они догонят, когда сеть вернётся.'),
      line);
  });
})();
