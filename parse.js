/* Разбор быстрого ввода: «завтра 15:00 линал #учёба» -> событие */
(function (root) {
  var MONTHS = ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
  var L = '(?<![\\p{L}\\d])', R = '(?![\\p{L}\\d])';
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function addDays(d, n) { var r = new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); return r; }

  var KEYWORDS = {
    deadline: /дедлайн|сдать|сдача|срок|отправить/i,
    sport: /зал|трениров|бег|спорт|плаван/i,
    study: /пара|лекци|лаб|матан|линал|физик|англ|коллок|экзамен|семинар|учёб|учеб|курсов|презент/i,
    personal: /встреч|кино|театр|концерт|ужин|обед с|день рожд|(?<!\p{L})др(?!\p{L})|друз|врач|стоматолог|парикмахер|свидан|семь[ейяю]/iu
  };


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
    if (!res.hasDate) take(new RegExp(L + 'послезавтра' + R, 'iu'), function () { res.date = ymd(addDays(today, 2)); res.hasDate = true; }) ||
    take(new RegExp(L + 'завтра' + R, 'iu'), function () { res.date = ymd(addDays(today, 1)); res.hasDate = true; }) ||
    take(new RegExp(L + 'сегодня' + R, 'iu'), function () { res.date = ymd(today); res.hasDate = true; }) ||
    take(new RegExp(L + '(\\d{1,2})\\s+(' + MONTHS.join('|') + ')(?:\\s+(\\d{4}))?' + R, 'iu'), function (m) {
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
      take(new RegExp(L + '(?:(?:в|с|к)\\s+)?(\\d{1,2}):(\\d{2})' + R, 'iu'), function (m) {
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
    if (tag) res.cat = tag;
    else if (res.deadline && cats.some(function (c) { return c.id === 'deadline'; })) res.cat = 'deadline';
    else {
      var order = ['deadline', 'sport', 'study', 'personal'];
      for (var k = 0; k < order.length; k++) {
        var has = cats.some(function (c) { return c.id === order[k]; });
        if (has && KEYWORDS[order[k]].test(text)) { res.cat = order[k]; break; }
      }
    }

    // ---- название
    var title = s.replace(/\s+/g, ' ').trim()
      .replace(/^(?:в|во|на|до|с|к)\s+/iu, '')
      .replace(/\s+(?:в|во|на|до|с|к)$/iu, '');
    res.title = title ? title.charAt(0).toUpperCase() + title.slice(1) : 'Событие';
    return res;
  }

  var api = { parseQuick: parseQuick, defaultStart: defaultStart, normalizeSpoken: normalizeSpoken, normalizeTyped: normalizeTyped, ymd: ymd, addDays: addDays, pad: pad };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CalParse = api;
})(typeof window !== 'undefined' ? window : this);
