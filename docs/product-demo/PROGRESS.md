# SkillSwap product demo progress

Updated 2026-12-09. Branch `codex/product-demo`. Baseline checked at
`bd9de9282db79e857128a632c3e1748f213e3a46`, GitHub `main` and the supplied
atlas source. The v2 functional foundation is implemented and has local
rehearsal evidence. The owner has not accepted the E10.1 visual result.
E11 remains open. Further redesign is paused. The next landing and visual
identity and the six-person work split are separate team decisions.

| Task | Status | Verified result |
| --- | --- | --- |
| E00.1 Checkout | PASS | New attached worktree at the GitHub base. The previous local branch, its edits and audit output were preserved. No app diff against the audit SHA. |
| E00.2 Baseline | PASS | Migrated fresh PostgreSQL and seeded the existing synthetic pilot. Chromium loaded 13 route/width combinations with expected statuses, zero horizontal overflow and zero page/console errors after excluding the intentional 404. Captured seven screenshots. |
| E00.3 Reuse | PASS | [Screen matrix](SCREEN_MATRIX.md) reconciled against all 110 audit IDs. Route, handler, data and new behavior boundaries identified. |
| E00.4 Durable scope | PASS | Master plan copied verbatim. Root and nested instructions, product scope, design scope, decisions, runbook and acceptance tracker added or updated. |
| E00.5 Demo mode | PASS | Chose separate PostgreSQL and Better Auth browser contexts. Existing two-account pilot journey passed. Demo-specific agreements and fixtures still need implementation. |
| E01.1–3 Product and economy | PASS | [Decisions](DECISIONS.md) record the positioning, amounts, settlement cases, dispute rules, prototypes modes and analytics definitions. The exact expiry and dispute durations remain adjustable pending E06. |
| E02.1 Visual direction | PASS | One shared design direction for eight views, including the separate partner profile. Independent review passed. Fixed mobile funnel alignment, SC labels and the illustrative match intent. |
| E02.2–4 Connected first slice | PASS | Landing → course workspace → sample catalog. Better Auth signup and login use the same shell. Locale, fixtures and controls were verified in the browser. |
| E03 | PASS | Verified profile onboarding, editing, public search, saves and visibility across two browser contexts. |
| E04–E05 | PASS | Browser verified a grounded local match, a reloadable offer preview, one-way fallback, and idempotent simulated checkout. |
| E06 | PASS | Verified versioned terms, both protected session confirmations, atomic reserves, settlement and admin adjudication. |
| E07 | PASS | Stored conversations, linked unread notifications, one feedback per participant and consent-gated public aggregates verified. |
| E08–E09 | PASS | Referral and feedback rewards credited once. The protected dashboard changed with a real confirmation and kept seeded data distinct. |
| E10 | PASS | Two fresh automated rehearsals, four viewport widths, three languages, production build, and isolated reset verified. |
| E04/E07/E09 follow-up | PASS | DeepSeek interpreted an implicit Figma goal in one live browser request. The exact profile, draft, local matching, lesson guidance and learning progress were verified. |
| E10.1 polish | FUNCTIONAL CHECKS PASSED · VISUAL NOT ACCEPTED | [Gap matrix](E10.1_GAP_CLOSURE.md), Chromium recheck, scheduling, settlement and analytics. Visual sign-off remains with the owner. |
| E11 | IN_PROGRESS | Local candidate and talking points are available. Final live rehearsal on the defense device and owner acceptance are pending. |

## Baseline verification

- `npm run lint` exited 0 with two existing unused-variable warnings.
- `npm run typecheck` and `npm run build` passed. The dev server reported an
  existing CSS `@theme` warning.
- Targeted Playwright passed 24 tests for account auth, private links and a
  two-account search/request/session/feedback journey. The run used the existing
  operator fixture path. Real email delivery and external Meet joining were not
  exercised.
- `npm run test:db` passed all 392 tests on a separate fresh database. Running it
  after Playwright on the same database initially failed the 50-item pending
  verification queue assertion. The [runbook](DEMO_RUNBOOK.md) uses a fresh
  database for each suite.
