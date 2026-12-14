# D2 — Руслан: исходящие передачи

Файл ведут Руслан и его агент. [Общий протокол](../HANDOFFS.md).
Перед работой прочитать все авторские журналы и записи с адресатом `D2` или
«все». Свой журнал не является единственным источником входящих изменений.

## Исходящие передачи

<a id="d2-h001"></a>

## D2-H001 — действия ученика под блокировками и чистые правила заявки

- Автор: D2 / Руслан. Адресаты: D1, D3, D4, D6.
- Проверено: 7 ноября 2026. Статус: **локальная ветка, не закоммичена, PR нет**.
  Полный head SHA появится после коммита; до этого получателям нечего читать в
  GitHub, и запись не должна использоваться как зависимость.
- Ветка: `codex/ruslan-learner-hardening` (от `main` `47cd6cf`).
- Base и зависимости: только `main`. Код D1 из Draft PR №1–№6 не использован.
- Контракт (пути от корня репозитория):
  - `apps/web/src/services/learner/request-actions.ts` — `confirmLearnerMatch`,
    `declineLearnerMatch`, `cancelLearnerRequest`, `updateLearnerRequest`;
    результат `{ ok: true } | { ok: false, error: "state_changed" | "invalid_update" }`.
    Принимают `NodePgDatabase` или транзакцию, поэтому D4 сможет вызвать их внутри
    своей транзакции.
  - `apps/web/src/domain/learner-request-submission-rules.ts` — чистые правила
    заявки (`learnerRequestInputSchema`, `contactIsValid`, `deadlineIsEligible`,
    даты). Без импорта БД, можно использовать в браузере.
  - `apps/web/src/domain/learner-status.ts` — `deriveLearnerStatusState`.
- Порядок блокировок для действий над предложением времени:
  `mentor_briefs` → `learner_requests` → `matches`. Он совпадает с существующими
  маршрутами наставника (сначала brief, потом update match). **D3/D4/D5:** если
  берёте эти строки в одной транзакции, сохраняйте порядок, иначе возможен deadlock.
- Действие получателей:
  - D3: отказ ученика теперь не перезаписывает `withdrawn` на `declined`
    (раньше при гонке так и происходило). Ваш withdraw в `app/api/brief/action`
    по-прежнему обновляет `matches` без предиката по статусу; рекомендую условное
    обновление.
  - D4: при подтверждении сессию нужно создавать в той же транзакции; точка
    расширения — конец `confirmLearnerMatch` после обновления `matches`. Пока этот
    контракт D4 не готов, сессия не создаётся (A03 не закрыт).
  - D6: нужны ключи строк (см. ниже) и подключение `e2e/learner/**` в CI.
  - D1: A06 по-прежнему ждёт решения R08 и модели хранения контакта.
- Нужные строки (в форме L1 временно используются ближайшие существующие):
  отдельный текст для неверного формата контакта (сейчас `requestContactRequired`),
  для окна времени в прошлом и для превышения лимита попыток (сейчас
  `requestFixErrors` / `requestNetworkError`).
- Совместимость: HTTP-контракт `/api/request/status` не менялся (те же коды 400/409/410/429/503).
  Старые `/request` и `/request/:token` работают, E2E на них проходят.
- Проверки: lint, typecheck, 89 unit/integration (+1 todo) на отдельной
  локальной БД; полный Playwright 59/59 в облачной копии. Реальные письма и
  production не затрагивались. Новых зависимостей и миграций нет.

<a id="d2-h002"></a>

## D2-H002 — UX-L01, подтверждённая заявка L3

- Пакет: D2 / Руслан. Изменение подготовлено Codex по запросу в пакете D2.
  Адресат: D6. Для сведения: D1, D4, D5.
