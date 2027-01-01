/* Мост к возможностям телефона. Работает только внутри приложения (Capacitor, Android);
   на сайте сразу выходит и ничего не меняет — код у сайта и приложения общий.
   Что даёт приложению:
   1) данные дублируются в нативное хранилище и восстанавливаются, если WebView их потерял;
   2) напоминания ставятся в систему заранее и приходят, даже когда приложение закрыто;
   3) голосовой ввод через распознавание речи Android (у WebView своего нет);
   4) резервная копия — через «Поделиться» вместо скачивания файла;
   5) вход в Google нативным окном (в WebView Google вход запрещает);
   6) кнопка «Назад» закрывает окна и меню, а не приложение; цвет строки состояния — как у темы;
   7) при первом запуске — подсказка, как перенести данные из Chrome или старой версии приложения;
   8) проверка обновлений: GitHub кладёт рядом с APK файл version.json, приложение сравнивает номер сборки;
   9) виджеты рабочего стола: отдаём им готовый список событий и открываем то, на что в них нажали. */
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
    if (k === MAIN) { planReminders(); planWidget(); }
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
  var LN = P.LocalNotifications, CHANNEL = 'reminders', ACTIONS = 'cal-rem', NUDGES = 'nudges', ACT_OPEN = 'cal-open', DAYS = 7, MAX = 60;
  function nid(s) { var x = 0; for (var i = 0; i < s.length; i++) x = (x * 31 + s.charCodeAt(i)) | 0; return (Math.abs(x) % 2000000000) + 1; }
  function C() { return window.Cal; }
  // Напоминания в приложении — настройка телефона, а не данных: включены по умолчанию, и резервная копия
  // с сайта (где галочка «Показывать уведомления» могла быть выключена) их не выключит.
  var OFF_KEY = 'calendar.remindOff';
  function enabled() { try { return !ls.getItem(OFF_KEY); } catch (e) { return true; } }
  N.isOn = enabled;
  N.granted = false;   // разрешены ли уведомления: guide.js не предлагает «Разрешить» второй раз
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
    list = list.slice(0, MAX);
    // сообщения от календаря (nudge.js) — сверх напоминаний, чтобы не вытеснять их
    return window.CalNudge ? list.concat(window.CalNudge.ahead(DAYS)) : list;
  }
  function toNotif(it, extra) {
    var quiet = it.kind && it.kind !== 'habit';     // «что завтра», отсчёт и итоги — тише напоминаний, «Отложить» им ни к чему
    return { id: nid(it.k + (extra || '')), title: it.title, body: it.body, channelId: quiet ? NUDGES : CHANNEL, actionTypeId: quiet ? ACT_OPEN : ACTIONS,
      largeBody: it.kind ? it.body : undefined,
      schedule: { at: new Date(it.at), allowWhileIdle: true }, smallIcon: 'ic_stat_cal', iconColor: accent(),
      group: 'calendar', extra: { cal: 1, k: it.k, date: it.date, id: it.id, title: it.title, body: it.body, snz: extra ? 1 : 0 } };
  }
  function accent() { var c = C(); return (c && c.S && c.S.settings.colors && c.S.settings.colors.accent) || '#5EEAD4'; }
  function reschedule() {
    if (!LN || !C() || !C().S) return;
    LN.checkPermissions().then(function (p) { N.granted = p.display === 'granted'; }).catch(function () {});
    LN.getPending().then(function (r) {
      var old = (r.notifications || []).filter(function (n) { return n.extra && n.extra.cal && !n.extra.snz; });
      var cancel = old.length ? LN.cancel({ notifications: old.map(function (n) { return { id: n.id }; }) }) : Promise.resolve();
      return cancel.then(function () {
        if (!enabled()) return null;
        var items = collect();
        if (!items.length) return null;
        // Разрешение спрашиваем, только когда есть о чём напомнить: своё дело или привычка. Одни сообщения календаря — не повод,
        // иначе Android задаёт вопрос прямо на заставке самого первого запуска.
        return LN.checkPermissions().then(function (p) {
          if (p.display !== 'granted' && !items.some(function (it) { return !it.kind || it.kind === 'habit'; })) return null;
          return LN.schedule({ notifications: items.map(function (it) { return toNotif(it); }) });
        });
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
    LN.createChannel({ id: NUDGES, name: 'Сообщения от календаря', description: 'Что завтра, отсчёт до экзаменов, итоги недели', importance: 3, visibility: 1 }).catch(function () {});
    LN.registerActionTypes({ types: [{ id: ACTIONS, actions: [{ id: 'snooze', title: 'Отложить на 10 мин' }, { id: 'open', title: 'Открыть' }] },
      { id: ACT_OPEN, actions: [{ id: 'open', title: 'Открыть' }] }] }).catch(function () {});
    LN.addListener('localNotificationActionPerformed', function (a) {
      var x = (a.notification && a.notification.extra) || {};
      if (a.actionId === 'snooze') {
        LN.schedule({ notifications: [toNotif({ k: x.k || 'snooze', at: Date.now() + 10 * 60000, title: x.title || a.notification.title, body: x.body || a.notification.body, date: x.date, id: x.id }, '|snz' + Date.now())] }).catch(function () {});
        return;
      }
      if (x.upd) { openOut(x.upd); return; }       // уведомление об обновлении — скачать APK
      // сообщение от календаря открывает своё: привычки, итоги, день; при холодном запуске nudge.js ещё не загружен
      if (/(?:^|\|)n\|/.test(x.k || '')) { if (window.CalNudge) window.CalNudge.open(x.k); else N.openK = x.k; return; }
      // «Открыть» или нажатие на само уведомление: показать день события
      var c = C();
      if (c && x.date) { try { c.setAnchor(c.parseYmd(x.date)); c.render(); } catch (e) { /* не критично */ } }
    });
  }
  N.notifyStatus = function () {
    if (!LN) return Promise.resolve('Уведомления недоступны');
    return LN.checkPermissions().then(function (p) {
      if (p.display === 'denied') return 'Уведомления запрещены в настройках Android.';
      if (p.display !== 'granted') return 'Разрешение ещё не запрашивалось.';
      if (!enabled()) return 'Напоминания выключены.';
      // сколько реально стоит в телефоне и когда ближайшее — видно, работает ли всё
      return LN.getPending().then(function (r) {
        var list = (r.notifications || []).filter(function (n) { return n.extra && n.extra.cal; })
          .map(function (n) { return { t: new Date(n.schedule && n.schedule.at).getTime(), title: n.title }; })
          .filter(function (x) { return !isNaN(x.t); }).sort(function (a, b) { return a.t - b.t; });
        if (!list.length) return 'Разрешение выдано, но на ближайшую неделю напоминать не о чем.';
        var c = C(), d = new Date(list[0].t);
        return 'В телефоне ' + list.length + ' ' + c.plural(list.length, 'напоминание', 'напоминания', 'напоминаний') + ' на неделю. Ближайшее: ' + c.DOW_SHORT[d.getDay()] + ', ' + d.getDate() + ' ' + c.MON_GEN[d.getMonth()] + ' в ' + c.hm(d.getHours() * 60 + d.getMinutes()) + ' — «' + list[0].title + '».';
      });
    });
  };
  N.enableNotify = function (on) {
    try { if (on) ls.removeItem(OFF_KEY); else ls.setItem(OFF_KEY, '1'); } catch (e) { /* хранилище недоступно */ }
    var p = on ? permission() : Promise.resolve();
    return p.then(function () { reschedule(); return new Promise(function (r) { setTimeout(r, 800); }); });   // дать поставиться, чтобы статус показал число
  };
  N.testNotify = function () {
    return permission().then(function (st) {
      if (st !== 'granted') return C().toast('Уведомления запрещены в настройках Android.');
      return LN.schedule({ notifications: [toNotif({ k: 'test', at: Date.now() + 3000, title: 'Проверка', body: 'Так будут выглядеть напоминания.' }, '|t' + Date.now())] });
    });
  };

  /* ---------- 3. голос ---------- */
  // В WebView Android есть свой webkitSpeechRecognition, но он не получает микрофон и сразу отвечает
  // «not-allowed». Поэтому в приложении всегда подменяем его распознаванием Android через плагин.
  var SRp = P.SpeechRecognition;
  N.micErr = '';
  if (SRp) {
    var Rec = function () { this.lang = 'ru-RU'; this.interimResults = true; this.continuous = false; this.maxAlternatives = 1; this.onresult = this.onerror = this.onend = null; };
    Rec.prototype.start = function () {
      var self = this, last = '', ended = false, subs = [], usingPopup = false, live = false, stopped = false, poll = 0, tail = 0, t0 = 0;
      self._stopping = false;
      function emit(text, fin) {
        if (!self.onresult) return;
        var alt = { transcript: text, confidence: 1 }, res = [alt]; res.isFinal = fin;
        self.onresult({ resultIndex: 0, results: [res] });
      }
      function end(err) {
        if (ended) return; ended = true;
        clearInterval(poll); clearTimeout(tail);
        subs.forEach(function (s) { try { s.remove(); } catch (e) { /* уже снят */ } });
        if (err && self.onerror) self.onerror({ error: err });
        else if (last) emit(last, true);
        else if (self.onerror) self.onerror({ error: 'no-speech' });
        if (self.onend) self.onend();
      }
      self._end = end;
      var lang = self.lang || 'ru-RU';
      // Окно распознавания Android (Google/Samsung): само просит микрофон для своего сервиса
      // и работает, даже когда встроенное распознавание без окна не запускается.
      function popup() {
        return SRp.start({ language: lang, maxResults: 1, partialResults: false, popup: true }).then(function (r) {
          var m = r && r.matches && r.matches[0];
          if (m) { last = m; end(); } else end('aborted');
        }, function (e) {
          var msg = String(e && e.message || e);
          end(/^-?\d+$/.test(msg) ? 'aborted' : /not available/i.test(msg) ? 'service-unavailable' : 'audio-capture');   // число — окно закрыли
        });
      }
      // Речь кончилась, но итоговый текст служба присылает чуть позже: ждём его, а не обрываем на полуслове
      function finishIn(ms) { clearTimeout(tail); tail = setTimeout(function () { if (!usingPopup) silent(); }, ms); }
      // Текста нет и причину служба не сказала: без сети так и пишем, иначе «не расслышал»
      function silent() {
        if (last || self._stopping || !P.Network) return end(last ? '' : 'no-speech');
        P.Network.getStatus().then(function (s) { end(!last && s && s.connected === false ? 'network' : last ? '' : 'no-speech'); }, function () { end(last ? '' : 'no-speech'); });
      }
      function failed(e) {
        var msg = String(e && e.message || e);
        if (/no match|no speech/i.test(msg)) return end('no-speech');
        if (last) return end();
        if (/network/i.test(msg)) return end('network');
        // «Insufficient permissions», «Client side error», «busy», «not available» и т. п. — ошибка системного
        // сервиса распознавания, а не разрешения приложения: пробуем через окно Android
        usingPopup = true;
        return popup();
      }
      // Второй заход без текста на лету: здесь плагин отвечает только в конце и честно называет ошибку
      function plain() {
        live = false; stopped = false; clearInterval(poll); clearTimeout(tail);
        return SRp.start({ language: lang, maxResults: 1, partialResults: false, popup: false })
          .then(function (r) { var m = r && r.matches && r.matches[0]; if (m) last = m; end(m || last ? '' : 'no-speech'); }, failed);
      }
      // С текстом на лету плагин отвечает СРАЗУ после запуска (пустым ответом), а об ошибках потом молчит.
      // Поэтому тот ответ концом не считаем, а сбой замечаем сами: служба больше не слушает, хотя речь не кончалась.
      function watch() {
        if (ended) return;
        live = true; t0 = Date.now();
        poll = setInterval(function () {
          SRp.isListening().then(function (r) {
            if (ended || !live || stopped || self._stopping || !r || r.listening !== false) return;
            clearInterval(poll);
            var early = Date.now() - t0 < 2000;
            setTimeout(function () {                       // вдруг «речь кончилась» уже в пути
              if (ended || !live || stopped || self._stopping) return;
              if (early && !last) plain(); else silent();
            }, 300);
          }, function () { /* спросим ещё раз */ });
        }, 400);
      }
      SRp.requestPermissions().then(function (p) {
        if (p.speechRecognition !== 'granted') { N.micErr = 'разрешение: ' + p.speechRecognition; return end('not-allowed'); }   // запрещено самому приложению
        return Promise.all([
          SRp.addListener('partialResults', function (d) { var m = d && d.matches && d.matches[0]; if (m && !ended) { last = m; emit(m, false); if (stopped) finishIn(600); } }),
          SRp.addListener('listeningState', function (d) { if (d && d.status === 'stopped' && live && !stopped) { stopped = true; finishIn(last ? 1200 : 2500); } })
        ]).then(function (hs) {
          subs = hs;
          return SRp.start({ language: lang, maxResults: 1, partialResults: true, popup: false });
        }).then(function (r) { var m = r && r.matches && r.matches[0]; if (m) { last = m; end(); } else watch(); }, failed);
      }).catch(function (e) { N.micErr = String(e && e.message || e); end('not-allowed'); });
    };
    // «Стоп» не ждёт службу распознавания бесконечно: зависшая служба не отвечает на stop(), а кнопка должна выключиться
    Rec.prototype.stop = function () {
      var self = this, fin = function () { if (self._end) self._end(); }, t = setTimeout(fin, 1800);
      self._stopping = true;
      try { SRp.stop().catch(function () {}).then(function () { setTimeout(function () { clearTimeout(t); fin(); }, 300); }); } catch (e) { clearTimeout(t); fin(); }
    };
    Rec.prototype.abort = Rec.prototype.stop;
    window.SpeechRecognition = window.webkitSpeechRecognition = Rec;
  }
  // экран приложения в настройках Android (свой плагин AppSettings в MainActivity): там включают микрофон
  N.openAppSettings = function () { return P.AppSettings ? P.AppSettings.open() : Promise.reject(new Error('нет модуля')); };
  // значок на рабочем столе в цвет темы (свой плагин AppIcon в MainActivity): сменится, когда приложение уйдёт в фон
  N.setIcon = function (name) { if (P.AppIcon) P.AppIcon.set({ name: name }).catch(function () { /* оставим прежний значок */ }); };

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
      var d = document.querySelector('dialog.gtour[open]') || document.querySelector('dialog[open]');   // подсказка лежит выше окон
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
      planWidget();
      checkUpdate(false).catch(function () {});
    });
  }
  // внешние ссылки открываются в браузере телефона: Capacitor сам отдаёт чужой адрес системе
  function openOut(url) { location.href = url; }
  // Ссылка на бота: https://t.me Android отдаёт браузеру, даже когда Telegram установлен. Сначала зовём сам Telegram,
  // а если за полторы секунды приложение не ушло на задний план (Telegram нет) — открываем обычную страницу.
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="https://t.me/"]'), m = a && /^https:\/\/t\.me\/(\w+)$/.exec(a.href);
    if (!m) return;
    e.preventDefault();
    var left = false, was = function () { if (document.hidden) left = true; }, gone = function () { left = true; };
    document.addEventListener('visibilitychange', was); window.addEventListener('blur', gone);
    openOut('tg://resolve?domain=' + m[1]);
    setTimeout(function () {
      document.removeEventListener('visibilitychange', was); window.removeEventListener('blur', gone);
      if (!left) openOut(a.href);
    }, 1500);
  });

  /* ---------- 7. переезд из Chrome или старой версии приложения ---------- */
  var SITE = 'https://prosto-skazhite-kogda.ru/app/', INTRO = 'calendar.appIntro';
  function onlyDemo(c) {
    var real = function (a) { return (a || []).some(function (x) { return !x.demo; }); };
    return !real(c.S.events) && !real(c.S.tasks) && !real(c.S.habits);
  }
  function moveHint() {
    if (window.CalGuide) return;                  // об этом спрашивает первый экран инструкции (guide.js)
    var c = C();
    if (!c || !c.S || ls.getItem(INTRO) || document.querySelector('dialog[open]')) return;
    ls.setItem(INTRO, '1');
    if (!onlyDemo(c)) return;                     // данные уже есть — рассказывать не о чем
    var h = c.h, dlg = h('dialog', { class: 'demo-sheet', 'aria-labelledby': 'mvT' });
    var close = function () { dlg.close(); };
    dlg.addEventListener('close', function () { dlg.remove(); });
    dlg.append(
      h('h2', { id: 'mvT' }, 'Пользовались календарём раньше?'),
      h('p', { class: 'mute', style: 'margin:0 0 10px' }, 'У приложения своё хранилище, поэтому записи из Chrome и из прошлой версии приложения сюда сами не попали. Перенести их можно за минуту:'),
      h('ol', { class: 'mute', style: 'margin:0 0 16px;padding-left:20px;line-height:1.5' },
        h('li', null, 'Откройте сайт в Chrome: Настройки → Резервная копия → Скачать.'),
        h('li', null, 'Здесь: Настройки → Резервная копия → Загрузить копию и выберите этот файл.')),
      h('p', { class: 'mute small', style: 'margin:0 0 16px' }, 'Если включали синхронизацию между устройствами, просто войдите тем же кодом в настройках — данные подтянутся.'),
      h('div', { class: 'demo-sheet-act' },
        h('button', { type: 'button', class: 'btn primary', onclick: function () { close(); openOut(SITE); } }, 'Открыть сайт в Chrome'),
        h('button', { type: 'button', class: 'btn', onclick: function () { close(); c.openSettings('Резервная копия'); } }, 'Открыть настройки'),
        h('button', { type: 'button', class: 'btn', onclick: close }, 'Я здесь впервые')));
    document.body.append(dlg);
    dlg.showModal();
  }

  /* ---------- 8. обновления ---------- */
  var VURL = 'https://github.com/romainromich/calendar/releases/download/apk-latest/version.json';
  var Http = P.CapacitorHttp, UPD_AT = 'calendar.updChecked', UPD_SEEN = 'calendar.updNotified', info = null;
  N.update = null;
  N.appInfo = function () { return info ? Promise.resolve(info) : App ? App.getInfo().then(function (i) { info = i; return i; }) : Promise.resolve({}); };
  // manual — из настроек, без ограничения «раз в 6 часов»; ответ: данные новой версии или null, если она уже стоит
  function checkUpdate(manual) {
    if (!Http || !App) return Promise.resolve(null);
    if (!manual && Date.now() - (+ls.getItem(UPD_AT) || 0) < 6 * 3600 * 1000) return Promise.resolve(N.update);
    return Promise.all([N.appInfo(), Http.get({ url: VURL, responseType: 'json' })]).then(function (r) {
      var d = r[1] && r[1].data;
      if (typeof d === 'string') d = JSON.parse(d);
      if (!d || !d.code || !d.url) throw new Error('нет данных о версии');
      // скачиваем только с релизов этого репозитория — чужую ссылку из файла версии не открываем
      if (!/^https:\/\/github\.com\/romainromich\/calendar\/releases\/download\/[\w.-]+\/[\w.-]+\.apk$/.test(String(d.url))) throw new Error('неожиданная ссылка на обновление');
      ls.setItem(UPD_AT, String(Date.now()));
      var mine = parseInt(r[0].build, 10) || 0;
      N.update = d.code > mine ? d : null;
      if (N.update) { announce(N.update, manual); tease(N.update, parseInt(r[0].version, 10) || 0); }
      return N.update;
    });
  }
  N.checkUpdate = checkUpdate;
  function announce(d, manual) {
    var c = C();
    if (c && c.toast && !document.querySelector('.toast.upd')) {
      var t = c.toast('Скачайте её и установите поверх этой: данные останутся на месте.', { title: 'Вышла новая версия приложения', sticky: true, action: ['Скачать', function () { openOut(d.url); }] });
      if (t) t.classList.add('upd');
    }
    // системное уведомление — один раз на каждую новую версию, и только если уведомления уже разрешены
    if (!LN || manual || String(d.code) === ls.getItem(UPD_SEEN)) return;
    LN.checkPermissions().then(function (p) {
      if (p.display !== 'granted') return null;
      ls.setItem(UPD_SEEN, String(d.code));
      return LN.schedule({ notifications: [{ id: 77, title: 'Вышла новая версия Календаря', body: 'Нажмите, чтобы скачать обновление' + (d.name ? ' (версия ' + d.name + ')' : '') + '.',
        channelId: 'updates', smallIcon: 'ic_stat_cal', iconColor: accent(), schedule: { at: new Date(Date.now() + 1000) }, extra: { upd: d.url } }] });
    }).catch(function () {});
  }
  if (LN) LN.createChannel({ id: 'updates', name: 'Обновления приложения', description: 'Когда выходит новая версия', importance: 3, visibility: 1 }).catch(function () {});
  // Назавтра в 18:30, если новую версию так и не поставили, — подкол про саму новинку (тексты в news.json на сайте).
  // Один раз на сборку; после установки снимаем. Без согласия на подколы приходит обычный текст на «вы».
  var TEASE = 78, TEASED = 'calendar.updTeased', NEWS = 'https://prosto-skazhite-kogda.ru/news.json';
  function tease(d, mine) {
    if (!LN || !Http || +ls.getItem(TEASED) >= d.code || !window.CalNudge) return;
    Promise.all([Http.get({ url: NEWS, responseType: 'json' }), LN.checkPermissions()]).then(function (r) {
      var n = r[0] && r[0].data;
      if (typeof n === 'string') n = JSON.parse(n);
      var t = n && n.v > mine && r[1].display === 'granted' ? window.CalNudge.newsText(n) : null;
      if (!t) return null;                       // про эту сборку рассказывать нечего
      var at = new Date(); at.setDate(at.getDate() + 1); at.setHours(18, 30, 0, 0);
      return LN.schedule({ notifications: [{ id: TEASE, title: t.title, body: t.body + '\nНажмите, чтобы обновить.', largeBody: t.body + '\nНажмите, чтобы обновить.',
        channelId: 'updates', smallIcon: 'ic_stat_cal', iconColor: accent(), schedule: { at: at }, extra: { upd: d.url } }] }).then(function () { ls.setItem(TEASED, String(d.code)); });
    }).catch(function () { /* нет сети — попробуем при следующей проверке */ });
  }
  function untease() {
    var code = +ls.getItem(TEASED) || 0;
    if (!LN || !code) return;
    N.appInfo().then(function (i) { if ((parseInt(i.build, 10) || 0) >= code) LN.cancel({ notifications: [{ id: TEASE }] }).catch(function () {}); }).catch(function () {});
  }
  function updateSection() {
    var c = C(), h = c.h;
    var line = h('div', { class: 'small', style: 'margin:8px 0' }, 'Версия: …');
    var btn = h('button', { type: 'button', class: 'btn' }, 'Проверить обновления');
    function show(i) { line.textContent = 'Версия ' + (i.version || '?') + ', сборка ' + (i.build || '?') + '.'; }
    N.appInfo().then(show).catch(function () {});
    btn.onclick = function () {
      btn.disabled = true; line.textContent = 'Проверяю…';
      checkUpdate(true).then(function (d) {
        return N.appInfo().then(function (i) { show(i); line.textContent += d ? ' Есть новая: сборка ' + d.code + '.' : ' Это последняя версия.'; });
      }).catch(function () { line.textContent = 'Не удалось проверить: нет связи с GitHub.'; }).then(function () { btn.disabled = false; });
    };
    return h('div', { class: 'set-sec' }, h('h3', null, 'Приложение'),
      h('p', { class: 'mute small', style: 'margin-top:0' }, 'Новые версии выходят на GitHub. Приложение проверяет их само и присылает уведомление; поставить можно поверх текущей, данные сохранятся.'),
      line, btn);
  }
  /* ---------- 9. виджеты рабочего стола ---------- */
  // Виджеты рисует Android (CalWidget.java), а что в какой день — считаем здесь: повторы, отмены и скрытые
  // календари уже умеет eventsOn. Вперёд — полгода с запасом, чтобы виджет жил, даже если приложение не открывают.
  var CW = P.CalWidget, W_BACK = 7, W_FWD = 200, W_STEP = 20, widT = null, widRun = 0, widWait = false;
  function planWidget() {
    if (!CW) return;
    widWait = true;
    clearTimeout(widT); widT = setTimeout(function () { sendWidget(false); }, 1200);
  }
  function widgetDay(c, key) {
    return c.eventsOn(key).filter(function (e) { return !e._m.demo; }).map(function (e) {
      var o = { i: String(e._m.id), s: e.start || 0, e: e.end || 0, t: String(e.title || '').slice(0, 80) };
      if (e.place) o.p = c.remNote(e).body.split(' · ').pop().slice(0, 60);    // «3204» → «ауд. 3204»
      if (c.isKey(e)) o.k = 1;
      if (e.allDay) o.a = 1;
      if (e._cont) o.c = 1;
      return o;
    });
  }
  // порциями, чтобы не подвешивать страницу; atOnce — приложение сворачивают, потом нам времени не дадут
  function sendWidget(atOnce) {
    var c = C();
    if (!CW || !c || !c.S) return;
    clearTimeout(widT); widWait = false;
    var run = ++widRun, now = new Date(), base = new Date(now.getFullYear(), now.getMonth(), now.getDate()), i = -W_BACK, days = {};
    (function step() {
      if (run !== widRun) return;               // начали считать заново — старый счёт бросаем
      for (var n = 0; i <= W_FWD && (atOnce || n < W_STEP); i++, n++) {
        var key = c.ymd(c.addDays(base, i)), l = widgetDay(c, key);
        if (l.length) days[key] = l;
      }
      if (i <= W_FWD) { setTimeout(step, 0); return; }
      CW.update({ json: JSON.stringify({ ws: c.S.settings.weekStart === 0 ? 0 : 1, to: c.ymd(c.addDays(base, W_FWD)), days: days }) }).catch(function () { /* старая сборка без виджетов */ });
    })();
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden && widWait) sendWidget(true); });

  // нажали на виджет: «date|2026-12-25», «month|…», «new|…», «event|2026-12-25|id»
  var wantOpen = null, domReady = false, touched = false;
  // окно события, которое открыли и не трогали, при новом нажатии на виджет закрываем; если в нём уже что-то делали — не перебиваем
  ['input', 'change', 'pointerdown', 'keydown'].forEach(function (n) {
    document.addEventListener(n, function (e) { if (e.target.closest && e.target.closest('dialog')) touched = true; }, true);
  });
  document.addEventListener('close', function () { touched = !!document.querySelector('dialog[open]') && touched; }, true);
  function openFromWidget() {
    var c = C();
    if (!wantOpen || !domReady || !c || !c.S) return;
    var a = wantOpen.split('|'), kind = a[0], key = a[1] || '', busy = document.querySelector('dialog[open]');
    wantOpen = null;
    if (!/^\d{4}-\d\d-\d\d$/.test(key)) return;
    var sp = document.getElementById('splash'); if (sp) sp.click();          // заставку пропускаем: человек уже знает, куда идёт
    if (kind === 'date' || kind === 'month') {
      var v = kind === 'date' ? 'day' : 'month';
      if (c.S.settings.view !== v) { c.S.settings.view = v; c.save(); }
    }
    var now = c.ymd(new Date());
    if (kind === 'month' && key.slice(0, 7) === now.slice(0, 7)) key = now;      // текущий месяц открываем на сегодня, а не на 1-м числе
    c.setAnchor(c.parseYmd(key));
    if (busy && !touched && busy.querySelector('#evTitle') && document.querySelectorAll('dialog[open]').length === 1) { busy.close(); busy = null; }
    if (busy) return;                           // открыто окно с вводом — не перебиваем
    if (kind === 'new') c.openEvent(null, { date: key });
    if (kind === 'event') {
      var id = a.slice(2).join('|'), e = c.eventsOn(key, true).filter(function (x) { return String(x._m.id) === id; })[0];
      if (e) c.openEvent(e);
    }
  }
  if (CW) CW.addListener('open', function (d) { wantOpen = String(d && d.act || ''); openFromWidget(); });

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
    planWidget();
    domReady = true; openFromWidget();
    untease();
    var c = C();
    if (c && c.extra) c.extra.push(updateSection);
    // после заставки «Подпись и ваш день» (~3 с + 0,45 с затухание) и демо-подсказки
    setTimeout(moveHint, 3600);
    // новый пользователь: напоминания включены, но Android ещё не спрашивал разрешение — спросим один раз
    if (LN && enabled()) setTimeout(function () {
      if (document.querySelector('dialog[open]')) return;
      LN.checkPermissions().then(function (p) { if (p.display === 'prompt' || p.display === 'prompt-with-rationale') return LN.requestPermissions().then(reschedule); }).catch(function () {});
    }, 6000);
    setTimeout(function () { checkUpdate(false).catch(function () {}); }, 5000);
  });
})();