- Evidence is in the original checkout at `output/product-demo/e00/`. Both
  audit sources are in `output/pdf/skillswap-ui-audit-2026-12-09/`. These local
  artifacts remain outside Git. The supplied atlas has 114 pages covering 110
  screen states. Route evidence is in `routes.json`.
- Reuse references include D2-H002 and D3-H001. Their implementation and docs PRs
  #48–#51 were confirmed merged and reachable from the base. PR #16 delivered
  D1-H015 documentation. Its full local artwork bundle is separate from the
  source tree.

## E02 evidence and handoff

- Strict EN/RU/KK coverage, TypeScript and lint passed. Lint reported only the
  prior two unused-variable warnings. The targeted E02 Playwright run passed
  21 checks, including keyboard entry, the auth error paths, signup, session
  reload, sign-out, locale persistence and the legacy request link.
- Browser evidence covers S01, S02, S04 and S05 at 1440, 768, 390 and 360 px with
  no horizontal overflow or browser errors. The review covered hierarchy,
  composition, copy, navigation and small-screen states. The board and app
  screenshots are local in `output/product-demo/e02-visual-reference/` and
  `output/product-demo/e02/` in the original checkout.
- E02-H01 for D1/D2/D6. The isolated demo branch adds an opt-in
  `/signup?entry=demo` and `/login?entry=demo` return path to `/demo`.
  The default auth flow still returns to `/prototype`. New labels are
  represented in all three catalogs. This change has no effect on work based on
  `main`. Keep the two auth destinations distinct if integrating the shell.
  The initial E02 handoff was local. The current branch publication is recorded below.

## E03 evidence and handoff

- The E03 Playwright checks passed at 360 px with separate accounts. A published
  skill appeared in the second account, remained saved after reload, and
  disappeared from saved and guest results after the owner hid it. Guests
  could not read own-profile endpoints or write profiles. Client-supplied
  account IDs and contact details were refused.
- Migration 0019 passed on fresh PostgreSQL and on the baseline rehearsal
  database. The latter kept both existing participant rows. The new seed starts
  with 12 synthetic profiles and adds zero on retry. Strict EN/RU/KK, typecheck
  and lint passed with the existing warnings.
- E03-H01 for D1/D2/D3/D6 and the next demo gates. `demo_profiles.id` is the
  public ID. Server identity comes from Better Auth. The catalog returns only
  published profile fields and per-account save state. `demo_events` uses
  append-only, pseudonymous server-owned records. See the guard and seed in the
  [runbook](DEMO_RUNBOOK.md). These changes are local to this branch.
- The owner authorized the remaining demo gates on the isolated branch on
  2026-12-09. Publication still requires a separate instruction.

## E04–E05 evidence and handoff

- Two integrated Playwright checks passed against PostgreSQL. Local ranking
  recommended Aisha for Figma, interpreted an explicit SQL learning goal
  without treating the teaching skill as the target, and returned no
  invented candidate for an unsupported goal. The linked draft reopened
  after reload. Its slot and settlement actions are E06 work.
- An authenticated account received 300 SC once and a completed profile
  added 20 SC once. Concurrent submissions of the same 100 SC order credited
  only once. Failed and cancelled orders preserved balances. The wallet
  displayed a subsequent checkout and the balance after reload.
- E05-H01 for the exchange and analytics work. `lockWallets` acquires wallet
  locks in owner ID order. Keep reservations and settlements in the same
  transaction as the corresponding state change. Ledger rows are append-only.
  Migration 0020 is demo-only. Checkout and matching are local simulations.
  The branch remains local.

## E06 evidence and handoff

- Two-account checks passed for reciprocal settlement, protected dispute
  resolution, LESSON payment and an agreed cancellation. Both reserves
  remained held after the first reciprocal lesson. Successful reciprocal
  settlement added the limited bonus once. Confirmed one-sided default
  moved only the losing reserve after admin review. Example balances include
  the 20 SC profile reward, so each participant started at 320 SC.
