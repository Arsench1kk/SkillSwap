# Cloud preflight

Ожидается один Heroku Cedar Basic web dyno и Essential-0. `apps/web` — корень поставки, в нём находятся `package.json`, lockfile, `Procfile` и `public/`. Проверенный локальный путь использует Node 24, `npm ci`, `npm run build`, `npm start` и предоставленный `PORT`. Наличие файлов проекта в архиве исходников и размер production build проверяются по локальной сборке.

Для будущей поставки после разрешения владельца взять чистый временный каталог и выгрузить **точный SHA**:

```sh
git archive --format=tar "$approved_sha:apps/web" | tar -xf - -C "$release_staging"
```

`$release_staging` — пустой каталог. Сверить список файлов и SHA с PR. Передать приложению этот корень через отдельный временный Git-репозиторий поставки с указанием исходного SHA в commit message и целевым remote нового SkillSwap. Это позволяет оставить структуру основного монорепозитория и CI. Миграции запускаются контролируемо из той же ревизии с dev-зависимостями, до допуска пользователей. [Heroku Node.js](https://devcenter.heroku.com/articles/deploying-nodejs) · [Release Phase](https://devcenter.heroku.com/articles/release-phase)

`GET /` служит проверкой web-процесса. `GET /api/demo/catalog?q=skillswap-release-health-check` дополнительно делает запрос PostgreSQL без записи и возвращает массив профилей. Для проверки после размещения есть `node scripts/release/hosted-smoke.mjs https://HOST`. Он делает только GET, не передаёт cookie и не выводит тела ответов.

Пул hosted ограничен максимум восемью соединениями на web-процесс. Оставшиеся соединения нужны миграции и диагностике. Один dyno подходит для первого контролируемого прогона при условии измерения памяти и задержки на месте. Локальный RSS и задержки относятся к конкретной машине, их следует сравнить с метриками dyno. При приближении к лимиту памяти сначала проверить частоту запросов, размер медиа и число подключений. Переход на другой план требует отдельного решения.

Использовать хостинговые логи и существующие события в PostgreSQL. У Sentry остаётся отдельное решение о подключении и минимизации данных.

[Local production verification](LOCAL_VERIFICATION.md) records the sample size, memory measurement and limits of the local smoke.
