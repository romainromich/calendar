/* Копирует сайт в www — один код для сайта и приложения.
   Берёт только файлы страницы из корня сайта (html, css, js, картинки, манифест); папки и README не нужны.
   Где сайт: в репозитории приложение лежит в папке app/, сайт — на уровень выше (так собирает GitHub).
   Для сборки на ПК копия лежит в C:\dev\calendar-app (Android не собирается, если в пути есть русские буквы),
   тогда сайт берётся из Документы\calendar-live. Другую папку можно задать переменной CALENDAR_SITE. */
'use strict';
const fs = require('fs');
const path = require('path');

const UP = path.resolve(__dirname, '..', '..');
const SRC = process.env.CALENDAR_SITE ||
  (fs.existsSync(path.join(UP, 'index.html')) ? UP : path.join(require('os').homedir(), 'Documents', 'calendar-live'));
const DST = path.resolve(__dirname, '..', 'www');
const OK = /\.(html|css|js|png|webp|svg|webmanifest|json|ico)$/i;

// в корне сайта index.html — презентация; страница календаря лежит в app/index.html
const PAGE = path.join(SRC, 'app', 'index.html');
if (!fs.existsSync(PAGE)) {
  console.error('Не найден сайт: ' + SRC);
  process.exit(1);
}
fs.rmSync(DST, { recursive: true, force: true });
fs.mkdirSync(DST, { recursive: true });
let n = 0;
for (const f of fs.readdirSync(SRC, { withFileTypes: true })) {
  // index.html — презентация, yandex_*/google*.html — подтверждение сайта для поисковиков: в приложении не нужны
  if (!f.isFile() || !OK.test(f.name) || f.name === 'index.html' || /^(yandex_|google)[\w.-]*\.html$/i.test(f.name)) continue;
  fs.copyFileSync(path.join(SRC, f.name), path.join(DST, f.name));
  n++;
}
// <base href="../"> внутри приложения безвреден: выше корня адрес не поднимается
fs.copyFileSync(PAGE, path.join(DST, 'index.html'));
n++;
console.log('Скопировано файлов: ' + n + ' → ' + DST);
