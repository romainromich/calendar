/* Разбор быстрого ввода: «завтра 15:00 линал #учёба» -> событие */
(function (root) {
  var MONTHS = ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
  var L = '(?<![\\p{L}\\d])', R = '(?![\\p{L}\\d])';
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function addDays(d, n) { var r = new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); return r; }

  /* голосовой ввод: «в три тридцать», «в 7 вечера», «в 3» (час 1–7 без уточнения считаем дневным) */
  var HOURW = { 'двадцать три': 23, 'двадцать два': 22, 'двадцать один': 21, 'двадцать': 20, 'девятнадцать': 19, 'восемнадцать': 18, 'семнадцать': 17,
    'шестнадцать': 16, 'пятнадцать': 15, 'четырнадцать': 14, 'тринадцать': 13, 'двенадцать': 12, 'одиннадцать': 11, 'десять': 10, 'девять': 9,
    'восемь': 8, 'семь': 7, 'шесть': 6, 'пять': 5, 'четыре': 4, 'три': 3, 'два': 2, 'один': 1, 'час': 1 };
  var MINW = { 'пятьдесят пять': 55, 'пятьдесят': 50, 'сорок пять': 45, 'сорок': 40, 'тридцать пять': 35, 'тридцать': 30, 'двадцать пять': 25,
    'двадцать': 20, 'пятнадцать': 15, 'десять': 10, 'ноль пять': 5, 'ноль ноль': 0 };
  function alt(map) { return Object.keys(map).sort(function (a, b) { return b.length - a.length; }).join('|'); }
  function normalizeSpoken(text) {
    var t = String(text || '');
    // «в три тридцать» -> «в 3:30»
    t = t.replace(new RegExp(L + '(в|к|с|до)\\s+(' + alt(HOURW) + ')(?:\\s+(?:часов|часа|час))?(?:\\s+(' + alt(MINW) + '))?' + R, 'giu'), function (m, p, hw, mw) {
      var h = HOURW[hw.toLowerCase()], mm = mw ? MINW[mw.toLowerCase()] : null;
      return p + ' ' + h + (mm !== null && mm !== undefined ? ':' + pad(mm) : '');
    });
    // «на 5 вечера», «на два часа дня» -> «в …»; «на 2 дня» и «на 2 часа» — длительность, их не трогаем
    t = t.replace(new RegExp(L + 'на\\s+((?:' + alt(HOURW) + '|\\d{1,2})(?::\\d{2})?(?:\\s+(?:часов|часа|час))?\\s+(?:утра|вечера|ночи)|(?:' + alt(HOURW) + '|\\d{1,2})\\s+(?:часов|часа|час)\\s+дня)' + R, 'giu'), 'в $1');
    t = t.replace(new RegExp(L + '(в|к|с|до)\\s+(' + alt(HOURW) + ')(?:\\s+(?:часов|часа|час))?(?=\\s+(?:утра|дня|вечера|ночи))', 'giu'), function (m, p, hw) { return p + ' ' + HOURW[hw.toLowerCase()]; });
    // «в 15 00» -> «в 15:00»
    t = t.replace(new RegExp(L + '(в|к|с)\\s+(\\d{1,2})\\s+(\\d{2})' + R, 'giu'), function (m, p, h, mm) {
      return +h <= 23 && +mm <= 59 ? p + ' ' + h + ':' + mm : m;
    });
    // утро/день/вечер/ночь и час 1–7 без уточнения
    var re = new RegExp(L + '(в|к|с|до)\\s+(\\d{1,2})(?::(\\d{2}))?(?:\\s*(?:часов|часа|час)(?![\\p{L}]))?(?:\\s+(утра|дня|вечера|ночи))?(?![\\p{L}\\d:.])(?!\\s+(?:' + MONTHS.join('|') + '))', 'giu');
    t = t.replace(re, function (m, p, hs, mm, q) {
      var h = +hs;
      if (h > 23) return m;
      q = q ? q.toLowerCase() : '';
      if (q === 'утра') h = h === 12 ? 0 : h;
      else if (q === 'дня' || q === 'вечера') h = h < 12 ? h + 12 : h;
      else if (q === 'ночи') h = h === 12 ? 0 : h;
      else if (h >= 1 && h <= 7) h += 12;
      return p + ' ' + h + ':' + (mm || '00');
    });
    return t;
  }

  /* ---------- голос: из фразы остаётся только само событие ----------
     «поставь пробежку на завтра» → «Пробежка», «у меня завтра встреча» → «Встреча», «напомни позвонить маме» → «Позвонить маме» */
  var E = '(?=[\\s,.:!—–-]|$)[\\s,.:!—–-]*';
  function sp(src) { return new RegExp('^(?:' + src + ')' + E, 'iu'); }
  var SP_FILL = sp('ну|так|вот|слушай(?:те)?|привет|окей|короче|значит|пожалуйста|давай(?:те)?|календарь|миси|а|и|ещ[её]');
  var SP_CMD = sp('(?:поставь|добавь|запиши|запланируй|создай|внеси|занеси|вбей|впиши|закинь|назначь|отметь|пометь|запомни|сделай(?=\\s+(?:нов\\p{L}+\\s+)?(?:событие|напоминание|запись)))(?:те)?(?:-ка)?(?:\\s+(?:мне|меня|нам|нас|себе))?');
  var SP_REM = sp('(?:напомни|напоминай)(?:те)?(?:\\s+(?:мне|нам))?');
  var SP_OBJ = sp('(?:нов(?:ое|ую)\\s+)?(?:событие|мероприятие|напоминание|задачу|дело)(?:\\s+(?:под|с)\\s+названием)?');
  var SP_THAT = sp('о\\s+том,?\\s+что|что|чтобы'), SP_PRO = sp('про');
  var SP_HAVE = sp('у\\s+(?:меня|нас)(?:\\s+(?:там|ещ[её]))?(?:\\s+(?:есть|будет|будут|стоит|намечается|намечен[аоы]?|запланирован[аоы]?|назначен[аоы]?))?|будет|состоится');
  var SP_NEED = sp('(?:(?:мне|нам)\\s+)?(?:нужно|надо|необходимо|предстоит)(?:\\s+будет)?');
  var SP_GO = sp('(?:я|мы)\\s+(?:иду|ид[её]м|пойду|пойд[её]м|еду|едем|поеду|поедем|буду|будем|должен|должна|должны|хочу|хотим|планирую|планируем)');
  var SP_SIGNED = sp('(?:я|мы)\\s+(?:уже\\s+)?записал(?:ся|ась|ись)');
  // после «поставь…» и «запиши на…» название стоит в винительном падеже: «важную встречу» → «важная встреча»
  var SP_FIXED = /^(?:интервью|меню|рагу|шоу|ревю|рандеву|тату|барбекю)$/i;
  function nominative(t) {
    var w = t.split(' '), i = 0;
    if (w[1] && (/(?:ть|ти|чь)(?:ся)?$/i.test(w[1]) || /^пару$/i.test(w[0]) && /^(?:раз|штук|слов|дел|вещей)$/i.test(w[1]))) return t;            // «маму встретить»
    while (i < w.length - 1 && /^[а-яё]{2,}(?:ую|юю)$/i.test(w[i])) { w[i] = w[i].replace(/ую$/i, 'ая').replace(/юю$/i, 'яя'); i++; }
    if (w[i].length > 3 && /^[а-яё]+[ую]$/i.test(w[i]) && !SP_FIXED.test(w[i])) w[i] = w[i].replace(/у$/i, 'а').replace(/ю$/i, 'я');
    return w.join(' ');
  }
  function cleanSpoken(title) {
    var t = title, cmd = false, acc = false, moved = true;
    function cut(re) {
      var r = t.replace(re, '');
      if (r === t || !r.trim()) return false;                            // одно слово-команду оставляем: пустое название хуже
      t = r.trim(); moved = true; return true;
    }
    cut(/\s+(?:пожалуйста|спасибо)[.!]*$/iu);
    while (moved) {
      moved = false;
      cut(SP_FILL);
      if (cut(SP_CMD)) cmd = acc = true;
      if (cut(SP_REM)) { cmd = true; acc = false; }
      if (cmd) {
        cut(/^(?:в|во)\s+(?:мой\s+)?(?:календарь|расписание)(?=\s|$)/iu); cut(/\s+(?:в|во)\s+(?:мой\s+)?(?:календар[ье]|расписани[ею])(?=\s|$)/iu);
        if (cut(SP_OBJ)) acc = false;
        if (cut(SP_THAT)) acc = false;
        if (cut(SP_PRO)) acc = true;
      }
      if (cut(SP_SIGNED)) cmd = acc = true;
      if (cut(SP_HAVE) || cut(SP_NEED) || cut(SP_GO)) { cmd = true; acc = false; }
    }
    if (acc) cut(/^на\s+/iu);                                            // «запиши меня на пробежку»
    return { title: acc ? nominative(t) : t, cmd: cmd };
  }
  /* Фраза про учёбу? 0 — нет, 1 — учёба (сдать, экзамен, домашка), 2 — занятие с аудиторией (пара, лекция, предмет) */
  var ST_CLASS = new RegExp(L + '(?:пар[аыуе](?!\\s+(?:раз|друз|подруг|штук|слов|минут|час|дн|вещ|дел))|лекци\\p{L}*|семинар\\p{L}*|практик[аиу]|лаб[аыу]|лабораторн\\p{L}*|лабораторк\\p{L}*|матан\\p{L}*|линал\\p{L}*|математик\\p{L}*|физик[аиуе]|химия|химию|химии|информатик\\p{L}*|программировани\\p{L}*|английск\\p{L}*|физр[аеуы]|физкультур\\p{L}*)' + R, 'iu');
  var ST_LESSON = new RegExp(L + '(?:заняти\\p{L}*|урок\\p{L}*)' + R, 'iu');
  var ST_OTHER = new RegExp(L + '(?:экзамен\\p{L}*|зач[её]т\\p{L}*|коллок\\p{L}*|контрольн\\p{L}*|пересдач\\p{L}*|курсов(?:ая|ую|ой|ик\\p{L}*)|диплом\\p{L}*|уч[её]б\\p{L}*|универ\\p{L}*|институт\\p{L}*|вуз\\p{L}*|колледж\\p{L}*|дз|бдз|домашк\\p{L}*|домашн\\p{L}+\\s+(?:задани|работ)\\p{L}*|реферат\\p{L}*|конспект\\p{L}*|репетитор\\p{L}*)' + R, 'iu');
  var ST_NOT = /йог|спорт|танц|трениров|фитнес|бассейн|плаван|вокал|психолог|вождени/iu;
  var ST_HOME = new RegExp(L + '(?:сдать|сделать|доделать|дописать|написать|выучить|подготовить\\p{L}*|повторить|решить|дз|бдз|домашк\\p{L}*)' + R, 'iu');
  function studyKind(text) {
    var cls = ST_CLASS.test(text) || (ST_LESSON.test(text) && !ST_NOT.test(text));
    if (cls && !ST_HOME.test(text)) return 2;
    return cls || ST_OTHER.test(text) ? 1 : 0;
  }

  /* набранный текст: «15.30» -> «15:30» в роли времени, «10 утра» без предлога */
  function normalizeTyped(text) {
    var t = String(text || '');
    // диапазон с точками: «15.30-17.00»
    t = t.replace(new RegExp(L + '(\\d{1,2})\\.(\\d{2})\\s*([-–—])\\s*(\\d{1,2})[.:](\\d{2})' + R, 'gu'), function (m, a, b, d, c, e) {
      return +a <= 23 && +b <= 59 && +c <= 24 && +e <= 59 ? a + ':' + b + d + c + ':' + e : m;
    });
    // «в 15.30», «до 23.59»
    t = t.replace(new RegExp(L + '(в|с|к|до)\\s+(\\d{1,2})\\.(\\d{2})' + R, 'giu'), function (m, p, a, b) {
      return +a <= 23 && +b <= 59 ? p + ' ' + a + ':' + b : m;
    });
    // «15.30» без предлога, если датой быть не может (месяц > 12)
    t = t.replace(new RegExp(L + '(\\d{1,2})\\.(\\d{2})' + R + '(?!\\.\\d)', 'gu'), function (m, a, b) {
      return +b > 12 && +a <= 23 && +b <= 59 ? a + ':' + b : m;
    });
    // «10 утра» без предлога («2 дня» без предлога — это срок, не время)
    t = t.replace(new RegExp(L + '(\\d{1,2})(?::(\\d{2}))?\\s+(утра|вечера|ночи)' + R, 'giu'), function (m, hs, mm, q, off, str) {
      if (/(?:в|с|к|до|через)\s+$/iu.test(str.slice(0, off))) return m;
      return 'в ' + m;
    });
    return normalizeSpoken(t);
  }

  // полные названия и сокращения «пн…вс» (как пишут в чатах и расписаниях)
  var WD = '(понедельник|вторник|сред[ауые]|четверг|пятниц[ауые]|суббот[ауые]|воскресень[еяю]|пн|вт|ср|чт|пт|сб|вс)';
  var WD_SHORT = { 'пн': 1, 'вт': 2, 'ср': 3, 'чт': 4, 'пт': 5, 'сб': 6, 'вс': 0 };
  function wdIdx(w) {
    w = w.toLowerCase();
    if (w in WD_SHORT) return WD_SHORT[w];
    return w.indexOf('пон') === 0 ? 1 : w.indexOf('вт') === 0 ? 2 : w.indexOf('сред') === 0 ? 3 : w.indexOf('чет') === 0 ? 4 : w.indexOf('пят') === 0 ? 5 : w.indexOf('суб') === 0 ? 6 : 0;
  }
  function round5(m) { return Math.ceil(m / 5) * 5; }
  // время начала по умолчанию: в будущий день — 9:00; сегодня — ближайший целый час,
  // после 21:00 — завтра в 9:00 (если день не назвали явно; «сегодня» вечером — не позже 23:00)
  function defaultStart(date, today, nowM, dateGiven) {
    var key = ymd(today);
    if (date !== key) return { date: date, start: 9 * 60 };
    var next = Math.floor(nowM / 60) * 60 + 60;
    if (next <= 21 * 60) return { date: date, start: Math.max(next, 9 * 60) };
    if (!dateGiven) return { date: ymd(addDays(today, 1)), start: 9 * 60 };
    return { date: date, start: Math.min(next, 23 * 60) };
  }

  function parseQuick(text, now, cats, defaultCat, opts) {
    text = opts && opts.spoken ? normalizeSpoken(text) : normalizeTyped(text);
    var s = ' ' + text + ' ';
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var res = { date: ymd(today), start: 9 * 60, end: null, cat: defaultCat || (cats[0] && cats[0].id), hasDate: false, hasTime: false, rep: null, deadline: false };
    var nowM = now.getHours() * 60 + now.getMinutes();

    function take(re, fn) {
      var g = new RegExp(re.source, re.flags.indexOf('g') < 0 ? re.flags + 'g' : re.flags);
      var m;
      while ((m = g.exec(s))) {
        if (fn(m) !== false) {
          s = s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length);
          return true;
        }
      }
      return false;
    }

    // ---- повтор
    take(new RegExp(L + '(?:каждый|каждую|каждое)\\s+(день|будний\\s+день|неделю|месяц|год)' + R, 'iu'), function (m) {
      var w = m[1].toLowerCase();
      res.rep = w === 'день' ? { type: 'daily', interval: 1, until: '' } : w.indexOf('будн') === 0 ? { type: 'weekly', interval: 1, days: [1, 2, 3, 4, 5], until: '' }
        : w === 'неделю' ? { type: 'weekly', interval: 1, until: '' } : w === 'месяц' ? { type: 'monthly', interval: 1, until: '' } : { type: 'yearly', interval: 1, until: '' };
    }) ||
    take(new RegExp(L + '(?:ежедневно|по\\s+будням)' + R, 'iu'), function (m) {
      res.rep = /будн/i.test(m[0]) ? { type: 'weekly', interval: 1, days: [1, 2, 3, 4, 5], until: '' } : { type: 'daily', interval: 1, until: '' };
    }) ||
    take(new RegExp(L + '(?:(?:каждый|каждую|каждое)\\s+' + WD + '(?:\\s*(?:,|и)\\s*' + WD + ')?' + '|по\\s+(понедельникам|вторникам|средам|четвергам|пятницам|субботам|воскресеньям)(?:\\s*(?:,|и)\\s*(понедельникам|вторникам|средам|четвергам|пятницам|субботам|воскресеньям))?)' + R, 'iu'), function (m) {
      var days = [m[1], m[2], m[3], m[4]].filter(Boolean).map(wdIdx);
      days = days.filter(function (d, i) { return days.indexOf(d) === i; }).sort();
      res.rep = { type: 'weekly', interval: 1, days: days, until: '' };
      var diff = 99;
      days.forEach(function (d) { var x = (d - today.getDay() + 7) % 7; if (x < diff) diff = x; });
      res.date = ymd(addDays(today, diff)); res.hasDate = true;
    });

    // ---- «через …»
    var relTime = null;
    take(new RegExp(L + 'через\\s+(?:(\\d+|пару|полчаса)\\s*)?(минут\\p{L}*|мин|час\\p{L}*|ч|дн\\p{L}*|день|недел\\p{L}*|месяц\\p{L}*)?' + R, 'iu'), function (m) {
      var nRaw = (m[1] || '').toLowerCase(), u = (m[2] || '').toLowerCase();
      if (nRaw === 'полчаса') { relTime = 30; return; }
      if (!u) return false;
      var n = nRaw === 'пару' ? 2 : nRaw ? +nRaw : 1;
      if (/^мин/.test(u)) relTime = n;
      else if (/^ч|^час/.test(u)) relTime = n * 60;
      else if (/^д/.test(u)) { res.date = ymd(addDays(today, n)); res.hasDate = true; }
      else if (/^нед/.test(u)) { res.date = ymd(addDays(today, 7 * n)); res.hasDate = true; }
      else { var d = new Date(today.getFullYear(), today.getMonth() + n, today.getDate()); res.date = ymd(d); res.hasDate = true; }
    });
    if (relTime != null) {
      var at = round5(nowM + relTime);
      res.date = ymd(addDays(today, Math.floor(at / 1440))); res.start = at % 1440; res.hasDate = true; res.hasTime = true;
    }

    // ---- дата
    if (!res.hasDate) take(new RegExp(L + '(?:на\\s+)?послезавтра' + R, 'iu'), function () { res.date = ymd(addDays(today, 2)); res.hasDate = true; }) ||
    take(new RegExp(L + '(?:на\\s+)?завтра' + R, 'iu'), function () { res.date = ymd(addDays(today, 1)); res.hasDate = true; }) ||
    take(new RegExp(L + '(?:на\\s+)?сегодня' + R, 'iu'), function () { res.date = ymd(today); res.hasDate = true; }) ||
    take(new RegExp(L + '(?:на\\s+)?(\\d{1,2})\\s+(' + MONTHS.join('|') + ')(?:\\s+(\\d{4}))?' + R, 'iu'), function (m) {
      var mon = MONTHS.indexOf(m[2].toLowerCase());
      var y = m[3] ? +m[3] : today.getFullYear();
      var d = new Date(y, mon, +m[1]);
      if (d.getMonth() !== mon) return false;
      if (!m[3] && d < today) d = new Date(y + 1, mon, +m[1]);
      res.date = ymd(d); res.hasDate = true;
    }) ||
    // «1.5 ч», «2.5 часа» — это длительность, а не 1 мая
    take(new RegExp(L + '(\\d{1,2})\\.(\\d{1,2})(?:\\.(\\d{2,4}))?' + R + '(?!\\s*(?:ч|час|мин))', 'iu'), function (m) {
      var mon = +m[2] - 1;
      if (mon < 0 || mon > 11 || +m[1] < 1 || +m[1] > 31) return false;
      var y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : today.getFullYear();
      var d = new Date(y, mon, +m[1]);
      if (d.getMonth() !== mon) return false;
      if (!m[3] && d < today) d = new Date(y + 1, mon, +m[1]);
      res.date = ymd(d); res.hasDate = true;
    }) ||
    take(new RegExp(L + '(?:(?:в|во|на)\\s+)?' + WD + R + '(?!\\.)', 'iu'), function (m) {   // «ср. балл» — не среда
      var idx = wdIdx(m[1]);
      var diff = (idx - today.getDay() + 7) % 7;
      if (diff === 0) diff = 7;
      res.date = ymd(addDays(today, diff)); res.hasDate = true;
    });

    // ---- время
    var explicitEnd = null, duration = null;
    if (!res.hasTime) take(new RegExp(L + '(?:с\\s+)?(\\d{1,2})(?::(\\d{2}))?\\s*[-–—]\\s*(\\d{1,2})(?::(\\d{2}))?' + R, 'iu'), function (m) {
      if (!m[2] && !m[4] && !/^с/i.test(m[0]) && !(+m[1] >= 18 && +m[3] <= 8)) return false;
      if (+m[1] > 23 || +m[3] > 24) return false;
      var a = +m[1] * 60 + (m[2] ? +m[2] : 0), b = +m[3] * 60 + (m[4] ? +m[4] : 0);
      if (b <= a && a >= 18 * 60 && b <= 8 * 60) b += 1440;     // «23-2»: через полночь
      if (b <= a) return false;
      res.start = a; explicitEnd = b; res.hasTime = true;
    });
    var dueAt = null;
    take(new RegExp(L + 'до\\s+(\\d{1,2})(?::(\\d{2}))?' + R, 'iu'), function (m) {
      if (+m[1] > 24) return false;
      dueAt = +m[1] * 60 + (m[2] ? +m[2] : 0);
    });
    if (!res.hasTime) {
      take(new RegExp(L + '(?:(?:в|с|к|на)\\s+)?(\\d{1,2}):(\\d{2})' + R, 'iu'), function (m) {
        if (+m[1] > 23 || +m[2] > 59) return false;
        res.start = +m[1] * 60 + +m[2]; res.hasTime = true;
      }) ||
      take(new RegExp(L + '(?:в|с|к)\\s+(\\d{1,2})(?:\\s*ч(?:аса|асов|ас)?)?' + R, 'iu'), function (m) {
        if (+m[1] > 23) return false;
        res.start = +m[1] * 60; res.hasTime = true;
      });
    }
    take(new RegExp(L + '(?:на\\s+)?(\\d+(?:[.,]\\d+)?)\\s*(?:ч|час\\p{L}*)' + R, 'iu'), function (m) {
      duration = Math.round(parseFloat(m[1].replace(',', '.')) * 60);
    }) ||
    take(new RegExp(L + '(?:на\\s+)?(\\d+)\\s*мин\\p{L}*' + R, 'iu'), function (m) { duration = +m[1]; });

    if (dueAt != null) {
      // «сдать лабу до 23:59»: без времени начала это срок, а не блок с 9 утра
      if (res.hasTime && explicitEnd == null) {
        // «с 23 до 2»: «до 2» уже стало 14:00 (днём), а вечером имеется в виду ночь
        var raw = dueAt <= res.start && dueAt >= 13 * 60 && dueAt < 20 * 60 ? dueAt - 720 : dueAt;
        explicitEnd = raw <= res.start && res.start >= 18 * 60 && raw <= 8 * 60 ? raw + 1440 : dueAt;
      }
      else if (!res.hasTime) { res.start = Math.min(dueAt, 24 * 60 - 1); res.hasTime = true; res.deadline = true; duration = duration || 15; }
    }
    if (!res.hasTime) {
      // без времени: не ставим в уже прошедшие 9:00 — ближайший целый час, а поздно вечером — завтра в 9:00
      var dflt = defaultStart(res.date, today, nowM, res.hasDate);
      res.date = dflt.date; res.start = dflt.start;
    }
    if (explicitEnd != null && explicitEnd > res.start) res.end = explicitEnd;
    else res.end = res.start + (duration || 60);
    if (res.end > res.start + 16 * 60) res.end = res.start + 16 * 60;
    if (res.deadline && res.end > 24 * 60) res.end = 24 * 60;          // срок в 23:59 не переходит на завтра

    // ---- аудитория или кабинет: «ауд 3204», «ауд. 1102а», «аудитория 3204», «каб. 12» → поле «место»
    take(new RegExp(L + '(ауд(?:итори[яиюе])?|каб(?:инет[ае]?)?)\\.?\\s*(\\d[\\dа-яa-z/-]*)' + R, 'iu'), function (m) { res.place = (/^к/i.test(m[1]) ? 'каб. ' : 'ауд. ') + m[2]; });

    // ---- категория
    var tag = null;
    take(/#(\p{L}+)/u, function (m) {
      var t = m[1].toLowerCase();
      for (var i = 0; i < cats.length; i++) {
        if (cats[i].name.toLowerCase().indexOf(t) === 0 || cats[i].id.toLowerCase() === t) { tag = cats[i].id; return true; }
      }
      return false;
    });
    // одно правило для текста и голоса: срок — в «Дедлайны», учёба — в «Учёбу», всё остальное — в календарь по умолчанию («Личное»)
    function find(id, re) {
      var c = cats.filter(function (x) { return x.id === id; })[0] || cats.filter(function (x) { return re.test(x.name || ''); })[0];
      return c ? c.id : '';
    }
    var due = find('deadline', /дедлайн|срок/i), st = find('study', /уч[её]б/i);
    res.study = studyKind(text);
    res.due = !!due && (res.deadline || /дедлайн/i.test(text));
    if (tag) res.cat = tag;
    else if (res.due) res.cat = due;
    else if (res.study && st) res.cat = st;

    // ---- название
    var title = s.replace(/\s+/g, ' ').trim(), said = null;
    if (opts && opts.spoken && !opts.keep) {
      said = cleanSpoken(title.replace(/\s+(?:в|во|на|до|с|к)$/iu, ''));
      title = said.title;
    }
    // «к врачу» по голосу оставляем как есть, а не «врачу»; после команды предлог — часть названия («в школе собрание»)
    if (!said || !(said.cmd || /^к\s/i.test(title))) title = title.replace(/^(?:в|во|на|до|с|к)\s+/iu, '');
    title = title.replace(/\s+(?:в|во|на|до|с|к)$/iu, '');
    res.title = title ? title.charAt(0).toUpperCase() + title.slice(1) : 'Событие';
    return res;
  }

  var api = { parseQuick: parseQuick, defaultStart: defaultStart, normalizeSpoken: normalizeSpoken, normalizeTyped: normalizeTyped, studyKind: studyKind, ymd: ymd, addDays: addDays, pad: pad };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CalParse = api;
})(typeof window !== 'undefined' ? window : this);
