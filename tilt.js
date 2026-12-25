/* Живой фон: картинка темы чуть сдвигается вслед за наклоном телефона, расписание и кнопки стоят на месте.
   Угол берём из поворота между двумя показаниями датчика, поэтому неважно, держат телефон прямо или лёжа:
   упёрлись в край — поворот обратно сразу возвращает картинку.
   Сверху лежит стекло, и каждый сдвиг фона браузер размывает заново. Поэтому двигаем только при настоящем
   наклоне, не чаще 60 раз в секунду, а при прокрутке, в открытом окне и в фоне не двигаем вовсе.
   Телефон не успевает — сначала 30 кадров, потом эффект выключается сам и запоминает это. */
(function () {
  'use strict';
  var C = window.Cal, layer = document.getElementById('bgLayer'), root = document.documentElement;
  if (!C || !layer || !window.DeviceOrientationEvent || !(navigator.maxTouchPoints > 0)) return;
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)'), KEY = 'calendar.tilt';
  var SHIFT = 11, ANGLE = 16;                     // сдвиг в пикселях (запас за краем экрана — 14 в style.css) и на сколько градусов он рассчитан
  var DEG = Math.PI / 180, on = false, prev = null, ax = 0, ay = 0, x = 0, y = 0, tx = 0, ty = 0;
  var raf = 0, last = 0, fps = 60, hold = 0, times = [], skip = 0, low = false, events = 0, sum = 0, cnt = 0;
  function mode() { try { return localStorage.getItem(KEY) || 'on'; } catch (e) { return 'on'; } }   // on | off | slow1 | slow
  function put(v) { try { localStorage.setItem(KEY, v); } catch (e) { /* не критично */ } }

  // матрица поворота телефона из углов датчика (порядок Z–X′–Y″ по стандарту)
  function matrix(a, b, g) {
    var ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cg = Math.cos(g), sg = Math.sin(g);
    return [ca * cg - sa * sb * sg, -cb * sa, cg * sa * sb + ca * sg, cg * sa + ca * sb * sg, ca * cb, sa * sg - ca * cg * sb, -cb * sg, sb, cb * cg];
  }
  function clamp(v, m) { return v < -m ? -m : v > m ? m : v; }
  function sensor(e) {
    if (e.beta == null || e.gamma == null) return;
    events++;
    var m = matrix((e.alpha || 0) * DEG, e.beta * DEG, e.gamma * DEG), p = prev;
    prev = m;
    if (!p) return;
    // поворот от прошлого показания вокруг осей самого телефона: wx — верх/низ, wy — лево/право
    function dot(i, j) { return p[i] * m[j] + p[i + 3] * m[j + 3] + p[i + 6] * m[j + 6]; }
    var wx = (dot(2, 1) - dot(1, 2)) / 2 / DEG, wy = (dot(0, 2) - dot(2, 0)) / 2 / DEG;
    if (Math.abs(wx) > 25 || Math.abs(wy) > 25) return;                    // датчик перескочил
    var turn = (screen.orientation && screen.orientation.angle || 0) * DEG, c = Math.cos(turn), s = Math.sin(turn);
    ax = clamp(ax + wx * c - wy * s, ANGLE); ay = clamp(ay + wy * c + wx * s, ANGLE);
    // к краям сдвиг мягко замедляется
    tx = -Math.sin(ay / ANGLE * Math.PI / 2) * SHIFT; ty = -Math.sin(ax / ANGLE * Math.PI / 2) * SHIFT * .8;
    if (!raf && ready() && Math.abs(tx - x) + Math.abs(ty - y) > 1) { last = 0; skip = 6; raf = requestAnimationFrame(tick); }
  }
  function ready() { return on && !low && !document.hidden && performance.now() > hold && root.hasAttribute('data-bg') && !document.querySelector('dialog[open]'); }
  function tick(now) {
    raf = 0;
    if (!ready()) return;
    var gap = last ? now - last : 16.7;
    if (last && gap < 1000 / fps - 4) { raf = requestAnimationFrame(tick); return; }
    last = now;
    if (skip > 0) skip--; else judge(gap);
    if (!on) return;
    var k = 1 - Math.exp(-Math.min(gap, 60) / 85);
    x += (tx - x) * k; y += (ty - y) * k;
    var still = Math.abs(tx - x) + Math.abs(ty - y) < .2;
    layer.style.transform = 'translate3d(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px,0)';
    if (!still) raf = requestAnimationFrame(tick);
  }
  // совсем медленно (дюжина кадров дольше 55 мс) — выключаемся сразу; треть кадров опаздывает почти вдвое — сначала 30 кадров
  function judge(gap) {
    if (performance.now() < 4000) return;                                   // календарь ещё загружается
    sum += Math.min(gap, 200);
    if (++cnt === 12) { var avg = sum / 12; sum = cnt = 0; if (avg > 55) { quit(); return; } }
    times.push(gap > 1000 / fps * 1.75 ? 1 : 0);
    if (times.length < 45) return;
    var bad = times.reduce(function (a, b) { return a + b; }, 0) / times.length;
    times = [];
    if (bad < .33) { if (mode() === 'slow1') put('on'); return; }
    if (fps > 30) { fps = 30; return; }
    quit();
  }
  // первый раз выключаемся до следующего запуска, второй раз — насовсем (вернуть можно в настройках)
  function quit() {
    put(mode() === 'slow1' ? 'slow' : 'slow1'); stop();
    if (C.toast) C.toast('Живой фон выключен: телефону с ним тяжело');
  }
  function start() {
    if (on) return;
    on = true; prev = null; ax = ay = tx = ty = 0; fps = 60; times = []; sum = cnt = 0;
    root.setAttribute('data-tilt', '');
    window.addEventListener('deviceorientation', sensor);
  }
  function stop() {
    if (!on) return;
    on = false; window.removeEventListener('deviceorientation', sensor);
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    x = y = 0; layer.style.transform = ''; root.removeAttribute('data-tilt');
  }
  // на iPhone датчик даётся только после нажатия и разрешения
  function ask() {
    var D = window.DeviceOrientationEvent;
    return D.requestPermission ? D.requestPermission().then(function (r) { return r === 'granted'; }, function () { return false; }) : Promise.resolve(true);
  }
  function pause() { hold = performance.now() + 220; }
  document.addEventListener('scroll', pause, { capture: true, passive: true });
  document.addEventListener('touchmove', pause, { passive: true });
  document.addEventListener('visibilitychange', function () { prev = null; });
  if (navigator.getBattery) navigator.getBattery().then(function (b) {
    function f() { low = !b.charging && b.level <= .15; }
    f(); b.addEventListener('levelchange', f); b.addEventListener('chargingchange', f);
  }, function () { /* без заряда — просто работаем */ });

  window.CalTilt = {
    row: function () {
      var i = C.h('input', { type: 'checkbox', onchange: function () {
        if (!i.checked) { put('off'); stop(); return; }
        ask().then(function (ok) { if (ok) { put('on'); start(); } i.checked = on; });
      } });
      i.checked = on && (events > 0 || !window.DeviceOrientationEvent.requestPermission);
      return C.h('label', { class: 'check glass-check' }, i, 'Живой фон: картинка двигается за наклоном телефона');
    },
    state: function () { return { on: on, fps: fps, x: x, y: y, tx: tx, ty: ty, events: events, run: !!raf, low: low }; }
  };
  // requestPermission есть и в новых Chrome, поэтому по нему iPhone не узнать: слушаем всегда, без разрешения датчик просто молчит
  // «меньше движения» в системе: сам не включается, но выбор человека в настройках важнее
  var chosen = null; try { chosen = localStorage.getItem(KEY); } catch (e) { /* не критично */ }
  if (/^(on|slow1)$/.test(mode()) && (chosen || !calm.matches)) start();
})();