- Concurrent repeat acceptance, stale counteroffer revision and asymmetric
  insufficient funds were checked. A rejected hold left both wallets intact.
- E06-H01 for session, communications, growth and analytics work. Agreement
  permissions are derived from Better Auth. `demo_agreements.lessons` contains
  one or two obligations. Financial actions lock wallets in stable owner order
  and commit with the agreement transition. Admin membership is explicitly
  granted only through the isolated database command. Migration 0021 is local.

## E07 evidence and handoff

- Two separately signed-in browser contexts opened one stored conversation.
  The receiver used the real notification link and the read receipt persisted
  after reload. An unrelated account was denied. Repeated feedback submission
  kept the original score and only opt-in numeric aggregates appeared in
  Explore. Free-text feedback remained private.
- E07-H01 for growth and analytics. `demo_reviews` keys feedback by lesson and
  reviewer. Feedback events expose bounded scores and the reviewer role
  without free text. Notifications store a recipient and optional agreement
  and are updated by that recipient only. Migration 0022 is local.

## E08–E09 evidence and handoff

- Verified referral attribution through the real browser signup link, a 50 SC
  credit only after the referred student's first confirmed lesson, and a
  replay-safe 10 SC feedback reward. Migration 0023 adds the referral record.
- The analytics API denied non-admins. A fresh confirmed lesson increased the
  current-run count by one. Synthetic history remained unchanged across that
  action. Filtering by category/format changed source aggregates. The
  synthetic seed inserted 636 events and inserted zero on retry.
- E09-H01 for defense rehearsal. Admin Analytics reads pseudonymous event
  records. Live events and seeded events use marked datasets. The hypothesis
  calculation illustrates cash flow and uses no real payment data. The
  analytics and growth changes remain local to the demo branch.

## E10–E11 evidence

- Fresh browser rehearsal one passed 35 checks in 52.3 seconds. Rehearsal two
  passed 37 checks in 28.8 seconds using the production build. Browser
  requests off localhost were blocked in the second run's course scenario
  contexts. Both runs used fresh PostgreSQL databases.
- Production build, lint, TypeScript and strict EN/RU/KK coverage passed. The
  isolated Vitest run passed all 394 tests. Lint retained the two known
  pilot-domain warnings. Dev mode can still emit the existing Tailwind
  `@theme` warning.
- The second run caught build-time auth origin drift and the default production
  signup limit during rapid isolated testing. Browser auth now uses the
  current origin. The guarded demo-only signup and login limits remain
  bounded. Rechecked after both fixes and after the 360 px navigation revision.
- The standalone rehearsal preparation created 17 profiles, five named
  student accounts and a separate reviewer. Repeated fixture seeding is
  safe. The presentation server was verified at `http://localhost:3124`.
  The named student signed in and saw 320 SC, the separate reviewer opened
  Analytics, and an invalid route returned the branded 404.
- Local runtime screenshots and compact Playwright logs are under
  `output/product-demo/e10/` in the original checkout. See the
  [acceptance matrix](ACCEPTANCE.md), [runbook](DEMO_RUNBOOK.md) and
  [defense talking points](DEFENSE.md).
