/* Доступ к своему серверу для нескольких человек.
   Владелец входит кодом OWNER и раздаёт приглашения; тестировщик вводит код приглашения
   (или открывает ссылку …#invite=КОД) и получает личный токен. Токен хранится только на устройстве. */
(function () {
  'use strict';
  var C = window.Cal;
  if (!C) return;
  var h = C.h;
  var DEF = 'https://d5dvn8qtdv9ur81tk9e3.pzzsjmlr.apigw.yandexcloud.net';
  var me = null, box = null;

  function S() { return C.S; }
  function base() { return String(S().settings.pushUrl || DEF).replace(/\/+$/, ''); }
  var SLOW = 'Сервер долго не отвечает. Попробуйте ещё раз; если входили по коду, создайте новый: прежний мог уже сработать';
  function post(path, body, noToken) {
    var hd = noToken ? { 'Content-Type': 'text/plain' } : C.srvHeaders();
    // без предела ожидания «Проверяю…» могло висеть минутами, если связь с сервером застряла
    var ctl = new AbortController(), t = setTimeout(function () { ctl.abort(); }, 25000);
    return fetch(base() + path, { method: 'POST', headers: hd, body: JSON.stringify(body || {}), signal: ctl.signal }).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (j) {
        clearTimeout(t);
        if (ctl.signal.aborted) throw new Error(SLOW);
        if (!j && r.ok) throw new Error('ответ сервера не дошёл целиком, попробуйте ещё раз');   // иначе «Вы вошли как .»
        j = j || {};
        if (!r.ok) { var e = new Error(j.message || (r.status === 401 ? 'Код не подошёл' : r.status === 429 ? 'Слишком много попыток, подождите' : 'Сервер ответил ' + r.status)); e.status = r.status; throw e; }
        return j;
      });
    }, function () { clearTimeout(t); throw new Error(ctl.signal.aborted ? SLOW : 'Сервер недоступен, проверьте интернет'); });
  }
  /* Документы. Адреса полные: в Android-приложении страница открыта как https://localhost. */
  var DOCS = 'https://prosto-skazhite-kogda.ru/', PD = 'calendar.pdConsent';
  var docLink = function (path, text) { return h('a', { href: DOCS + path, target: '_blank', rel: 'noopener' }, text); };
  // Номер редакции согласия: увеличивайте, когда в consent/ добавляются новые данные. 2 — тексты сообщений от календаря
  // (привычки, задачи, итоги недели). Отметка: «дата|номер»; у давших согласие по первой редакции номера нет.
  var PDV = 2;
  var consented = function () { try { return (+String(localStorage.getItem(PD) || '').split('|')[1] || 0) >= PDV; } catch (e) { return false; } };
  var markConsent = function () { try { localStorage.setItem(PD, new Date().toISOString() + '|' + PDV); } catch (e) { /* без отметки */ } };
  window.CalConsent = { ok: consented, mark: markConsent, link: docLink };
  // данные уходят на сервер только после входа по коду — согласие спрашиваем здесь, отдельным документом (152-ФЗ)
  function consentBox(onchange) {
    var cb = h('input', { type: 'checkbox', checked: consented(), onchange: function () { onchange(cb.checked); } });
    return { cb: cb, el: h('label', { class: 'check pd-check' }, cb,
      h('span', null, 'Я даю ', docLink('consent/', 'согласие на обработку персональных данных'), ' и принимаю ', docLink('terms/', 'пользовательское соглашение'), '. Как мы обращаемся с данными — в ', docLink('privacy/', 'политике'), '.')) };
  }
  var pendingCode = '';   // код из ссылки-приглашения, если человек нажал «Не сейчас»
  var isInvite = function (s) { return /^[A-Za-z0-9]{4}-?[A-Za-z0-9]{4}$/.test(s); };
  var fmtCode = function (c) { return c.slice(0, 4) + '-' + c.slice(4); };
  var link = function (c) { return location.origin + location.pathname + '#invite=' + c; };
  var dt = function (t) { var d = new Date(t); return d.getDate() + ' ' + C.MON_GEN[d.getMonth()]; };

  /* кто я: имя, владелец ли, сколько распознаваний осталось */
  function refresh() {
    if (!C.srvToken()) { me = null; paint(); return Promise.resolve(null); }
    return post('/me').then(function (j) { me = j; paint(); return j; }, function (e) {
      if (e.status === 401) { me = { bad: true }; } else me = { err: e.message };
      paint();
      return null;
    });
  }
  function enter(code) {
    code = String(code || '').trim();
    if (!code) return Promise.reject(new Error('Введите код'));
    if (isInvite(code)) {
      return post('/join', { code: code }, true).then(function (j) { C.srvToken(j.token); return refresh(); }).then(function () {
        C.toast('Готово, вы вошли как ' + (me && me.name || 'тестировщик'));
        afterLogin();
      });
    }
    // код владельца (секрет OWNER)
    var prev = C.srvToken();
    C.srvToken(code);
    return post('/me').then(function (j) { me = j; paint(); C.toast(j.owner ? 'Вы вошли как владелец' : 'Код подошёл'); afterLogin(); }, function (e) {
      C.srvToken(prev);
      throw e.status === 401 ? new Error('Код не подошёл') : e;
    });
  }
  // после входа: досинхронизировать push и облако с новым токеном
  function afterLogin() {
    if (window.CalCloud && window.CalCloud._on && window.CalCloud._on()) window.CalCloud.run();
  }
  function logout() {
    C.ask('Push-уведомления, синхронизация и распознавание расписания перестанут работать на этом устройстве, пока вы снова не войдёте. Данные календаря останутся.', { title: 'Выйти с сервера?', ok: 'Выйти', danger: true })
      .then(function (ok) { if (ok) doLogout(); });
  }
  function doLogout() {
    // токен удаляется и на сервере; если сервер недоступен — всё равно выходим на устройстве
    var done = function () {
      C.srvToken('');
      me = null;
      paint();
      // копия токена у сервис-воркера для push тоже стирается
      try {
        caches.open('push-cfg').then(function (c) {
          var u = new URL('push-cfg.json', location.href).href;
          return c.match(u).then(function (r) { return r && r.json(); }).then(function (cfg) {
            if (cfg) { cfg.token = ''; return c.put(u, new Response(JSON.stringify(cfg))); }
          });
        }).catch(function () { /* без копии */ });
      } catch (e) { /* нет caches */ }
    };
    post('/logout').then(done, done);
  }

  /* ---------- раздел настроек ---------- */
  function loginForm(err) {
    var inp = h('input', { type: 'text', placeholder: 'например, K7M2-QX9P', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'off', autocorrect: 'off', value: pendingCode });   // код владельца чувствителен к регистру; приглашения сервер сам переводит в заглавные
    var st = h('div', { class: 'small' + (err ? ' imp-err' : ' mute') }, err || '');
    var go = h('button', { type: 'button', class: 'btn primary' }, 'Войти');
    var HINT = 'Чтобы войти, отметьте согласие выше.';
    var sync = function (on) {
      go.disabled = !on;
      if (!on && !st.textContent) { st.className = 'small mute'; st.textContent = HINT; }
      else if (on && st.textContent === HINT) st.textContent = '';
    };
    var pd = consentBox(sync);
    sync(pd.cb.checked);
    go.onclick = function () {
      if (!pd.cb.checked) return;
      if (!inp.value.trim()) { st.className = 'small imp-err'; st.textContent = 'Введите код'; inp.focus(); return; }
      markConsent();
      pendingCode = '';
      go.disabled = true; st.className = 'small mute'; st.textContent = 'Проверяю…';
      enter(inp.value).catch(function (e) { st.className = 'small imp-err'; st.textContent = e.message; }).then(function () { go.disabled = false; });
    };
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') go.click(); });
    return [
      h('p', { class: 'mute small', style: 'margin-top:0' }, 'Push-уведомления, синхронизация между устройствами и распознавание расписания по скриншоту работают через сервер. Чтобы ими пользоваться, введите код приглашения или код входа, созданный на другом вашем устройстве. Код приглашения выдаёт Миси, наш ',
        h('a', { href: 'https://t.me/MyCalendarHelp_bot', target: '_blank', rel: 'noopener' }, 'помощник в Telegram'), ': кнопка «Код для сервера».'),
      h('label', { class: 'field' }, 'Код приглашения или код входа', inp),
      pd.el,
      h('div', { class: 'cs-row' }, go),
      st
    ];
  }
  /* после входа: что ещё подключить через сервер. Всё лежит рядом, строками ниже, — кнопка раскрывает нужную */
  function nextSteps() {
    var list = [['Синхронизация устройств', 'Одни записи на телефоне и компьютере', window.CalCloud && window.CalCloud._on()]];
    if (!window.CalNative && window.CalPush) list.push(['Push-уведомления', 'Напоминания при закрытом календаре', window.CalPush.isOn()]);
    list = list.filter(function (x) { return !x[2]; });
    return list.length ? h('div', { class: 'srv-next' }, h('b', null, 'Осталось подключить'), list.map(function (x) {
      return h('div', { class: 'srv-row' }, h('span', null, x[0], h('small', { class: 'mute' }, x[1])), h('button', { type: 'button', class: 'btn', onclick: function () { C.openSettings(x[0]); } }, 'Открыть'));
    })) : h('p', { class: 'mute small' }, 'Всё, что работает через сервер, подключено.');
  }
  function aiLine(ai) {
    if (!ai) return null;
    if (ai.off) return 'Распознавание скриншотов на этом сервере сейчас выключено.';
    return ai.limit ? 'Распознавание расписания сегодня: ' + ai.used + ' из ' + ai.limit + ' картинок.' : 'Распознано картинок сегодня: ' + ai.used + ' (без лимита).';
  }
  function paint() {
    if (!box) return;
    var kids, linkBox = h('div');
    if (!C.srvToken()) kids = loginForm();
    else if (!me) kids = [h('p', { class: 'mute small' }, 'Проверяю доступ…')];
    else if (me.bad) { kids = loginForm('Сохранённый код больше не действует. Попросите новый код приглашения.'); }
    else if (me.err) kids = [h('p', { class: 'small' }, 'Не удалось связаться с сервером: ' + me.err),
      h('div', { class: 'cs-row' }, h('button', { type: 'button', class: 'btn', onclick: refresh }, 'Повторить'), h('button', { type: 'button', class: 'btn', onclick: logout }, 'Выйти'))];
    else {
      kids = [
        h('p', { style: 'margin-top:0' }, me.owner ? 'Вы владелец сервера.' : 'Вы вошли как ', me.owner ? null : h('b', null, me.name), me.owner ? null : '.'),
        h('p', { class: 'mute small' }, aiLine(me.ai)),
        h('div', { class: 'cs-row' }, h('button', { type: 'button', class: 'btn', onclick: function () { linkOther(linkBox); } }, 'Войти на другом устройстве'), h('button', { type: 'button', class: 'btn', onclick: logout }, 'Выйти')),
        linkBox, nextSteps()
      ];
      if (me.owner) kids.push(ownerPanel());
    }
    box.replaceChildren.apply(box, kids.filter(Boolean));
  }

  /* одноразовый код на 10 минут: на другом устройстве ввести его как код приглашения или открыть ссылку */
  function linkOther(out) {
    out.replaceChildren(h('p', { class: 'mute small' }, 'Создаю код…'));
    post('/link').then(function (j) {
      var url = link(j.code), left = h('span', { class: 'mute small' }), timer;
      function tick() {
        var s = Math.max(0, Math.round((j.exp - Date.now()) / 1000));
        left.textContent = s ? 'действует ещё ' + Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2) : 'код истёк, создайте новый';
        if (!s || !out.isConnected) clearInterval(timer);
      }
      out.replaceChildren(h('div', { class: 'acc-inv' },
        h('p', { class: 'small', style: 'margin-top:0' }, 'На другом устройстве откройте календарь → Настройки → Доступ к серверу и введите этот код. Или откройте там ссылку — например, отправьте её себе в мессенджер.'),
        h('div', { class: 'cs-row' }, h('code', { class: 'cs-key' }, fmtCode(j.code)), left),
        h('div', { class: 'cs-row' },
          h('button', { type: 'button', class: 'btn', onclick: function () { copy(url, 'Ссылка'); } }, 'Копировать ссылку'),
          h('button', { type: 'button', class: 'btn', onclick: function () { copy(fmtCode(j.code), 'Код'); } }, 'Копировать код'),
          navigator.share ? h('button', { type: 'button', class: 'btn', onclick: function () { navigator.share({ text: 'Вход в My Calendar: ' + url }).catch(function () { /* отменили */ }); } }, 'Отправить…') : null),
        h('p', { class: 'mute small' }, 'Код одноразовый. Синхронизацию данных между устройствами включите отдельно: Настройки → Сервер → Синхронизация устройств.')));
      tick(); timer = setInterval(tick, 1000);
    }, function (e) { out.replaceChildren(h('p', { class: 'small imp-err' }, (e.status === 404 ? 'Сервер пока не умеет это делать: нужна его новая версия.' : e.message))); });
  }

  /* ---------- владелец: приглашения и тестировщики ---------- */
  function copy(text, what) {
    (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () { C.toast(what + ' скопирован' + (what === 'Ссылка' ? 'а' : '')); }, function () { prompt('Скопируйте:', text); });
  }
  function ownerPanel() {
    var wrap = h('div', { class: 'cs-token' });
    var name = h('input', { type: 'text', placeholder: 'например, Саша', maxlength: 40 });
    var uses = h('input', { type: 'number', min: 1, max: 30, value: 1, style: 'width:80px' });
    var out = h('div');
    var list = h('div', { class: 'acc-list' }, h('p', { class: 'mute small' }, 'Загружаю список…'));
    var make = h('button', { type: 'button', class: 'btn primary' }, 'Создать приглашение');
    make.onclick = function () {
      make.disabled = true;
      post('/admin/invite', { label: name.value, uses: +uses.value || 1 }).then(function (j) {
        out.replaceChildren(invCard(j.code, name.value.trim() || 'Тестировщик', j.left));
        name.value = ''; uses.value = 1;
        loadUsers(list);
      }, function (e) { out.replaceChildren(h('p', { class: 'small imp-err' }, e.message)); }).then(function () { make.disabled = false; });
    };
    wrap.append(
      h('h4', { style: 'margin:0 0 6px' }, 'Пригласить тестировщика'),
      h('p', { class: 'mute small', style: 'margin-top:0' }, 'Человек вводит код в Настройки → Доступ к серверу или просто открывает ссылку. Код действует 14 дней.'),
      h('div', { class: 'opts' }, h('label', null, 'Имя', name), h('label', null, 'Сколько человек', uses)),
      h('div', { class: 'cs-row' }, make),
      out,
      h('h4', { style: 'margin:14px 0 6px' }, 'Кто пользуется'),
      list,
      h('h4', { style: 'margin:14px 0 6px' }, 'Ваши другие устройства'),
      h('p', { class: 'mute small', style: 'margin-top:0' }, 'Устройства, где вы вошли кодом «Войти на другом устройстве». Если какое-то потеряно — отключите все и войдите заново там, где нужно. Вход кодом владельца это не затрагивает.'),
      h('div', { class: 'cs-row' }, h('button', { type: 'button', class: 'btn danger', onclick: function () {
        C.ask('Вход кодом владельца это не затронет.', { title: 'Отключить все ваши устройства, вошедшие по коду входа?', ok: 'Отключить', danger: true }).then(function (ok) {
          if (!ok) return;
          post('/admin/owner-logout').then(function (j) { C.toast('Отключено устройств: ' + (j.n || 0)); }, function (e) { C.toast(e.status === 404 ? 'Сервер пока не умеет это делать: нужна новая версия сервера.' : e.message); });
        });
      } }, 'Отключить мои другие устройства')));
    loadUsers(list);
    return wrap;
  }
  function invCard(code, label, left) {
    var url = link(code), msg = 'Приглашение в My Calendar: открой ' + url + ' (или введи код ' + fmtCode(code) + ' в Настройки → Доступ к серверу)';
    return h('div', { class: 'acc-inv' },
      h('div', { class: 'cs-row' }, h('code', { class: 'cs-key' }, fmtCode(code)), h('span', { class: 'mute small' }, label + (left > 1 ? ', на ' + left + ' человек' : ''))),
      h('div', { class: 'cs-row' },
        h('button', { type: 'button', class: 'btn', onclick: function () { copy(url, 'Ссылка'); } }, 'Копировать ссылку'),
        h('button', { type: 'button', class: 'btn', onclick: function () { copy(fmtCode(code), 'Код'); } }, 'Копировать код'),
        navigator.share ? h('button', { type: 'button', class: 'btn', onclick: function () { navigator.share({ text: msg }).catch(function () { /* отменили */ }); } }, 'Отправить…') : null));
  }
  function loadUsers(list) {
    post('/admin/users').then(function (j) {
      var rows = [];
      rows.push(h('div', { class: 'acc-row' }, h('b', null, 'Вы'), h('span', { class: 'mute small' }, 'картинок сегодня: ' + j.owner.ai + ' · устройств с push: ' + j.owner.devices)));
      j.users.forEach(function (u) {
        rows.push(h('div', { class: 'acc-row' },
          h('b', null, u.name),
          h('span', { class: 'mute small' }, 'с ' + dt(u.t) + ' · картинок сегодня: ' + u.ai + ' из ' + j.limit + ' · вошёл на устройствах: ' + (u.logins || 1) + ' · с push: ' + u.devices),
          h('button', { type: 'button', class: 'btn danger', onclick: function () {
            C.ask('У этого человека перестанут работать push, синхронизация и распознавание. Его данные на устройстве останутся.', { title: 'Отключить «' + u.name + '» от сервера?', ok: 'Отключить', danger: true }).then(function (ok) {
              if (!ok) return;
              post('/admin/revoke', { uid: u.uid }).then(function () { C.toast('Отключено'); loadUsers(list); }, function (e) { C.toast(e.message); });
            });
          } }, 'Отключить')));
      });
      if (!j.users.length) rows.push(h('p', { class: 'mute small' }, 'Пока никого: создайте приглашение выше.'));
      if (j.invites.length) {
        rows.push(h('h4', { style: 'margin:14px 0 6px' }, 'Неиспользованные приглашения'));
        j.invites.forEach(function (i) {
          rows.push(h('div', { class: 'acc-row' },
            h('code', null, fmtCode(i.code)),
            h('span', { class: 'mute small' }, i.label + ' · осталось входов: ' + i.left + ' · до ' + dt(i.exp)),
            h('button', { type: 'button', class: 'btn', onclick: function () { copy(link(i.code), 'Ссылка'); } }, 'Ссылка'),
            h('button', { type: 'button', class: 'btn', onclick: function () { post('/admin/uninvite', { code: i.code }).then(function () { loadUsers(list); }); } }, 'Отменить')));
        });
      }
      list.replaceChildren.apply(list, rows);
    }, function (e) { list.replaceChildren(h('p', { class: 'small imp-err' }, 'Список не загрузился: ' + (e.status === 404 ? 'Сервер пока не умеет это делать: нужна его новая версия.' : e.message))); });
  }

  C.extra.push(function () {
    var when = (function () { try { return localStorage.getItem(PD); } catch (e) { return null; } })();
    return h('div', { class: 'set-sec' }, h('h3', null, 'Документы'),
      h('p', { class: 'mute small', style: 'margin-top:0' }, 'Записи календаря хранятся на этом устройстве. На сервер данные уходят, только если вы вошли по коду приглашения.'),
      h('ul', { class: 'doc-links' },
        h('li', null, docLink('privacy/', 'Политика обработки персональных данных')),
        h('li', null, docLink('terms/', 'Пользовательское соглашение')),
        h('li', null, docLink('consent/', 'Согласие на обработку персональных данных'))),
      when ? h('p', { class: 'mute small' }, 'Согласие дано ' + new Date(when).toLocaleDateString('ru-RU') + '. Отозвать его и удалить данные с сервера: romainromich@yandex.ru') : null);
  });
  C.extra.push(function () {
    box = h('div');
    paint();
    refresh();
    return h('div', { class: 'set-sec' }, h('h3', null, 'Доступ к серверу'), box);
  });

  /* ---------- ссылка-приглашение …#invite=КОД ---------- */
  function fromLink() {
    var m = /[#&]invite=([A-Za-z0-9-]{8,9})/.exec(location.hash);
    if (!m) return;
    history.replaceState(null, '', location.pathname + location.search);
    var code = m[1];
    var go = function () { enter(code).catch(function (e) { C.toast(e.message); }); };
    if (!consented()) {
      return C.choose('Согласие на обработку данных',
        h('span', null, 'Push-уведомления, синхронизация и распознавание расписания работают через сервер. Чтобы войти по приглашению, нужно ваше ',
          docLink('consent/', 'согласие на обработку персональных данных'), ' и ', docLink('terms/', 'пользовательское соглашение'), '. Как мы обращаемся с данными — в ', docLink('privacy/', 'политике'), '.'),
        [[false, 'Не сейчас'], [true, 'Согласен, войти', 'primary']]).then(function (ok) {
          if (ok === true) { markConsent(); go(); return; }
          // код не теряется: он уже вписан в поле входа
          pendingCode = code;
          C.toast('Код приглашения сохранён: войти можно в Настройках → Сервер → Доступ к серверу');
        });
    }
    // ссылку могли прислать в чате: без вопроса не входим даже тому, кто уже давал согласие
    if (!C.srvToken()) return C.ask('Push-уведомления, синхронизация и распознавание расписания заработают через сервер.', { title: 'Войти по приглашению ' + fmtCode(code.replace('-', '')) + '?', ok: 'Войти' }).then(function (ok) { if (ok) go(); else { pendingCode = code; } });
    C.ask('Вы уже вошли на этом устройстве.', { title: 'Войти заново по приглашению ' + fmtCode(code.replace('-', '')) + '?', ok: 'Войти' }).then(function (ok) { if (ok) go(); });
  }
  window.addEventListener('hashchange', fromLink);
  setTimeout(fromLink, 600);

  window.CalAccount = { refresh: refresh, me: function () { return me; }, enter: enter };
})();
