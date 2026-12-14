# D1 — Арсен: исходящие передачи

Файл ведут Арсен и его агент. [Общий протокол](../HANDOFFS.md).
Статусы D1-H001–H008 сверены в GitHub **14 ноября 2026**.
Перед использованием сверяйте статус PR и head SHA.

<a id="d1-h001"></a>

## D1-H001 — аккаунт, активная роль и anonymised participant

- **Адресаты:** D2 Руслан, D3 Амир, D4 Нурлан, D5 Тогжан, D6 Андрей.
- **Статус:** объединён в `main` коммитом `aa2cd48528cf701504a0f6913f2f8d64131b358b`. [PR №1](https://github.com/Arsench1kk/SkillSwap/pull/1).
- **Ветка:** `codex/arsen-platform`; **head SHA:** `1ff09c4d1ab904cf3216a890aeb7c4005a94198b`.
- **Base:** `main`; после объединения PR №7 получен коммит `3bb48a496eb586eeaf880dcf411342a2abc9b119`.
- **Контракт:** `apps/web/src/lib/account-session.ts` → `requireAccountSession`;
  `apps/web/src/domain/account-participants.ts` → `findAccountParticipant`,
  `ensureAccountParticipant`, `AccountAccessError`; `apps/web/src/db/types.ts` →
  `ApplicationDatabase`, `DatabaseTransaction`, `DatabaseExecutor`.
- **Действие:** D2/D3 использовать server auth context и общий mapping вместо
  второй реализации. `find` читает без создания; `ensure` вызывается после
  принятого согласия внутри caller transaction вместе с действием/событием.
  D4/D5 использовать эти типы/контекст при интеграции. D6 учитывать реальные
  auth/DB regression tests и их изоляцию.
- **Ограничения:** account email/name/session token не передаются в participant
  context. Operator-доступ не выдаётся. Старые endpoints ещё не переведены на
  helper; правила R05/R06/R08 не решены этим PR. При withdrawn повторный `ensure`
  не создаёт замену и не восстанавливает согласие.
- **Проверки:** 69 unit/integration, lint, typecheck и build на отдельной локальной
  БД на исходной версии. На обновлённой базе локально прошли 108 тестов, миграции, format:check, lint, typecheck и сборка. [GitHub CI](https://github.com/Arsench1kk/SkillSwap/actions/runs/43595749671) прошёл. Реальная
  доставка писем не проверялась; production не менялся. Зависимостей/миграций нет.

<a id="d1-h002"></a>

## D1-H002 — атомарный переход состояния с событием

- **Адресаты:** D2, D3; также D4, D5, D6 для event context и транзакций.
- **Статус:** в `main`, merge `b1428835b7bdf5afc186dc44d1f28fbdefc6981f`. [PR №2](https://github.com/Arsench1kk/SkillSwap/pull/2).
- **Ветка:** `codex/arsen-recorded-transitions`; **head SHA:** `16568fc35bd5aa385fe6046f5e65ba459483bcbb`.
- **Base:** `main` на `aa2cd48528cf701504a0f6913f2f8d64131b358b`.
  PR №1 входит в базу. [GitHub CI](https://github.com/Arsench1kk/SkillSwap/actions/runs/43596076989) прошёл.
- **Контракт:** `apps/web/src/domain/state-machines.ts` → необязательный пятый
  аргумент `{ input: EventInput }` в `transitionLearnerRequest`/
  `transitionMentorBrief`; `events.ts` → строгий `validateEventContext`;
  `event-context.ts` → общий `currentDataOrigin`.
- **Действие:** D2/D3 при подключении передавать утверждённое событие в transition
  и убрать отдельную запись **того же** события. State, audit и event откатываются
  вместе. Проверять `result.ok`. Brief получает template version из своей строки
  БД; versioned request events требуют версии, загруженной сервером.
- **Ограничения:** A08 в `mentor-brief-page.ts` ещё требует подключения Амиром;
  этот PR сам feature-файл не меняет. Существующие вызовы без пятого аргумента
  остаются прежними и автоматически не становятся атомарными с внешним event.
  Сервер задаёт actor/participant/origin/time; не передавать их из JSON. R10 и
  общая политика origin/locale ещё открыты. Само имя события выбирает domain caller.
- **Проверки:** 100 unit/integration, 55 E2E, lint, typecheck, build; SQL failure
  после audit, retry, подмена actor и конкурентная отмена. Зависимостей/миграций нет.

<a id="d1-h003"></a>

## D1-H003 — приватные ссылки и повторный отзыв

- **Адресаты:** D2, D3, D4, D5, D6.
- **Статус:** в `main`, merge `8ec5e3858ef6485891607080fd9c36814f9ed74c`. [PR №3](https://github.com/Arsench1kk/SkillSwap/pull/3).
- **Ветка:** `codex/arsen-private-links`; **head SHA:** `ffc108aab5d007750b606d5c3aaed35a31fb2546`.
- **Base:** `main` на `aa2cd48528cf701504a0f6913f2f8d64131b358b`.
  PR №1 входит в базу. [GitHub CI](https://github.com/Arsench1kk/SkillSwap/actions/runs/43596077060) прошёл.
- **Контракт:** `apps/web/src/domain/private-links.ts` → прежние
  `createPrivateLink`, `verifyPrivateLink`, `revokePrivateLink` с общей валидацией.
- **Действие:** передавать реальные UUID сущностей либо anonymised participant ID
  и корректные Date; повторный revoke сохраняет первое `revokedAt`. D2/D3/D5 не
  дублировать token helpers. D4 сохранить совместимость старых participant-based
  session links, пока команда не решит R07. D6 использовать валидные fixtures и
  проверить rollback при подключении к полному сценарию.
- **Ограничения:** helper не авторизует вызывающего; права проверяет endpoint.
  R07, выдача/доставка/сроки и точная привязка ссылки к session не реализованы
  этим PR. Хранятся только хеши, raw token не попадает в журналы/события/эту заметку.
- **Проверки:** 91 unit/integration этой ветки (22 новых), 55 E2E, lint, typecheck,
  build; expiry boundary, повтор/конкуренция revoke и rollback. Без новых зависимостей.

<a id="d1-h004"></a>

## D1-H004 — валидация общего лимитера запросов

- **Адресаты:** D2, D3, D4, D5, D6.
- **Статус:** в `main`, merge `8f9e01ec0cfc792ef6623850d4c3b45c48ebc536`. [PR №4](https://github.com/Arsench1kk/SkillSwap/pull/4).
- **Ветка:** `codex/arsen-rate-limit`; **head SHA:** `6278edb1a24b2f83cc49ae43b8c373793aeeda92`.
- **Base:** `main` на `aa2cd48528cf701504a0f6913f2f8d64131b358b`.
  PR №1 входит в базу. [GitHub CI](https://github.com/Arsench1kk/SkillSwap/actions/runs/43596076994) прошёл.
- **Контракт:** `apps/web/src/domain/rate-limit.ts` →
  `allowRateLimitedAttempt`, общий `RateLimitScope`.
- **Действие:** использовать существующие scope, непустой серверный ключ,
  положительный целый maximum и корректное время. Лимитер вызывать до business
  transaction: её откат не должен обнулять попытку. Новые scope согласовать с D1.
  Ошибки конфигурации/БД — ошибка выполнения; исчерпание квоты — `false`.
- **Ограничения:** действующие лимиты, алгоритм и окно 15 минут сохранены;
  это не новый сервис и не изменение продуктового SLA. Не хранить сырые ключи.
- **Проверки:** 93 unit/integration этой ветки (24 новых), 55 E2E, lint, typecheck,
  build. 5 разрешений из 24 одновременных попыток, границы окна, изоляция scope,
  integer ceiling и hash-only хранение. Новых зависимостей/миграций нет.

<a id="d1-h005"></a>

## D1-H005 — общий протокол передачи для всей команды

- **Адресаты:** все D1–D6 и их агенты; правило установлено Арсеном 4 ноября 2026.
- **Тип/статус:** координационная документация, разрешённая публикация отдельно
  от feature PR. К работе приложения не относится.
- **Версия инструкции:** [commit](https://github.com/Arsench1kk/SkillSwap/commit/7d55e458fdb4dfe4c1907581caf2cfd1b4ccd51c)
  `7d55e458fdb4dfe4c1907581caf2cfd1b4ccd51c`, ветка `codex/team-handoffs`.
  Это версия самих правил; последующая запись об их передаче — отдельная метадата.
- **Контракт:** `AGENTS.md`, `CLAUDE.md`, app-specific инструкции,
  `docs/launch/HANDOFFS.md`, шесть журналов, блоки передач во всех персональных
  заданиях и `.github/pull_request_template.md`.
- **Действие:** перед реализацией читать адресованные своему D-коду записи;
  после полезного коллегам результата обновлять свой журнал и ссылаться на ID
  в PR/отчёте. Отправитель не принимает передачу за получателя. Для доставки
  заметки не требуется объединять исходный Draft-код.
- **Ограничения:** инструкции нужно получить из актуального репозитория и
  перечитать в уже открытой сессии. Журналы не рассылают уведомления сами и не
  заменяют проверку реального PR/его head SHA. Актуальные статусы PR указаны в соответствующих записях.
- **Проверки:** ссылки/anchors, импорты, все шесть точек входа и Prettier.
  Приложение, зависимости и БД не менялись; его тесты для документации не повторялись.

<a id="d1-h006"></a>

## D1-H006 — подтверждение почты и восстановление доступа

- **Автор:** D1 / Арсен. **Адресаты:** D2–D6; D6 — auth/email runbook и проверки выпуска.
- **Проверено:** 14 ноября 2026. **Статус:** в `main`, merge `e7e813c7a9a16198ada84ac9f29a73047698d17b`.
- **PR:** [№5](https://github.com/Arsench1kk/SkillSwap/pull/5).
  Ветка `codex/arsen-auth-recovery`, полный head SHA
  `3d14aa3e2eddec702ec1c7c5f71b0a8db5d6d4c0`.
- **Base:** `main` на `aa2cd48528cf701504a0f6913f2f8d64131b358b`.
  PR №1 входит в базу. [GitHub CI](https://github.com/Arsench1kk/SkillSwap/actions/runs/43596078031) прошёл.
- **Контракт:** `apps/web/src/lib/auth.ts` — `auth` по-прежнему использует Better
  Auth и Drizzle. Явно задан `advanced.disableOriginCheck: false`, включая тестовый
  режим библиотеки; production-политика доверенных URL прежняя. Ошибка HTTP Resend
  содержит только статус, без полного provider body, где могли быть контакты/ссылки.
  Новый `apps/web/src/lib/auth-recovery.integration.test.ts` проверяет настоящий
  Better Auth/Postgres; заглушка заменяет только исходящий HTTP почты.
- **Действие получателя:** не отключать origin checks ради прохождения теста;
  проверять внешние redirect через HTTP handler с Request, а не только server API.
  Использовать проверенные auth endpoints; не писать собственные токены/пароли.
  D6: сохранить обязательные env `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`,
  `RESEND_API_KEY`, `AUTH_EMAIL_FROM` в runbook без значений секретов. Для проверки
  доставки нужны отдельные реальные provider/domain проверки перед запуском.
- **Важное ограничение:** установленный Better Auth перехватывает mail callback
  failure в `runInBackgroundOrAwait`, пишет в серверный лог, но сохраняет generic
  success `requestPasswordReset`. HTTP 200 не доказывает отправку; существующий
  UI error-state не получает этот сбой. Не обещать доставку по одному HTTP-ответу.
  Это поведение библиотеки данным PR не изменено; наблюдаемость доставки и
  согласование с AUTH-3 остаются открытой работой D1/D6. Проверки одноразовости
  reset выполнены последовательно; конкурентное погашение этим PR не проверялось.
- **Проверки:** отдельная локальная synthetic БД
  `skillswap_d1_recovery_20261104`, чистые миграции; 81 unit/integration тест,
  включая 12 новых; 55 Playwright тестов; lint, typecheck, production build,
  Prettier изменённых файлов и `git diff --check` прошли. Счётчик 81 относится
  только к этой ветке, не к совокупности всех Draft PR. Dev E2E выдаёт существующее
  предупреждение Turbopack о `@theme` в `globals.css`; shared CSS не менялся.
  Реальных писем нет; доставка, DNS и production secrets не проверялись.
- **Совместимость/пропуски:** сроки токенов, политика отзыва сессий, тексты,
  participant mapping, schema и events не менялись. Новых зависимостей нет.
  UI не изменён; визуальная проверка не требовалась. Это не завершение всего
  AUTH-1–4, G0 или решений R05/R06/R08/R10. Запись публикуется отдельно в main;
  прикладной код остаётся в Draft PR №5.

<a id="d1-h007"></a>

## D1-H007 — контакты в метаданных событий

- **Автор:** D1 / Арсен. **Адресаты:** D2–D6.
- **Проверено:** 14 ноября 2026. **Статус:** в `main`, merge `f3e107aed83cdcc735ab579972cfb354c5ec4a45`.
- **PR:** [№6](https://github.com/Arsench1kk/SkillSwap/pull/6).
  Ветка `codex/arsen-event-privacy`, полный head SHA
  `f868986cd5df507c1fc03b47b9a0c88ba217142d`.
- **Base:** `main` на `e7e813c7a9a16198ada84ac9f29a73047698d17b`.
  PR №2 и остальные зависимости входят в базу.
  [GitHub CI](https://github.com/Arsench1kk/SkillSwap/actions/runs/43596313467) прошёл.
- **Контракт:** `apps/web/src/domain/events.ts` — `validateEventInput` проверяет
  контакты в `note`, `reasonCode`, `sourceChannel` до SQL внутри `recordEvent`.
  `containsContactData` дополнительно распознаёт handle после пунктуации и прямые
  ссылки `t.me`, `telegram.me`, `wa.me`. Сигнатуры и действующие коды не менялись.
- **Действие получателя:** передавать только неидентифицирующие коды; не помещать
  контакт в `reasonCode` или номер телефона в `sourceChannel`. Обработать ошибку
  валидации обычным механизмом своего endpoint; `recordEvent` вызывать в транзакции
  действия, чтобы отказ откатывал его состояние. Не дублировать фильтр в фичах.
  D3/D4/D5: общий predicate уже вызывается в `app/api/brief/action/route.ts`,
  `app/api/rating/route.ts`, `app/api/report/route.ts`; новые форматы отклоняются
  и этими существующими проверками. Реализация чужих endpoints не редактировалась.
- **Проверки:** отдельная локальная synthetic БД
  `skillswap_d1_event_privacy_20261104`, чистые миграции, все 138 unit/integration
  тестов (38 новых), lint, typecheck, Prettier изменённых файлов и
  `git diff --check` прошли. Проверены отказ до SQL, отсутствие события и откат
  domain write в общей транзакции. В полном E2E — 52/55; три сценария упали по
  таймауту загрузки, затем все три прошли отдельным последовательным прогоном
  (7.8 секунды), без изменения кода или таймаутов. Это не стабильный зелёный
  полный прогон/CI. В dev остаётся предупреждение Turbopack о `@theme`.
  Production build не повторялся: Next/UI и зависимости не менялись.
- **Ограничения:** эвристика не гарантирует обнаружения имён, замаскированных
  контактов, произвольных URL и всех форм PII. `templateVersion`, прямые SQL-вставки
  и отдельный `stateTransitions.reasonCode` данным PR не защищаются. Для metadata
  сохраняется прежняя эвристика телефона; числовые коды, похожие на телефон,
  отклоняются. Новые enum/закрытые reason codes не вводятся: R10 остаётся открытым.
  Старые append-only события не переписываются. Нет новых зависимостей/миграций/UI.
  G0 и остальные продуктовые решения не закрыты. Передача опубликована отдельно
  в main; код объединён через PR №6.

<a id="d1-h008"></a>

## D1-H008 — форматирование общей базы G0

- **Автор:** D1 / Арсен. **Адресаты:** D6 для ревью, D2–D5 и D1 для обновления веток.
- **Проверено:** 14 ноября 2026. **Статус:** объединён в `main` коммитом `3bb48a496eb586eeaf880dcf411342a2abc9b119`.
  [PR №7](https://github.com/Arsench1kk/SkillSwap/pull/7).
  Ветка `codex/g0-format`, head SHA `c8876c51549a9aa0ff37b089b76cfe8e7236b48a`.
- **Base:** `main`, SHA `435344c1e09b3fa09f99b82e90ed5c7064dbab64`.
  Prettier применён к 27 файлам `apps/web` поверх коммита D2.
  Правки Руслана сохранены. Предыдущий head `c5ddf02` входит в историю ветки.
- **Действие:** PR №1–5 объединены в `main`. Конфликт PR №5
  в `apps/web/src/lib/auth.ts` разрешён с сохранением исправлений почты.
  PR №6 прошёл CI на актуальной базе и объединён.
- **Проверки:** Prettier debug-check, полный format:check, lint, typecheck,
  diff-check, миграции и 89 тестов на временном PostgreSQL прошли. Один сценарий
  помечен TODO. Содержимое JSON метаданных Drizzle совпадает после парсинга.
  Новых зависимостей нет. [GitHub CI для PR №7](https://github.com/Arsench1kk/SkillSwap/pull/7/checks).
- **Подготовка D1 на предыдущей базе:** локально PR №1 объединился с PR №7
  на `c5ddf02` без конфликтов.
  Прошли миграции на отдельном PostgreSQL, 69 тестов, форматирование, lint,
  typecheck и production build. В общей локальной сборке PR №1–6 поверх PR №7
  прошли миграции, 196 тестов, форматирование, lint и typecheck. Единственный
  конфликт был в `apps/web/src/lib/auth.ts`. Форматирование G0 совпадает с
  форматированием PR №5, поэтому в локальной проверке сохранён вариант PR №5
  с его правками проверки origin и ошибок почты. Эти объединения были локальными.
  Актуальные статусы PR указаны в соответствующих записях.

<a id="d1-h009"></a>

## D1-H009 — раздел встреч в кабинете

- **Автор:** D1 / Арсен. **Адресаты:** D4 и D6.
- **Проверено:** 14 ноября 2026. **Статус:** объединён в `main` коммитом `0997553ad1626cd9e66a40a73b0f86527d836576`. [PR №10](https://github.com/Arsench1kk/SkillSwap/pull/10).
- **Ветка:** `codex/arsen-extract-prototype-sessions`.
  **Head:** `0dd0a42e171a4b2ea23df89298603a186b2d33b6`.
  **Base:** `main` на `06656d38bf2a9cede76e75ad24d83b8c9227620f`.
- **Контракт:** `apps/web/features/sessions/prototype-sessions.tsx`
  экспортирует `PrototypeSessions` и `PrototypeSessionTab`. Локальные стили
  находятся рядом в `prototype-sessions.module.css`. Оболочка передаёт демо-режим,
  выбранную вкладку и обработчики. Выбранная вкладка сохраняется при навигации.
- **Действие:** после объединения D4 развивает раздел и его тест в
  `apps/web/e2e/sessions/prototype-sessions.spec.ts`. Изменения навигации
  согласуются с D1. D6 проверяет регрессии оболочки. Подключение реального списка
  зависит от контракта встреч и утверждённых правил R07. PR №8 не требуется
  для этого переноса.
- **Проверки:** форматирование, lint, typecheck, миграции, 235 тестов на
  PostgreSQL (один существующий TODO) и 7 Playwright сценариев кабинета.
  Новый сценарий проверяет демо-режим, открытие встречи и переключение вкладки
  клавиатурой, сохранение вкладки и ширину 360 px. Существующий сценарий
  проверяет пустой раздел для аккаунта. Impeccable отсутствует в рабочей копии.
  Новых зависимостей нет.

<a id="d1-h010"></a>

## D1-H010 — список заявок ученика в кабинете

- **Автор:** D1 / Арсен. **Адресаты:** D2 и D6.
- **Проверено:** 14 ноября 2026. **Статус:** объединён в `main` коммитом `73ca3387cc65541ca9a859036f2cf9f3b706daa0`. [PR №11](https://github.com/Arsench1kk/SkillSwap/pull/11).
- **Ветка:** `codex/arsen-extract-prototype-requests`.
  **Head:** `22523f1af6b1eeae0121dc756fe9df0d937737c9`.
  **Base:** `main` на `0997553ad1626cd9e66a40a73b0f86527d836576`.
- **Контракт:** `apps/web/features/learner/prototype-requests.tsx` экспортирует
  `PrototypeRequests` и `PrototypeRequest`. Стили списка и статусов находятся
  рядом в `prototype-requests.module.css`. Оболочка передаёт данные, признак
  аккаунта, загрузку, ошибку и обработчики открытия, создания и повтора.
  Загрузка списка и форма создания остаются в прежних местах.
- **Действие:** после объединения D2 развивает список и
  `apps/web/e2e/learner/prototype-requests.spec.ts`. Навигация и передача данных
  согласуются с D1. D6 проверяет переходы в кабинете.
- **Совместимость:** PR №11 обновлён поверх объединённого PR №10.
  Конфликт в `prototype-app.tsx` и `prototype.module.css` разрешён, оба модуля
  подключены к оболочке. R08, поиск и новые экраны остаются отдельными задачами.
- **Проверки:** форматирование, lint, typecheck, миграции, 235 тестов PostgreSQL
  (один существующий TODO) и девять браузерных сценариев для обоих модулей. Новые тесты на 360 px
  проверяют демо, клавиатуру, загрузку, ошибку, повтор и заполненный список.
  Существующий сценарий проверяет пустой список. Impeccable отсутствует в копии.
  Новых зависимостей нет. [GitHub CI обновлённого PR](https://github.com/Arsench1kk/SkillSwap/actions/runs/43597878397) прошёл.

<a id="d1-h011"></a>

## D1-H011 — поиск наставников в кабинете

- **Автор:** D1 / Арсен. **Адресаты:** D2, D3 и D6.
- **Проверено:** 14 ноября 2026. **Статус:** объединён в `main` коммитом `632ade9d7b66481690fca294a956ed46183d72b3`. [PR №12](https://github.com/Arsench1kk/SkillSwap/pull/12).
- **Ветка:** `codex/arsen-extract-prototype-discovery`.
  **Head:** `88fd7f76b25be96fdf5075e77c1adcb49f3294c0`.
  **Base:** `main` на `90e3a95136a32ac0bd6a3d62de99653bb19c18ab` с PR №10 и №11.
- **Контракт:** `apps/web/features/discovery/prototype-discovery.tsx`
  экспортирует `PrototypeDiscovery` и общий `MentorSkills` для карточки профиля.
  Поисковые стили в `prototype-discovery.module.css`, демо-данные и локализация
  в `prototype-mentors.ts`. Оболочка управляет фильтрами, сохранёнными профилями
  и переходом к профилю или созданию заявки.
- **Действие:** D2 развивает поиск и его Playwright-тест
  `apps/web/e2e/learner/prototype-discovery.spec.ts`. D3 учитывает общий
  `MentorSkills` и демо-данные при выделении профилей. D6 проверяет кабинет
  и переводы. Реальный поиск ждёт утверждения R01–R02.
- **Проверки:** форматирование, lint, typecheck, миграции, 235 тестов PostgreSQL
  (один существующий TODO), десять сценариев Playwright. Новый сценарий проверяет
  фильтр навыка, сохранение и удаление профиля, пустую выдачу и сброс фильтров
  на 360 px с клавиатуры. Существующие сценарии проверяют поиск на 360 и 1440 px
  и пустую выдачу для аккаунта. Impeccable отсутствует. Новых зависимостей нет.
  [GitHub CI](https://github.com/Arsench1kk/SkillSwap/actions/runs/43598462432) прошёл.

<a id="d1-h012"></a>

## D1-H012 — ревью тестовой инфраструктуры D6

- **Автор:** D1 / Арсен. **Адресаты:** D6, D2–D5 для учёта статуса тестовой базы.
- **Проверено:** 18 ноября 2026. **Статус:** reviewed, принятие D6-H001 отложено
  до исправления защиты назначения. Блокер снят 19 ноября через D1-H016. [PR №13](https://github.com/Arsench1kk/SkillSwap/pull/13).
- **Код:** ветка Андрея `codex/andrey-d6-test-ci`, head
  `4fe8c0867e6532544a3a60302b553607705b2253`. Base
  `edf813505718cbe8d8f709c3cf2fd3de5b8ea47c`.
- **Дефект P1:** `apps/web/testing/database-target.ts` проверяет hostname
  через URL, но возвращает исходный connection string. Для строки
  `postgres://synthetic:synthetic@localhost/skillswap_test?host=remote.example.test&port=6543`
  guard видит localhost:5432, а фактическая конфигурация `pg.Client` —
  remote.example.test:6543. Воспроизведено без подключения к удалённому серверу.
  `testing/prepare-database.ts` использует тот же URL для административного
  Client, включая DROP DATABASE при --reset.
- **Действие D6:** согласовать проверку с реальным разбором pg либо запрещать
  переопределения назначения через query до открытия соединения. Регрессии
  должны включать host/port, socket path, encoded и повторяющиеся параметры.
  Проверка должна сработать до reset, fixtures и миграций.
- **Проверки:** format:check, lint, typecheck, 252 теста на отдельном временном
  PostgreSQL 16 с одним существующим TODO, prepare/reset, --migrations-dir
  с текущими миграциями и 63 Playwright сценария прошли. Первый запуск
  dev-сервера остановился на одноразовом уведомлении Next.js, повтор прошёл.
  Upgrade со старой схемы и production build в этом ревью локально не повторены.
  Их выполняет новый GitHub CI. Новых зависимостей нет.
- **Доставка:** эта запись публикуется в main отдельно. Изменение guard принадлежит
  D6. Ветка Андрея открыта для ревью через PR №13.

<a id="d1-h013"></a>

## D1-H013 — приглашения наставника в кабинете

- **Автор:** D1 / Арсен. **Адресаты:** D3 / Амир и D6.
- **Проверено:** 18 ноября 2026. **Статус:** объединён в main коммитом `657253919a3c565133b9a4c93ec8bf5252e6e12b`. [PR №14](https://github.com/Arsench1kk/SkillSwap/pull/14).
- **Ветка:** `codex/arsen-extract-prototype-invitations`.
  **Head:** `6abc00416dc450156f07c0f843a6479376473ee7`.
  **Base:** `main` на `0d9eb2502f1faf65674a2c1fe4f2db1a334fb7cb`.
- **Контракт:** `apps/web/features/mentor/prototype-invitations.tsx`
  экспортирует `PrototypeMentorHome`, `PrototypeInvitations`,
  `PrototypeInvitationStatus`. Локальные стили карточек и списка находятся
  рядом. Оболочка передаёт демо-режим, ответы и обработчики. Ответы сохраняются
  при переходах между главной и списком.
- **Действие:** после объединения D3 развивает модуль и тесты
  `apps/web/e2e/mentor/prototype-invitations.spec.ts`. Навигация остаётся
  в ведении D1. D6 проверяет общие стили и локализацию. Реальные приглашения
  и права доступа подключает D3 по согласованному контракту.
- **Проверки:** format:check, lint, typecheck, миграции и 235 тестов на
  PostgreSQL 16 (один существующий TODO). Двенадцать Playwright сценариев
  кабинета прошли, включая два новых на 360 px. Проверены принятие, отказ,
  отмена ответа, независимость двух карточек, сохранение при навигации и пустой
  аккаунт. Выполнен React best practices review. Impeccable отсутствует.
  Production build проверяет GitHub CI. Новых зависимостей нет.
- **Доставка:** запись публикуется в main; код объединён через PR №14.
  [GitHub CI](https://github.com/Arsench1kk/SkillSwap/actions/runs/44249966468) прошёл.

<a id="d1-h014"></a>

## D1-H014 — собственный профиль в кабинете

- **Автор:** D1 / Арсен. **Адресаты:** D3 / Амир и D6.
- **Проверено:** 18 ноября 2026. **Статус:** объединён в main коммитом `fae8ceaae6ac6fb8443902b4fb395821e41b57cf`. [PR №15](https://github.com/Arsench1kk/SkillSwap/pull/15).
- **Ветка:** `codex/arsen-extract-prototype-profile`.
  **Head:** `091ea0cb489f45e9e3f73c9efc789c9a92f1b4c0`.
  **Base:** `main` на `657253919a3c565133b9a4c93ec8bf5252e6e12b`.
- **Контракт:** `apps/web/features/profile/prototype-profile.tsx` экспортирует
  `PrototypeProfile`. Стили просмотра и формы находятся рядом. Оболочка
  передаёт отображаемые данные, признаки аккаунта/редактирования и callbacks.
  Состояние демо-профиля, snapshot отмены и навигация остаются в оболочке.
- **Действие:** после объединения D3 развивает компонент и
  `apps/web/e2e/mentor/prototype-profile.spec.ts`. D6 проверяет переводы
  и общие стили. Реальное изменение профиля ждёт правил R01–R05.
- **Совместимость:** PR №15 обновлён поверх объединённого PR №14.
  Сохранены импорты обоих модулей, удалён неиспользуемый импорт Check.
  Карточка публичного наставника ещё в оболочке.
- **Проверки:** format:check, lint, typecheck, миграции и 235 тестов на PostgreSQL
  с одним существующим TODO. Общая сборка приглашений и профиля прошла
  14 браузерных сценариев при повторе. Первый прогон дал 12 passed / 2 failed
  из-за остановки dev-сервера и ERR_CONNECTION_REFUSED. Новый тест на 360 px
  проверяет добавление навыка, сохранение, отмену и уход с черновиком.
  React best practices review выполнен, Impeccable отсутствует.
  [GitHub CI](https://github.com/Arsench1kk/SkillSwap/actions/runs/44251052869)
  прошёл при повторе без изменения кода: первая сборка упала в загрузчике
  next/font для Google Fonts, повторная production-сборка успешна.
  Новых зависимостей нет.
- **Доставка:** запись публикуется в main; код объединён через PR №15.

<a id="d1-h016"></a>

## D1-H016 — исправление защиты назначения тестовой БД D6

- **Автор:** D1 / Арсен, по явному разрешению владельца продукта выполнять
  блокирующие задачи коллег. **Адресаты:** D6 и все D1–D5.
- **Проверено:** 19 ноября 2026. **Статус:** исправление опубликовано в
  [PR №17](https://github.com/Arsench1kk/SkillSwap/pull/17) объединён в ветку D6,
  [PR №13](https://github.com/Arsench1kk/SkillSwap/pull/13) объединён в main
  коммитом `9f68817ed95b43d4a95f833ff052d8141ea76df0`. Блокер D1-H012 снят.
- **Код:** `codex/arsen-test-database-guard`, head
  `1573c92fe492bb50bccc2d70fc4467143283c23f`; base — ветка D6
  `codex/andrey-d6-test-ci` на `4fe8c0867e6532544a3a60302b553607705b2253`.
  PR №17 направлен в ветку D6, а не напрямую в main. Перед merge PR №13
  ветка обновлена текущим main без конфликтов; проверен head
  `23f6028e1aed4646532d86bb89c7edf1411f9a7f`.
- **Контракт:** `apps/web/testing/database-target.ts` теперь отклоняет все query
  параметры URL до создания pg.Client. Хост и порт задаются только в authority;
  SSL query options тоже не поддерживаются для тестовой БД. Отсутствующий порт
  явно нормализуется к 5432, поэтому PGPORT не меняет проверенное назначение.
  Имя БД декодируется так же, как pg; ошибки encoding не выводят credentials.
  Публичные функции и порядок выбора env сохранены.
- **Тесты:** `apps/web/testing/database-target.test.ts`: 18 новых регрессий,
  включая encoded/duplicate host и port, socket path, nested connectionString,
  PGPORT, совпадение цели с pg и отказ subprocess reset до создания клиента.
  Отрицательные сценарии не подключаются к удалённым серверам.
- **Действие D6:** после объединения принять исправление во все последующие
  stacked-ветки H003–H006/H008 перед их merge. Не возвращать исходный URL вместо
  нормализованного. Владение инфраструктурой остаётся D6. Все агенты: использовать
  host/port в authority и отдельный сегмент test в имени БД; не передавать query.
- **Проверки:** format:check, lint, typecheck; 270 unit/integration passed и один
  существующий TODO на отдельном PostgreSQL 16. prepare/reset и чистые миграции
  прошли. [CI исправления](https://github.com/Arsench1kk/SkillSwap/actions/runs/44426823024)
  прошёл: 63 E2E и production build.
  [CI итоговой интеграции](https://github.com/Arsench1kk/SkillSwap/actions/runs/44427298823)
  прошёл: 270 unit/integration и один существующий TODO, 66 E2E, production build,
  чистые миграции и upgrade от base. Дополнительных зависимостей, миграций,
  экранов, строк или событий в исправлении нет.
- **Доставка:** код и эта запись доступны в main. D6-H001 принят D1
  с исправлением D1-H016; остальные stacked-передачи D6 этим не приняты.
  G0/G1 целиком не закрываются.

<a id="d1-h017"></a>

## D1-H017 — выделение демо-карточки наставника

- **Автор:** D1 / Арсен. **Адресаты:** D2 / Руслан, D3 / Амир, D6 / Андрей.
- **Проверено:** 19 ноября 2026. **Статус:** [PR №18](https://github.com/Arsench1kk/SkillSwap/pull/18) объединён в main
  коммитом `fc5ea6e7382ef1a04bf694ea0a0dbbbf75db7ceb`.
- **Код:** `codex/arsen-extract-mentor-card`, head
  `4c947690dcba09962bc815cb5664bfc681163336`; base main
  `4d5baab9a905eed83e10640508fcc598f2844510` (включает PR №13/D1-H016).
- **Контракт:** `apps/web/features/profile/prototype-mentor-card.tsx` экспортирует
  `PrototypeMentorCard({ mentor, onBack, onRequest })`. Локальные стили рядом
  в `prototype-mentor-card.module.css`. Оболочка хранит selectedMentor и навигацию.
  Тип Mentor, localizeMentor и MentorSkills переиспользуются из D2 discovery;
  их реализация и контракт не менялись. Shared buttons/avatar/backLink остаются
  в shell CSS. Стили перенесены с прежним каскадом и значениями.
- **Действие:** после merge D3 развивает выделенный компонент и
  `apps/web/e2e/mentor/prototype-mentor-card.spec.ts`. D2 сохраняет экспорт
  переиспользованных helpers либо координирует изменение с D3/D1. D6 проверяет
  общие стили/переводы. D1 отвечает за переходы и выбранного наставника.
- **Граница:** G0 refactor существующего экрана концепта /prototype;
  отдельного approved screen ID публичного профиля в UX нет. Реальные профили,
  API, persistence, privacy/moderation и поля не добавлялись: R01–R05 открыты.
  Пустая выдача аккаунта сохранена. Availability на карточке, общие стили
  backLink и прежние числовые CSS значения не исправляются этим переносом;
  это остаётся работой владельцев, а не новым дизайн-контрактом.
- **Проверки:** format:check, lint, typecheck; миграции и 270 unit/integration
  passed, один существующий TODO на отдельном PostgreSQL 16. Все 67 Playwright
  сценариев прошли при финальном прогоне (37.5 s). Два предыдущих прерваны
  остановкой dev-сервера Next.js на upgrade reminder; эти результаты не зелёные.
  Новый 360 px smoke проверяет выбор не первого наставника, сведения/правило
  контактов, клавиатурный переход к заявке, отмену и возврат к результатам.
  Визуально проверены 360/1440 px без overflow. React review выполнен;
  Impeccable и agent-browser отсутствуют, использован Playwright/manual critique.
  Новых зависимостей, строк, событий или миграций нет.
  [GitHub CI](https://github.com/Arsench1kk/SkillSwap/actions/runs/44474584239)
  прошёл полностью, включая production build, Playwright и upgrade миграций.
- **Доставка:** код и запись доступны в main. G0/G1 целиком не завершены.

<a id="d1-h018"></a>

## D1-H018 — надёжная сессия и действия аккаунта в кабинете

- **Автор:** D1 / Арсен. **Адресаты:** все D2–D6.
- **Проверено:** 19 ноября 2026. **Статус:** [PR №19](https://github.com/Arsench1kk/SkillSwap/pull/19) объединён в main
  коммитом `e3540df84fa47bcdb516e1808f373efe3a6bceea`.
- **Код:** `codex/arsen-workspace-auth-state`, head
  `cda749326f2ca00140f06414fec499d24f591db2`; base main
  `407adc8564f4e7df4ff73b3d7d80d4431f9ad06d`.
- **Поведение:** `apps/web/app/prototype/prototype-app.tsx` разделяет проверку
  сессии и PrototypeWorkspace. Pending не показывает демо; error показывает
  существующее authRequestError и retry через Better Auth refetch. Если библиотека
  сохранила прежнюю сессию при временном сбое, workspace остаётся смонтированным,
  но скрытым, чтобы сохранить локальные черновики. Другая account identity
  получает новый экземпляр workspace. Только успешный signed-out открывает демо.
- **Действия:** activeRole меняется в UI после успешного Better Auth updateUser.
  До подтверждения остаётся прежняя роль. Role-save и signout используют общий
  in-flight guard, отключают конкурирующие кнопки и обрабатывают returned/thrown
  errors существующими сообщениями. Не отключать guard и не возвращать
  оптимистичное переключение до server confirmation: запросы зависят от роли БД.
- **Действие получателей:** D2–D5 учитывать, что feature-компоненты монтируются
  после разрешения начальной сессии. Временная auth error не является пустой
  выдачей или demo. D6 сохранить auth regression в общем CI. Новых API/DTO,
  схемы, событий, строк, CSS или зависимостей нет; серверные guards не менялись.
- **Проверки:** lint/typecheck/format; 10 целевых unit/integration тестов
  account-session на отдельном PostgreSQL 16. Пять выбранных UI сценариев прошли:
  три новых в `apps/web/e2e/account/workspace-auth.spec.ts` и существующие demo
  journey/account request. После уточнения alert-селектора повторён только один
  сценарий, остальные не повторялись. Первый старт dev-сервера был остановлен
  Next.js; результаты того прогона не засчитаны. UI на 360 px, keyboard retry,
  busy/disabled и error recovery проверены. Shared copy/styles переиспользованы,
  React/manual accessibility review выполнен; Impeccable отсутствует.
  [Полный CI](https://github.com/Arsench1kk/SkillSwap/actions/runs/44476912559)
  прошёл с первого прогона: 270 unit/integration и один существующий TODO,
  70 Playwright сценариев, production build, чистые миграции и upgrade от base.
- **Темп работы:** в AGENTS.md публикуется согласованное Арсеном правило
  соразмерных проверок: focused local checks, полный suite один раз в CI,
  повтор только после изменения/конкретного сбоя/неразрешённого риска.
- **Граница:** интеграция AUTH-1–4 с /prototype; G0 ещё открыт, новых экранов
  и продуктовых правил G1 нет. Реальная доставка email этим шагом не проверялась.
- **Доставка:** код, эта передача и правило проверок доступны в main.

<a id="d1-h019"></a>

## D1-H019 — создание встречи при подтверждении учеником

- **Автор:** D1 / Арсен, по разрешению выполнять блокирующие задачи коллег.
  **Адресаты:** D2, D3, D4, D5, D6.
- **Проверено:** 19 ноября 2026. **Статус:** [PR №20](https://github.com/Arsench1kk/SkillSwap/pull/20) объединён в main
  коммитом `9f5a96a5cbc24532df50b93716e1ce29587f8987`.
- **Код:** `codex/arsen-confirm-session`, head
  `e68cc155f1ca0ed31d88a25e6d527f43b113a6b5`; base main
  `cbb4f523bd917c1f2bc5047bfd496bd799762c7b`.
- **Решение:** Арсен 19 ноября выбрал автоматическое создание встречи после
  подтверждения предложенного времени учеником; оператор добавляет Meet позже.
  Решение записано в docs/UX_SPEC.md, «L3 → L4 creation rule», и DECISIONS.md.
  Остальные вопросы R07 не утверждены этим выбором.
- **Контракт D4:** `apps/web/src/services/sessions/schedule-session.ts` —
  `ensureScheduledSession(tx: DatabaseTransaction, matchId: string)` и
  `SESSION_TEMPLATE_VERSION` (`l4-v1`, существующий план L4 без изменения copy).
  Сервис принимает caller transaction, проверяет принятую оператором/обоими
  участниками пару и slot, блокирует match и создаёт/возвращает одну sessions row.
  На повторе не перезаписывает данные оператора или lifecycle-состояние.
  Это внутренняя серверная команда; авторизацию выполняет caller до вызова.
- **Подключение D2:** `apps/web/src/services/learner/request-actions.ts`,
  `confirmLearnerMatch` вызывает сервис после принятия match, до match_accepted,
  в той же транзакции. HTTP/result контракт сохранён; неполное предложение без
  slot возвращает state_changed. Порядок locks: brief → request → match → session.
  Существующий unique index sessions.match_id сохранён; новой миграции нет.
- **Данные:** scheduled, startsAt из предложенного времени, endsAt/meetUrl null.
  Длительность не выдумывается; контактные данные и новые события не добавлены.
  match_accepted сохраняет version brief; будущие L4 события берут version session.
- **Действие:** D2 сохранить вызов в общей транзакции. D4 владеет сервисом и
  продолжает lifecycle/ссылки; D5 использует его после проверки прав вместо
  второго INSERT sessions. D6 учитывает интеграционные регрессии. Никаких adopted
  отметок за получателей нет; их реализация не переписывалась целиком.
- **Проверки:** lint/typecheck, форматирование app sources; 21 целевой PostgreSQL
  integration test passed, включая гонки confirm/decline, повтор, откат при
  отказе recordEvent, missing slot и сохранение Meet при повторном ensure.
  Один существующий L3 smoke на 360 px прошёл после dev-server shutdown retry.
  [Полный CI](https://github.com/Arsench1kk/SkillSwap/actions/runs/44478548007)
  прошёл с первого прогона: 273 unit/integration и один существующий TODO,
  70 Playwright сценариев, production build и проверки миграций.
  Существующее форматирование старых таблиц
  root UX_SPEC сохранено. Новых зависимостей, UI, строк или схемы нет.
- **Ограничения:** закрыта часть A03 о создании sessions, не весь путь встреч.
  Нет backfill старых подтверждений, новых links/feedback, completion/no-show,
  cancellation/rematching или доставки. A04 session-scoped links и остальные
  части R07 остаются открытыми; наличие записи не означает готовую participant URL.
- **Доставка:** код, утверждённая часть R07 и эта передача доступны в main.

<a id="d1-h020"></a>

## D1-H020 — отзывы, Google Meet и персональные ссылки на встречи

- **Автор:** D1 / Арсен. **Адресаты:** D2–D6, особенно D4 и D5.
- **25 ноября 2026:** [PR №8](https://github.com/Arsench1kk/SkillSwap/pull/8)
  Нурлана объединён в main коммитом `6ae80bc0a91af3b1c8f748e57a82950ab8327fe7`.
  Проверенный head `58479978c34d555fc7b3de846ebc879770844898` обновлён от
  `6a3d92bd138d85f37254341a8e05060e3fbbc0e6`. Тесты отзыва и expiry подключены
  к стандартному Vitest, а L4/L5 используют общий Playwright fixture pool.
  [CI PR №8](https://github.com/Arsench1kk/SkillSwap/actions/runs/45631461991)
  прошёл. D4-H001–H005 прочитаны. Отдельный авторский
  [docs PR №9](https://github.com/Arsench1kk/SkillSwap/pull/9) остаётся открытым.
- **Доступ к встрече:** [PR №21](https://github.com/Arsench1kk/SkillSwap/pull/21),
  ветка `codex/arsen-session-links`, head `10a89257b1966f8f915fe9c49a7e31cd1c632f3e`,
  base `6ae80bc0a91af3b1c8f748e57a82950ab8327fe7`. Зависит от PR №8 и №20.
  Объединён в main коммитом `94090e93c6a2d6535c670e7c5604a85d1bb1aa1e`.
  [CI PR №21](https://github.com/Arsench1kk/SkillSwap/actions/runs/45632875327)
  прошёл полностью, включая переход со старых миграций.
- **D1 и D4:** миграция `apps/web/drizzle/0008_session_link_recipient.sql` добавляет
  nullable FK участника к `link_tokens`. `createPrivateLink` принимает
  `recipientParticipantId` для пары purpose=session и subjectType=session.
  В `src/domain/session-page.ts` чтение и действия разрешены для получателя,
  участвующего в указанной встрече. Прежняя participant-ссылка на L4
  открывает встречу только при однозначном результате.
- **D4 и D5:** `apps/web/src/services/sessions/publish-session.ts` проверяет
  подтверждения, время, статус и Google Meet. Обновление Meet и выдача двух
  ссылок проходят в одной транзакции. Срок до 24 часов после назначенного
  начала. В X2 для новых ссылок сохраняется проверка участника по встрече.
- **Действие D5:** из `apps/web` с операторским доступом к БД запустить
  `npx tsx scripts/operator/publish-session.ts <operator ID> --list`.
  Для выдачи установить `NEXT_PUBLIC_APP_URL` и передать активный ID
  оператора, UUID встречи и URL Google Meet в приватном терминале.
  См. обновление [D1-H027](#d1-h027). Отправить каждому его ссылку вручную.
  В БД хранятся хеши. D4 переиспользует проверку участия и порядок блокировок
  match → session. D6 сохраняет миграцию и тесты L4/L5 в релизных проверках.
- **Проверки №21:** lint, typecheck, Prettier, чистая миграция PostgreSQL 16,
  24 целевых теста по ссылкам и выдаче, один браузерный L4/X2 smoke на 360 px
  и список встреч CLI на синтетических данных. Новых зависимостей и типов
  событий нет. Правило R07 записано в UX и DECISIONS. Правила завершения,
  автоматическая выдача отзывов, отмена и повторный подбор остаются открыты.
- **Доставка:** код и эта передача доступны в main.

<a id="d1-h021"></a>

## D1-H021 — завершение встречи оператором и выдача ссылки на отзыв

- **Автор:** D1 / Арсен. **Адресаты:** D2–D6, особенно D4 и D5. Проверено
  25 ноября 2026. [PR №22](https://github.com/Arsench1kk/SkillSwap/pull/22).
  Объединён в main коммитом `53e76a566ba832d7e79df61abe8a141ab6c96a89`.
  [CI PR №22](https://github.com/Arsench1kk/SkillSwap/actions/runs/45634993822)
  прошёл полностью. Код и передача доступны в main.
- **Код:** ветка `codex/arsen-complete-session`, head
  `ccba587e3747020b84f8c77dd32d115569625d3e`, base
  `d4f661e7b98547ae3ca887b973819f0650b11a1d`. Опирается на №8, №20 и №21.
- **D1/D4:** миграция `apps/web/drizzle/0009_session_actual_start.sql` добавляет
  `actual_starts_at`. Запланированное время остаётся в `starts_at`.
  `apps/web/src/services/sessions/complete-session.ts` экспортирует
  `completeSession(database, { sessionId, operatorId, actualStart, actualEnd })`.
  Команда проверяет активного оператора, принятую пару и время. Завершает
  сессию и заявку через существующий переход, записывает `session_completed`
  с фактическим окончанием, длительностью и версией шаблона. При открытом окне
  выдаёт ссылку на единственную запись отзыва ученика в той же транзакции.
  Повтор с тем же временем может выдать ссылку на тот же незавершённый отзыв.
- **D5:** из `apps/web` запустить
  `npx tsx scripts/operator/complete-session.ts <session UUID> <operator ID> <actual start> <actual end>`
  с доступом к нужной БД, настроенными `DATABASE_URL`, `NEXT_PUBLIC_APP_URL` и
  `SKILLSWAP_DATA_ORIGIN`. Время в формате `YYYY-MM-DDTHH:mm` по Алматы.
  Указывать свой активный ID оператора. Ссылку из приватного терминала оператор
  передаёт ученику вручную. Ответы принимаются два часа, просмотр доступен
  сутки от фактического конца. При поздней записи встреча завершается без
  нового приглашения к отзыву.
- **D2/D6:** заявка после подтверждённого оператором завершения переходит
  в существующий `completed`. Учесть миграцию и CLI в релизном прогоне.
  Проверки: миграция на временной PostgreSQL 16, 18 целевых тестов, lint,
  typecheck, один сценарий L5 на 360 px и запуск самой команды в терминале
  на синтетической БД с проверкой записи и обоих сроков.
- **Граница:** решение R07 записано в UX и DECISIONS. No-show, отмена и
  повторный подбор остаются отдельными решениями. Новых зависимостей,
  экранов или типов событий нет. Результат относится к проверенному
  тестовому окружению.

<a id="d1-h022"></a>

## D1-H022 — очередь и первое приглашение проверенного наставника

- **Автор:** D1 / Арсен, работа в D3 и D5. **Адресаты:** D2, D3, D4, D5, D6.
  Код объединён в main коммитом `a59ca45ad15352aa7434db37046e4f66a79568df` через
  [PR №23](https://github.com/Arsench1kk/SkillSwap/pull/23).
  Ветка `codex/arsen-first-mentor-invite`, head
  `d19c3df1f117d59ba2a985ef7c315b587e11589e`, base
  `5ed885100e1ec1dcc5c0d3f4ec84051f8bb5c3bf`. Использует сценарии
  подтверждения и создания встречи из PR №20 и ранее объединённый M2.
- **D5:** из `apps/web` в приватном терминале с доступом к нужной БД
  запустить `npx tsx scripts/operator/match-request.ts` с аргументами
  `queue <operator ID>`, `skills <operator ID> <request UUID>`, затем
  `invite <operator ID> <request UUID> <skill UUID> <reason>`. Лимит каждого
  списка 50 записей. Нужны `DATABASE_URL`, а для выдачи ссылки также
  `NEXT_PUBLIC_APP_URL` и `SKILLSWAP_DATA_ORIGIN`. Указывать свой активный
  ID оператора. Передать ссылку вручную одному выбранному наставнику.
  Она действует до 48 часов, с ограничением по дедлайну заявки. Токен
  показывается при выдаче и хранится в БД в виде хеша.
- **D3/D5:** `src/services/operator/matching-queue.ts` выдаёт свежие заявки
  без пары и список подходящих проверенных навыков активных наставников.
  `src/services/mentor/issue-first-brief.ts` выдаёт первое приглашение
  `issueFirstBrief` с проверкой статусов, категории, срока и окна. Смена
  статуса, создание пары, приглашения и запись `brief_sent` атомарны.
  Обработчик M2 сверяет текущий дедлайн и окно. Дальнейшая операторская
  верификация навыков и повторный подбор ведутся отдельно.
- **D2/D4:** до предложения времени заявка в `matching`, существующее
  ожидание и редактирование остаются доступными. Успешный M2 POST переводит
  её в `matched`. L3 подтверждает слот и создаёт встречу обычной командой.
- **D6:** новых миграций, каталожных строк и зависимостей нет. В релизном
  сценарии CI учитывать `first-invitation.integration.test.ts`, где проверены
  сроки, запрет непроверенного навыка, повторная выдача и связка M2 → L3 →
  встреча. Локально пройдены Prettier, lint, typecheck, 23 целевых проверки
  на временной PostgreSQL 16 и три команды CLI в терминале на синтетических
  данных. [CI PR №23](https://github.com/Arsench1kk/SkillSwap/actions/runs/45637617276)
  прошёл полностью.

<a id="d1-h023"></a>

## D1-H023 — ручное решение по навыку наставника

- **Автор:** D1 / Арсен, работа в D3 и D5. **Адресаты:** D2, D3, D4, D5, D6.
  [PR №24](https://github.com/Arsench1kk/SkillSwap/pull/24) объединён в main
  коммитом `96cb70cdc0d1297cf36d4357a580bc08e2b42db1`. Ветка `codex/arsen-skill-verification`, head
  `15fc84a65939d69029e93e2edbebeadf4e0d1764`, base
  `072da0519e82b4c57f1148069352c5b33407721d`. Опирается на PR №23.
- **D5:** из `apps/web` в приватном терминале с активным ID оператора и
  `DATABASE_URL` запустить `npx tsx scripts/operator/verify-skill.ts` с
  аргументами `queue <operator ID>`, `proof <operator ID> <skill UUID>` и
  `decide <operator ID> <skill UUID> <verified|rejected>`. Для решения также
  указать `SKILLSWAP_DATA_ORIGIN`. Очередь выдаёт 50 старейших ожидающих
  навыков без ссылок. По одному UUID команда показывает тип и ссылку на работу.
  Оператор проверяет заявленный навык и принадлежность работы наставнику.
- **D3:** `src/domain/skill-verification.ts` принимает решения по
  `pending` записи активного наставника. Статус, оператор, время и событие
  пишутся в одной транзакции. Повторное решение возвращает `null`.
  `src/services/operator/verification-queue.ts` требует активного оператора
  и отделяет чтение ссылки от очереди. Существующая форма `/mentor/join`
  создаёт ожидающие записи. Подключение из кабинета и политика хранения
  доказательств остаются в работе по R01/R04/R05.
- **D2/D5:** после подтверждения `match-request.ts skills` возвращает навык
  для заявки той же категории. Не переносить ссылку на работу в публичный
  профиль, поиск, приглашение или сообщение участнику.
- **D6:** миграция `0010_skill_verification_decided.sql` добавляет значение
  в журнал событий. `skill_verification_decided` записывает ID наставника и
  оператора, дату и результат `verified` либо `rejected`. В журнале нет
  ссылки, имени или контактов. Новых зависимостей и UI нет. Пройдены 25
  целевых тестов, upgrade временной PostgreSQL 16, запуск трёх команд CLI на
  синтетических данных и [CI PR №24](https://github.com/Arsench1kk/SkillSwap/actions/runs/45641410581).
- **D4/D6:** два браузерных сценария L5 получают собственные тестовые
  данные после обработки просрочки. Не запускать общий job expiry в
  параллельных Playwright-тестах на общей БД. SQL-тест и тесты
  конкурентности job сохранены; серверная логика отзывов не менялась.

<a id="d1-h024"></a>

## D1-H024 — студенческий статус и срок хранения доказательств навыка

- **Автор:** D1 / Арсен, работа в D3 и D5. **Адресаты:** D2, D3, D5, D6.
  [PR №25](https://github.com/Arsench1kk/SkillSwap/pull/25) объединён в main
  коммитом `cc7cc812efb77c9b44048267cc9753d1d1b69fc9`. Ветка `codex/arsen-student-verification`, head
  `671ec014ee37ac5f68233f343259a11d85041c59`, base
  `33e4b5fcd12982b6fd018ee68d6e6762b8434c59`. Опирается на D1-H022 и D1-H023.
- **D5:** после просмотра актуального студенческого или справки без копии
  запустить в приватном терминале из `apps/web`
  `npx tsx scripts/operator/verify-skill.ts student <operator ID> <mentor ID> <verified|rejected>`.
  Команда `students <operator ID>` показывает до 50 ожидающих ID.
  Нужен `DATABASE_URL`, для решения и `match-request.ts skills` указывать
  `SKILLSWAP_DATA_ORIGIN`. Для `real_pilot` список и выдача приглашения
  требуют и студенческий статус, и подтверждённый навык. Старые профили
  требуют ручного решения. Без студенческого статуса они остаются доступны
  в репетициях по прежним правилам.
- **D1/D3:** миграция `0011_mentor_student_status_and_proof_retention.sql`
  добавляет в `mentor_profiles` результат, дату и ID оператора, разрешает
  `NULL` для удалённой ссылки на работу и добавляет событие
  `mentor_student_status_decided`. Команда принимает только ID и результат. `withdrawParticipantConsent` очищает ссылки
  наставника в той же транзакции, где закрывает доступ. Через 30 дней
  ожидающая проверка перестаёт показывать ссылку и принимать решение.
  Свежие доказательства из кабинета и пользовательская точка отзыва
  согласия остаются отдельными задачами R04/R05.
- **D6:** после миграции подключить
  `npx tsx scripts/operator/purge-skill-proofs.ts`
  к планировщику площадки с явным `DATABASE_URL`. Команда очищает только
  истёкшие или отозванные ссылки, выводит число затронутых строк и допускает
  повтор. Миграция и CI сами не включают планировщик рабочего окружения.
  Пройдены 15 целевых тестов на временной PostgreSQL 16, upgrade с 0010
  и запуск команд на синтетических данных. [CI PR №25](https://github.com/Arsench1kk/SkillSwap/actions/runs/45643697143).

<a id="d1-h025"></a>

## D1-H025 — расписание очистки ссылок на работы наставников

- **Автор:** D1 / Арсен, работа в D6. **Адресаты:** D3, D5, D6.
  [PR №26](https://github.com/Arsench1kk/SkillSwap/pull/26), main
  `95e063fd1177239e69c28c4391de1406779b911f`, head `e38b4b4e2768eb42ae53b513af543e32e1b62952`, base
  `ddc647311a751a15dc1254efe6056f4f0ca8daba`. Использует существующий CLI
  из D1-H024 и миграцию 0011.
- **D6:** `.github/workflows/skill-proof-retention.yml` запускает
  `scripts/operator/purge-skill-proofs.ts` каждый час на 17-й минуте, если
  включён пилотный режим. В GitHub создано окружение `pilot-maintenance`
  с политикой доступа только из `main`. Почасовой режим включён через
  `SKILLSWAP_PROOF_RETENTION_ENABLED=true`. Секрет
  `SKILLSWAP_PROOF_RETENTION_DATABASE_URL` указывает на отдельную пустую
  базу проекта `skillswap-pilot` в Neon. Миграции 0000–0011 применены.
  Роль очистки читает нужные поля и обновляет только
  `skill_evidence.proof_reference`. Действующий сайт Vercel использует
  прежнюю базу репетиции.
- **D3/D5:** правило доступа к работе и команда удаления из D1-H024 прежние.
  В журнал GitHub пишется только число удалённых ссылок. Политика согласия,
  запуск обработки отзывов и планировщик самой площадки этим PR не меняются.
- **Проверка:** GitHub [CI](https://github.com/Arsench1kk/SkillSwap/actions/runs/45648711466) прошёл. Ручной
  [режим rehearsal](https://github.com/Arsench1kk/SkillSwap/actions/runs/45649332189) провёл проверку на изолированной PostgreSQL
  и запустил ту же команду очистки. Первый
  [запуск pilot](https://github.com/Arsench1kk/SkillSwap/actions/runs/45680258942)
  прошёл на новой базе. Инструкция включения и остановки находится в
  `apps/web/README.md`.

<a id="d1-h026"></a>

## D1-H026 — доступ к заявкам из кабинета при отзыве согласия

- **Исполнитель:** Арсен (D1). **Владелец модуля заявок:** Руслан (D2).
  **Адресаты:** D2, D3, D5, D6. [PR №27](https://github.com/Arsench1kk/SkillSwap/pull/27)
  объединён в main коммитом `09751dc405c2d51e394d05305fe8b6bfad245d7b`.
  Ветка `codex/arsen-account-request-access`, head
  `26fec8bc2c6ea93890281185d30c35760893fb0c`, base
  `db79e3953a9daadeeb6b7ef25feed26eb2427d7c`. Использует D1-H001 и D1-H018.
- **D2/D3:** `GET /api/account/requests` получает идентификатор из
  `requireAccountSession`, затем использует `findAccountParticipant`
  и читает заявки в одной транзакции чтения. Для активного ученика
  сохраняется прежняя форма списка, включая пустой список у нового
  аккаунта. Заголовок `Cache-Control: private, no-store` защищает список
  от повторного использования HTTP-кешем.
- **D2/D5:** `submitLearnerRequest` для аккаунта использует
  `ensureAccountParticipant` в транзакции отправки. Чтение и отправка
  в кабинете после отзыва возвращают `403 participant_withdrawn`.
  Проверка отказа покрывает отсутствие новой заявки, контакта и событий.
  R05/R08 определяют дальнейшие правила для сохранённых данных и ссылок.
- **D6:** 23 целевых теста, lint, typecheck и форматирование пройдены.
  [CI PR №27](https://github.com/Arsench1kk/SkillSwap/actions/runs/45683878141). Добавлена целевая проверка обычных route handlers
  на временной PostgreSQL. Новых миграций, зависимостей и строк нет.

<a id="d1-h027"></a>

## D1-H027 — выдача, отзыв и проверки операторского доступа

- **Исполнитель:** Арсен (D1). **Владельцы затронутых модулей:** Тогжан
  (D5) и Нурлан (D4). **Адресаты:** D2, D3, D4, D5, D6.
  [PR №28](https://github.com/Arsench1kk/SkillSwap/pull/28) объединён в main
  коммитом `b6d37904578eda1f8771835c29446467c6b45306`. Ветка `codex/arsen-operator-access-lifecycle`,
  head `93a201771dc6a05c8707ee9b710ba2187e970f30`, base
  `3345d96f1174a0def9493ec56645ec1c0c922bac`.
- **D1/D5:** из `apps/web` в приватном терминале использовать
  `npx tsx scripts/operator/manage-access.ts` с `new-id`,
  `grant <operator ID> [admin ID]` или `revoke <operator ID> [admin ID]`.
  Нужны `SKILLSWAP_OPERATOR_ADMIN_DATABASE_URL` с ролью владельца целевой
  БД и `SKILLSWAP_DATA_ORIGIN`. При повторе указывать исходный ID.
  Отозванный ID больше не выдаётся. Выдача и отзыв атомарны с событием
  `operator_access_changed`. Отдельный ID администратора указывать при
  наличии. Обычные роли аккаунта доступа оператора не дают.
- **D4/D5:** обновить подсказки и вызовы `publish-session.ts` на
  `<operator ID> --list` и `<operator ID> <session UUID> <Google Meet URL>`.
  Экспорт запускать как `npm run db:export-events -- <operator ID>` с
  явным `DATABASE_URL`. Команды подбора и проверки навыка уже используют
  общий guard. Завершение встречи теперь использует тот же guard.
- **D6:** Арсен применил `0012_operator_access_audit.sql` в отдельной БД
  `skillswap-pilot` 26 ноября 2026. В базе проверены все 13 записей журнала
  миграций и наличие `operator_access_changed` в типе `event_name`.
  Для других окружений использовать `apps/web/README.md`. Код проверен
  через upgrade с 0011, 35 целевых тестов и запуск CLI на временной PostgreSQL.
  [CI PR №28](https://github.com/Arsench1kk/SkillSwap/actions/runs/45685545650).

<a id="d1-h028"></a>

## D1-H028 — контакт ученика привязан к заявке

- **Исполнитель:** Арсен (D1). **Владелец модуля заявок:** Руслан (D2).
  **Адресаты:** D2, D3, D5, D6. [PR №29](https://github.com/Arsench1kk/SkillSwap/pull/29)
  объединён в main коммитом `49f46ee11534953df8488cf58ec45123badf84dc`.
  Ветка `codex/arsen-request-contact-snapshots`, head
  `4da03d8bfe2dae5ebdfe8c47a4b7fb3e4633c3c1`, base
  `8e7bb2c89dfb83d82ac51487e1d0133646ec2aca`.
- **D1/D2:** миграция `0013_learner_request_contact_snapshot.sql` добавляет
  `participant_contacts.learner_request_id`. У одного запроса может быть
  один контакт, а составной внешний ключ требует того же участника у
  контакта и заявки. `submitLearnerRequest` привязывает контакт в
  транзакции создания заявки. Новый запрос оставляет прежний контакт
  предыдущей заявки доступным по её ссылке.
- **D2/D3/D5:** `getLearnerStatusPage` показывает контакт только в
  подтверждённом L3. Для старых записей без привязки достаточно ровно
  одного уникального варианта среди прежних контактов того же ученика.
  Неоднозначный контакт скрывается до ручного уточнения. Правила контактов
  при отзыве согласия остаются в R05/R08. Новых экранов, строк или
  событий нет. Приватный контакт не копировать в событие или DTO поиска.
- **D6:** миграция проверена на чистой и предыдущей БД, 20 целевых тестов,
  lint, typecheck и форматирование прошли. [CI PR №29](https://github.com/Arsench1kk/SkillSwap/actions/runs/45841569197).
  Арсен применил 0013 в отдельной БД `skillswap-pilot` и проверил все 14
  записей журнала и оба ограничения на привязку контакта.

<a id="d1-h029"></a>

## D1-H029 — отзыв согласия через оператора

- **Исполнитель:** Арсен (D1). **Владельцы затронутых модулей:** Руслан
  (D2), Нурлан (D4), Тогжан (D5). **Адресаты:** D2–D6.
  [PR №30](https://github.com/Arsench1kk/SkillSwap/pull/30) объединён в main
  коммитом `1ce8e6b557d4f9a877795379d62b5100bd958623`. Ветка `codex/arsen-participant-consent-withdrawal`,
  head `d21ea31696f8096db8dbf2ba499e2e3a105d4bcc`, base
  `0bc45ee2680f530c06ebfc4cec831f11c824de38`.
- **D5:** по обращению участника запустить в приватном терминале из `apps/web`
  `npx tsx scripts/operator/withdraw-consent.ts <operator ID> <participant ID>`
  с `DATABASE_URL` и `SKILLSWAP_DATA_ORIGIN`. Указывать свой активный ID.
  Вывод содержит `pendingRequestIds` и `pendingSessionIds` для ручной
  обработки. Команда обрабатывает указанную роль участника. Для другой роли
  того же аккаунта используется её ID.
- **D1/D2/D3/D4:** в одной транзакции сохраняются первый момент отзыва,
  блокировка роли, очистка контактов и ссылок на работы и отзыв
  принадлежащих участнику приватных ссылок. Повтор по тому же ID безопасен.
  `consent_withdrawn` записывается один раз с ID участника и оператора.
  Подтверждение времени теперь требует обеих активных сторон. Уже созданные
  встречи и незавершённые заявки остаются для ручного разбора оператором.
- **D6:** `0014_participant_consent_withdrawal.sql` добавляет событие в
  журнал. Пройдены 31 целевая проверка, запуск CLI на временной PostgreSQL,
  lint, typecheck, Prettier и [CI PR №30](https://github.com/Arsench1kk/SkillSwap/actions/runs/46026971892).
  Арсен применил 0014 в отдельной БД `skillswap-pilot` и проверил все 15
  записей миграций и наличие `consent_withdrawn`.

<a id="d1-h030"></a>

## D1-H030 — отмена встречи и отметка неявки

- **Исполнитель:** Арсен (D1). **Владельцы:** Руслан (D2), Амир (D3),
  Нурлан (D4), Тогжан (D5), Андрей (D6). **Адресаты:** D2–D6.
  [PR №31](https://github.com/Arsench1kk/SkillSwap/pull/31) объединён в main
  коммитом `561c3924e2dc872b054efc88bc79757e215ac079`.
  Ветка `codex/arsen-session-outcomes`, head
  `d9ee7bf32f1a1bc69bd44448e1f0ed0ad3a25b5c`, base
  `0bc035c71a5e18a04d05f8be410d7d86773f4c37`. Зависимости: №20–22, №28, №30.
- **D2–D4:** до начала L4 отменяет встречу и заявку в одной транзакции,
  убирает Meet и пишет `session_cancelled`. L3 показывает отмену. L2 больше
  не отменяет отдельно заявку с уже подтверждённой встречей. Точная ссылка
  L4 показывает итог отмены и сохраняет X2. Исторические отмены остаются
  доступны в существующих состояниях.
  Порядок блокировок для записи исхода: заявка → пара → встреча.
- **D5:** из `apps/web` в приватном терминале, с `DATABASE_URL` и
  `SKILLSWAP_DATA_ORIGIN`, запустить
  `npx tsx scripts/operator/session-outcomes.ts <operator ID> --list`.
  Команда показывает до 50 отменённых или пропущенных встреч с ID заявки
  для ручного разбора. Если нужна помощь, оператор может предложить
  ученику новую заявку. Неявка фиксируется после окончания 45-минутного слота
  командой `npx tsx scripts/operator/session-outcomes.ts <operator ID> <session UUID> <learner|mentor|both>`.
- **D4/D6:** `recordSessionNoShow` проверяет права и записывает один
  `no_show` с версией шаблона, ID оператора и кодом роли отсутствующего.
  Встреча и заявка закрываются без выдачи ссылки на отзыв. Точная ссылка
  ещё позволяет сообщить о проблеме, пока действительна. Схема и зависимости
  прежние.
- **Проверка:** lint, typecheck, Prettier, 40 целевых проверок, 4 сценария
  на 360 px, оба режима CLI на синтетических данных. [Полный CI PR №31](https://github.com/Arsench1kk/SkillSwap/actions/runs/46054616108) прошёл.

<a id="d1-h031"></a>

## D1-H031 — повторный ручной подбор наставника

- **Исполнитель:** Арсен (D1). **Владельцы:** Руслан (D2), Амир (D3),
  Тогжан (D5), Андрей (D6). **Адресаты:** D2–D6.
  [PR №32](https://github.com/Arsench1kk/SkillSwap/pull/32) объединён в main
  коммитом `fb018944772ed59f57f610ccf2298117dbb2a37e`.
  Ветка `codex/arsen-manual-rematching`, head
  `38158bfb44f480de744579d7d5f1fb836ead8ae4`, base
  `34348621236d21ef3ec20cb59e069353c2c94d16`. Зависимости: №23–25, №30 и №31.
- **D5:** `match-request.ts queue <operator ID>` теперь обрабатывает до
  50 просроченных приглашений без ответа и отдаёт доступные заявки. Для
  очереди требуется `SKILLSWAP_DATA_ORIGIN`. Затем использовать
  `skills` и `invite` по той же заявке. Кандидат должен быть проверен
  и ещё не приглашён по этой заявке. Ссылку отправлять вручную.
- **D3/D5:** `issueMentorBrief` из `src/services/mentor/issue-mentor-brief.ts`
  заменяет `issueFirstBrief`: выдаёт первое или повторное приглашение
  после отказа, отзыва слота или учтённого молчания. История попыток
  сохраняется, предыдущие ссылки отзываются. Очередь пишет один
  `mentor_no_reply` с версией шаблона и `missing_reason=no_reply`.
  Предложенный слот сохраняется для решения ученика.
- **D2/D4:** сохранять `proposal: { matchId, startsAt }` из L3 в обоих
  POST-действиях confirm/decline. Для заявки с несколькими попытками
  сервер требует точное предложение. Для первой попытки прежний HTTP
  payload продолжает работать. Сервис создания встречи получает
  подтверждённую пару через существующий вызов.
- **D6:** миграций, новых событий и зависимостей нет. Проверены формат,
  lint, typecheck и 37 целевых сценариев, включая повторную выдачу,
  отзыв ссылок и устаревший L3. Команда очереди запущена на тестовой БД.
  [Полный CI PR №32](https://github.com/Arsench1kk/SkillSwap/actions/runs/46056371164) прошёл.

<a id="d1-h032"></a>

## D1-H032 — интеграция изменений Руслана из a12/fixes

- **Автор исходных шести коммитов:** Руслан (D2). **Интеграция:** Арсен (D1).
  **Адресаты:** D2–D6. [PR №33](https://github.com/Arsench1kk/SkillSwap/pull/33)
  объединён в main коммитом `604bfb8957048f509f6575ae698dac86c428ea9e`.
  Ветка `codex/arsen-integrate-ruslan-fixes`, head
  `816f9c135695fdb493a5d95e73d184881f469a22`, base `d0cf735589f22ff71a0217966098eb023627dbc3`.
  Исходная ветка `a12/fixes` на `87125f968297e6c11c4b3627a1b1473dcbaf6784`
  сохранена в истории. Зависимости: PR №30–32.
- **D2/D4:** локализованный `app/request/[token]/status-view.tsx` получает
  статус с сервера и передаёт `proposal` в действия L3. Сохранить
  `{ matchId, startsAt }` в confirm и decline при следующих правках
  локализации. При отмене встречи остаётся состояние `session_cancelled`.
- **D3/D4:** `resolveMentorBriefGate` сохраняет состояние подтверждённого
  брифа после срока ответа, пока приватная ссылка действует. Подтверждение
  относится к брифу или принятой паре данного наставника. При неявке
  используется состояние истёкшей ссылки. `mentor_viewed` записывается
  вместе с переходом и аудитом через `transitionMentorBrief`.
- **D5/D6:** `match-request.ts queue` выводит время создания `created` и
  дедлайн в часовом поясе Алматы. Использовать `docs/launch/GATE_RUNBOOK.md`
  для гейта M1. Схема и зависимости прежние.
- **Проверки:** формат, lint, typecheck и 21 целевая проверка. [Полный CI PR №33](https://github.com/Arsench1kk/SkillSwap/actions/runs/46178914318) прошёл,
  включая 360 px, подтверждение указанного предложения и русский статус после перезагрузки.

<a id="d1-h033"></a>

## D1-H033 — утверждённые поля и видимость профиля наставника

- **Исполнитель:** Арсен (D1). **Адресаты:** D2, D3, D5, D6.
  [PR №35](https://github.com/Arsench1kk/SkillSwap/pull/35)
  объединён в main коммитом `102dfd85a098e51a1745d1fd5454c12174233ffb`.
  Ветка `codex/arsen-profile-visibility-r01`, head
  `61259c6d083403a82e144e1772489f0ebc4e444d`, base `1ae5b94501865006ec15ceba7b541ccb113cfa0f`.
- **D3/D2:** реализовывать авторизацию из [R01](../DECISIONS.md#r01) и
  матрицы в [UX_SPEC](../../UX_SPEC.md#mentor-profile-fields-and-visibility-r01-approved-2026-11-30).
  Гость открывает опубликованный профиль по прямой ссылке. Поиск требует
  входа. В профиль входят имя или инициалы, город, проверенные навыки и
  необязательное краткое описание опыта. Поисковым системам запрашивается исключение
  страниц профилей из индекса.
- **D3/D5:** скрытие отключает прямой просмотр другими пользователями и
  появление в выдаче. Доступ у владельца и уполномоченного оператора. Контакты,
  документы и проверочные работы остаются закрытыми.
- **D2/D3/D5/D6:** R02 определит поиск, R03 — условия публикации и модерацию.
  PR доставляет правила для реализации. [CI спецификации](https://github.com/Arsench1kk/SkillSwap/actions/runs/46306946096) прошёл.

<a id="d1-h034"></a>

## D1-H034 — интеграция обновления Next.js Андрея

- **Автор исходного коммита:** Андрей (D6), `95d961f95dedf0b8f4f33bbd20816380f920a9aa`.
  **Интеграция:** Арсен (D1). **Адресаты:** D2–D6.
  [PR №34](https://github.com/Arsench1kk/SkillSwap/pull/34)
  объединён в main коммитом `1c90b134c033e681cbda96aad00d76747fb53956`.
  Ветка `codex/arsen-integrate-next-security`, head
  `b31f10b2b99e1ebd33a9cd87d9b561aee8bca8ac`, base `1ae5b94501865006ec15ceba7b541ccb113cfa0f`.
- **D6:** `apps/web/package.json` и `package-lock.json` фиксируют `next` и
  `eslint-config-next` версии 16.4.6. Для воспроизводимой установки использовать
  `npm ci`. [Официальный релиз Next.js 16.4.6](https://github.com/vercel/next.js/releases/tag/v16.4.6).
- **Проверки:** чистый `npm ci`, версия обоих установленных пакетов, lint,
  typecheck и [CI обновления](https://github.com/Arsench1kk/SkillSwap/actions/runs/46306936751). Схема БД прежняя.

<a id="d1-h035"></a>

## D1-H035 — поиск наставников и модерация профилей

- **Решения приняты по поручению Арсена (D1).** Адресаты: D2, D3, D4,
  D5, D6. [PR №36](https://github.com/Arsench1kk/SkillSwap/pull/36)
  объединён в main коммитом `75f634f98b998781eae63c2087d5dadfacf33065`.
  Ветка `codex/arsen-profile-search-and-moderation-policy`,
  head `2f52c5bf7c2934234f57b19fd6744544dd395bc8`,
  base `7e3154fca27b28228b7e6d3a3c892cf58cf3272b`. Зависит от PR №35.
- **D3 → D2:** использовать одно серверное правило видимости для карточки
  и поиска. Публикация по выбору наставника после проверки студенческого
  статуса и навыка. Операторское ограничение скрывает профиль. Снятие
  ограничения оставляет его скрытым до нового выбора наставника.
- **D2:** поиск после входа по имени, инициалам и проверенным навыкам,
  фильтр по городу, алфавитный порядок. Из профиля начинается обычная
  заявка с необязательным предпочтением. Недоступность профиля не мешает
  подаче заявки. Предпочтение отделено от операторского решения.
- **D5/D4:** жалобы на видимый профиль подают вошедшие пользователи.
  Уполномоченный оператор разбирает их через закрытые инструменты и вручную
  проверяет уже назначенные встречи. Доступ к встречам регулируют R05/R07.
- **D1/D6:** источники правил — [R02](../DECISIONS.md#r02),
  [R03](../DECISIONS.md#r03) и [UX_SPEC](../../UX_SPEC.md#mentor-discovery-and-request-preference-r02-2026-11-30).
  Для записи жалоб и модерации согласовать события по R10 и правила R05.
  PR содержит спецификацию. Проверены diff, ссылки и [CI](https://github.com/Arsench1kk/SkillSwap/actions/runs/46308174789).

<a id="d1-h036"></a>

## D1-H036 — серверное чтение профилей и поиск наставников

- **Исполнитель:** Арсен (D1). **Адресаты:** D2, D3, D5, D6. Владельцы
  модулей: Руслан (D2), Амир (D3), Тогжан (D5).
  [PR №40](https://github.com/Arsench1kk/SkillSwap/pull/40)
  объединён в main коммитом `ef905ba7367d44a52d57f1b45c8a5eac88aaa468`.
  Ветка `codex/arsen-public-mentor-profile-reads`, head
  `d2d30b4c8a82f046deef8ca25a33175c2d638faf`, base `b20e985a6f6dcdc1cc2d22e8156a33e614b7a180`. Зависимости: PR №35 и №36.
- **D1/D3:** миграция `0015_mentor_publication_and_discovery.sql` добавляет
  `public_id`, `city` и `publication` в `mentor_profiles`. У существующих
  профилей уникальные UUID и состояние `hidden`. Использовать UUID в публичных
  ссылках. Потеря проверки студенческого статуса сбрасывает `published` в
  `hidden` в той же транзакции. При последующих изменениях навыков сохранять
  это правило для потери последнего подтверждённого навыка.
- **D3:** `GET /api/mentor/profiles/:publicId` возвращает `{ profile }` гостю
  для доступного профиля или 404. Сохранять проверку из
  `src/services/profile/published-mentor-profiles.ts` при подключении страницы.
  Для страницы использовать `noindex` и исключить кеширование.
- **D2:** `GET /api/account/mentors` требует подписанной сессии и поддерживает
  `q`, `city` и `page`. Результат `{ profiles, hasMore }`, по 20 записей.
  Поиск использует то же правило видимости. При обработке будущего предпочтения
  в заявке повторно проверить доступность по публичному UUID через общий сервис.
- **D5/D6:** действия публикации, ограничения и жалоб зависят от согласованных
  событий R10. Серверные ответы содержат поля из R01 и публичный UUID.
  Миграция проверена на старых синтетических записях, 6 целевых тестов,
  lint/typecheck/format и [CI](https://github.com/Arsench1kk/SkillSwap/actions/runs/46481194416). Арсен применил 0015 в
  отдельной БД `skillswap-pilot` и проверил 16 записей миграций, новую схему
  и скрытый статус существующих профилей.

<a id="d1-h037"></a>

## D1-H037 — сохранение и публикация профиля наставника

- **Арсен (D1)** выполнил блок и передаёт его D2, D3, D5 и D6.
  Владельцы сценариев — Руслан (D2), Амир (D3), Тогжан (D5) и Андрей (D6).
  [PR №41](https://github.com/Arsench1kk/SkillSwap/pull/41)
  объединён в main коммитом `86636821b12719d87e4992cd35c1e92997f462c3`.
  Ветка `codex/arsen-mentor-profile-workspace`, head
  `58b56bc525597167520a24a912b017fc5ee1c7bf`, base
  `0ef1b76841308588b451373187ecab4b5ca92ce0`. Блок опирается на D1-H036, R01–R03 и R10.
- **D3** продолжает сценарий из MP-1, откуда наставник открывает M1. Для подписанной сессии с активной
  ролью наставника M1 привязывает анкету и первое доказательство к аккаунту.
  Повторная отправка возвращает существующий профиль. MP-1 читает и меняет
  профиль через `/api/account/mentor-profile`; изменения касаются только
  имени или инициалов, города, описания и видимости.
- **D2** использует из выдачи поиска `/mentor/profile/:publicId` (MP-2).
  Страница использует те же условия видимости, что и API поиска. Сохраняйте
  повторную серверную проверку доступности при выборе наставника в заявке.
- **D5** учитывает, что скрытый профиль можно опубликовать после проверки статуса студента
  и хотя бы одного допустимого навыка. Владелец не снимает `restricted`.
  При добавлении модерации сохраняйте эти ограничения и записывайте её
  отдельными согласованными событиями.
- **D6** получает новые ключи `mentorProfile*` в EN/RU/KK. Миграция
  `0016_mentor_profile_owner_events.sql` добавляет в справочник
  `mentor_profile_updated` и `mentor_profile_visibility_changed`.
  Обновляйте схему до запуска версии, пишущей эти события.
  Арсен применил 0016 к отдельной базе `skillswap-pilot` и проверил
  обе записи справочника и 17 записей в журнале миграций.
- Прошли целевые тесты PostgreSQL, мобильный сценарий обоих экранов
  на 360 px, форматирование, lint, typecheck и
  [CI №155](https://github.com/Arsench1kk/SkillSwap/actions/runs/46484357200).

<a id="d1-h038"></a>

## D1-H038 — поиск наставников и предпочтение в заявке

Арсен реализовал блок для D2, D3, D5 и D6. [PR №44](https://github.com/Arsench1kk/SkillSwap/pull/44)
из `codex/arsen-learner-mentor-discovery`, head
`94540b06d42f1e3e4fca536f14b4d1bb7176abff`, слит коммитом
`77243d099eb5033c4c98ec602f3dbc276dd1cf5e`. База — D1-H037, R02 и PR №40–41.
Используйте путь MD-1 → MP-2 → L1. Привязка `preferredMentorPublicId`
действует как предпочтение. Очередь показывает `learnerPreferred` только
у доступного кандидата. CI и проверки на 360 px прошли.
На отдельной базе пилота применена миграция 0017.

<a id="d1-h039"></a>

## D1-H039 — интеграция изменений Нурлана

Нурлан написал исходные PR №37, №38, №39 и №42. Арсен собрал их в
[PR №43](https://github.com/Arsench1kk/SkillSwap/pull/43), ветка
`codex/arsen-integrate-nurlan-lifecycle`, head
`b73a6b8178d7179f96a84af1706f695c60c4d704`, merge
`63b925a9e205daa2eadae76e37a1d19064bdd827`. База — D4 PR №8 и D1-H037.
D4, D5 и D6 используют команду `npm run db:expire-feedback` и контракты
D4-H006–H008 из [журнала Нурлана](D4_NURLAN.md), объединённого через PR №9.
Прошли обе миграционные проверки, статические проверки, сборка и Playwright.

<a id="d1-h040"></a>

## D1-H040 — жалобы и модерация профиля

Арсен реализовал блок для D2–D6. [PR №45](https://github.com/Arsench1kk/SkillSwap/pull/45)
из `codex/arsen-profile-moderation`, head
`13a28855d159d97fffefdb2c818d0ff1a2b3b3a3`, merge
`9568357e9508c26e10645673e4021b1b25f359be`. База — #44 и R03/R05/R10.
D5 использует закрытый `scripts/operator/profile-reports.ts`, D6 — команду
очистки текста после 30 дней. D2 и D3 используют действующий общий фильтр
публичной видимости. При снятии ограничения профиль остаётся скрытым.
D4 сохраняет правила доступа к встречам R07. CI и проверки прав прошли.
Миграция 0018 применена к отдельной базе пилота.

<a id="d1-h041"></a>

## D1-H041 — EN, RU и KK для рабочих экранов и писем

Андрей написал основу локализации в `f9b8404390fb47f85f50177753525d031552979a`.
Арсен интегрировал общий переводчик и подключил рабочие страницы и письма
в [PR №46](https://github.com/Arsench1kk/SkillSwap/pull/46), ветка
`codex/arsen-integrate-andrey-locales`, head
`4483c408a3293c28d034926ae87237b3db8a4473`, merge
`cc1f93b345cd776b9a62aaa1abc9b369495440ce`. База — R09 и PR №44–45.
D2–D6 применяют `getServerTranslator`, `useTranslations` и cookie приложения.
CI проверяет обязательные каталоги. Письма проверены с тестовым транспортом.
Перед запуском остаются реальная доставка, проверка переводов носителями
и утверждение текстов согласия.

<a id="d1-h042"></a>

## D1-H042 — заявки, приглашения, встречи и расписание пилота

Арсен собрал [PR №47](https://github.com/Arsench1kk/SkillSwap/pull/47) для D2–D6.
Ветка `codex/arsen-real-workspace`, head
`d87b872321c6ff768fff27030d8774135b51d04b`, merge
`f34bfc37c259e276869dda28e3a39b1f6cf6fa20`. База — PR №43–46 и R11.
D2 использует `/api/account/requests/:id`, D3 —
`/api/account/mentor-invitations`, D4 — `/api/account/sessions`.
Авторизация привязана к активной роли. Ссылки на встречи по прежнему порядку
выдаёт оператор. D5 и D6 используют `pilot-maintenance.yml` с двумя отдельными
базовыми ролями. Синтетическая репетиция и CI прошли, в том числе сквозной
сценарий двух аккаунтов и проверка восстановления тестовой БД. Новых миграций нет.
Ежечасное расписание включено только для пилота. Первый запуск обоих заданий
прошёл. [GitHub Actions](https://github.com/Arsench1kk/SkillSwap/actions/runs/46974329876)

<a id="d1-h043"></a>

## D1-H043 — закрытая репетиция staging

Арсен (D1) подготовил репетицию для D2–D6 на коде из
[PR №47](https://github.com/Arsench1kk/SkillSwap/pull/47), ветка
`codex/arsen-real-workspace`, head
`d87b872321c6ff768fff27030d8774135b51d04b`, merge
`f34bfc37c259e276869dda28e3a39b1f6cf6fa20`. База — D1-H040–H042.

- [Staging](https://skillswap-staging-rehearsal.vercel.app) защищён входом
  Vercel и подключён к отдельной пустой БД `skillswap_staging` с 19
  миграциями. Доступ приложения к БД выдан до 02:30 по Алматы 4 декабря
  2026, данные репетиции имеют `data_origin=rehearsal`. Для продления
  доступ оформляет владелец. Временный ключ проверки Vercel отозван.
- Проверены вход Vercel, стартовая страница, регистрация синтетического
  аккаунта и поиск. Запрос поиска без аккаунта возвращает 401. Полный путь
  до отзыва и восстановление резервной копии проверены на тестовой инфраструктуре.
- D6 сохраняет SHA и [ID проверенного развёртывания](https://vercel.com/vippersonlol-gmailcoms-projects/skillswap-staging/ChY74MA5TDXAhk2e1VPeKXcwn6Yt)
  для отката Preview. Для смены схемы сначала проверять чистое применение,
  upgrade и восстановление в отдельной базе. Остальные задачи выпуска —
  реальная проверка писем, утверждение текстов согласия и privacy,
  проверка переводов носителями и сессии с пятью учениками и пятью наставниками.

## Совместная проверка и общие ограничения

Четыре блока объединены только в локальной ветке `codex/arsen-integration-check`:
146 unit/integration тестов, lint и typecheck прошли, конфликтов не было. Ветка
проверки не опубликована и не заменяет порядок реального объединения PR.
Счётчики 69/100/91/93 относятся к разным веткам и не складываются.

Форматирование общей базы объединено в PR №7. Этап G0 ещё открыт. Это не блокирует всю работу
каждого участника: отделять зависимые части от независимых. Изменения контрактов
сверять по head SHA; локальные результаты не являются результатом GitHub CI.

## Прочитанные и применённые передачи

- D6-H001 — adopted 19 ноября 2026 через PR №13 с исправлением D1-H016.
  Исходный head `4fe8c0867e6532544a3a60302b553607705b2253`, принятый head
  `23f6028e1aed4646532d86bb89c7edf1411f9a7f`. Общие fixtures и test runner
  теперь используют проверенный нормализованный TEST_DATABASE_URL.
  Следующие ветки D6 должны включить это исправление; принятие за D6 не отмечено.

- [D4-H001](https://github.com/Arsench1kk/SkillSwap/pull/9) — reviewed 13 ноября 2026. Проверен [PR №8](https://github.com/Arsench1kk/SkillSwap/pull/8) на
  `de5b05bbec9c91787bf1ae106c5b25f2e47a2c3f`. Страница и API L5 используют
  `isRatingWindowOpen({ endsAt, completionState }, now)`. При интеграции D1
  передавать оба поля. Для допуска нужны завершённая встреча и время окончания.
  Expiry возвращает число обновлённых строк, повтор без новой работы возвращает 0.
  D1 проверил контракт локально с PR №1–6 и форматированием №7. PR №8
  объединился с этой сборкой без конфликта. Миграции и 213 тестов на отдельном
  PostgreSQL 16, включая opt-in SQL тест expiry, прошли без пропусков.
  Прошли семь браузерных сценариев L5, format:check, lint и typecheck.
  Конкуренция между отправкой отзыва и expiry, scheduler и полный E2E
  остаются вне этого прогона. Код в PR №8 остаётся Draft. После объединения
  форматирования №7 D4 может обновить свою ветку и повторить CI. A04 и R07
  остаются отдельным этапом.

<a id="d1-h015"></a>

## D1-H015 — E0: пруд в первом экране, 3D-swap во втором

- **Автор:** D1 / Арсен. **Адресаты:** D2, D3, D6.
- **Проверено:** 18 ноября 2026. **Статус E0:** локальный визуальный прототип, интеграция приложения предстоит. Запись доставляется через [docs PR №16](https://github.com/Arsench1kk/SkillSwap/pull/16). Предварительный номер D1-H009 из прерванной сессии не используется: он уже принадлежит разделу встреч.
- **Код:** локальная ветка `codex/arsen-landing-design`, полный HEAD базы `47cd6cfc4b7a0c08c11252b1b1d2b0c8102dcf81` плюс незакоммиченный `output/skillswap-exchange-3d/`. Feature PR и опубликованного SHA прототипа нет. Наличие этой записи не означает доступность моделей в GitHub. Документация идёт отдельно в ветке `codex/arsen-e0-3d-handoff-20261118`.
- **Base/зависимости:** независимый standalone E0 по прямому запросу пользователя. На момент передачи G0/G1 ещё не были закрыты. Старый fish-прототип сохранён отдельно. Серверные helpers и соседние feature-модули не используются.
- **Текущая компоновка, явно заданная пользователем:** `index.html` помещает воду/двух koi только в `.hero-screen`, модели — в следующий `#how .exchange-scroll`. `pond.css`/`water.js` ограничивают фон и рябь первым экраном, без fixed-слоя по странице. Pointer за пределами hero игнорируется, offscreen-water останавливается; shader рыб использует согласованные hero-local координаты.
- **3D-контракт:** `scene.js` объединяет модели в два cluster pivot и связывает native scroll progress 0–1 со сменой их мест, противоположными полными Y-поворотами и разнесёнными depth-paths. Камера стабильна; движение обратимо. `window.skillSwap3D` предоставляет `progress` (отображённую позу), `targetProgress`, `poses`, `clusters`, `roots`, `setPaused` для визуального smoke. Это debug API прототипа, не общий production-контракт.
- **Доступность/fallback:** две синхронные кнопки pause используют существующие строки. Pause фиксирует позу; resume приводит её к текущему scroll. Reduced motion даёт читаемую статичную фронтальную композицию без длинного sticky runway; явный Play включает движение. Статичные `assets/koi-poster.png`/`exchange-poster.png` независимы. Без JS и при отказе модели нет пустого длинного участка прокрутки.
- **Артефакты:** общая сцена `models/exchange.glb`, 19 отдельных GLB в `models/manifest.json`, `source/exchange.blend` и `source/build_models.py`. Все пути выше относительно локального `output/skillswap-exchange-3d/`. Геометрия экспортов не менялась; две рыбы, их плавники, мелководные тени и подводный материал сохранены. Карточки/имена/поля — реконструкция вымышленной иллюстрации, не утверждённый контракт public profiles.
- **Fingerprints локальной версии (SHA-256, не Git SHA):** `models/exchange.glb` — `9afde90ef42a9d6a91cf116d6ddeb1c6e56ab29b7da8f517faa4d0458ebae058`; `scene.js` — `8ec010644e3107af037a9a3f31de8d9d5d5f5f1dfd69056cdeedb4dad9f2d7e7`; `koi-rig.js` — `ca829d727dc743429b3bccf9ac5bf82e90d40dd5c3f8d6f3d322843998375cd4`; `water.js` — `e4132645d5ef65472b112d8519669ae2ef16a739572249aedcb52b18bb10f5c0`.
- **Действие получателя:** D2/D6 получить локальный bundle у D1 до интеграции, согласовать production tokens/строки/точки подключения, scroll/fallback и GPU-бюджет; не импортировать отсутствующий в main путь. D3 не принимать иллюстрацию за спецификацию полей/видимости профиля. Принятие за получателей не отмечалось.
- **Зависимость:** уже используемый локальный Three.js 0.181.2, MIT, для GLB/PBR, license сохранён. Для scroll-swap новых пакетов нет; package/lockfiles приложения не менялись.
- **Базовая проверка экрана до орбиты стрелок:** Chromium 1440/720/360 — hero-only water/reflections, остановка offscreen clocks, отсутствие ripple вне hero, pause рыб, пять фаз реальных world-поз, обратный X-порядок карточек, front/edge/back Y-ракурсы, обратная прокрутка и фиксация позы на pause прошли. Нет overflow/page/HTTP errors. No-JS/reduced motion, отсутствие длинного static-runway, keyboard/CTA и model-error fallback прошли. Исправлен обнаруженный zero-area IntersectionObserver случай на точной границе hero, после чего полный указанный прогон прошёл. Desktop/mobile и несколько ракурсов просмотрены вручную, posters регенерированы. `source/verify.cjs` и `source/make_poster.cjs` воспроизводят проверки/ассеты; снимки остаются вне Git.
- **Орбита стрелок, 18 ноября:** по прямому запросу пользователя `exchange_arrows` помещены в отдельный `arrow_orbit` в центре реальной геометрии. Общий scroll progress задаёт абсолютный Z-поворот 0→π: синяя и жёлтая стрелки проходят по окружности и меняют верхнюю/нижнюю позиции. Начальная поза сохранена; reverse/pause/reduced motion используют тот же `applyPose`. Debug: `arrowPivot` и `arrowPose.rotationZ`. Новых пакетов, экспортов геометрии, строк или изменений рыб/воды/карточек нет.
- **Проверки орбиты:** новый полный указанный прогон Chromium1440/360 прошёл: пять фаз, смена порядка стрелок, противоположные стороны в середине, постоянные 3D-радиусы орбит, half-turn endpoint, pause всей позы и обратная прокрутка; прежние hero/no-JS/reduced-motion/keyboard/model-error проверки тоже прошли. Desktop/mobile кадры просмотрены. Начальная поза не изменилась, новые fallback-ассеты не потребовались.
- **Ограничения:** модель по одному изображению приблизительная; водный эффект художественный. Реальные мобильные GPU не профилированы, software Chromium медленный. Impeccable отсутствует в checkout, detector недоступен; evaluator другого провайдера недоступен, выполнена ручная критика. App lint/typecheck/unit suites не запускались: приложение не менялось. Нет изменений schema/events/auth/API/production deployment.

### D1-H015 — передача согласованного E0 владельцам

- **Решение от 19 ноября 2026:** владелец продукта одобрил перенос E0 и оставил эту задачу за D1 как передачу. Руслан (D2) владеет интеграцией, Андрей (D6) — каталогами, общей конфигурацией и общими сценариями. В статусе интеграции пока нет feature PR. Сверена GitHub `main` на `9a800e2101b6d388212a21e922c574bbeffd0618`: PR №7 и №15 объединены, закрытие всего G0/G1 этой задачей не заявляется. Прототип не зависит от незавершённых серверных контрактов или решений о публичных профилях.
- **Пакет от D1:** запросить у Арсена `skillswap-e0-handoff.zip` (6 117 539 байт, SHA-256 `81899f0e365ed7e2ba12e695fa8f9d6b078a8e14cca25107910a931399580735`). Внутри `E0-INTEGRATION.md`, автономный runtime, два постера, атлас рыб и текстура пруда, `models/exchange.glb`, исходник Blender, лицензии, результаты проверки и `SHA256SUMS`. Архив предоставлен Арсену в рабочем пространстве. PR №16 содержит инструкцию команде, архив передаётся отдельно.
- **D6 → D2:** согласовать точные ключи и переводы EN/RU/KK. Четыре строки из выбранного превью: `previewHeroDescriptionV2` — “Get help from a fellow student when you’re stuck. Share what you know when someone else needs a hand.”, `previewAudienceShort` — “For university students in Almaty and Astana”, `previewPauseAnimation` — “Pause animation”, `previewPlayAnimation` — “Play animation”. Остальные ключи в `strings-used.json`. Существующие `onboardingHowTitle`, `prototypeMentorHomeText`, `onboardingExampleBadge`, `onboardingExchangeAlt` и `onboardingExistingRequest` покрывают заголовок, фразу второго экрана, маркировку и описание иллюстрации, путь без аккаунта. Согласовать размещение пояснения формата помощи из UX E0, токены DESIGN и подключение Three.js 0.181.2 (MIT) в отдельном изменении D6. Обновить `apps/web/e2e/home.spec.ts` и E0-сценарий `apps/web/e2e/onboarding.spec.ts`: текущие проверки закрепляют старые текст, Example/Preview и `#example`.
- **D2:** интегрировать `apps/web/app/page.tsx`, `apps/web/app/welcome.module.css` и локальные компоненты E0 после согласования с D6. Сохранить LanguageSwitcher и внутренние `/login`, `/signup`, `/signup?role=mentor`, `/request`, `/privacy`. CTA и чтение доступны без JS. Пруд и рыбы — первый экран. Во втором экране карточки и стрелки меняются местами по скроллу в обе стороны. Сохранить синхронную паузу, статичный reduced-motion, раздельные fallback и отсутствие длинного пустого sticky-участка при сбое. Загружать GLB рядом со сценой, останавливать невидимые эффекты и освобождать ресурсы при уходе с E0. Использовать 3D как маркированную иллюстрацию, без подключения данных профилей.
- **Приёмка переноса:** smoke D2 в `apps/web/e2e/learner/` на 360 px плюс desktop, клавиатура, обе фазы скролла, пауза, основной CTA, reduced motion, отсутствие JS, отказ GLB и отсутствие overflow. D6 проверяет смену/сохранение EN/RU/KK и общие сценарии маршрутов. Запустить lint/typecheck/tests и замерить загрузку и плавность на реальном телефоне перед выпуском. Упаковка сверена по контрольным суммам: 26 исходных файлов побайтно совпадают с ранее проверенным превью, CRC ZIP прошёл. Результаты Chromium относятся к автономному прототипу. В этом шаге изменены только материалы передачи и журнал D1, поэтому проверки приложения не запускались. Новых зависимостей, миграций, полей и событий нет.

## D1-H044 — course demo integration branch

- Recipients D2–D6. The owner approved coordinated course-demo changes on
  `codex/product-demo`. Base `bd9de9282db79e857128a632c3e1748f213e3a46`.
  The local E08–E09 integration head is `3165a97`. Pilot ownership and rollout
  continue through the existing launch plan.
- Demo-only APIs and contracts are under `apps/web/app/api/demo` and
  `apps/web/src/contracts/demo-*`. Migrations 0019–0023 add demo profiles,
  wallet, agreements, communications and referrals. Course API actions
  require the explicitly enabled, local demo database. Preserve the default
  legacy auth destination and participant links when reviewing.
- Review the setup and evidence in [demo progress](../../product-demo/PROGRESS.md).
  Use the `new-rehearsal.sh` database provisioning command for a fresh run.
  Demo signups, matchmaking and top-ups generate synthetic course evidence.
  At this handoff the branch was local. The published review is tracked in D1-H046.

  The E10 candidate completed two fresh browser rehearsals, including a
  production-build run with external browser requests blocked. The live
  defense-device sign-off is pending. No pilot migration or release
  is requested by this record.

<a id="d1-h045"></a>

## D1-H045 — DeepSeek и учебный сценарий в course demo

- **Адресаты:** D2, D3, D4, D5, D6.
- **Статус на момент записи:** локальная ветка `codex/product-demo`. Публикация
  для команды отслеживается в D1-H046. **Head реализации:** `fbc391b0b059acedcbdcd3f8815eef7c9d2023d7`.
  **Base:** `6bcad51dd0bf1d491b3502cba7823296b611e656`. Продолжение D1-H044.
- **Контракт:** `POST /api/demo/match` поддерживает режим, проверенную учебную
  цель и происхождение результата. `GET /api/demo/catalog?profile=...` открывает
  ровно один видимый профиль. `POST /api/demo/learning` проверяет участника и
  состояние занятия на сервере. События подбора содержат `engineMode` и
  необязательную причину локального результата. Персональные поля,
  пользовательские заметки и ключ в события не попадают.
- **Действие:** D2/D3 передавать ID профиля в ссылке на карточку. D4 использовать
  существующий урок и его роль для плана и рекомендаций. D5 проверять режимы
  подбора в текущем прогоне отдельно от синтетической истории. D6 использовать
  `SKILLSWAP_AI_MODE=demo` в автоматических проверках. Шаги запуска описаны
  в [runbook](../../product-demo/DEMO_RUNBOOK.md).
- **Проверки:** одна платная проверка DeepSeek через AI Match, 402 Vitest,
  38 браузерных сценариев в основном и точечном прогонах, EN/RU/KK, сборка и
  проверка браузерных артефактов. Планы и рекомендации проверены локально и
  через моки общего адаптера. Изменений схемы PostgreSQL и зависимостей нет.

<a id="d1-h048"></a>

## D1-H048 — Pearl Flow для App Shell

- **Адресаты:** D2, D3, D4, D5, D6. [Утверждение направления в #66](https://github.com/Arsench1kk/SkillSwap/issues/66#issuecomment-7557609766).
- **Ветка:** `codex/d1-pearl-flow-implementation`, [Draft PR #94](https://github.com/Arsench1kk/SkillSwap/pull/94). **Код:** `e7310df246a2a2a88ee802decdef5cce92420298`. **База:** `codex/product-demo` @ `df98d2ed422ff5d813a0b0687e29aacee782c23f`. #91 и #59 проверяются отдельно.
- **Поверхности:** `app/demo/pearl-shell.tsx`, `components/pearl/`, `/dev/kit/pearl`. [Контракты и руководство владельцам экранов](../../product-demo/DESIGN_SYSTEM.md).
- **Действие:** D2–D5 проверяют свои существующие deep links и используют слоты Shell без изменений контракта. D6 согласует подписи и новый WOFF2, а также завершает мобильную проверку на целевых устройствах.
- **Граница:** визуальное утверждение распространяется на оболочку и общие компоненты. Приёмка реализации #66 и E11 открыты. Feature PR предназначен для review, общий базовый commit оформляется отдельно после приёмки.

<a id="d1-h046"></a>

## D1-H046 — Product polish course demo E10.1

- **Адресаты:** D2, D3, D4, D5 и D6.
- **Статус:** локальный head реализации `b99540a9b21f92c2902251ef45f34b54413a2399`
  на `codex/product-demo`. База E10.1 `aff46bd`, продолжение D1-H045.
  Ветка опубликована для командного ревью через
  [Draft PR #58](https://github.com/Arsench1kk/SkillSwap/pull/58).
  Визуальная приёмка E10.1 и E11 открыты.
- **Контракты:** D2/D3 используют публичный идентификатор профиля, различие
  между обзорным образцом и персоной с аккаунтом и пересечение доступности.
  `/api/demo/home` требует сессию. `/api/demo/trust` хранит запросы на
  проверку навыка и жалобы, очередь доступна только reviewer. Проверка навыка
  ограничена демонстрацией.
- **D4/D5:** создание и изменение предложения принимают
  `allowOutsideAvailability`. Принятие отмеченного исключения требует
  `acknowledgeOutsideAvailability` для предложенной версии. Занятое время
  всегда блокируется. Времена уже принятых договоров сохраняются. План и
  практика сохраняются приватно после миграции `0024`. Отдельное событие
  `session_no_show_verified` требует решения reviewer по прошедшему слоту.
- **D6:** использовать автономное окружение без живых запросов. Для новых
  репетиций нужен уникальный суффикс базы. Пилот и старые приватные маршруты
  остаются отдельными. Тесты и браузерные сценарии описаны в
  [матрице](../../product-demo/E10.1_GAP_CLOSURE.md) и
  [инструкции запуска](../../product-demo/DEMO_RUNBOOK.md).
- **Проверка:** миграция свежей PostgreSQL, 409 Vitest, 39 Playwright на свежих
  данных, отдельная проверка ссылки из кошелька, EN/RU/KK, продакшен-сборка,
  визуальное ревью в Chromium. Сценарий неявки использовал учебный прошедший
  слот. E11 и прогон на устройстве владельца остаются открытыми.

<a id="d1-h047"></a>

## D1-H047 — автономный бренд и запуск командного редизайна course demo

- **Автор и адресаты:** D1 / Арсен → D2, D3, D4, D5, D6.
- **Статус:** Draft для визуального ревью, проверено 9 декабря 2026. [PR #59](https://github.com/Arsench1kk/SkillSwap/pull/59), ветка `design/landing-brand` @ `d76e9fb3a404bad05d4c17d82e12b06235e6fdb1`. База `codex/product-demo` @ `df98d2ed422ff5d813a0b0687e29aacee782c23f`, независимое [ревью функциональной базы #58](https://github.com/Arsench1kk/SkillSwap/pull/58).
- **Контракт:** `prototypes/skillswap-landing/` содержит изолированные Hero/обмен, Brand Board, два отдельных кандидата motion, SVG, GLB/Blender, tokens и инструкции. Никаких изменений маршрутов, данных и экономики E10.1. Новый UI ownership course demo — [TEAM_PLAN](../../product-demo/TEAM_PLAN.md). Владение legacy/pilot остаётся по PLAN.
- **Действие получателя:** определить собственные экраны и зависимости по Issues. До утверждения владельцем токенов и App Shell готовить сценарии и доказательства, а не потребительскую реализацию. D2 согласует entry и переход к каталогу; D3 — auth/profile; D4 — обмен/учёбу; D5 — reviewer; D6 — Wallet, строки и приёмку. Подзадача [D1-01 #66](https://github.com/Arsench1kk/SkillSwap/issues/66) фиксирует утверждение. Сравнение обоих motion-кандидатов остаётся открытым.
- **Проверки и ограничения:** проверены автономный запуск с относительными путями, Chromium desktop/mobile, reduced motion и WebGL fallback, ссылки, GLB и Blender. Пакет бренда не содержит изменений App Router. Результат приёмки и подключение лендинга к приложению остаются будущим решением владельца.

<a id="d1-h049"></a>

## D1-H049 — кандидат общей базы SkillSwap 2.0

Исторический снимок кандидата. [#95](https://github.com/Arsench1kk/SkillSwap/pull/95) объединён. Текущий контракт и база записаны в [D1-H050](#d1-h050).

- **Адресаты:** D2–D6. **Ветка:** [`codex/skillswap-2-team-integration`](https://github.com/Arsench1kk/SkillSwap/tree/codex/skillswap-2-team-integration). **База:** `codex/product-demo` @ `df98d2ed422ff5d813a0b0687e29aacee782c23f`.
- **Зависимости:** командные правила #91, финальный #59 @ `db3ebb83e70f7f635e741f3ed4c438657f555603`, Pearl Flow #94 @ `11d963ec1adc630c4ec40a93c8759a44349f5715`. E11 открыт.
- **Контракты:** `/` обслуживает D1-02. Существующие ссылки `/demo`, `/demo?view=launch`, `/login?entry=demo`, `/signup?entry=demo` и `/request` сохранены. Роли и сессии задаёт текущий сервер. [Старт и ветки](../../../README.md) · [Токены и UI Kit](../../product-demo/DESIGN_SYSTEM.md).
- **Действия:** D2–D5 проверяют свои маршруты и слоты на кандидате. D3 смотрит узкие исправления #72 и #75. D6 подтверждает переводы публичной арт-истории и оптимизированный Source Sans 3, участвует в QA E11. Экранные PR начинаются с общего SHA после окончательной интеграции.

## D1-H050 — общая база и правила ответственности

- **Адресаты:** D2–D6. **База:** [`codex/product-demo`](https://github.com/Arsench1kk/SkillSwap/tree/codex/product-demo). **Интеграция:** [#95](https://github.com/Arsench1kk/SkillSwap/pull/95), merge `14af74d6a0e26f43930a418f12300ae25dba1bc1`. D1-H049 описывает этап кандидата и заменён этой записью. Проверенный снимок привязан к [тегу](https://github.com/Arsench1kk/SkillSwap/tree/skillswap-2.0-team-baseline).
- **Решение:** Арсен принял Pearl Flow и лендинг. D1 как Product Lead и Maintainer ведёт общую интеграцию и при необходимости работает в любой зоне. Отсутствие ответа коллеги не блокирует D1 при соблюдении технических зависимостей, правил GitHub и требований безопасности.
- **Контракты и затронутые части:** `apps/web/app/demo/pearl-shell.tsx` использует Better Auth для выхода любой действующей сессии. Серверные ограничения выбранных ролей, Wallet и уведомлений действуют. В `e2e/home.spec.ts` проверены выход #72 и гостевой SSR при задержке сессии. В `e2e/mentor/account-profile.spec.ts` проверен недоступный скрытый профиль #75. Серверная политика видимости не менялась. `.github/workflows/ci.yml` запускает существующие четыре задания также на push общей ветки.
- **Действия:** D2–D6 создают свои ветки от `origin/codex/product-demo` и сохраняют назначение по [TEAM_PLAN](../../product-demo/TEAM_PLAN.md). D3 ведёт оставшиеся Auth, onboarding, профили и настройки. D6 ведёт Source Sans 3, локализацию лендинга и приёмку устройств для E11.
- **Проверка и вклад:** [CI #95](https://github.com/Arsench1kk/SkillSwap/actions/runs/48357214480) прошёл. Реализация и оставшиеся зоны записаны в [CONTRIBUTION_LOG](../../product-demo/CONTRIBUTION_LOG.md). Права, экономика, модели AI и команды запуска сохранены. E11 остаётся открытым.

## D1-H051 — Production-quality prototype

- **Адресаты:** D2–D6. **База:** `codex/product-demo` @ `2e9483c`. **Рабочая ветка:** `codex/skillswap-product-quality`, [Draft #98](https://github.com/Arsench1kk/SkillSwap/pull/98). Приёмка E11 открыта.
- **P01:** Match передаёт модели только учебную цель и безопасные названия навыков. Кандидатов, взаимность и формат определяет каталог. Learning POST принимает необязательные учебные параметры. PUT редактирует только существующий приватный план владельца. Ответ сохраняет фактический источник, отдельно отмечает правки.
- **P02–P06:** Home показывает следующее действие из действующих профилей и договоров. Explore сохраняет параметры поиска в URL. Календарь #93 использует прежнюю проверку доступности и исключений, Room связан с Messages. Wallet группирует существующие проводки. Course Auth и общая типографика используют локальный Source Sans 3. Формулы Wallet, договоров и Analytics не менялись.
- **Действие:** проверяйте сценарии на соответствующей версии коммитов в Demo Mode. Для повтора live-проверки нужна отдельная авторизация расхода. Источники событий и расчёты Analytics сохранены, два дефекта учтены в #83.

<a id="d1-h052"></a>

## D1-H052 — Part I · новые рабочие экраны

- **Арсен / D1 → D2, D3, D4, D6.** Ветка `codex/skillswap-redesign-part-i`. База [PR #98](https://github.com/Arsench1kk/SkillSwap/pull/98) @ `6be4b638587b88c8b44638321bdd20ef5f5a5f7d`. Стадия визуального ревью.
- **Контракты:** опциональные JSONB поля баннера и портфолио, viewer-safe контекст публичного профиля, прямой подбор видимого партнёра, доступные окна в offer-preview. [Part I](../../product-demo/PART_I_REVIEW.md). Серверные правила обмена и кошелька сохранены.
- **Действие:** проверить S04–S08 на desktop и mobile в Demo Mode. Для повторного live smoke требуется разрешение владельца. Лендинг, остальные этапы визуальной приёмки и E11 сохраняют свой статус.

<a id="d1-h053"></a>

## D1-H053 — Part I.1 · художественная доработка S04–S08

- **Арсен / D1 → D2, D3, D4, D6.** Ветка `codex/skillswap-redesign-part-i`, [Draft PR #99](https://github.com/Arsench1kk/SkillSwap/pull/99). База Part I — `93ade1db2607ce6a0c1f52388f42bd0af5af36df`. Актуальный SHA кандидата зафиксирован в PR. Визуальная приёмка владельцем и E11 открыты.
- **D2/D6:** общие баннеры, Open Pages, Satin Pearl, марки навыков и сцена карпов находятся в `app/demo/demo-art.tsx` и `public/pearl`. Участники обмена и учебный прогресс в Home используют подтверждённые данные. В мобильной шапке есть быстрый вход в AI. Оболочка сохраняет прежние пункты навигации.
- **D3:** существующее поле JSONB `portfolio` поддерживает необязательные `description` и `skill`; привязку проверяем по навыкам этого профиля. Публичные достижения вычисляются по завершённым SWAP и подтверждённым занятиям с учётом роли. Миграция не нужна.
- **D2:** прежнее поле `clarification` по-прежнему работает; клиент AI также может передать до восьми предыдущих уточнений. Более новое распознанное ограничение заменяет прежнее в той же категории. Проверка учебного текста применяется к каждой реплике.
- **D4/D6:** локализованное форматирование в конструкторе предложения работает с фиксированной зоной Алматы. Связь активной главы с панелью синхронна, Turning Pages отключается при reduced motion. Интерфейс сохраняет правила доступности и условия SkillCoins.
- **Действия:** сверять S04–S08 с PR и локальным архивом Part I.1. Новый live-запрос не нужен для проверки этой итерации. Координационная запись доступна в [Draft PR #99](https://github.com/Arsench1kk/SkillSwap/pull/99).

<a id="d1-h054"></a>

## D1-H054 — Part II · учебное пространство

- **Арсен / D1 → D2, D4, D5, D6.** Кандидат в [Draft PR #99](https://github.com/Arsench1kk/SkillSwap/pull/99), ветка `codex/skillswap-redesign-part-i`. Принятая основа Part I.1 зафиксирована на `f70f38c0a770575d959c1d232ef02be911f3984e`.
- **D4:** прежние ссылки Exchange → Sessions → Room продолжают работать. Room поддерживает `tab=plan|board|notes|resources|companion`. Фактический `startedAt` опционален для старых уроков. Общая доска привязана к уроку, применяется миграция 0025. Сохранение проверяет текущую версию каждого объекта. После подтверждения урока доска доступна для чтения. Учебный план, заметки и ссылки хранятся отдельно для каждого участника.
- **D2/D6:** Personal Library доступна из Home, комнаты и More. Companion использует общий серверный AI-адаптер. Для просмотра учебного пути используйте Demo Mode. Согласованные внешние проверки описаны в [PART_II_REVIEW.md](../../product-demo/PART_II_REVIEW.md).
- **D5:** спор и право на компенсацию остаются в существующем сервисе обменов. Учебные правки сами по себе не подтверждают урок. Названия и состояния UI управляются локалью EN/RU/KK.
- **Действие:** применить миграции в изолированной course-БД, проверить указанные маршруты и роль второго участника, затем дождаться продуктовой приёмки владельца. E11 открыт.

## D1-H055 — Part II.1 · Learning Experience Refinement

- **Арсен / D1 → D2, D4, D5, D6.** Интегрированные изменения в `codex/skillswap-redesign-part-i`, [Draft PR #99](https://github.com/Arsench1kk/SkillSwap/pull/99). Зависимость — ранее опубликованный Part II на `f56ca7d`.
- **D4/D5:** повторно проверить подготовку, старт и подтверждение из двух аккаунтов, а также SWAP, LESSON и доступ к архивной доске. Room использует те же `tab` и проверки доступа. Focus сохраняет состояние открытых инструментов, Board сохраняет версии объектов. Новых правил подтверждения, финансовых правил и миграций нет.
- **D2/D6:** глобальный Companion живёт в Demo Workspace и использует прежний серверный адаптер. Library возвращает опциональные значения для превью и продолжения сохранённого этапа. Проверить Shell и Room на EN/RU/KK с текущими локалями.
- Контракты и три отложенные платные проверки описаны в [PART_II_1_REVIEW.md](../../product-demo/PART_II_1_REVIEW.md). Ветку смотреть в режиме Draft. E11 открыт.

## D1-H056 — Part III · Community, Identity & SkillCoins

- **Арсен / D1 → D2, D3, D4, D5, D6.** Кандидат в [Draft PR #99](https://github.com/Arsench1kk/SkillSwap/pull/99), `codex/skillswap-redesign-part-i`. База — принятой сборки Part II.1 `8ae44dd`.
- **D4/D5:** применить 0026. Новый Messages хранит диалог пары, а ссылки по обменам остаются рабочими. Проверить прием запроса, блокировку и разрешения на Board/Room при двух аккаунтах. Жалоба подключена к действующей очереди trust.
- **D3/D2:** Studio использует действующий профиль. Публичный каталог отдаёт безопасный маршрут изображения и учитывает видимость. Явная копия учебного результата в сообщении не предоставляет доступа ко всей Library.
- **D6/D5:** применить 0027. Кошелёк строит резервы на существующей книге операций. Journey использует фактические учебные события, настройки уведомлений применяются в in-app центре.
- Контракты и ограничения описаны в [PART_III_REVIEW.md](../../product-demo/PART_III_REVIEW.md). E11 открыт.

**Дополнение к D1-H056 — D3, D4, D5 и D6.** В том же Draft PR #99 hosted-режим использует отдельную PostgreSQL, TLS и обязательное подтверждение почты. Публичный профиль показывает выбранные медальоны, Demo Lab и Product Analytics закрыты в hosted-режиме. События, авторизация и контракты Messages и Board сохранены. Перед первым размещением проверьте TLS, почту, два независимых браузера и перезапуск одного экземпляра по [DEPLOYMENT_READINESS.md](../../product-demo/DEPLOYMENT_READINESS.md).

<a id="d1-h057"></a>

## D1-H057 — Part III.1 · Community & Identity Refinement

- Арсен / D1 → D2–D6. 11 декабря 2026 г. [Draft PR #99](https://github.com/Arsench1kk/SkillSwap/pull/99), `codex/skillswap-redesign-part-i`. Базовый SHA `dea9e549290d7e81c4174cabcfc04ca54455ba05`. Проверяемый head отражается в PR.
- D3/D4/D6: интерфейсы Messages, Studio, Settings, Wallet и Journey используют прежние маршруты и разрешения. Изменения read-only: preview диалога отдаёт опубликованные навыки, Wallet показывает данные контрагента и соглашения, Journey отдаёт выбранные видимые медальоны. Для Studio действует прежний лимит интервалов.
- D2/D4: каталог, AI Match, Exchange и Calendar продолжают читать сохранённый профиль, формат расписания прежний. D5/D6: события сохранены, hosted Lab и Analytics закрыты. Для проверки используйте [PART_III_1_REVIEW.md](../../product-demo/PART_III_1_REVIEW.md) и [DEPLOYMENT_READINESS.md](../../product-demo/DEPLOYMENT_READINESS.md).
- Передача доступна в Draft PR #99 вместе с изменениями. E11 открыт, CI и независимая визуальная приёмка обязательны.

<a id="d1-h058"></a>

## D1-H058 — Part IV · First Connection & Trust

- Арсен / D1 → D2–D6. Статус Draft. [PR #99](https://github.com/Arsench1kk/SkillSwap/pull/99), ветка `codex/skillswap-redesign-part-i`, базовый SHA `430f8dd53289e49b8fab53be162dfa65110fe1ce`. Текущий head и CI указаны в PR.
- D3/D6: применить миграцию 0028 перед запуском. Черновик первого входа использует `/api/demo/onboarding` и привязан к аккаунту. Подтверждение email и recovery опираются на Better Auth. Настройки публичного origin и почты в [DEPLOYMENT_READINESS.md](../../product-demo/DEPLOYMENT_READINESS.md).
- D4/D5/D6: reviewer `/demo?view=trust` и действующая очередь `/demo?view=disputes`. За финансовый предпросмотр и его актуальность отвечает сервер. PATCH решения использует `previewToken` из GET того же дела и варианта. Чужая сессия или конфликт интересов закрывают доступ. Документы передачи доступны в этом Draft PR, E11 открыт.

<a id="d1-h059"></a>

## D1-H059 — Final Product Polish

- Арсен / D1 → D2–D6. [Draft PR #99](https://github.com/Arsench1kk/SkillSwap/pull/99), ветка `codex/skillswap-redesign-part-i`, база Part IV `c9249e4b5a4bd1fdf1ba0df1c9ba8168ae1cd02f`. Рабочий head и CI указаны в PR.
- D3/D6: применить миграцию 0029. `POST /api/locale` сохраняет выбор интерфейса в аккаунте Better Auth при наличии сессии и в cookie устройства. Повторный вход выбирает язык аккаунта. Ссылки и гостевые страницы читают локаль через существующий переводчик.
- D2/D4/D5/D6: пользовательские переключатели заменены единым входом Settings → Language. Reviewer открывает его через меню своего кабинета. На промежуточных ширинах Trust Center показывает очередь или дело с обратной ссылкой. Входы, права и финансовые правила сохранены. Визуальные доказательства и проверенные сценарии перечислены в архиве приёмки. Запись передана через Draft PR, E11 открыт.

<a id="d1-h060"></a>

## D1-H060 — Release Readiness 01

- Арсен / D1 → D2–D6. База Final Product Polish `f5004581831840b7e73e9443d1b57232e69376c5`. Кандидат в [Draft PR #99](https://github.com/Arsench1kk/SkillSwap/pull/99), ветка `codex/skillswap-redesign-part-i`. E11 открыт.
- D2/D4/D6: Live доступен только при явном `SKILLSWAP_AI_MODE=live` в локальном rehearsal. Companion использует один предыдущий ответ, принадлежащий тому же аккаунту. Сервер продолжает валидировать ответы и выдаёт корректно обозначенный fallback. Единственная Live попытка RR01 закончилась отклонением результата, повтор требует разрешения. [Ledger](../../product-demo/release-readiness-01/AI_REQUEST_LEDGER.md)
- D3/D5/D6: hosted invite-only на сервере, существующие аккаунты продолжают вход. Нужна миграция до 0029 и проверенный CA. Команда read-only smoke не вызывает AI, почту или записи. Новый пул hosted ограничен восемью соединениями. Перед размещением выполнить [runbook](../../product-demo/release-readiness-01/DEPLOYMENT_RUNBOOK.md).

<a id="d1-h061"></a>

## D1-H061 — RR01.1 · DeepSeek Contract Recovery

- Арсен / D1 → D2/D3/D4/D6. [Draft PR #99](https://github.com/Arsench1kk/SkillSwap/pull/99), ветка `codex/skillswap-redesign-part-i`, база `902a1be5ba2f8a4c41e0ea14758cd485e70acac8`. Актуальные head и CI указаны в PR.
- D2/D4: `demoAiJson` получает имя сценария для безопасной диагностики. Контракт HTTP и признаки Live/Demo/fallback сохранены. Learning Plan требует outcome в ответе провайдера, хранимые материалы и формы редактирования остаются совместимы. Companion и Board используют общую схему. Повтор Live требует отдельного разрешения.
- D3/D6: e2e App Shell явно завершает First Chapter через штатный endpoint перед проверкой навигации. Старые assertions не изменены. Используйте [инструкцию offline tests](../../product-demo/release-readiness-01-1/AI_CONTRACT_TESTS.md) и [план Live smoke](../../product-demo/release-readiness-01-1/LIVE_RETRY_PLAN.md). Передача доступна в Draft PR; E11 открыт.

<a id="d1-h062"></a>

## D1-H062 — RR01.3 · AI Board & Educational Accuracy

- Арсен / D1 → D4/D6. [Draft PR #99](https://github.com/Arsench1kk/SkillSwap/pull/99), ветка `codex/skillswap-redesign-part-i`, база `f561546ebf339444efd0e52e689558e119050d15`. Проверяемая ревизия и CI указаны в PR.
- D4: Companion отличает прошлую реплику от подтверждённого факта и просит наблюдаемую проверку упражнения. Flowchart описывает последовательность, которую отображает существующий Board. Формат, валидация, аккаунтная привязка предыдущего ответа и подтверждение перед записью сохранены.
- D6: предупреждение о точности переведено на EN/RU/KK и показывается в Companion при доступном Live AI. Hosted-режим и схема данных сохранены. E11 открыт.

<a id="d1-h063"></a>

## D1-H063 — RR02 · Hosted ingress and auth

- Арсен / D1 → D3/D5/D6. [Draft PR #99](https://github.com/Arsench1kk/SkillSwap/pull/99), ветка `codex/skillswap-redesign-part-i`, база `240a146b04c2e03313ef8cbe3d9dc2244f098891`. Head и CI в PR.
- D3/D6: hosted reset ведёт к существующей форме через query, чтобы Heroku Router мог скрыть токен. До внешних писем включить `http-router-no-log-query`, проверить redaction на синтетическом параметре, согласовать адреса получателей. Better Auth сохраняет проверку срока, одноразовость и отзыв сессий. Отсутствующий, пустой или невалидный hosted allowlist закрывает signup. Для HTTP включён canonical redirect при `X-Forwarded-Proto: http`.
- D5/D6: invite-only и обычные права reviewer сохраняются. Развёрнутую ревизию и фактический выпуск сверять по отчёту RR02. Передача в Draft PR. E11 открыт.

- Приёмка 12 декабря 2026 г. Кандидат `91b6b09c0178ffa55ce1ae8eb9452ea2a96c150b` работает в Heroku `v8`. Вход после сброса и отдельная роль reviewer подтверждены, студенческий доступ к reviewer API закрыт. Проводки спора сохранились после рестарта. Временный allowlist закрыт. D3/D5/D6 могут использовать существующие синтетические аккаунты в RR03 в рамках уже согласованного доступа. План Device QA, ограничение LTE DNS и бюджет зафиксированы в [Deployment Readiness](../../product-demo/DEPLOYMENT_READINESS.md).

- RR02.1, 12 декабря 2026 г. D3/D5/D6: Android Chrome по мобильной сети ещё не проверен. В Safari через обычный LTE проверена ссылка из существующего письма reviewer, сервер зафиксировал HTTP 302 → 200. iPhone Safari через LTE с выключенным модемом и desktop Chromium через Wi‑Fi вошли на canonical. На стандартном домене Heroku гостевой доступ работает, Better Auth возвращает `INVALID_ORIGIN` при входе. DNS и выводы по резерву в [диагностике RR02.1](../../product-demo/release-readiness-02/PUBLIC_ACCESSIBILITY.md).

<a id="d1-h064"></a>

## D1-H064 — RR03 · Board preview and fit

- Арсен / D1 → D4/D6. [Draft PR #99](https://github.com/Arsench1kk/SkillSwap/pull/99), ветка `codex/skillswap-redesign-part-i`, база `410dab85ef1fcd1003f6b7ceacee2a5c5570939f`. Итоговый head и CI сверяются в PR.
- D4: предпросмотр Board сохраняет читаемый размер схемы, длинные подписи переносятся, размеры новых узлов вычисляются по содержимому. Fit to content учитывает расположение панелей. Прежние объекты читаются через тот же контракт. Запись, синхронизация, подтверждение вставки и форматы AI не меняются.
- D6: миграций и изменений конфигурации нет. Board проверяется локальными браузерами с mock. BrowserStack снят с обязательных проверок решением владельца. Физический Android проверяется в Student Pilot. Сбой DNS на клиентах точки доступа iPhone и E11 открыты.

<a id="d1-h065"></a>

## D1-H065 — интеграция SkillSwap 2.0 и передача доказательств

- Автор D1 / Арсен. Адресаты D2–D6. Проверено 12 декабря 2026 ALMT.
- [Draft PR #99](https://github.com/Arsench1kk/SkillSwap/pull/99) · `codex/skillswap-redesign-part-i` → `main` · база `bd9de9282db79e857128a632c3e1748f213e3a46`.
- Принятый исходный head `4f828378144cb5dfaddd87f966d4287fa1bea311`. Точный head документации и CI находятся в карточке PR. Приложение соответствует дереву `fb8e33ad081271fa9a98a4aea545fec787409157`.
- Обновлены корневой README и [индекс документации](../../README.md). Контракты, миграции, копирайт приложения, экономика, CI и конфигурация выкладки сохранены.
- D2 — #100–102, D3 — #103–104, D4 — #55–57/#92–93. Посмотрите классификацию в основном PR перед изменением своих веток. Принятый срез календаря связан с соавторством D4 в `2ca2664`. D5/D6 сверяют Trust, локали и испытания устройств по передаче.
- RR04, Android, Safari Board, DNS через iPhone hotspot, ET-L1, E11 и академическая приёмка открыты. Hosted v9 использует Demo Mode.
- Публикация на default branch ждёт решения владельца по основному PR.

<a id="d1-h066"></a>

## D1-H066 — RR04.0 · hosted DeepSeek preflight

- D1 / Арсен → D2, D3, D4, D5, D6. Срез 12 декабря 2026 ALMT. Локальная ветка `codex/skillswap-rr04-hosted-live-ai` от `4f828378144cb5dfaddd87f966d4287fa1bea311`. Применимый head содержится в манифесте локального пакета. Публикации нет. Draft PR #99 и main сохраняют собственный процесс.
- D2/D4: Match, Plan и Companion/Board сохраняют действующие клиентские контракты. Hosted доступ вычисляется из разрешённого подтверждённого аккаунта; отдельный allowlist регистрации сохраняет текущее состояние. При hosted Plan контекст старой цели соглашения не отправляется автоматически. D3/D5: свидетельство доступа — существующая серверная сессия, проверенный email и явное добавление существующего ID в roster AI. Никаких новых приглашений.
- D6: новые параметры `SKILLSWAP_HOSTED_AI_ACCOUNT_IDS` и `SKILLSWAP_HOSTED_AI_CALL_LIMIT` передаются через серверный Config Var после согласования. Кандидат использует существующую таблицу лимитера. Проверены 464 Vitest, три локальных браузерных сценария, формат, lint, typecheck и production build.
- Heroku остаётся v9 в Demo Mode, ключ отсутствует. Платных запросов в RR04.0 нет. Владелец проверяет биллинг и согласует размещение патча. E11 и Student Pilot сохраняют отдельную приёмку.

### D1-H066 — подготовка отдельного PR после G11

- База нового Draft PR — `main` после #99 на `f04b6012f89be177e83ad0c67e6a4bd4c7953d02`. Исходный `65966cc0f7bcf033c15823441e865bd8b5713795` в ancestry рабочей ветки. Схема, миграции, дизайн и процесс G11 не меняются.
- Перед допуском: полный CI, отдельное согласование интеграции и только Demo Mode при размещении. Биллинг использует peak cache-miss input и полный completion, включая reasoning внутри этого итога. Неизвестный model/usage удерживает резерв. D2/D4 проверяют наследуемые Live/fallback метки, D3/D5 — roster и проверенный аккаунт, D6 сверяет результаты CI и параметры выкладки.


<a id="d1-h067"></a>

## D1-H067 — RR04.1 · контракт Match и проверяемые результаты Board

- D1 / Арсен → D2, D4, D6. База `36a4c7d0e09a04fc0652fc00e966e8c6460f0bbd`, ветка `codex/skillswap-rr041-live-default`. Актуальный head и полный CI сверяются по PR этой ветки.
- D2: `findDemoMatches` валидирует требуемые поля `skill` и `focus`, использует null при отсутствии уровня и канонизирует однозначное совпадение навыка. Партнёры вычисляются на сервере по фактическому каталогу. Неизвестные поля провайдера отбрасываются. Локальный подбор распознаёт имя навыка перед точкой в середине предложения.
- D4: POST `/api/demo/companion` сохраняет публичную форму ответа и порядок Board Preview → подтверждение → shared write. Для flowchart провайдер возвращает отдельное ожидаемое наблюдение. После Zod оно становится последним узлом. В инструкции разделены исходный вариант, изменённое свойство и локальный override. Последние факты пользователя имеют приоритет, прошлый ответ передаётся с происхождением и только для своего аккаунта.
- D6: схема БД, workflow, лимитеры и бюджет не меняются. Исторический локальный FAIL RR01.2, неполный результат Board RR01.3 и 2 PASS / 3 FAIL на Heroku v12 остаются доказательствами. Причина отказа отдельного поля RR04.0 неизвестна, отклонённый ответ не сохранён. Для следующего smoke требуется отдельное согласование владельца. При пяти ранее использованных попытках предлагаем абсолютный cap 10 на тот же один аккаунт и сохраняем накопительный $1.


<a id="d1-h068"></a>

## D1-H068 — RR04 Final · Selective Live

- D1 / Арсен → D2, D4, D6 и Hosted Showcase. База `288d6c881ae1cefccf1c40980e074392a1668c09`, ветка `codex/skillswap-rr04-selective-live`. Точный head и CI опубликованы в карточке PR этой ветки.
- D2/D4: сервер проверяет `SKILLSWAP_HOSTED_AI_FEATURES=match,learning-plan` и проверенный аккаунт до кэша и платного резерва. AI Match и план по согласованному уроку используют DeepSeek. Companion остаётся локальным. Для произвольных уточнений и AI-схем доступна явная подсказка об ограничении. Ручная Shared Board, синхронизация и сохранение используют прежний маршрут. Без доступа к обоим разрешённым функциям клиент видит доступный ему режим.
- D6: настройки только серверные. Для развёртывания нужны отдельное решение владельца и успешный main CI. Предоставляем `SKILLSWAP_AI_MODE=live`, тот же подтверждённый аккаунт, `SKILLSWAP_HOSTED_AI_FEATURES=match,learning-plan` и `SKILLSWAP_HOSTED_AI_CALL_LIMIT=20`. Сохраняются оба дневных счётчика, бюджет $1 и 10 использованных попыток. Тарифный резерв платится только после допуска. Миграций нет.
- Hosted Showcase: один согласованный запрос SwiftUI в AI Match. При ошибке или задержке показать проверенный RR04.1 ответ со скриншота и отметить время записи. Для защиты не использовать незавершённые Live follow-up и AI Board. Showcase Data сохраняет собственный процесс.
- Архив RR04.0 и RR04.1 сохраняет 2 PASS / 3 FAIL и 2 PASS / 1 PARTIAL / 2 FAIL соответственно. E11 и учебные ограничения открыты.

<a id="d1-h069"></a>

## D1-H069 — самостоятельная регистрация Student Pilot

- D1 / Арсен → D3, D5, D6. База `ceefdf2a26aaa0a0c6fa9d544ae8cfa87cfd2e34`, ветка `codex/skillswap-public-registration`. Точная ревизия и проверки связаны с PR хотфикса.
- D3 и D6. `SKILLSWAP_HOSTED_SIGNUP=public` открывает регистрацию в hosted course. По умолчанию действуют прежние приглашения. Better Auth по-прежнему требует подтверждение почты до входа. В дополнение к HTTP rate limits действует общий лимит десять новых попыток за 15 минут на существующих атомарных счётчиках PostgreSQL. Тексты EN/RU/KK трактуют нейтральный ответ об отправке как условный.
- D5 и D6. Новые аккаунты получают обычную роль. Не требуется миграция. Начальные SkillCoins, изоляция hosted от rehearsal и отдельный allowlist Selective Live используют действующие серверные контракты. Проверки включают регистрацию, отказ до верификации, лимиты и приём письма без записи адресов или токенов в диагностику.

<a id="d1-h070"></a>

## D1-H070 — Selective Live для новых аккаунтов

- D1 / Арсен → D2, D3, D4, D6. База `7920fd0abb03bf262e61f185e9095faf7082c365`, ветка `codex/skillswap-new-account-ai`. Ревизия и проверки опубликованы в PR.
- D2/D3/D4. Во время публичной hosted-регистрации сервер допускает подтверждённые аккаунты, созданные с даты `SKILLSWAP_HOSTED_AI_NEW_ACCOUNTS_SINCE`. Явный список продолжает действовать. AI Match и Learning Plan используют тот же допуск в интерфейсе и API, до резерва. Companion и Board сохраняют локальное поведение.
- D6. Значение для hosted `2026-12-12T06:54:03Z`, время открытия публичной регистрации в v22. Неверное значение или закрытая публичная регистрация оставляют только явный допуск. Счётчики, дневные ограничения, бюджет $1, общий предел 20 и модель остаются прежними. Миграций и новых платных тестов нет.

<a id="d1-h071"></a>

## D1-H071 — Mobile Real User Acceptance hotfix

- D1 / Арсен → D2, D3, D4, D6. База `2884010eb136eac5502bac09ed5e46d81101279b`, ветка [codex/mobile-acceptance-hotfix](https://github.com/Arsench1kk/SkillSwap/tree/codex/mobile-acceptance-hotfix). Ревизия и результаты связаны с PR.
- D2 и D6. AI Match распознаёт варианты Excel на EN/RU/KK и возвращает профиль из текущего каталога с фактическим названием навыка. Match добавляет `invalid_response` к причинам локального результата. Тип метаданных события расширен. Допуск к Live, квоты, бюджет и приватность запросов остаются прежними.
- D3 и D4. Profile Studio допускает три непересекающихся интервала на день. Пустой день имеет видимое действие добавления. Тип времени, хранение, Asia/Almaty и правила предложений остаются прежними. Миграция БД не нужна.
- D6. DNS, Resend, Showcase Data и hosted allowlist остаются прежними. Перед выпуском повторите проверку на физическом iPhone. Для отдельного разрешения Live прежнему верифицированному аккаунту используйте точечный допуск с действующими лимитами.

<a id="d1-h071"></a>

## D1-H071 — provenance and acceptance for Grafana analytics

- D1 → D2, D6. [PR #113](https://github.com/Arsench1kk/SkillSwap/pull/113), исходные четыре коммита D2 и D2-H005 сохранены. Дополнение опирается на head `88d10a6813801c807fca053374acbf4d18493b5e` и main `d4d635ac0bd2d20a58f81e508c39f3c23e03c9f0`; новый head и CI фиксирует карточка PR.
- D2 владеет настройкой продуктовых показателей, подтверждением когорты и времени начала наблюдений, интерпретацией и академическими доказательствами. Проверь границы Asia/Almaty, фильтрацию Showcase/QA и собственный аккаунт Grafana перед получением Viewer.
- D6 и D1. Новые серверные параметры `SKILLSWAP_METRICS_REAL_ACCOUNT_IDS` и `SKILLSWAP_METRICS_REAL_SINCE` включают только подтверждённую когорту. Bearer и read-only exporter сохранены. Grafana получает одну SQL-выборку на refresh. Оригинальный технический dashboard и алерты приватные. Миграций нет. Публичный dashboard использует отдельный продуктовый JSON.
- Развёртывание требует отдельного согласия владельца после CI. Проверки охватывают wallet/profile/account identity, дедупликацию, calendar DAU/MAU, исключения, неполное происхождение и зрелость retention. [Методика и rollout](../../product-demo/MONITORING.md).


## D1-H072 — Academic Grafana evidence

- D1 → D2 and D6. Follow-up to D2-H005 for the Final Exam. The source branch is codex/grafana-academic-overview, based on a2efd9c after PR #114. D2 remains the owner of metric interpretation and verified participant evidence.
- Scope covers additive product aggregates in the existing monitoring exporter, targeted PostgreSQL tests and the academic Grafana model. No schema change. The endpoint and private technical dashboard retain their existing contract.
- D2 and D1 validate the documented QA subset and private roster evidence using [Monitoring](../../product-demo/MONITORING.md). The academic dashboard uses fixed aggregate queries. D6 reviews CI, env documentation and the release evidence.

### D1-H072 update — exclusion-based dashboard default

- D1 → D2 and D6. [PR #116](https://github.com/Arsench1kk/SkillSwap/pull/116), updated on top of the calendar diagnostics in main. The primary Grafana panels use the new observed series listed in [the monitoring guide](../../product-demo/MONITORING.md). Existing verified student series still require the approved roster.
- D2 can now demonstrate registered accounts and qualifying activity without maintaining an inclusion list. Retain the provenance caveat and the dated historical report. D6 checks the monitoring tests and full CI before deployment. Technical dashboard queries and migrations are outside this change.

### D1-H072 update — dashboard naming

- D1 → D2 and D6. The dashboard labels are **SkillSwap · Product Analytics** and **SkillSwap · System Monitoring**. Use the UID-based links in [Monitoring](../../product-demo/MONITORING.md). **Verified User Analytics** refers to the verified student cohort. PromQL, source attribution and metric definitions have the existing contract.

## D1-H073 — Final Exam acceptance

- D1 → D2, D3, D4 and D6. Candidate branch `codex/final-exam-hotfix` from production source `e43fa3d09acffda459095d1c5634ba3f7c0c5b69`. It includes the original PR #116 commit `7d1455c` and retains #114/#115. The draft PR records the exact candidate and CI.
- D3/D4. First Chapter draft validation and published profiles now share the per-day, weekly and overlap rules. The draft can be empty before the user enters availability. Existing offer calculations, times in Asia/Almaty and the wallet contract continue to apply.
- D6. The landing uses the existing locale and the actual session for its primary CTA. Server text and interactive chapter labels share one source. The public catalog route provides signed-out browsing. Student and reviewer shell logos follow their workspace. Browser verification uses isolated loopback PostgreSQL and no paid AI.
- D2. The academic extension is the already reviewed code from #116. Academic cohorts still require verified roster evidence and QA labels still require a documented subset. The technical dashboard stays private. An authorized Grafana session is required to verify actual panels after release. No schema migration is included.
- No merge, hosted rollout or hosted configuration change is authorized by this handoff. D4 owns the original-case retest for #115. Recheck the exact main revision and CI after an approved merge.

## D1-H074 — Full AI Recovery

- Арсен / D1 → D2, D4, D5, D6. Ветка `codex/ai-recovery` от `672d47e7221d6e69d156ee7c85b2aa3c4b7f863d`. Точный SHA и CI сверяются в одном Draft PR.
- D2 / D4: прежние маршруты Match, Offer, Learning Workspace, Companion, Board и Library. Новый тарифный режим включает только перечисленные допущенные функции. Переключатели `match`, `learning-plan`, `learning-next`, `learning-assistant`, `companion`, `board` независимы. Local fallback сохраняет атрибуцию. Публикация схемы оставляет последнее слово участнику.
- D5 / D6: режим `SKILLSWAP_HOSTED_AI_USAGE_POLICY=product` допускает подтверждённый email. Суточные лимиты 100/1000, полночь по Алматы, до шести стартов за минуту и один запрос к провайдеру одновременно на аккаунт. Бюджет $20 сохраняет накопленный расход. Предыдущий режим smoke и его счётчик остаются для изолированной приёмки. Миграций и новых аналитических событий нет.
- Контролируемые Live-запросы идут из локальной среды с `data_origin=rehearsal`. PROD-флаги и ledger остаются прежними до согласованной выкладки. Перед включением каждого флага учесть отдельные результаты функций из отчёта приёмки.
