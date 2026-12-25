/* заставка «Подпись и ваш день»: медаль mc. рисуется росчерком, под ней дата и две строки о сегодняшнем дне.
   Раз за сессию, касание пропускает. Строки дня присылает app.js через CalSplash.day(), когда прочитает данные. */
(function(){var s=document.getElementById('splash');
try{if(sessionStorage.getItem('splash')){s.remove();return;}sessionStorage.setItem('splash','1');}catch(e){}
/* своя заставка темы (ny.js): медаль, фон и цвета; у обычных тем не зимой — прежняя */
var q={},ny='',N=window.CalNY;try{q=JSON.parse(localStorage.getItem('calendar.v1')||'{}').settings||{};}catch(e){}
try{ny=N?N.key(q.bg&&q.bg.on?'':q.scene):'';if(ny){var pal=window.CalBrand.pick(q.colors),vs=N.vars(ny,pal);
  s.innerHTML=N.html(ny,pal);s.className='ny ny-'+ny;Object.keys(vs).forEach(function(k){s.style.setProperty(k,vs[k]);});}}catch(e){ny='';}
var d=new Date(),DOW=['Воскресенье','Понедельник','Вторник','Среда','Четверг','Пятница','Суббота'],
MON=['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
s.querySelector('.sp-date').textContent=DOW[d.getDay()]+', '+d.getDate()+' '+MON[d.getMonth()];
try{var c=q.colors;if(c&&!ny){if(c.bg)s.style.setProperty('--sbg',c.bg);if(c.ink)s.style.setProperty('--sink',c.ink);if(c.accent)s.style.setProperty('--sa',c.accent);if(c.a2)s.style.setProperty('--sb',c.a2);}}catch(e){}
/* медаль того же цвета, что значок приложения (boot.js → CalBrand) */
try{var b=window.CalBrand&&window.CalBrand.pick(c);if(b){s.style.setProperty('--c1',b.top);s.style.setProperty('--c2',b.ac);s.style.setProperty('--c3',b.bot);s.style.setProperty('--sd',b.dot);}}catch(e){}
var DOT={dl:'#E8590C',ev:'var(--sa)'};
window.CalSplash={day:function(lines){if(!s.parentNode)return;var el=s.querySelectorAll('.sp-l');
  (lines||[]).slice(0,2).forEach(function(l,i){el[i].textContent=l[1];el[i].style.setProperty('--c',DOT[l[0]]||'var(--sb)');});}};
var calm=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function done(){if(s.parentNode){s.classList.add('out');setTimeout(function(){if(s.parentNode)s.remove();window.CalSplash=null;},450);}}
s.addEventListener('click',done);
/* движение начинается, когда картинка медали готова (но не позже чем через 0,7 с) */
var pics=ny?[].slice.call(s.querySelectorAll('image')):[],go=0;
function start(){if(go)return;go=1;s.classList.remove('hold');setTimeout(done,calm?1800:ny?3600:3000);}
if(!pics.length)start();else{s.classList.add('hold');setTimeout(start,700);
  Promise.all(pics.map(function(i){var m=new Image();m.src=new URL(i.getAttribute('href'),document.baseURI).href;return m.decode?m.decode().catch(function(){}):0;})).then(start);}
})();
