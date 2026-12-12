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

<a id="d2-h003"></a>

## D2-H003 — приёмка S04, S05/S06 и S07 на Part I.1

- Автор: D2 / Руслан. Адресаты: D1 (Product Lead, PR #99), D6 (CI и QA).
- Проверено: 11 декабря 2026. Статус: **draft**, опубликовано в
  [PR #100](https://github.com/Arsench1kk/SkillSwap/pull/100) вместе с D2-H004.
- Ветка: `codex/d2-redesign/s07-match` (бывшая локальная `acceptance`) от
  `codex/skillswap-redesign-part-i` @ `f70f38c0a770575d959c1d232ef02be911f3984e`
  (Draft PR #99). Исправление: `7fb947bfcd2bae256a9b7ab9150cf29dbc1e43fd`.
- Приёмка #69-#71 на production-сборке, Demo Mode, изолированная PostgreSQL,
  синтетические аккаунты, Chromium 1440 и 360 px. Пройдено 23 из 23 сценариев:
  пустой и активный Home, баланс Home равен Wallet, видимый фокус, поиск и
  фильтры в URL, reload и Back, пустой результат со сбросом, избранное после
  reload, скрытый профиль исчезает из поиска и по прямой ссылке, профиль и
  возврат к поиску, Match в Demo Mode с источником, профиль и черновик из
  результата, ошибка сервера с повтором без потери ввода, гость.
- Дефект S07 исправлен в `apps/web/app/demo/demo-match.tsx`: при нераспознанной
  цели экран просил ввести навык в поле навыка, но поле не появлялось ни сразу,
  ни после редактирования цели. Добавлена кнопка `demoAiEditSkill`, она
  открывает и фокусирует поле, цель сохраняется. Новых строк и контрактов нет.
  Тест: `apps/web/e2e/account/demo-match-wallet.spec.ts`, без исправления падает.
- **D6, D1: демо-спеки не выполняются в CI.** Задание Playwright на `f70f38c`
  ([run 48736262360](https://github.com/Arsench1kk/SkillSwap/actions/runs/48736262360))
  пропускает 18 тестов, включая `demo-match-wallet` и `demo-profiles`, потому
  что они требуют `SKILLSWAP_PRODUCT_DEMO=true`, а CI его не задаёт. Действие:
  решить, добавлять ли отдельный прогон демо-спеков на изолированной базе.
  Обратная сторона: `e2e/home.spec.ts:41` ожидает гостевой каталог без флага и
  падает при `SKILLSWAP_PRODUCT_DEMO=true`, поэтому один общий прогон не подходит.
- Замечание без исправления: на 360 px значение «Teaching or learning» в
  фильтре направления обрезается внутри select.
- Проверки: format, lint (0 ошибок, 2 старых предупреждения вне D2), typecheck,
  `npm test` 269 прошли. Демо e2e D2 на свежей базе: 12 прошли; `home.spec.ts:41`
  падает только с demo-флагом (см. выше), без флага проходит.

<a id="d2-h004"></a>

## D2-H004 — одобренные UX-правки D2 для S04, S05/S06 и S07

- Автор: D2 / Руслан. Адресаты: D1 (Product Lead, Home и `DemoRecommendations`),
  D3 (профиль в S06), D6 (строки, CI).
- Проверено: 11 декабря 2026. Статус: **draft**, три PR не объединены. Одобрение
  Арсена получено в чате команды, на GitHub его записи нет.
- Base всех трёх PR: `codex/skillswap-redesign-part-i`
  @ `f70f38c0a770575d959c1d232ef02be911f3984e` (Draft PR #99, он идёт в #98 и
  `codex/product-demo`). После объединения #99 PR нужно перенацелить.
- [PR #100](https://github.com/Arsench1kk/SkillSwap/pull/100), S07,
  `codex/d2-redesign/s07-match`: M1 из D2-H003; M2 - на ширине до 460 px форма
  уточнения свёрнута за кнопкой «Refine your search»; M3 - цель, навык,
  уточнения и результат хранятся в `sessionStorage` под ключом
  `skillswap:demo-match:<viewer id>` и восстанавливаются после reload.
  Код: `apps/web/app/demo/demo-match.tsx`, `demo-match.module.css`. Head SHA
  указан в PR (этот commit с записью идёт после `c1c8830`).
- [PR #101](https://github.com/Arsench1kk/SkillSwap/pull/101), S05/S06,
  `codex/d2-redesign/s05-explore` @ `7082e41a60c23a571a3bc80a4dabc7d1fe8821f0`:
  E1 - чипы применённых фильтров, «Reset all» и счётчик в `role=status`; E2 -
  «Ask AI Match» в пустом результате текстового поиска; E4 - фильтры в одну
  колонку до 400 px (заодно select направления на 360 px больше не обрезается);
  E5 - подпись текстом у ссылки «назад» в профиле. Новые строки только в
  `apps/web/app/demo/demo-discovery-copy.ts` (en/ru/kk). E3 не делался: перенос
  категорий на desktop задан намеренно через `@container`.
- [PR #102](https://github.com/Arsench1kk/SkillSwap/pull/102), S04,
  `codex/d2-redesign/s04-home` @ `1b1207d1a311d72a7ea6c4e752f1b41e66adf949`:
  часть H1 в `apps/web/app/demo/demo-home-activity.tsx` (`HomePrompt`). В idle
  главная кнопка ведёт в AI Match с первой целью, AI-ярлык рядом не повторяется.
- Действие D1: H2 (строка «почему» в рекомендациях), H3 (карточка баланса),
  H4 (чип целей) и повтор ссылки «Explore skills» в `DemoRecommendations`
  относятся к `demo-workspace.tsx` и `demo-account-details.tsx`. D2 их не менял;
  нужно решение D1 или передача `DemoRecommendations` в D2, как в TEAM_PLAN.
- Действие D3: в S06 изменилась только ссылка «назад» (иконка и текст, класс
  `control`). Содержимое профиля не тронуто.
- Действие D6: вычитать kk/ru строки в `demo-discovery-copy.ts`; M4 (единое
  название AI Match / SkillSwap AI) требует правки общих каталогов D6 и решения
  D1. CI-пробел с демо-спеками из D2-H003 остаётся (X1), новые спеки
  `demo-explore-filters` и `demo-home-next` в CI тоже будут пропущены.
- Совместимость: схема, миграции, API, события и общие конфиги не менялись.
- Проверки на каждой ветке: format:check, lint (0 ошибок, 2 старых
  предупреждения вне D2), typecheck, `npm test` 269 прошли. На изолированной
  демо-базе с `SKILLSWAP_PRODUCT_DEMO=true` и синтетическими профилями:
  `demo-explore-filters`, `demo-profiles`, `demo-match-wallet` 4/4,
  `demo-home-next` прошли. `demo-profiles` один раз упал по таймауту при
  параллельном запуске и прошёл отдельно. `home.spec.ts:41` падает с флагом,
  как и на базе (D2-H003).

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
- D1-H053 @ `f70f38c0a770575d959c1d232ef02be911f3984e` — reviewed, приёмка
  S04-S07 выполнена, результат в D2-H003. Цепочка из трёх уточнений проверена
  существующим спеком `demo-match-wallet`; предел в восемь уточнений не проверялся.
