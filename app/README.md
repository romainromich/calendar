# Календарь — Android-приложение

Приложение — это сайт из корня репозитория, упакованный в Android через Capacitor.
Код один: нативные возможности включает `native.js` в корне сайта, на сайте он сразу выходит.

| В приложении | Как работает |
|---|---|
| Напоминания | Ставятся в Android на 7 дней вперёд, приходят при закрытом приложении. Кнопки «Отложить на 10 мин» и «Открыть», свой значок и цвет, канал «Напоминания» |
| Данные | Хранятся как на сайте и дублируются в нативное хранилище; если WebView их потеряет — вернутся сами |
| Переезд | При первом запуске без своих данных — подсказка, как перенести записи из Chrome или старой версии (резервная копия или синхронизация) |
| Обновления | Приложение раз в 6 часов (и кнопкой в настройках → «Приложение») читает `version.json` из релиза и, если сборка новее, показывает плашку и уведомление «Вышла новая версия» со ссылкой на APK |
| Голос | Распознавание речи Android (русский) |
| Резервная копия | Через «Поделиться»: Диск, Telegram, почта, «Файлы» |
| Google Calendar | Нативное окно входа Google (нужна настройка, см. ниже; пока не сделано) |
| «Назад» | Закрывает окно или меню, а не приложение |

## Как выходит новая версия

Ничего собирать руками не нужно. После загрузки файлов сайта на GitHub срабатывает
`.github/workflows/android.yml`:

1. копирует сайт в приложение (`scripts/copy-web.js` → `www`, затем `npx cap sync android`);
2. подписывает сборку **тем же ключом, что был у старой TWA** (секреты `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`,
   `KEY_ALIAS`, `KEY_PASSWORD`) и проверяет отпечаток ключа — иначе обновление не встало бы поверх;
3. номер сборки = номер запуска workflow (продолжает нумерацию TWA), имя версии = `const V` из `sw.js`;
4. кладёт `calendar.apk` и `version.json` в релиз `apk-latest`.

Ссылка на скачивание не меняется: https://github.com/romainromich/calendar/releases/download/apk-latest/calendar.apk

Правки в `README`, `cloudflare/` и `ai-test/` сборку не запускают. Несколько загрузок подряд — собирается последняя.

## Папки

- `scripts/copy-web.js` — копирует файлы сайта из корня в `www`
- `www/` — копия сайта, создаётся сама, в репозиторий не попадает
- `android/` — проект Android Studio (значок — из старой TWA, фон #0E1116)
- `capacitor.config.json` — имя приложения, id `io.github.romainromich.calendar`, настройки плагинов

## Сборка на своём ПК (для отладки по кабелю)

Android не собирается, если в пути к проекту есть русские буквы (`C:\Users\Роман…`), поэтому на ПК
проект копируется в `C:\dev\calendar-app`:

```powershell
robocopy "$HOME\Documents\calendar-live\app" C:\dev\calendar-app /MIR /XD node_modules www .gradle .idea build capacitor-cordova-android-plugins assets /XF local.properties
cd C:\dev\calendar-app; npm install; npm run sync; npm run open
```

Затем ▶ Run в Android Studio. Такая сборка подписана отладочным ключом: чтобы потом поставить версию
с GitHub, отладочную придётся удалить (и наоборот).

## Вход в Google Calendar в приложении (позже)

В приложении Google пускает только через нативный вход, для него в Google Cloud Console
(тот же проект, где уже есть Client ID для сайта) нужен ещё один OAuth-клиент:

1. APIs & Services → Credentials → Create credentials → OAuth client ID → **Android**.
2. Package name: `io.github.romainromich.calendar`.
3. SHA-1 ключа выпуска (того же, что у TWA) и, для отладки, SHA-1 отладочного ключа
   (Android Studio → Gradle → app → Tasks → android → signingReport).
4. В самом приложении в настройках Google Calendar — **тот же Client ID, что и для сайта**
   (тип «Web application»): Android-клиент только подтверждает, что приложение ваше.