- Проверено 3 декабря 2026, Алматы. [Feature PR №48](https://github.com/Arsench1kk/SkillSwap/pull/48)
  объединён в `main` [merge-коммитом `ceef88f9b57ae768d4e201d64d2e4a6a3c98f727`](https://github.com/Arsench1kk/SkillSwap/commit/ceef88f9b57ae768d4e201d64d2e4a6a3c98f727).
  Ветка `codex/d2-ux-l01`, проверенный head
  `29e81b1f409e21933c3ff39b3879409d519182b7`.
  Передача доставляется отдельно через [docs-only PR №49](https://github.com/Arsench1kk/SkillSwap/pull/49).
- База: `0deede37874b380eb0b62982f459db03937c07ba`. D1-H019, H020, H028,
  H032, H041 и H042 доступны в main через PR №20, 21, 29, 33, 46 и 47.
  Сроки выдачи ссылок определяет [R07](../DECISIONS.md), снимок контакта — R08.
- Контракт D2: `apps/web/src/domain/learner-status.ts` добавляет в
  `LearnerStatusPageData` поле `confirmedStartsAt` из `sessions.starts_at`
  и `contacts[].role` (`mentor` или `learner`). Эти поля относятся
  к подтверждённому L3. `LearnerStatusView` в
  `apps/web/app/request/[token]/status-view.tsx` используется также деталями
  `/api/account/requests/:id` в кабинете. При отсутствии сохранённого
  времени экран использует `accountSessionTimeUnavailable`.
- Состав PR: D2 `80ecfab54369acff9486aeeb20d24daa1c753779` и отдельный коммит
  D6 `c263e98393f6ba109f0c523513f067155ff9f823`. В D6 правке изменён ключ
  `requestConfirmedMessage` в `apps/web/messages/en.ts` (EN) и
  `apps/web/src/i18n/translations.ts` (RU, KK), добавлены Playwright-проверки
  текста после перезагрузки. После ревью D2 добавил к подписям владельцев
  локализованный канал из `contact.type` с ключами `requestContactTelegram`
  и `requestContactPhone`. L3 показывает текст R07 об отправке персональной
  ссылки при наличии `confirmedStartsAt`. Без начала встречи виден текст
  о недоступном времени. Правила раскрытия и снимка контакта следуют R08.
- Для D6 запись фиксирует ключи EN/RU/KK и условия показа текста на L3.
  D1, D4 и D5 получают запись для сведения.
- Проверки после ревью: четыре профильных сценария L3 в Playwright прошли
  на отдельной PostgreSQL. Расширенный сценарий проверяет Telegram без
  `@`, телефон, подписи ролей и каналов, закрытые контакты до принятия и
  инструкцию R07 только при сохранённом времени. Покрыты EN/RU/KK,
  перезагрузка и 360 px. Форматирование, typecheck и строгая проверка
  каталогов RU/KK прошли. Lint завершился без ошибок с двумя прежними
  предупреждениями `no-unused-vars` для `_` в `learner-status.ts:158` и
  `mentor-brief-page.ts:261`.
  [CI feature PR](https://github.com/Arsench1kk/SkillSwap/pull/48/checks).
- Предыдущие проверки: пять профильных Playwright прошли из чистого
  worktree `c263e98393f6ba109f0c523513f067155ff9f823`, включая клавиатуру,
  вход из кабинета и 360/1440 px. 45 профильных Vitest на отдельной PostgreSQL
  прошли на содержимом D2-коммита `80ecfab54369acff9486aeeb20d24daa1c753779`
  и покрыли сохранённое время, разные снимки контактов и исторические случаи
  R08. Более ранний Playwright-прогон и визуальная проверка выполнялись в
  отдельной копии D2 с приложенным тогда патчем D6.

<a id="d2-h005"></a>

## D2-H005 - сторонний мониторинг: /api/metrics для Grafana Cloud

- Автор: D2 / Руслан. Адресаты: D1 (Heroku, секреты, аккаунт Grafana), D6 (env/config, CI), все (новые event kinds).
- Проверено: 2026-12-13. Статус: ready, PR открыт, не объединён.
- PR: https://github.com/Arsench1kk/SkillSwap/pull/113. Ветка: `codex/monitoring-grafana`. Код @ `3818a94f273ae72d917acd22dc84e589bf5485d6`. Base: `main` @ `d4d635a`.
- Контракт: `apps/web/app/api/metrics/route.ts` (GET, Bearer-токен),
  `apps/web/src/services/monitoring/metrics.ts` (`monitoredEvents`,
  `collectProductSamples`, `renderPrometheus`), новые env
  `SKILLSWAP_METRICS_TOKEN`, `SKILLSWAP_METRICS_EXCLUDED_ACCOUNT_IDS`.
  Схема и миграции не менялись, зависимостей не добавлено.
- Действие получателя: D1 - задать config vars на Heroku и подключить
  Grafana Cloud Metrics Endpoint по `docs/product-demo/MONITORING.md`, импортировать
  `docs/product-demo/monitoring/grafana-dashboard.json`, настроить алерты. D6 - ревью
  `.env.example` и нового маршрута. Все - при добавлении `DemoEventKind`
  добавить его в `monitoredEvents` (иначе падает typecheck).
- Совместимость/ограничения: без токена маршрут отвечает 404, поведение
  продукта не меняется. Экспортируются только агрегаты, без PII.
- Проверки (как в CI, Node 24, Postgres 17): format:check, lint (0 ошибок),
  typecheck, i18n:check ru/kk, `npm test` 516/516 с БД, сборка с нуля
  (`ƒ /api/metrics`), e2e 101 passed / 0 failed. Production-сборка вручную:
  404 без токена в конфиге, 401 без/с неверным токеном, 200 с верным,
  `database_up 0` при недоступной БД.

## Прочитанные и применённые передачи

D1-H001–D1-H007 просмотрены как справочные. Автор другого журнала не ставит
отметку за получателя.

- D1-H019 @ `e68cc155f1ca0ed31d88a25e6d527f43b113a6b5` и
  D1-H028 @ `4da03d8bfe2dae5ebdfe8c47a4b7fb3e4633c3c1` — adopted в UX-L01.
  Использованы сохранённое начало встречи и снимок контакта по заявке.
- D1-H020 @ `10a89257b1966f8f915fe9c49a7e31cd1c632f3e` и
  D1-H032 @ `816f9c135695fdb493a5d95e73d184881f469a22` — reviewed.
  Сверены порядок выдачи ссылок, подтверждение предложения и состояние отмены.
- D1-H041 @ `4483c408a3293c28d034926ae87237b3db8a4473` и
  D1-H042 @ `d87b872321c6ff768fff27030d8774135b51d04b` — adopted в UX-L01.
  Проверены локализация, приватная ссылка и ранее подключённый account detail.
