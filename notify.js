/* Напоминания: уведомления браузера и всплывающие подсказки, пока календарь открыт */
(function () {
  'use strict';
  var C = window.Cal;
  if (!C) return;
  var h = C.h;
  var FKEY = 'calendar.fired';
  var fired = {};
  try { fired = JSON.parse(localStorage.getItem(FKEY)) || {}; } catch (e) { fired = {}; }
  function saveFired() { try { localStorage.setItem(FKEY, JSON.stringify(fired)); } catch (e) { /* нет места */ } }

  function when(min) {
    if (min <= 0) return 'идёт сейчас';
    if (min < 60) return 'через ' + min + ' мин';
    if (min < 1440) return 'через ' + Math.floor(min / 60) + ' ч' + (min % 60 ? ' ' + (min % 60) + ' мин' : '');
    return 'завтра';
  }

  // item: k — тот же ключ, что у push (одно уведомление вместо двух), start/info — для пересчёта текста после «Отложить»
  function show(title, body, item) {
    C.toast(body, { title: title });
    if (!(C.S.settings.notify && 'Notification' in window && Notification.permission === 'granted')) return;
    var it = Object.assign({ title: title, body: body }, item || {});
    var sw = navigator.serviceWorker && navigator.serviceWorker.controller;
    if (sw) { sw.postMessage({ type: 'notify', item: it }); return; }        // с кнопками «Отложить» и «Открыть»
    try { new Notification(title, { body: body, icon: 'icon-192.png', badge: 'badge-96.png', tag: it.k || title + body }); } catch (e) { /* не поддерживается */ }
  }
  // «Отложить», когда сервера нет: напомним сами, пока приложение открыто
  if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', function (e) {
    var it = e.data && e.data.type === 'snooze' && e.data.item;
    if (!it) return;
    setTimeout(function () { show(it.title, it.body, it); }, Math.max(0, it.at - Date.now()));
    C.toast('Напомню через 10 минут');
  });

  function check(nowMs) {
    var now = nowMs ? new Date(nowMs) : new Date(), nowTs = now.getTime();
    var base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var changed = false;
    for (var i = 0; i <= 2; i++) {
      var key = C.ymd(C.addDays(base, i));
      C.eventsOn(key, true).forEach(function (e) {
        if (e._cont || e._m.demo) return;   // хвост ночного события: напоминание уже было накануне; у демо напоминаний нет
        if (e.travel && !e.allDay) {                       // «пора выходить»: старт минус дорога минус запас на сборы
          var dd = C.parseYmd(key), st = new Date(dd.getFullYear(), dd.getMonth(), dd.getDate(), Math.floor(e.start / 60), e.start % 60).getTime();
          var trig = st - (e.travel + C.leaveBuf()) * 60000, lk = e._m.id + '|' + key + '|leave|' + e.travel;
          if (nowTs >= trig && nowTs < st && !fired[lk]) {
            fired[lk] = nowTs; changed = true;
            var wh = e.place ? C.remNote(e).body.split(' · ').pop() : '';
            show('Пора выходить: ' + e.title, 'Начало в ' + C.hm(e.start) + (wh ? ' · ' + wh : '') + ' · дорога ' + e.travel + ' мин',
              { k: lk, start: st, info: (wh ? wh + ' · ' : '') + 'дорога ' + e.travel + ' мин' });
          }
        }
        var rem = C.remMinutes(e);
        if (rem === null) return;
        if (e.allDay && typeof e.rem !== 'number') return; // для событий «весь день» только явное напоминание
        var d = C.parseYmd(key);
        var startTs = new Date(d.getFullYear(), d.getMonth(), d.getDate(), e.allDay ? 9 : Math.floor(e.start / 60), e.allDay ? 0 : e.start % 60).getTime();
        var endTs = e.allDay ? startTs + 12 * 3600000 : new Date(d.getFullYear(), d.getMonth(), d.getDate(), Math.floor(e.end / 60) % 24, e.end % 60).getTime() + (e.end >= 1440 ? 86400000 : 0);
        var trigger = startTs - rem * 60000;
        var fk = e._m.id + '|' + key + '|' + rem;
        if (nowTs >= trigger && nowTs < endTs && !fired[fk]) {
          fired[fk] = nowTs; changed = true;
          var left = Math.round((startTs - nowTs) / 60000);
          var n = C.remNote(e, left);
          show(n.title, n.body, { k: fk, start: e.allDay ? undefined : startTs, info: n.body.split(' · ').slice(1).join(' · ') });
        }
      });
    }
    // сообщения от календаря (nudge.js). Если их доставляет push или телефон, здесь ловим только сам момент:
    // открыв календарь через полчаса, человек не должен получить то же самое второй раз
    if (window.CalNudge) {
      var late = window.CalNative || (window.CalPush && window.CalPush.nudges()) ? 3 * 60000 : 60 * 60000;
      window.CalNudge.today(nowTs).forEach(function (n) {
        if (fired[n.k] || nowTs < n.at || nowTs >= n.at + late) return;
        fired[n.k] = nowTs; changed = true;
        show(n.title, n.body, { k: n.k });
      });
    }
    // сводка по задачам раз в день
    var today = C.ymd(base), bk = 'brief|' + today;
    if (!fired[bk] && now.getHours() >= 7) {
      var open = C.S.tasks.filter(function (t) { return !t.done && t.due; });
      var overdue = open.filter(function (t) { return t.due < today; }).length;
      var due = open.filter(function (t) { return t.due === today; }).length;
      fired[bk] = nowTs; changed = true;
      if (overdue || due) show('Задачи на сегодня', (due ? 'Со сроком сегодня: ' + due + '. ' : '') + (overdue ? 'Просрочено: ' + overdue + '.' : ''));
    }
    if (changed) {
      var cut = nowTs - 4 * 86400000;
      Object.keys(fired).forEach(function (k) { if (fired[k] < cut) delete fired[k]; });
      saveFired();
    }
  }

  C.extra.push(function () {
    var S = C.S;
    var NT = window.CalNative;
    var perm = h('span', { class: 'mute small' }, NT ? '' : ('Notification' in window) ? 'Разрешение: ' + (Notification.permission === 'granted' ? 'выдано' : Notification.permission === 'denied' ? 'запрещено в браузере' : 'не запрашивалось') : 'уведомления не поддерживаются');
    var sel = h('select', { onchange: function () { S.settings.remDefault = sel.value === 'none' ? null : +sel.value; C.save(); } },
      [['none', 'Не напоминать'], ['0', 'В момент начала'], ['5', 'За 5 минут'], ['10', 'За 10 минут'], ['15', 'За 15 минут'], ['30', 'За 30 минут'], ['60', 'За 1 час']]
        .map(function (r) { return h('option', { value: r[0] }, r[1]); }));
    sel.value = S.settings.remDefault === null ? 'none' : String(S.settings.remDefault);
    var lsel = h('select', { onchange: function () { S.settings.leaveBuf = +lsel.value; C.save(); } },
      [['0', 'Ровно в момент выхода'], ['5', 'За 5 минут до выхода'], ['10', 'За 10 минут до выхода'], ['15', 'За 15 минут до выхода']]
        .map(function (r) { return h('option', { value: r[0] }, r[1]); }));
    lsel.value = String(C.leaveBuf());
    var chk = h('input', { type: 'checkbox', checked: NT ? NT.isOn() : !!S.settings.notify, onchange: function () {
      // в приложении — своя настройка телефона (native.js), в данные и резервную копию не попадает
      if (NT) { perm.textContent = 'Ставлю напоминания…'; NT.enableNotify(chk.checked).then(function () { return NT.notifyStatus(); }).then(function (t) { perm.textContent = t; }); return; }
      S.settings.notify = chk.checked; C.save();
      if (chk.checked && 'Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission().then(function () { perm.textContent = 'Разрешение: ' + (Notification.permission === 'granted' ? 'выдано' : 'не выдано'); });
      }
    } });
    if (NT) NT.notifyStatus().then(function (t) { perm.textContent = t; });
    return h('div', { class: 'set-sec' }, h('h3', null, 'Напоминания'),
      h('p', { class: 'mute small', style: 'margin-top:0' }, NT ? 'Напоминания ставятся в телефон заранее, на неделю вперёд, и приходят, даже когда приложение закрыто. В уведомлении есть «Отложить на 10 мин».'
        : 'Напоминания приходят, пока календарь открыт в браузере или установлен как приложение и запущен. Закрытое приложение ничего показать не может.'),
      h('div', { class: 'opts' }, h('label', null, 'Напоминание по умолчанию', sel), h('label', null, '«Пора выходить» (если у события указана дорога)', lsel)),
      h('label', { class: 'check', style: 'margin-top:10px' }, chk, NT ? 'Показывать уведомления' : 'Показывать системные уведомления'),
      h('div', { style: 'display:flex;gap:10px;align-items:center;flex-wrap:wrap' }, perm,
        h('button', { type: 'button', class: 'btn', onclick: function () { if (NT) NT.testNotify(); else show('Проверка', 'Так будут выглядеть напоминания.'); } }, 'Показать пример')),
      // Samsung, Xiaomi и др. «усыпляют» приложения и не дают сработать напоминаниям — объясняем, где снять
      NT ? h('p', { class: 'mute small', style: 'margin:10px 0 0' }, 'Если напоминания опаздывают или не приходят, снимите для календаря ограничение батареи: «Открыть настройки» → «Батарея» → «Без ограничений». На Samsung ещё проверьте, что календаря нет в списке «Спящие приложения» (Обслуживание устройства → Батарея → Ограничения в фоновом режиме).') : null,
      NT && NT.openAppSettings ? h('button', { type: 'button', class: 'btn', style: 'margin-top:8px', onclick: function () { NT.openAppSettings().catch(function () {}); } }, 'Открыть настройки') : null);
  });

  window.CalNotify = { check: check };
  setInterval(check, 20000);
  setTimeout(check, 1500);
})();
