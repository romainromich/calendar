/* заставка «Подпись и ваш день»: медаль mc. рисуется росчерком, под ней дата и две строки о сегодняшнем дне.
   Раз за сессию, касание пропускает. Строки дня присылает app.js через CalSplash.day(), когда прочитает данные. */
(function(){var s=document.getElementById('splash');
try{if(sessionStorage.getItem('splash')){s.remove();return;}sessionStorage.setItem('splash','1');}catch(e){}
var d=new Date(),DOW=['Воскресенье','Понедельник','Вторник','Среда','Четверг','Пятница','Суббота'],
MON=['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
s.querySelector('.sp-date').textContent=DOW[d.getDay()]+', '+d.getDate()+' '+MON[d.getMonth()];
try{var c=JSON.parse(localStorage.getItem('calendar.v1')||'{}').settings.colors;if(c){if(c.bg)s.style.setProperty('--sbg',c.bg);if(c.ink)s.style.setProperty('--sink',c.ink);if(c.accent)s.style.setProperty('--sa',c.accent);if(c.a2)s.style.setProperty('--sb',c.a2);}}catch(e){}
/* медаль того же цвета, что значок приложения (boot.js → CalBrand) */
try{var b=window.CalBrand&&window.CalBrand.pick(c);if(b){s.style.setProperty('--c1',b.top);s.style.setProperty('--c2',b.ac);s.style.setProperty('--c3',b.bot);s.style.setProperty('--sd',b.dot);}}catch(e){}
var DOT={dl:'#E8590C',ev:'var(--sa)'};
window.CalSplash={day:function(lines){if(!s.parentNode)return;var el=s.querySelectorAll('.sp-l');
  (lines||[]).slice(0,2).forEach(function(l,i){el[i].textContent=l[1];el[i].style.setProperty('--c',DOT[l[0]]||'var(--sb)');});}};
var calm=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function done(){if(s.parentNode){s.classList.add('out');setTimeout(function(){if(s.parentNode)s.remove();window.CalSplash=null;},450);}}
setTimeout(done,calm?1800:3000);s.addEventListener('click',done);})();
