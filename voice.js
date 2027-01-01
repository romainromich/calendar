/* Голосовой ввод события: «завтра в три линал» */
(function () {
  'use strict';
  var C = window.Cal, P = window.CalParse;
  if (!C || !P) return;
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var box = document.querySelector('.quick'), input = document.getElementById('quick');
  if (!SR || !box || !input) return;
  var h = C.h, rec = null, listening = false, finalText = '', gotAny = false, guard = 0, cap = 0;
  var placeholder = input.placeholder;

  var btn = h('button', { type: 'button', class: 'mic', id: 'micBtn', 'aria-label': 'Голосовой ввод события', title: 'Сказать событие голосом' });
  btn.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
  box.classList.add('hasmic');
  box.append(btn);

  function ui(on) {
    listening = on;
    clearTimeout(guard); clearTimeout(cap);
    btn.classList.toggle('on', on);
    input.placeholder = on ? 'Слушаю… «завтра в три линал» или «заметка на пятницу взять зачётку»' : placeholder;
  }
  function done(text) {
    text = String(text || '').trim();
    input.value = '';
    input.dispatchEvent(new Event('input'));
    if (!text) { C.toast('Не расслышал. Нажмите на микрофон и повторите.'); return; }
    // «заметка на пятницу взять зачётку» — плашка на день без времени (daynotes.js)
    var S = C.S, r = P.parseQuick(text, new Date(), S.cats, S.settings.defaultCat, { spoken: true });
    var nt = text.replace(/^(?:поставь|добавь|создай|запиши|сделай)(?:те)?\s+(?:мне\s+)?(?:новую\s+)?(?=заметк|напоминалк)/i, '');
    // «запиши пробежку на завтра в 10» и «запиши меня к врачу» — события, а не заметки
    var asEvent = /^\s*запиши(?:те)?\s/i.test(nt) && (r.hasTime || /^\s*запиши(?:те)?\s+(?:меня|нас)\s/i.test(nt));
    if (window.CalNotes && window.CalNotes.isNote(nt) && !asEvent) { window.CalNotes.addFromText(nt, true); return; }
    var d = C.parseYmd(r.date), when = C.DOW_SHORT[d.getDay()] + ', ' + d.getDate() + ' ' + C.MON_GEN[d.getMonth()] + (r.hasTime ? ', ' + C.hm(r.start) + '–' + C.hm(r.end) : '');
    if (!r.hasTime) {                                  // без времени не угадываем: открываем форму с тем, что поняли
      C.setAnchor(d);
      C.openEvent(null, { title: r.title, date: r.date, start: r.start, end: r.end, cat: r.cat, place: r.place, rep: r.rep, lesson: r.study === 2 ? true : undefined });
      C.toast('Услышал: «' + text + '». Времени не было, поставьте его в форме.');
      return;
    }
    if (r.study && !r.due) {                           // учёба: название, день и время уже стоят, аудиторию и прочее дописывает человек
      var pre = { title: r.title, date: r.date, start: r.start, end: r.end, cat: r.cat, place: r.place };
      if (r.rep) pre.rep = r.rep;
      if (r.study === 2) pre.lesson = true;
      C.setAnchor(d);
      C.openEvent(null, pre);
      C.toast('Услышал: «' + text + '». Допишите, что нужно, и сохраните.');
      return;
    }
    var ev = C.mark({ id: C.uid(), title: r.title, date: r.date, start: r.start, end: r.end, cat: r.cat, notes: '', rep: r.rep, ex: [], place: r.place });
    var snap = C.snapshot();
    S.events.push(ev); C.save(); C.setAnchor(d);
    if (document.documentElement.hasAttribute('data-glass')) {
      C.offerUndo(snap, '«' + r.title + '» добавлено', { ev: ev, date: r.date, label: 'Добавлено по голосу', edit: true, note: 'Услышал: «' + text + '»' });
      return;
    }
    var t = C.toast(r.title + ' · ' + when, { title: 'Добавил по голосу', ms: 15000 });
    var row = h('div', { style: 'display:flex;gap:8px;margin-top:8px' },
      h('button', { type: 'button', class: 'btn', onclick: function () { S.events = S.events.filter(function (x) { return x !== ev; }); C.save(); C.render(); t.remove(); } }, 'Отменить'),
      h('button', { type: 'button', class: 'btn', onclick: function () { t.remove(); C.openEvent(C.eventsOn(r.date, true).filter(function (x) { return x.id === ev.id; })[0]); } }, 'Изменить'));
    t.querySelector('.grow').append(h('div', { class: 'mute small' }, 'Услышал: «' + text + '»'), row);
  }
  /* Микрофон запрещён: объясняем по шагам, куда нажать, — для приложения и для браузера по-своему */
  function micHelp() {
    var NT = window.CalNative, ua = navigator.userAgent;
    var ios = /iPhone|iPad|iPod/.test(ua), mobile = /Android|iPhone|iPad|iPod/.test(ua);
    var steps = NT ? ['Нажмите «Открыть настройки» ниже.', 'Выберите «Разрешения» → «Микрофон».', 'Отметьте «Разрешить только во время использования приложения».', 'Вернитесь сюда и снова нажмите на микрофон.'] :
      ios ? ['В Safari нажмите «аА» слева от адреса сайта.', 'Выберите «Настройки веб-сайта» → «Микрофон» → «Разрешить».', 'Снова нажмите на микрофон.'] :
      mobile ? ['Нажмите на значок слева от адреса сайта (замок или ползунки).', 'Выберите «Разрешения» → «Микрофон» и включите его.', 'Обновите страницу и снова нажмите на микрофон.'] :
      ['Нажмите на значок слева от адреса сайта (замок или ползунки).', 'Включите «Микрофон».', 'Обновите страницу и снова нажмите на микрофон.'];
    var dlg = h('dialog', { class: 'demo-sheet', 'aria-labelledby': 'micT' });
    var close = function () { dlg.close(); };
    dlg.addEventListener('close', function () { dlg.remove(); });
    var ol = h('ol', { class: 'mute', style: 'margin:0 0 16px;padding-left:20px;line-height:1.5' });
    steps.forEach(function (s) { ol.append(h('li', null, s)); });
    var act = h('div', { class: 'demo-sheet-act', style: 'display:grid;gap:8px' });
    if (NT && NT.openAppSettings) act.append(h('button', { type: 'button', class: 'btn primary', onclick: function () { close(); NT.openAppSettings().catch(function () { C.toast('Откройте вручную: Настройки телефона → Приложения → Календарь → Разрешения.'); }); } }, 'Открыть настройки'));
    act.append(h('button', { type: 'button', class: 'btn' + (NT ? '' : ' primary'), onclick: close }, NT ? 'Не сейчас' : 'Понятно'));
    dlg.append(
      h('h2', { id: 'micT' }, 'Нужен доступ к микрофону'),
      h('p', { class: 'mute', style: 'margin:0 0 10px' }, (NT ? 'Сейчас Android не даёт календарю микрофон.' : 'Сейчас браузер не даёт сайту микрофон.') + ' Календарь слушает, только пока горит кнопка микрофона, и превращает фразу в событие. Чтобы включить:'),
      ol, act);
    if (NT && NT.micErr) dlg.insertBefore(h('p', { class: 'mute small', style: 'margin:0 0 12px;opacity:.7' }, 'Ответ Android: ' + NT.micErr), act);
    document.body.append(dlg);
    dlg.showModal();
  }
  function start() {
    var shown = false, over = false, me;
    rec = me = new SR();
    rec.lang = 'ru-RU'; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
    finalText = ''; gotAny = false;
    rec.onresult = function (e) {
      if (over) return;
      var interim = '';
      for (var i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) finalText += e.results[i][0].transcript + ' ';
        else interim += e.results[i][0].transcript;
      }
      gotAny = true;
      input.value = (finalText + interim).trim();
    };
    rec.onerror = function (e) {
      if (over) return;                                  // запись уже закрыта: поздние ответы службы не показываем
      shown = true;
      if (me._manual && (e.error === 'no-speech' || e.error === 'aborted')) return;   // сами выключили, ничего не сказав, — это отмена
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { micHelp(); return; }
      var m = e.error === 'no-speech' ? 'Не расслышал. Нажмите на микрофон и повторите.' :
        e.error === 'network' ? (navigator.onLine === false || window.CalNative ? 'Нет сети: распознавание речи работает через интернет.' :
          'Браузер не достучался до службы распознавания речи (в Chrome это серверы Google, из России они часто недоступны). Надиктуйте в строку ввода голосовым вводом системы: Win+H на компьютере или микрофон на клавиатуре телефона.') :
        e.error === 'service-unavailable' ? 'На телефоне нет службы распознавания речи. Установите или включите приложение «Google» и повторите.' :
        e.error === 'audio-capture' ? (window.CalNative ? 'Служба распознавания не получила микрофон. Разрешите его приложению «Google»: Настройки → Приложения → Google → Разрешения → Микрофон.' :
          'Микрофон занят или служба распознавания не ответила. Закройте другие приложения с микрофоном и повторите.') :
        e.error === 'aborted' ? '' : 'Не получилось распознать речь (' + e.error + ').';
      if (m) C.toast(m);
    };
    rec.onend = function () {
      if (over) return;                                  // конец приходит один раз, даже если служба пришлёт его повторно
      over = true;
      if (rec === me) rec = null;
      ui(false);
      var said = String(finalText || input.value || '').trim();
      if (shown || (!said && me._manual)) { input.value = ''; return; }
      done(said);
    };
    try { rec.start(); ui(true); cap = setTimeout(stop, 30000); } catch (e) { rec = null; ui(false); C.toast('Не удалось включить микрофон.'); }   // дольше 30 с не слушаем
  }
  // Повторное нажатие всегда выключает кнопку: если служба распознавания не завершилась сама, закрываем запись за неё
  function stop() {
    var r = rec;
    if (!r) { ui(false); return; }
    r._manual = true;
    try { r.stop(); } catch (e) { /* уже остановлен */ }
    clearTimeout(guard);
    guard = setTimeout(function () { if (rec === r && r.onend) r.onend(); }, 2000);
  }
  btn.addEventListener('click', function () {
    if (listening) { stop(); return; }
    start();
  });
})();