- [D1-H044](../launch/handoffs/D1_ARSEN.md#d1-h044--course-demo-integration-branch)
  records the cross-team scope and migration boundary. It is available in
  this local branch. Publishing it still needs authorization.

## Live AI and learning follow-up

Implementation `fbc391b` on `codex/product-demo`. Home presents the real lesson
progress, upcoming session and wallet values. Live AI extracts the skill and
intent. The application derives compatible partners and available formats
from the published catalog, then links the chosen ID to a profile and draft.
The student can correct the interpreted skill. The assistant, lesson plan and
post-lesson practice panels work on explicit requests. Matching analytics show
live and fallback counts within the existing dataset selector.

- One paid DeepSeek Flash request in the real browser flow returned HTTP 200.
  The goal described a clickable mobile prototype without naming Figma.
  DeepSeek selected Figma, inferred beginner level, and returned a specific
  practice exercise. The grounded match opened the prepared Aisha profile and
  an authenticated SWAP draft. Checked at 1440 and 360 px. The demo recorded one
  live request and one corresponding result. The browser made no vendor call.
- The final production build, TypeScript, lint, and EN/RU/KK release catalog
  checks passed. Lint reported the two existing warnings. All 402 unit and
  database tests passed. DeepSeek tests stub the provider and exercise schema
  failures, caching, per-account isolation and budget behavior.
- Playwright verified 38 browser cases in aggregate. The final production
  suite passed 37 cases, and the remaining onboarding case passed separately
  after scoping its Figma locator to the visible goal link. The final run used
  a fresh local database with both catalog and analytics fixtures and forced
  Demo Mode. The participant contexts blocked external browser traffic.
- The built-in browser was unavailable in this chat. Visual QA used Playwright
  Chromium and the existing design reference. The first inspection identified
  a long desktop form and results below the first viewport. The final build
  puts skill and mode side by side on desktop and focuses the results when
  ready. Mobile retains a one-column form, a visible recommendation source,
  readable slot text and the existing sidebar controls. No new asset or
  dependency was required for these changes.
- Screenshots and verification logs are under `output/product-demo/deepseek/`
  in the original checkout. `live-verification.txt` corresponds to the one
  paid run. `offline-final.txt` and `profile-final.txt` record the 37 + 1
  browser results. Scanning 79 browser build artifacts found no DeepSeek
  credential. The finished presentation candidate is running locally at
  `http://localhost:3125/demo?view=launch`.
- [D1-H045](../launch/handoffs/D1_ARSEN.md#d1-h045) documents the coordinated
  changes. The branch and coordination record are local. Publishing is pending.

## Owner review

The release candidate offers validated DeepSeek intent alongside the
deterministic Demo Mode. Checkout and meeting access are explicitly simulated.
The protected dashboard separates synthetic history from the current run.
Reset creates a new isolated database. The live provider check covered AI
Match. Learning assistant, session plans and post-lesson recommendations were
verified offline, with the shared provider adapter covered by mocks. Final E11
acceptance on the actual presentation device is still awaiting the owner.

## E10.1 · Product polish

E10.1 follows the independent review at `aff46bd`. It updates Landing,
onboarding, the personal dashboard, marketplace, AI matching, agreement
scheduling, wallet, learning, analytics and the course launch flow. Applying
migration 0024 adds private lesson materials and demo profile review. The
isolated repository worktree contains the implementation and documentation.
The original checkout holds the local screenshot evidence outside Git.

See the [gap matrix](E10.1_GAP_CLOSURE.md), [runbook](DEMO_RUNBOOK.md) and
[defense script](DEFENSE.md). E11 is open pending owner acceptance and a
rehearsal on the defense device.

Team review is available in [Draft PR #58](https://github.com/Arsench1kk/SkillSwap/pull/58).
The handoff is recorded in [D1-H046](../launch/handoffs/D1_ARSEN.md#d1-h046).

## SkillSwap 2.0 · общая база

[PR #95](https://github.com/Arsench1kk/SkillSwap/pull/95) объединён в `codex/product-demo` на `14af74d6a0e26f43930a418f12300ae25dba1bc1`. Дерево merge совпало с проверенным `0c4eb9d4c68a6884aa6e564839407bee810fae8d`. GitHub отметил #91, #59 и #94 как включённые. D1-02 открывает утверждённый Hero, 3D-обмен и Circle of Trust на `/`. Сохранились Demo Mode, Login и Signup. Shell использует Better Auth, серверные reviewer permissions, Wallet и Notifications.

В [CI кандидата](https://github.com/Arsench1kk/SkillSwap/actions/runs/48357214480) прошли все четыре задания. Playwright выполнил 100 проверок и пропустил 17. В Chromium проверены учебные аккаунты, лендинг 1440/390/360, статичный fallback, reduced motion, настоящие CTA, Pearl Flow, переключение языка и выход. [#72](https://github.com/Arsench1kk/SkillSwap/issues/72) — выход по существующей сессии после перезагрузки. [#75](https://github.com/Arsench1kk/SkillSwap/issues/75) — локализованный unavailable state и отсутствие данных скрытого профиля. D1 принял оба узких изменения. Остальная работа по #72 и #75 остаётся за D3.

Проверенный снимок публикуется как [`skillswap-2.0-team-baseline`](https://github.com/Arsench1kk/SkillSwap/tree/skillswap-2.0-team-baseline) после [CI целевой ветки](https://github.com/Arsench1kk/SkillSwap/actions/workflows/ci.yml?query=branch%3Acodex%2Fproduct-demo). D6 ведёт полное покрытие Source Sans 3 для EN/RU/KK, локализацию художественного текста и расширенную браузерную проверку. E11 открыт. [Запуск](../../README.md) · [Дизайн-система](DESIGN_SYSTEM.md) · [Журнал вклада](CONTRIBUTION_LOG.md) · [D1-H050](../launch/handoffs/D1_ARSEN.md#d1-h050).

## Production-quality prototype · порядок P01–P06

Основной путь показа проходит через AI Match, Home, Explore, профиль, предложение, занятие и Wallet. Лендинг, Pearl Flow App Shell и экономика остаются действующими. [P01 · AI Match](https://github.com/Arsench1kk/SkillSwap/issues/71) · [Учебная комната](https://github.com/Arsench1kk/SkillSwap/issues/80).

Product Analytics отложен до заключительного этапа. В [backlog #83](https://github.com/Arsench1kk/SkillSwap/issues/83) остаются два наблюдения аудита: фильтр SWAP обнуляет статистику Matching, а метрика времени до первого урока может выбрать повторный урок внутри окна. Текущие события и расчёты этого раздела сохранены.

Работа P01–P06 опубликована в [Draft PR #98](https://github.com/Arsench1kk/SkillSwap/pull/98) на базе `codex/product-demo`. Пять состояний Home, профиль и Explore, календарь с выбором двух слотов, учебная комната, Wallet и course Auth проверены на локальной production-сборке. Playwright прошёл 18 целевых проверок с учебными данными. Один согласованный live-запрос DeepSeek определил Figma и открыл реальный учебный профиль и черновик SWAP. Планы и помощник проверены в Demo Mode, адаптер покрыт моками. Chromium использовал локальный Source Sans 3 для EN/RU/KK, включая казахский алфавит.

E11 открыт. На заключительном прогоне нужны устройство защиты, языковая вычитка, проверка email-сценариев с настроенным провайдером и репетиция двух участников на чистой БД. Пополнение и комната занятия явно обозначены как симуляция. [Журнал вклада](CONTRIBUTION_LOG.md) · [D1-H051](../launch/handoffs/D1_ARSEN.md#d1-h051).

## Part III · кандидат к независимой приёмке

Владелец принял Part II.1 на `8ae44dd`. Draft PR #99 продолжает Part III. Изменения и границы описаны в [PART_III_REVIEW.md](PART_III_REVIEW.md), передача команде — [D1-H056](../launch/handoffs/D1_ARSEN.md#d1-h056). E11 остаётся открытым.

Подготовлен защищённый профиль будущего размещения. Проверки, стоимость и условия льгот указаны в [DEPLOYMENT_READINESS.md](DEPLOYMENT_READINESS.md). Product Analytics Dashboard исключён из плана, события и логи сохраняются.

## Part III.1 · Community & Identity Refinement

Продолжение Part III от `dea9e54` в Draft PR #99. Границы уточнений и сценарии независимой приёмки описаны в [PART_III_1_REVIEW.md](PART_III_1_REVIEW.md). E11 открыт.

## Part IV · First Connection & Trust

Кандидат на базе принятого Part III.1 `430f8dd` остаётся в Draft PR #99. Контракты, сценарии и границы указаны в [PART_IV_REVIEW.md](PART_IV_REVIEW.md). E11 открыт.
