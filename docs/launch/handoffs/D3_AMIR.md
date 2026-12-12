# D3 — Амир: исходящие передачи

Файл ведут Амир и его агент. [Общий протокол](../HANDOFFS.md).
Перед работой прочитать все авторские журналы и записи с адресатом `D3` или
«все». Свой журнал не является единственным источником входящих изменений.

## Исходящие передачи

<a id="d3-h001"></a>

## D3-H001 — подтверждение встречи и очередь приглашений наставника

- Пакет D3 / Амир. Изменение подготовлено Codex по запросу в пакете D3.
  Адресаты: D1, D2, D4, D5, D6. Проверено 3 декабря 2026, Алматы.
- [Feature PR №50](https://github.com/Arsench1kk/SkillSwap/pull/50) объединён
  в `main` 5 декабря 2026. [Merge commit](https://github.com/Arsench1kk/SkillSwap/commit/260d7d97abdfab176b359cf9e8e47b936c5aec11).
  Ветка `codex/d3-mentor-ux`, head
  `c97fd055fe9f3d0d26d609a6cb2ea7a0daf45b24`, база
  `bc43c4fd110ab1e8b6613d3c9484d02a4871852d`. Запись доставляется
  через [docs-only PR №51](https://github.com/Arsench1kk/SkillSwap/pull/51).
- База и зависимости: D1-H019/H020 для записи и выдачи встречи, D1-H032/H042
  для действующих брифов и маршрутов кабинета, D1-H041 для EN/RU/KK.
  D2-H002 — существующий подход L3 к показу сохранённой встречи по R07.
- Контракт: `apps/web/src/domain/mentor-brief-page.ts` читает
  `sessions.starts_at` по тому же `match_id`. В confirmed-проекции
  `confirmedTime` заменяет предложенное время, а `showSessionLinkNote`
  разрешает подсказку R07 для действующей встречи с сохранённым началом.
  Без начала отображается `accountSessionTimeUnavailable`. Отмену и
  истечение окна R07 отражают существующие состояния.
  `listAccountMentorInvitations` возвращает действующие `unanswered`
  первыми по ближайшему эффективному сроку; для равных сроков и истории
  сохраняется исходный порядок. Только `answered` получает
  `proposedSlotAt` для отображения слота. Права и токены прежние.
- D6: при ревью сверить EN/RU/KK для `briefWaitingForLearnerTitle` и
  `briefScheduledTime`; нейтральный текст R07 переиспользует
  `requestConfirmedMessage`. D2 — для сведения, существующий L3 не меняется.
- D1/D4/D5: согласовать отдельное решение, если нужно сохранить чтение
  ожидания или действия наставника после `answerBy`. Сейчас приватная
  ссылка может истечь, пока ученик ещё может подтвердить сохранённый слот.
  Правки этого PR сохраняют сроки, ручную выдачу и исключение
  `slot_proposed` из `mentor_no_reply`.
- Проверки: 14 профильных Vitest и 10 Playwright на отдельной PostgreSQL;
  форматирование, typecheck и строгие RU/KK прошли. Lint без ошибок с
  двумя прежними предупреждениями для `_`. [CI PR №50](https://github.com/Arsench1kk/SkillSwap/pull/50/checks).

<a id="d3-h002"></a>

## D3-H002 — D3-01 Auth: шаги «уже вошли» и «ссылка сброса недействительна»

- Автор: D3 / Амир, изменение подготовлено Claude Code в пакете D3.
  Адресаты: D1, D6. Проверено 12.12.2026, Алматы.
- Статус: Draft [PR #103](https://github.com/Arsench1kk/SkillSwap/pull/103)
  в `codex/product-demo` для [#72](https://github.com/Arsench1kk/SkillSwap/issues/72). Ветка
  `codex/d3-redesign/s02-auth`, код на `65ea966f32af9fb8261db30f0e2a2927431c4921`.
- База и зависимости: `codex/product-demo` @
  `2e9483c3c7ee1884fcb49d3eaddd486bdb0107c6` (D1-H050). Пересечение с
  Draft [#98](https://github.com/Arsench1kk/SkillSwap/pull/98) @
  `6be4b638587b88c8b44638321bdd20ef5f5a5f7d`: оба меняют
  `apps/web/components/auth-concept.tsx` и каталоги строк. Правки D3 не
  трогают `<main>`/шапку, которые меняет #98 (P06), конфликт ожидается
  только текстовый, в соседних строках.
- Контракт: `apps/web/components/auth-concept.tsx` — новый проп
  `linkError` (`AuthConcept`); `/reset-password` передаёт
  `error=INVALID_TOKEN` от Better Auth. Login/signup читают
  `authClient.useSession()` и при действующей сессии показывают шаг
  «Continue / Sign out» вместо формы. Better Auth, handlers,
  `src/lib/auth.ts`, схема и маршруты не менялись.
- Строки (D6): новые ключи `authResetUnavailableTitle`, `authSignedInTitle`,
  `authSignedInText` (плейсхолдер `{name}`), `authSignedInContinue`,
  `authSignedInSwitch`, `authSignOutError` в `messages/en.ts` и
  `src/i18n/translations.ts` (RU/KK) — отдельный коммит
  `795552a`. Нужна вычитка RU/KK владельцем каталога.
- Действие получателя: D6 — вычитать/принять ключи. D1 — учесть при
  rebase #98; e2e, которые открывают `/login` или `/signup` уже
  авторизованной учёткой, теперь видят шаг «You’re already signed in».
- Проверки: eslint по изменённым файлам, `tsc --noEmit`, `i18n:check`
  (missing production 0), Vitest `src/i18n` 20/20. Playwright Chromium
  (Node 24, Postgres 17 в Docker): `e2e/onboarding.spec.ts` 10/10;
  `home`, `public-pages`, `release/account-journey`,
  `learner/confirmed-request`, `account/pearl-shell`,
  `account/demo-profiles` — пройдены, в т. ч. в Demo Mode с
  `skillswap_demo_*`. `home.spec.ts:41` падает в Demo Mode и на чистой
  базе `2e9483c` одинаково (ожидает гостевой каталог) — не связано.

<a id="d3-h003"></a>

## D3-H003 — D3-02 Onboarding: обязательные поля и ошибки рядом с полем

- Автор: D3 / Амир, изменение подготовлено Claude Code в пакете D3.
  Адресаты: D6, D2 (для сведения). Проверено 12.12.2026, Алматы.
- Статус: Draft [PR #108](https://github.com/Arsench1kk/SkillSwap/pull/108)
  в `codex/product-demo` для [#73](https://github.com/Arsench1kk/SkillSwap/issues/73). Ветка
  `codex/d3-redesign/s03-onboarding`, head
  `cd2cceaa0690f42bdc2687d69fe930ccdfd02d35`.
- База и зависимости: `codex/product-demo` @
  `2e9483c3c7ee1884fcb49d3eaddd486bdb0107c6` (D1-H050). С Draft #103
  (D3-01) общих файлов нет. Draft #98 @ `6be4b638…` меняет середину
  первого теста `e2e/account/demo-profiles.spec.ts`, а сценарий D3-02
  добавлен в конец файла. Ожидается только соседнее текстовое слияние.
- Контракт: `apps/web/app/demo/profile-editor.tsx` (`DemoProfileEditor`).
  Пропы, `onSaved`, PUT `/api/demo/profile`, схема
  `src/contracts/demo-profile.ts` и маршруты не менялись. Форма теперь
  `noValidate` и проверяет шаги сама. Доступные имена полей прежние.
- Строки (D6): ключи `demoProfileWindowRequired`,
  `demoProfileRequiredMark`, `demoProfileRequiredNote`,
  `demoProfileOptionalDetails`, `demoProfileFinishHint` (EN/RU/KK) находятся
  в D3-файле `apps/web/app/demo/demo-onboarding-copy.ts` по образцу
  `demo-exchange-copy.ts`. Общие каталоги не менялись.
- Действие получателя: D6 — вычитать RU/KK и при желании перенести ключи
  в общий каталог. D2 — Home не менялся, профиль после сохранения
  передаётся прежним `onSaved`.
- Проверки: **локально не выполнялись** — у исполнителя нет Node.js.
  Lint, typecheck, Playwright и снимки 360/1440 ожидаются из CI PR #108 и
  повторного прогона D3. Новый e2e-сценарий описан в PR.

## Прочитанные и применённые передачи

- D2-H002 @ `29e81b1f409e21933c3ff39b3879409d519182b7` — reviewed в PR №50.
  Проверены источник сохранённого времени и условия отображения инструкции R07.
- D1-H050 @ `2e9483c3c7ee1884fcb49d3eaddd486bdb0107c6` — adopted: база
  D3-01 (D3-H002). Выход #72 в Shell не менялся, сценарий прошёл.
- D1-H051 / Draft #98 @ `6be4b638587b88c8b44638321bdd20ef5f5a5f7d` —
  reviewed: P06 (вид course Auth) и P03 (контейнер профиля) не дублируются в
  D3-01; пересечение в `auth-concept.tsx` описано в D3-H002. 12.12.2026.
- D1-H050 @ `2e9483c3c7ee1884fcb49d3eaddd486bdb0107c6` — adopted: база
  D3-02 (D3-H003). 12.12.2026.
