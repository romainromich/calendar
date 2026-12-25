/* фон окна по теме до загрузки стилей: без белой вспышки */
try{var _c=JSON.parse(localStorage.getItem('calendar.v1')||'{}').settings.colors.bg;document.documentElement.style.background=_c||'#0E1116';}catch(e){document.documentElement.style.background='#0E1116';}

/* значок в цвет темы: пять цветов медали (как у тем «Мята», «Янтарь», «Индиго», «Лайм», «Роза»), тёмная или дневная плитка.
   Тема со своим акцентом берёт ближайший цвет по оттенку. pick() — для заставки, apply() — значок вкладки и рабочего стола Android. */
window.CalBrand=(function(){
var F={mint:{h:171,ac:'#5EEAD4',top:'#86F7E6',bot:'#36CBB4',dot:'#5B3FD0'},amber:{h:29,ac:'#FF9A3D',top:'#FFB673',bot:'#D68133',dot:'#8F1D1D'},
indigo:{h:232,ac:'#8B9BFF',top:'#ABB7FF',bot:'#7582D6',dot:'#A21CAF'},lime:{h:76,ac:'#C6F24E',top:'#D6F680',bot:'#A6CB42',dot:'#0F766E'},
rose:{h:339,ac:'#FF7AA8',top:'#FF9FC0',bot:'#D6668D',dot:'#831843'}},last='';
function rgb(x){x=String(x||'').replace('#','');if(x.length===3)x=x.replace(/./g,'$&$&');var n=parseInt(x,16);return isNaN(n)?[0,0,0]:[n>>16&255,n>>8&255,n&255];}
function lum(x){var c=rgb(x).map(function(v){v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4);});return .2126*c[0]+.7152*c[1]+.0722*c[2];}
function hueSat(x){var c=rgb(x).map(function(v){return v/255;}),mx=Math.max.apply(0,c),mn=Math.min.apply(0,c),d=mx-mn,h=0;
 if(d){h=mx===c[0]?((c[1]-c[2])/d)%6:mx===c[1]?(c[2]-c[0])/d+2:(c[0]-c[1])/d+4;h=(h*60+360)%360;}return [h,mx?d/mx:0];}
function pick(c){c=c||{};var hs=hueSat(c.accent||'#5EEAD4'),f='mint',best=1e9;
 if(hs[1]>.15)Object.keys(F).forEach(function(k){var dd=Math.abs(hs[0]-F[k].h);dd=Math.min(dd,360-dd);if(dd<best){best=dd;f=k;}});
 var light=lum(c.bg||'#0E1116')>=.25,p=F[f];
 return {family:f,light:light,name:f.charAt(0).toUpperCase()+f.slice(1)+(light?'Light':'Dark'),ac:p.ac,top:p.top,bot:p.bot,dot:p.dot};}
function svg(p){var t=p.light?['#F6F7F9','#E2E6EC']:['#171C25','#0A0C10'];
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs><linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="'+t[0]+'"/><stop offset="1" stop-color="'+t[1]+'"/></linearGradient>'+
 '<linearGradient id="c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="'+p.top+'"/><stop offset=".55" stop-color="'+p.ac+'"/><stop offset="1" stop-color="'+p.bot+'"/></linearGradient></defs>'+
 '<rect width="512" height="512" rx="112" fill="url(#b)"/><circle cx="256" cy="256" r="196" fill="url(#c)"/>'+
 '<g transform="translate(256 256) scale(.72) translate(-286 -261)" fill="none" stroke="#0B0E13" stroke-width="40" stroke-linecap="round" stroke-linejoin="round">'+
 '<path d="M100 320V240A40 40 0 0 1 180 240V320M180 240A40 40 0 0 1 260 240V320"/><path d="M422.4 302.4A60 60 0 1 1 422.4 217.6"/>'+
 '<circle cx="470" cy="320" r="22" fill="'+p.dot+'" stroke="none"/></g></svg>';}
/* scene — новогодняя тема (или '' у обычной): знак темы из ny.js; не зимой у обычных тем — медаль */
function apply(c,scene){var p=pick(c),N=window.CalNY,k=N?N.key(scene):'';
 if(k)p.name='Ny'+k.charAt(0).toUpperCase()+k.slice(1)+(k==='lamp'?p.family.charAt(0).toUpperCase()+p.family.slice(1):'');
 if(p.name===last)return p;last=p.name;if(k)N.warm(k);
 var l=document.querySelector('link[rel=icon]');if(l&&k&&k!=='lamp'){l.type='image/png';l.href=N.file(k);}
 else if(l){l.type='image/svg+xml';l.href='data:image/svg+xml,'+encodeURIComponent(k?N.icon(k,p):svg(p));}
 if(window.CalNative&&window.CalNative.setIcon)window.CalNative.setIcon(p.name);
 return p;}
return {pick:pick,apply:apply};})();
