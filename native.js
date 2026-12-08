/* Мост к возможностям телефона. Работает только внутри приложения (Capacitor, Android);
   на сайте сразу выходит и ничего не меняет — код у сайта и приложения общий.
   Что даёт приложению:
   1) данные дублируются в нативное хранилище и восстанавливаются, если WebView их потерял;
   2) напоминания ставятся в систему заранее и приходят, даже когда приложение закрыто;
   3) голосовой ввод через распознавание речи Android (у WebView своего нет);
   4) резервная копия — через «Поделиться» вместо скачивания файла;
   5) вход в Google нативным окном (в WebView Google вход запрещает);
   6) кнопка «Назад» закрывает окна и меню, а не приложение; цвет строки состояния — как у темы. */
(function () {
  'use strict';
  var Cap = window.Capacitor;
  if (!Cap || typeof Cap.isNativePlatform !== 'function' || !Cap.isNativePlatform()) return;
  var P = Cap.Plugins || {};
  var N = window.CalNative = { platform: Cap.getPlatform() };
  document.documentElement.classList.add('native');

  /* ---------- 1. хранилище ---------- */
  var ls = window.localStorage, MAIN = 'calendar.v1', MIRROR = /^calendar\./;
  var hadLocal = false;
  try { hadLocal = !!ls.getItem(MAIN); } catch (e) { /* хранилище недоступно */ }
  var Pref = P.Preferences, proto = Storage.prototype, oSet = proto.setItem, oRem = proto.removeItem;
  var pending = {}, flushT = null, ready = false;
  function queue(k, v) {
    pending[k] = v;
    if (k === MAIN) planReminders();
    if (!ready) return;                          // пока не проверили, что восстанавливать нечего, — ничего не пишем
    clearTimeout(flushT); flushT = setTimeout(flush, 400);
  }
  function flush() {
    if (!Pref) return;
    var p = pending; pending = {};
    Object.keys(p).forEach(function (k) {
      (p[k] === null ? Pref.remove({ key: k }) : Pref.set({ key: k, value: p[k] })).catch(function () { /* не критично */ });
    });
  }
  if (Pref) {
    proto.setItem = function (k, v) { oSet.call(this, k, v); if (this === ls && MIRROR.test(k)) queue(k, String(v)); };
    proto.removeItem = function (k) { oRem.call(this, k); if (this === ls && MIRROR.test(k)) queue(k, null); };
    document.addEventListener('visibilitychange', function () { if (document.hidden && ready) { clearTimeout(flushT); flush(); } });
    // WebView потерял данные, а в нативном хранилище они есть: возвращаем и перезапускаем страницу
    Pref.get({ key: MAIN }).then(function (r) {
      if (!hadLocal && r && r.value) {
        return Pref.keys().then(function (res) {
          return Promise.all((res.keys || []).filter(function (k) { return MIRROR.test(k); }).map(function (k) {
            return Pref.get({ key: k }).then(function (x) { if (x && x.value != null) oSet.call(ls, k, x.value); });
          }));
        }).then(function () { pending = {}; location.reload(); });
      }
      ready = true;
      // копии ещё нет (первый запуск новой версии) — кладём всё, что уже есть
      if (!(r && r.value) && hadLocal) {
        for (var i = 0; i < ls.length; i++) { var k = ls.key(i); if (MIRROR.test(k) && !(k in pending)) pending[k] = ls.getItem(k); }
      }
      flush();
      return null;
    }).catch(function () { ready = true; });
  }

  /* ---------- 2. напоминания ---------- */
  var LN = P.LocalNotifications, CHANNEL = 'reminders', ACTIONS = 'cal-rem', DAYS = 7, MAX = 60;
  function nid(s) { var x = 0; for (var i = 0; i < s.length; i++) x = (x * 31 + s.charCodeAt(i)) | 0; return (Math.abs(x) % 2000000000) + 1; }
  function C() { return window.Cal; }
  function enabled() { var c = C(); return !!(c && c.S && c.S.settings.notify); }
  var planT = null;
  function planReminders() { clearTimeout(planT); planT = setTimeout(reschedule, 1500); }

  function collect() {
    var c = C(), now = Date.now(), base = new Date(), list = [];
    base = new Date(base.getFullYear(), base.getMonth(), base.getDate());
    for (var i = 0; i <= DAYS; i++) {
      var key = c.ymd(c.addDays(base, i)), d = c.parseYmd(key);
      c.eventsOn(key, true).forEach(function (e) {
        if (e._cont || e._m.demo) return;
        var st = new Date(d.getFullYear(), d.getMonth(), d.getDate(), e.allDay ? 9 : Math.floor(e.start / 60), e.allDay ? 0 : e.start % 60).getTime();
        if (e.travel && !e.allDay) {
          var trig = st - (e.travel + c.leaveBuf()) * 60000;
          if (trig > now) {
            var wh = e.place ? c.remNote(e).body.split(' · ').pop() : '';
            list.push({ k: e._m.id + '|' + key + '|leave|' + e.travel, at: trig, title: 'Пора выходить: ' + e.title,
              body: 'Начало в ' + c.hm(e.start) + (wh ? ' · ' + wh : '') + ' · дорога ' + e.travel + ' мин', date: key, id: e._m.id });
          }
        }
        var rem = c.remMinutes(e);
        if (rem === null || (e.allDay && typeof e.rem !== 'number')) return;
        var at = st - rem * 60000;
        if (at <= now) return;
        var n = c.remNote(e, e.allDay ? null : rem);
        list.push({ k: e._m.id + '|' + key + '|' + rem, at: at, title: n.title, body: n.body, date: key, id: e._m.id });
      });
    }
    list.sort(function (a, b) { return a.at - b.at; });
    return list.slice(0, MAX);
  }
  function toNotif(it, extra) {
    return { id: nid(it.k + (extra || '')), title: it.title, body: it.body, channelId: CHANNEL, actionTypeId: ACTIONS,
      schedule: { at: new Date(it.at), allowWhileIdle: true }, smallIcon: 'ic_stat_cal', iconColor: accent(),
      group: 'calendar', extra: { cal: 1, k: it.k, date: it.date, id: it.id, title: it.title, body: it.body, snz: extra ? 1 : 0 } };
  }
  function accent() { var c = C(); return (c && c.S && c.S.settings.colors && c.S.settings.colors.accent) || '#5EEAD4'; }
  function reschedule() {
    if (!LN || !C() || !C().S) return;
    LN.getPending().then(function (r) {
      var old = (r.notifications || []).filter(function (n) { return n.extra && n.extra.cal && !n.extra.snz; });
      var cancel = old.length ? LN.cancel({ notifications: old.map(function (n) { return { id: n.id }; }) }) : Promise.resolve();
      return cancel.then(function () {
        if (!enabled()) return null;
        var items = collect();
        return items.length ? LN.schedule({ notifications: items.map(function (it) { return toNotif(it); }) }) : null;
      });
    }).catch(function () { /* нет разрешения — поставим, когда дадут */ });
  }
  function permission() {
    if (!LN) return Promise.resolve('denied');
    return LN.checkPermissions().then(function (p) {
      return p.display === 'granted' ? 'granted' : LN.requestPermissions().then(function (q) { return q.display; });
    });
  }
  if (LN) {
    LN.createChannel({ id: CHANNEL, name: 'Напоминания', description: 'О начале событий и «пора выходить»', importance: 5, visibility: 1, vibration: true, lights: true, lightColor: '#5EEAD4' }).catch(function () {});
    LN.registerActionTypes({ types: [{ id: ACTIONS, actions: [{ id: 'snooze', title: 'Отложить на 10 мин' }, { id: 'open', title: 'Открыть' }] }] }).catch(function () {});
    LN.addListener('localNotificationActionPerformed', function (a) {
      var x = (a.notification && a.notification.extra) || {};
      if (a.actionId === 'snooze') {
        LN.schedule({ notifications: [toNotif({ k: x.k || 'snooze', at: Date.now() + 10 * 60000, title: x.title || a.notification.title, body: x.body || a.notification.body, date: x.date, id: x.id }, '|snz' + Date.now())] }).catch(function () {});
        return;
      }
      // «Открыть» или нажатие на само уведомление: показать день события
      var c = C();
      if (c && x.date) { try { c.setAnchor(c.parseYmd(x.date)); c.render(); } catch (e) { /* не критично */ } }
    });
  }
  N.notifyStatus = function () {
    if (!LN) return Promise.resolve('Уведомления недоступны');
    return LN.checkPermissions().then(function (p) {
      return p.display === 'granted' ? 'Разрешение выдано: напоминания придут, даже если приложение закрыто' : p.display === 'denied' ? 'Уведомления запрещены в настройках Android' : 'Разрешение ещё не запрашивалось';
    });
  };
  N.enableNotify = function (on) { if (on) return permission().then(function () { reschedule(); }); reschedule(); return Promise.resolve(); };
  N.testNotify = function () {
    return permission().then(function (st) {
      if (st !== 'granted') return C().toast('Уведомления запрещены в настройках Android.');
      return LN.schedule({ notifications: [toNotif({ k: 'test', at: Date.now() + 3000, title: 'Проверка', body: 'Так будут выглядеть напоминания.' }, '|t' + Date.now())] });
    });
  };

  /* ---------- 3. голос ---------- */
  var SRp = P.SpeechRecognition;
  if (SRp && !window.SpeechRecognition && !window.webkitSpeechRecognition) {
    var Rec = function () { this.lang = 'ru-RU'; this.interimResults = true; this.continuous = false; this.maxAlternatives = 1; this.onresult = this.onerror = this.onend = null; };
    Rec.prototype.start = function () {
      var self = this, last = '', ended = false, subs = [];
      function emit(text, fin) {
        if (!self.onresult) return;
        var alt = { transcript: text, confidence: 1 }, res = [alt]; res.isFinal = fin;
        self.onresult({ resultIndex: 0, results: [res] });
      }
      function end(err) {
        if (ended) return; ended = true;
        subs.forEach(function (s) { try { s.remove(); } catch (e) { /* уже снят */ } });
        if (err && self.onerror) self.onerror({ error: err });
        else if (last) emit(last, true);
        else if (self.onerror) self.onerror({ error: 'no-speech' });
        if (self.onend) self.onend();
      }
      self._end = end;
      SRp.requestPermissions().then(function (p) {
        if (p.speechRecognition !== 'granted') return end('not-allowed');
        return Promise.all([
          SRp.addListener('partialResults', function (d) { var m = d && d.matches && d.matches[0]; if (m) { last = m; emit(m, false); } }),
          SRp.addListener('listeningState', function (d) { if (d && d.status === 'stopped') setTimeout(function () { end(); }, 150); })
        ]).then(function (hs) {
          subs = hs;
          return SRp.start({ language: self.lang || 'ru-RU', maxResults: 1, partialResults: true, popup: false });
        }).then(function (r) { var m = r && r.matches && r.matches[0]; if (m) { last = m; end(); } });
      }).catch(function (e) { end(/permission/i.test(String(e && e.message)) ? 'not-allowed' : 'network'); });
    };
    Rec.prototype.stop = function () { var self = this; SRp.stop().catch(function () {}).then(function () { setTimeout(function () { if (self._end) self._end(); }, 300); }); };
    Rec.prototype.abort = Rec.prototype.stop;
    window.SpeechRecognition = Rec;
  }

  /* ---------- 4. резервная копия: «Поделиться» ---------- */
  N.saveFile = function (name, text) {
    var FS = P.Filesystem, Sh = P.Share;
    if (!FS || !Sh) return Promise.reject(new Error('нет модулей'));
    return FS.writeFile({ path: name, data: text, directory: 'CACHE', encoding: 'utf8' })
      .then(function (w) { return Sh.share({ title: 'Копия календаря', files: [w.uri], dialogTitle: 'Сохранить копию календаря' }); });
  };

  /* ---------- 5. Google ---------- */
  var SL = P.SocialLogin, slInit = '';
  N.googleToken = function (clientId, scope) {
    if (!SL) return Promise.reject(new Error('Модуль входа Google недоступен'));
    var init = slInit === clientId ? Promise.resolve() : SL.initialize({ google: { webClientId: clientId, mode: 'online' } }).then(function () { slInit = clientId; });
    return init.then(function () { return SL.login({ provider: 'google', options: { scopes: [scope], forceRefreshToken: true } }); })
      .then(function (r) {
        var at = r && r.result && r.result.accessToken;
        if (!at || !at.token) throw new Error('Google не выдал доступ к календарю');
        var exp = at.expires ? Date.parse(at.expires) : NaN;
        return { t: at.token, exp: isNaN(exp) ? Date.now() + 3500 * 1000 : exp };
      });
  };
  N.googleLogout = function () { return SL ? SL.logout({ provider: 'google' }).catch(function () {}) : Promise.resolve(); };

  /* ---------- 6. «Назад», строка состояния, возврат в приложение ---------- */
  var App = P.App;
  if (App) {
    App.addListener('backButton', function () {
      var d = document.querySelector('dialog[open]');
      if (d) { if (d.dispatchEvent(new Event('cancel', { cancelable: true }))) d.close(); return; }
      var app = document.getElementById('app');
      if (app && app.classList.contains('menu')) { app.classList.remove('menu'); return; }
      var pop = document.querySelector('[popover]:popover-open, .csel-pop');
      if (pop) { document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); return; }
      App.minimizeApp().catch(function () { App.exitApp(); });
    });
    App.addListener('appStateChange', function (s) {
      if (!s.isActive) return;
      var c = C(); if (c && c.render) c.render();
      planReminders();
    });
  }
  var SB = P.StatusBar;
  function paintBar() {
    var m = document.querySelector('meta[name=theme-color]'), col = m && m.getAttribute('content');
    if (!SB || !col || !/^#[0-9a-f]{6}$/i.test(col)) return;
    var n = parseInt(col.slice(1), 16), lum = (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
    SB.setBackgroundColor({ color: col }).catch(function () {});
    SB.setStyle({ style: lum < 0.5 ? 'DARK' : 'LIGHT' }).catch(function () {});   // DARK = светлые значки на тёмном
  }
  document.addEventListener('DOMContentLoaded', function () {
    var m = document.querySelector('meta[name=theme-color]');
    if (m) new MutationObserver(paintBar).observe(m, { attributes: true, attributeFilter: ['content'] });
    paintBar();
    planReminders();
  });
})();
