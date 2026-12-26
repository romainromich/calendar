/* Новогодние значки и заставки по темам. Ключ = scene темы из PRESETS (app.js); lamp — обычные темы без картинки, только зимой.
   Чтобы дать новой теме свой знак: добавить запись в T с тем же именем, что scene, положить sp-<имя>.webp (медаль, 560×560, прозрачный фон; если картинок несколько — перечислить в pics)
   и ic-<имя>.png (значок вкладки). Тема без записи получает «Огонёк» в цвет своего акцента.
   Буквы, точка, дата и строки дня появляются одинаково у всех; своё у темы только появление медали (классы n-*, движение в style.css). */
(function (root) {
  var V = '', D = root.document;
  if (D && D.currentScript) V = (D.currentScript.src.match(/\?v=\w+/) || [''])[0];
  function lin(id, st, x1, y1, x2, y2, u) {
    return '<linearGradient id="' + id + '" x1="' + (x1 || 0) + '" y1="' + (y1 || 0) + '" x2="' + (x2 || 0) + '" y2="' + (y2 === undefined ? 1 : y2) + '"' + (u ? ' gradientUnits="userSpaceOnUse"' : '') + '>' + stops(st) + '</linearGradient>';
  }
  function rad(id, st, cx, cy, r, u) {
    return '<radialGradient id="' + id + '" cx="' + (cx === undefined ? .5 : cx) + '" cy="' + (cy === undefined ? .5 : cy) + '" r="' + (r || .5) + '"' + (u ? ' gradientUnits="userSpaceOnUse"' : '') + '>' + stops(st) + '</radialGradient>';
  }
  function stops(st) { return st.map(function (s) { return '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"' + (s[2] === undefined ? '' : ' stop-opacity="' + s[2] + '"') + '/>'; }).join(''); }
  function glow(id, c, o) { return rad(id, [[0, c, o], [.5, c, o * .45], [.78, c, o * .1], [1, c, 0]]); }
  var M = 'M100 320V240A40 40 0 0 1 180 240V320V240A40 40 0 0 1 260 240V320', C = 'M422.4 302.4A60 60 0 1 1 422.4 217.6',
    BACK = 'M260 320V240A40 40 0 0 0 180 240V320V240A40 40 0 0 0 100 240V320';
  // подпись mc: o.edge — кромка вдавленной буквы [цвет, прозрачность, сдвиг], o.back — рисовать от точки к началу
  function sign(x, y, s, ink, dot, o) {
    o = o || {};
    var at = '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ') translate(-286 -261)" fill="none" stroke-width="40" stroke-linecap="round" stroke-linejoin="round"',
      p = '<path class="n-m" pathLength="1" d="' + (o.back ? BACK : M) + '"/><path class="n-c" pathLength="1" d="' + C + '"/>', e = o.edge, r = '';
    if (e) r += '<g transform="translate(0 ' + e[2] + ')">' + at + ' stroke="' + e[0] + '" opacity="' + e[1] + '">' + p + (dot ? '<circle class="n-d" cx="470" cy="320" r="22" stroke="none" fill="' + e[0] + '"/>' : '') + '</g></g>';
    return r + at + ' stroke="' + ink + '">' + p + (dot ? '<circle class="n-h" cx="470" cy="320" r="22" stroke="none" fill="' + dot + '"/><circle class="n-d" cx="470" cy="320" r="22" stroke="none" fill="' + dot + '"/>' : '') + '</g>';
  }
  function pic(n, cls) { return '<image class="' + (cls || 'n-pic') + '" href="' + (T._dir || '') + 'sp-' + n + '.webp' + V + '" x="0" y="0" width="512" height="512"/>'; }
  function img(n, x, y, w, cls) { return '<image class="' + (cls || '') + '" href="' + (T._dir || '') + 'sp-' + n + '.webp' + V + '" x="' + x + '" y="' + y + '" width="' + w + '" height="' + w + '"/>'; }
  // мягкая тень под предметом на светлом фоне
  function shade(id, c, o) { return rad(id, [[0, c, o], [.72, c, o * .75], [.86, c, o * .3], [1, c, 0]]); }
  function under(id) { return '<circle class="n-sd" cx="256" cy="276" r="224" fill="url(#' + id + ')"/>'; }
  function halo(id, y, r) { return '<circle class="n-glow" cx="256" cy="' + y + '" r="' + r + '" fill="url(#' + id + ')"/>'; }

  var T = {
    // мандарин выкатывается, листик оказывается сверху
    fir: { bg: ['#10231B', '#050D09'], c: ['#FFA24A', '#7FD08A'],
      defs: function () { return glow('nf1', '#FF9A3D', .24) + lin('nf2', [[0, '#8FDB8E'], [.5, '#4BA35F'], [1, '#1F6440']], 0, 0, 1, 1) + rad('nf3', [[0, '#000', .6], [.6, '#000', .25], [1, '#000', 0]]); },
      art: function (icon) { return halo('nf1', 284, icon ? 245 : 330) + (icon ? '' : '<ellipse cx="256" cy="462" rx="150" ry="20" fill="url(#nf3)"/>') + pic('fir') +
        '<g class="n-roll"><path d="M232 118C240 108 249 113 256 107C263 113 272 108 280 118C271 121 264 119 256 124C248 119 241 121 232 118Z" fill="#2E6B3C"/><path d="M255 113C258 64 310 34 368 44C362 98 312 128 255 113Z" fill="url(#nf2)"/><path d="M261 109C290 92 318 74 344 57" fill="none" stroke="#17472C" stroke-opacity=".5" stroke-width="4" stroke-linecap="round"/><path d="M284 95C288 84 296 74 306 66M300 85C312 84 324 80 334 74" fill="none" stroke="#17472C" stroke-opacity=".28" stroke-width="3" stroke-linecap="round"/></g>' +
        sign(256, 288, .665, '#1A0B02', '#1E6B41', { edge: ['#FFD9A0', .4, 3.5] }); } },
    // ёлочный шар опускается на нитке, в нём отражается окно
    cabin: { bg: ['#17202E', '#080B12'], c: ['#A9D4FF', '#FFC27A'],
      defs: function () { return glow('nk1', '#5EEAD4', .22) + lin('nk2', [[0, '#6E4C18'], [.28, '#FBE7B4'], [.5, '#D3A650'], [.72, '#F3D48D'], [1, '#6E4C18']], 0, 0, 1, 0); },
      art: function (icon) { return halo('nk1', 286, icon ? 240 : 330) + (icon ? '' : '<path d="M256 -1400V48" stroke="#C99A48" stroke-width="3.5"/>') + '<circle cx="256" cy="66" r="19" fill="none" stroke="url(#nk2)" stroke-width="8"/>' + pic('cabin') +
        '<path d="M221 86Q221 80 227 80H285Q291 80 291 86V116Q256 127 221 116Z" fill="url(#nk2)"/><path d="M221 97Q256 106 291 97" fill="none" stroke="#5B3D10" stroke-opacity=".45" stroke-width="3"/>' +
        sign(256, 294, .655, '#06201D', '#B3213F', { edge: ['#C8FFF4', .4, 3.5] }); } },
    // объёмная золотая монета с рифлёным ребром крутится и встаёт лицом, по ней проходит блик
    velvet: { bg: ['#3A0B16', '#160408'], c: ['#F0CB7E', '#F27D86'],
      defs: function () { return glow('nv1', '#F0CB7E', .22) + lin('nv2', [[0, '#FFF6D8', 0], [.5, '#FFF6D8', .75], [1, '#FFF6D8', 0]], 0, 0, 1, 0) + '<clipPath id="nv3"><circle cx="256" cy="256" r="195"/></clipPath>'; },
      solid: 'nv1',
      art: function (icon) { return (icon ? halo('nv1', 256, 250) : '') + pic('velvet') + (icon ? '' : '<g clip-path="url(#nv3)"><rect class="n-shine" x="196" y="-40" width="120" height="600" fill="url(#nv2)" transform="rotate(18 256 256)"/></g>') +
        sign(256, 256, .62, '#2C0810', '#A3142F', { edge: ['#FFF3C9', .6, 3.5] }); } },
    // на чистом серебре проступает чеканка
    frost: { pics: ['frost0', 'frost'], bg: ['#F3F8FD', '#C4D6E8'], ink: '#14233A', c: ['#B3213F', '#2B62B5'],
      defs: function () { return rad('nr1', [[0, '#5B7FA6', .5], [.62, '#5B7FA6', .34], [1, '#5B7FA6', 0]]) + rad('nr2', [[0, '#fff'], [.72, '#fff'], [1, '#fff', 0]]) + '<mask id="nr3"><circle class="n-grow" cx="256" cy="256" r="290" fill="url(#nr2)"/></mask>'; },
      art: function (icon) { return '<circle cx="256" cy="' + (icon ? 272 : 280) + '" r="222" fill="url(#nr1)"/>' + (icon ? pic('frost') : pic('frost0') + '<g mask="url(#nr3)">' + pic('frost') + '</g>') +
        sign(256, 256, .62, '#0E1A30', '#B3213F', { edge: ['#fff', .85, 3.5] }); } },
    // ровная капля сургуча растекается и резко вдавливается, будто поставили печать
    berry: { bg: ['#223040', '#101820'], c: ['#E2596F', '#A9C4DC'], pics: ['berry0', 'berry'],
      defs: function () { return rad('nb1', [[0, '#04080C', .75], [.7, '#04080C', .42], [1, '#04080C', 0]]) + rad('nb2', [[0, '#2A0210', .35], [.8, '#2A0210', .6], [.93, '#2A0210', .85], [1, '#2A0210', 0]]); },
      art: function (icon) { var seal = pic('berry') + '<g class="n-stamp">' + sign(256, 257, .56, '#FFEDE0', '#FFD27A', { edge: ['#4F0516', .75, -3.5] }) + '</g>', sh = '<circle cx="256" cy="274" r="226" fill="url(#nb1)"/>';
        return icon ? sh + seal : '<g class="n-wax">' + sh + pic('berry0') + '<g class="n-done">' + seal + '</g><circle class="n-sh" cx="256" cy="256" r="158" fill="url(#nb2)"/></g>'; } },
    // сияние разгорается от горизонта вверх
    aurora: { bg: ['#0A1424', '#04070E'], c: ['#6EF3C5', '#B79CFF'],
      defs: function () { return glow('na1', '#4DE8B4', .26) + glow('na2', '#8D6BFF', .24) + lin('na3', [[0, '#fff', 0], [.34, '#fff'], [1, '#fff']]) + '<mask id="na4"><rect class="n-rise" x="0" y="40" width="512" height="760" fill="url(#na3)"/></mask>'; },
      art: function (icon) { return halo('na1', 300, icon ? 232 : 340) + halo('na2', 205, icon ? 232 : 330) + '<circle cx="256" cy="256" r="195" fill="#0A1628"/>' + (icon ? pic('aurora') : '<g mask="url(#na4)">' + pic('aurora') + '</g>') +
        '<circle cx="256" cy="256" r="194" fill="none" stroke="#BFD0FF" stroke-opacity=".35" stroke-width="3"/>' + sign(256, 250, .69, '#fff', '#FFC27A', { edge: ['#04101C', .5, 4] }); } },
    // снежный шар встряхнули, снег внутри оседает
    snow: { bg: ['#122746', '#060D1C'], c: ['#9CD0FF', '#FFC27A'],
      defs: function () { return glow('ns1', '#9CD0FF', .22) + '<clipPath id="ns2"><circle cx="256" cy="256" r="190"/></clipPath>'; },
      art: function (icon) { return halo('ns1', 256, icon ? 248 : 330) + pic('snow') + '<g clip-path="url(#ns2)" fill="#fff">' +
        [[150, 142, 6], [222, 96, 5], [318, 118, 7.5], [396, 182, 6], [104, 222, 5], [272, 156, 4], [354, 84, 4.5], [420, 262, 5], [176, 332, 4.5], [336, 330, 5], [92, 296, 4], [250, 316, 4], [196, 170, 3.5], [368, 292, 3.5]].map(function (f, i) {
          return '<circle class="n-fl" cx="' + f[0] + '" cy="' + f[1] + '" r="' + f[2] + '" opacity="' + (f[2] > 4.6 ? 1 : .75) + '" style="--x:' + ((i * 97) % 220 - 110) + 'px;--y:' + (90 + (i * 53) % 190) + 'px"/>'; }).join('') + '</g>' +
        sign(256, 244, .67, '#fff', '#FFC27A', { edge: ['#0B2346', .45, 4] }); } },
    // бенгальский огонь: точка вспыхивает искрами, свет бежит по буквам
    city: { bg: ['#141A28', '#05070C'], c: ['#FFC27A', '#9CD0FF'],
      defs: function () { return lin('nc1', [[0, '#1B2538'], [1, '#0A101C']]) + rad('nc2', [[0, '#FF9A3D', .5], [.35, '#FF9A3D', .17], [.7, '#FF9A3D', .04], [1, '#FF9A3D', 0]]) + rad('nc3', [[0, '#FFE1A8'], [.4, '#B98242'], [.8, '#2E4058'], [1, '#4B6A8C']], 381, 296, 370, 1) + rad('nc4', [[0, '#FFE9BE'], [.5, '#FFF7E8'], [1, '#DDEBFF']], 470, 320, 360, 1); },
      art: function (icon) { return '<circle class="n-rim" cx="256" cy="256" r="194" fill="url(#nc1)" stroke="url(#nc3)" stroke-width="6"/><circle class="n-fire" cx="381" cy="296" r="' + (icon ? 230 : 400) + '" fill="url(#nc2)"/>' + sign(256, 256, .68, 'url(#nc4)', '', { back: 1 }) +
        '<g class="n-sp"><image class="n-sp1" href="' + (T._dir || '') + 'sp-city.webp' + V + '" x="243" y="158" width="276" height="276"/>' + (icon ? '' : '<g transform="rotate(37 381 296)"><image class="n-sp2" href="' + (T._dir || '') + 'sp-city.webp' + V + '" x="243" y="158" width="276" height="276"/></g>') + '</g><circle class="n-lamp" cx="381" cy="296" r="15" fill="#FFFBEF"/>'; } },
    // долька апельсина падает на лён, доворачивается и ложится
    linen: { bg: ['#F7F1E5', '#DCCDB2'], ink: '#2B2118', c: ['#9A3F05', '#3F6B3A'],
      defs: function () { return shade('ni1', '#6B4A22', .5); },
      art: function () { return under('ni1') + '<g class="n-obj">' + pic('linen') + '</g>' + sign(256, 256, .66, '#2A0F02', '#1E6B41', { edge: ['#FFE9BE', .75, 3.5] }); } },
    // жемчужина падает на шёлк и мягко подпрыгивает
    pearl: { bg: ['#F8F4EC', '#DDD2C1'], ink: '#2A241B', c: ['#80590F', '#56678A'], tile: ['#CBB99F', '#9F8A70'],
      defs: function () { return shade('np1', '#6E5A3E', .5) + lin('np2', [[0, '#A87A22'], [.45, '#7A530C'], [1, '#54370A']]); },
      art: function () { return under('np1') + '<g class="n-obj">' + pic('pearl') + '</g>' + sign(256, 262, .64, 'url(#np2)', '#A3142F', { edge: ['#fff', .9, 3.5] }); } },
    // фарфоровая медаль, на месте точки раскрываются листья и цветок
    spring: { pics: ['spring', 'bloom', 'sprout'], bg: ['#EDF5FB', '#BBD0E0'], ink: '#16261C', c: ['#2A7236', '#2B62B5'], tile: ['#3E6F96', '#264D6E'],
      defs: function () { return shade('ng1', '#35597A', .5) + shade('ng2', '#123048', .5); },
      art: function () { return under('ng1') + pic('spring') + sign(234, 252, .60, '#12401F', '', { edge: ['#F2FBFF', .8, 3.5] }) +
        '<g transform="translate(380 306)"><g transform="rotate(58)">' + img('sprout', -65, -124, 130, 'n-lf') + '</g><g transform="rotate(160)">' + img('sprout', -57, -108, 114, 'n-lf') + '</g><g class="n-bloom"><circle cx="3" cy="9" r="68" fill="url(#ng2)"/>' + img('bloom', -76, -76, 152) + '</g></g>'; } },
    // огонёк гирлянды: загорается точка, свет бежит по буквам; цвет букв от темы
    lamp: { bg: ['#0E1522', '#05080F'], c: ['', '#FFC27A'],
      defs: function (p) { return lin('nl1', [[0, '#1E2B42'], [1, '#0A111E']]) + rad('nl2', [[0, '#FFB04A', .55], [.3, '#FF9A3D', .19], [.65, '#FF9A3D', .05], [1, '#FF9A3D', 0]]) + rad('nl3', [[0, '#fff'], [.5, '#FFEBC0'], [1, '#FFC066']]) +
        rad('nl4', [[0, '#FFD596'], [.33, '#C98F4A'], [.72, p.bot, .5], [1, p.ac, .8]], 388.5, 298.5, 360, 1) + rad('nl5', [[0, '#FFD28A'], [.42, '#FFF1D6'], [.8, p.top]], 470, 320, 365, 1) + lin('nl6', [[0, '#fff', .16], [.5, '#fff', 0]], .2, 0, .5, 1); },
      art: function (icon) { return '<circle class="n-rim" cx="256" cy="256" r="193" fill="url(#nl1)" stroke="url(#nl4)" stroke-width="7"/><path class="n-rim" d="M92 220A168 168 0 0 1 420 220C330 176 182 176 92 220Z" fill="url(#nl6)"/><circle class="n-fire" cx="388.5" cy="298.5" r="' + (icon ? 230 : 420) + '" fill="url(#nl2)"/>' +
        sign(256, 256, .72, 'url(#nl5)', '', { back: 1 }) + '<circle class="n-lamp" cx="388.5" cy="298.5" r="20" fill="url(#nl3)"/>'; } }
  };
  var MINT = { ac: '#5EEAD4', top: '#86F7E6', bot: '#36CBB4' };
  function has(k) { return !!T[k] && typeof T[k] === 'object'; }
  function winter(d) { var m = (d || new Date()).getMonth(); return m === 11 || m === 0; }
  // какой знак положен теме: свой у новогодней, «Огонёк» у остальных зимой, '' — обычная медаль
  function key(scene, d) { return scene && scene !== 'lamp' && has(scene) ? scene : winter(d) ? 'lamp' : ''; }
  function svg(k, p) { return '<svg class="n-svg" viewBox="0 0 512 512"><defs>' + T[k].defs(p || MINT) + '</defs>' + T[k].art(false) + '</svg>'; }
  // медаль с толщиной (solid): стопка кругов даёт ребро, спереди — лицо с буквами, сзади — гладкая сторона
  function solid(k, p) {
    var e = '', i;
    for (i = -6; i < 7; i++) e += '<i class="n-e' + (Math.abs(i) > 5 ? ' n-e1' : '') + '" style="transform:translateZ(' + i + 'px)"></i>';
    return '<svg class="n-svg n-gl" viewBox="0 0 512 512">' + halo(T[k].solid, 256, 330) + '</svg><div class="n-coin"><svg class="n-svg n-rev" viewBox="0 0 512 512">' + pic(k) + '</svg>' + e + svg(k, p) + '</div>';
  }
  // содержимое заставки: то же, что и у обычной, плюс медаль темы
  function html(k, p) {
    var t = T[k];
    return '<div class="n-bg"></div>' + '<div class="n-box">' + (t.solid ? solid(k, p) : '<div class="n-coin">' + svg(k, p) + '</div>') + '<div class="sp-info"><b class="sp-date"></b><div class="sp-lines"><span class="sp-l"></span><span class="sp-l"></span></div></div></div><b class="sp-wm">My Calendar</b>';
  }
  // ровный цвет под переходом: им же залита системная заставка Android, поэтому стыка не видно
  function mid(k) { var a = parseInt(T[k].bg[0].slice(1), 16), b = parseInt(T[k].bg[1].slice(1), 16);
    return '#' + [16, 8, 0].map(function (n) { return ('0' + (((a >> n & 255) + (b >> n & 255)) >> 1).toString(16)).slice(-2); }).join(''); }
  function vars(k, p) { var t = T[k]; return { '--sbg0': mid(k), '--sbg': t.bg[0], '--sbg2': t.bg[1], '--sink': t.ink || '#EEF2F7', '--sa': t.c[0] || (p || MINT).ac, '--sb': t.c[1] }; }
  // значок целиком (плитка 512): вкладка браузера у «Огонька» и заготовки для Android
  function icon(k, p, o) {
    o = o || {}; var t = T[k], b = t.tile || t.bg;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + (o.box || '0 0 512 512') + '"><defs>' + lin('nt', [[0, b[0]], [1, b[1]]]) + '<clipPath id="nu"><rect width="512" height="512" rx="112"/></clipPath>' + t.defs(p || MINT) + '</defs>' +
      (o.bare ? '' : '<rect width="512" height="512" rx="112" fill="url(#nt)"/>') + (o.bare ? '' : '<g clip-path="url(#nu)">') + (o.bare && !o.art ? '' : t.tileArt || '') + t.art(true) + (o.bare ? '' : '</g>') + '</svg>';
  }
  function file(k) { return 'ic-' + k + '.png' + V; }
  T.berry.tile = ['#FBF6EC', '#E6DAC5'];
  T.berry.tileArt = '<path d="M-200 -184L256 236L712 -184" fill="none" stroke="#C9B898" stroke-opacity=".7" stroke-width="5"/>';
  T.frost.tile = ['#17263F', '#080E1A'];
  root.CalNY = { key: key, html: html, vars: vars, icon: icon, file: file, mid: mid, winter: winter, scenes: T,
    // медаль темы заранее в кеш: на следующем запуске заставка не ждёт сеть
    warm: function (k) { if (k && k !== 'lamp') (T[k].pics || [k]).forEach(function (n) { new Image().src = 'sp-' + n + '.webp' + V; }); } };
})(typeof window !== 'undefined' ? window : globalThis);
