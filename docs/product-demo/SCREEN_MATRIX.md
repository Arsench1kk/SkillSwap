# SkillSwap screen matrix

The 110 IDs below match the supplied button audit and screen atlas at
`bd9de92`. The disposition describes the course-demo destination. It is a plan
for reuse or replacement, not an implementation result. Screenshots for each
legacy ID are in the atlas. E00 independently captured the public route and
preview samples linked from [PROGRESS.md](PROGRESS.md).

| Atlas IDs | Actual route or workspace view | Demo screen | Disposition | Planned behavior |
| --- | --- | --- | --- | --- |
| 01, 01a | `/` | S01 | Reworked | Replace the pilot value proposition and example. Preserve working entry navigation. |
| 02, 02a | `/login` | S02 | Reused | Keep Better Auth sign-in and wrong-password handling. |
| 03, 04 | `/signup`, `/signup?role=mentor` | S02/S03 | Reworked | Keep account creation and carry the legacy role query as intent if still used. |
| 03a | `/prototype` | S03/S04 | Reworked | The new account goes to onboarding, then Home. |
| 05, 05a, 06, 07 | `/forgot-password`, `/reset-password` | S02/S20 | Reused | Preserve the generic recovery response and token checks. |
| 08 | `/privacy` | S20 | Reworked | Keep existing consent protections and specify demo visibility, data and coin disclosures. |
| 09, 09a, 09b | `/request` | S07/S08 | Legacy | Keep validated private-link request intake. The new composer uses structured offers. |
| 09c | `/request`, `/request/[token]` | S09/S10 | Legacy | Keep the pilot receipt. New proposals show a sent state with a detail link. |
| 10, 10a, 10b | `/mentor/join` | S03/S18 | Legacy | Keep manual review in the pilot. Record teach and learn separately in the demo profile. |
| 11 | `/mentor/profile/[publicId]` | S06 | Reworked | Keep visibility checks and public preview. Offer both lesson formats where eligible. |
| 12 | `/mentor/profile/[publicId]` | S20 | Reused | Hidden profiles remain unavailable without revealing private data. |
| 13 | `/prototype` | S23/S04 | Reworked | Replace guest-only state with the isolated demo entry and shared Home. |
| 14 | `/dev/kit` | Dev kit | Reused | Keep as a development route. |
| 15, 15a, 15b | `/prototype · preview discovery` | S05/S06/S08 | Merged | Carry filters, profile and request entry into the catalog and real composer. |
| 16 | `/prototype · preview requests` | S09/S10 | Merged | Replace the request toast with persisted agreement details. |
| 17, 17a | `/prototype · preview sessions` | S11/S12/S13 | Merged | Open the linked session and its outcome from upcoming and history. |
| 18, 18a | `/prototype · preview profile` | S18 | Merged | Use the persisted account profile for reading and editing. |
| 19 | `/prototype · preview settings` | S20 | Merged | Reuse language and privacy entry points in working settings. |
| 19a, 19b, 19c | `/prototype · preview mentor workspace` | S04/S09/S18 | Merged | Bring mentor Home, invitations and profile into one account shell. |
| 20 | `/prototype · learner Home` | S04 | Reworked | Connect the Home summary to balance, agreements and recommendations. |
| 21, 21a, 21b, 21e | `/prototype · account discovery` | S05/S07 | Reworked | Keep search, empty and retry. Extend the catalog and matching fallback. |
| 21c, 21d | `/mentor/profile/[publicId]` | S06/S21 | Reused | Keep published profile access and the existing report permission boundary. |
| 22 | `/request · mentor preference` | S08 | Legacy | Preserve the preference path. The new offer is sent directly to a selected partner. |
| 23, 23a | `/prototype · learner requests` | S09 | Reworked | List real incoming, outgoing and historical agreements. |
| 24, 25, 26 | `/prototype · learner request details` | S10 | Reworked | Show offer terms, acceptance and reserve. Keep legacy request detail. |
| 27, 27a, 27b, 28 | `/prototype · learner sessions` | S11/S12 | Reworked | Keep upcoming/history and retry patterns. Add linked room and outcomes. |
| 29 | `/prototype · learner profile` | S18 | Merged | Use the unified teach-and-learn profile. |
| 30 | `/prototype · learner settings` | S20 | Reused | Carry language, privacy and sign-out into settings. |
| 31 | `/prototype · mentor Home` | S04 | Merged | Show the same learning and teaching workspace. |
| 32, 32a | `/prototype · mentor invitations` | S09 | Merged | Place inbound agreements in the shared list. |
| 33, 34, 35 | `/prototype · invitation detail` | S10 | Reworked | Keep legacy invitation states. New offers accept or counter current terms. |
| 36, 36a | `/prototype · mentor sessions` | S11 | Merged | Show upcoming and past sessions with the signed-in participant's role. |
| 37, 37a, 38, 38a | `/prototype · mentor profile` | S18 | Reworked | Keep visibility and evidence distinctions in the unified profile. |
| 39 | `/prototype · mentor settings` | S20 | Merged | Use the shared settings screen. |
| 40, 40a, 41, 41a, 42 | `/request/[token]` | S10 | Legacy | Keep private proposal, time updates and confirmation. New terms reserve applicable SC. |
| 43 | `/request/[token]` | S10/S11 | Legacy | Keep missing historical time explicit. |
| 44, 45 | `/request/[token]` | S05/S07 | Legacy | Keep pilot outcomes; offer useful alternatives in demo match results. |
| 46, 47, 48, 49 | `/request/[token]` | S10 | Legacy | Keep prior flow outcomes and apply demo settlements only to demo agreements. |
| 50 | `/request/[token]` | S20 | Legacy | Keep unavailable links private and provide a clear return path. |
| 51, 51a, 51b, 51c, 52, 52a, 53 | `/brief/[token]` | S10 | Legacy | Preserve pilot brief and slot actions. Demo agreement has versioned terms and counteroffers. |
| 54, 55, 56 | `/brief/[token]` | S10/S20 | Legacy | Preserve declined, stopped and expired private-link states. |
| 57, 58, 58a | `/session/[token]` | S12 | Legacy | Keep optional Meet and cancellation flows. New sessions open the local room. |
| 59, 60, 61, 62 | `/session/[token]` | S10/S12/S13/S20 | Legacy | Preserve outcomes and invalid links. Demo no-shows enter the dispute rules. |
| 63, 63a, 64, 65 | `/rate/[token]` | S13 | Reused | Reuse useful and trust scores, the outcome prompt and submitted states. |
| 66, 67, 68 | `/rate/[token]` | S13/S20 | Legacy | Keep the rating window and read-only or unavailable states. |
| 69, 69a, 70 | `/report/[token]` | S21/S20 | Legacy | Keep pilot reports and access checks. Demo adjudication remains protected. |
| 80, 81 | `/prototype · mobile workspace` | S05/S20 | Reworked | Keep drawer and search usable at 360 px across the new shell. |
| 82 | `/request/[token] · mobile` | S10 | Legacy | Keep the confirmed-time state readable at 360 px. |

## Existing UI, handler and data boundary

Paths are relative to `apps/web`. The signed-out `/prototype` demo uses client
examples. The signed-in workspace calls the account routes.

| Legacy UI | Handler or service | Persistence and consequence for reuse |
| --- | --- | --- |
| Login, signup, recovery, role changes | `app/api/auth/[...all]/route.ts`, `src/lib/auth.ts`, `src/lib/account-session.ts` | Better Auth owns users, login sessions, credentials and verification. Keep the server gate and use independent browser contexts. |
| Search, self profile and public profile | `app/api/account/mentors/route.ts`, `app/api/account/mentor-profile/route.ts`, `src/services/profile/{published-mentor-profiles,owned-mentor-profile}.ts` | `account_participants`, `mentor_profiles`, `skill_evidence`. Respect opt-in publication and verification. Teach/learn and catalog filters need demo fields. |
| Request or operator invitation | `app/api/request/route.ts`, `app/api/account/requests/route.ts`, `scripts/operator/match-request.ts`, `src/services/mentor/issue-mentor-brief.ts` | `learner_requests`, `mentor_briefs`, `matches`. The pilot associates a match with one request. Use a separate demo agreement for reciprocal duties and coins. |
| Slot proposal and acceptance | `app/api/brief/action/route.ts`, `app/api/request/status/route.ts`, `src/services/learner/{learner-status-action,request-actions}.ts` | Proposed UTC slot and acceptance on `matches`. Reuse validation and formatting where compatible. Demo counteroffers need term versions and both lesson slots. |
| Session details and outcomes | `app/api/account/sessions/route.ts`, `app/api/session/action/route.ts`, `src/services/sessions/{schedule-session,complete-session,session-outcomes}.ts` | `sessions` holds a pilot match's 45-minute session. Use compatible time and outcome rules. Protect local demo rooms and confirmations by participant. |
| Ratings and reports | `app/api/rating/route.ts`, `app/api/report/route.ts`, `app/api/account/mentor-profile-reports/route.ts` | `feedback`, `reports`, `mentor_profile_reports`, `link_tokens`. Keep private links and rating checks. Financial resolution requires a separately authorized action. |
| Analytics | `src/domain/events.ts`, `src/db/schema.ts`, `src/db/export-events.ts` | Append-only `events` and private export. Course aggregates and event taxonomy are new. Keep raw text and contact details out. |

S07, S14–S17, S19 and S21–S23 require new demo functionality. The legacy
notifications button is a toast. Preview request and meeting actions are
sample UI. The next combined route and action audit is E10.

## Demo routes for rehearsal

The primary demo lives at `/demo`. The authenticated workspace uses the query
views below. Course UIs share one PostgreSQL data source when the guarded demo
environment is enabled. Both the baseline and latest runtime captures remain
local in `output/product-demo/` in the original checkout.

| Screen | Entry | Runtime result |
| --- | --- | --- |
| S01–S02 | `/`, `/signup?entry=demo`, `/login?entry=demo` | New product explanation, demo entry, role-neutral signup and Better Auth return. |
| S03–S04, S18 | `/demo`, `?view=profile` | Profile creation/editing, learning goal shortcut and real signed-in balance. |
| S05–S06 | `?view=explore` | Filterable catalog, inline public profile, safe scores, saved partners and opt-in visibility. |
| S07–S10 | `?view=match`, `?view=offer`, `?view=exchanges` | Explainable local matches, submitted offers, versioned terms, two formats, slot changes and settlement. |
| S11–S13 | `?view=sessions`, `?view=room`, `?view=feedback` | Session state by participant, simulated room, two-sided confirmations and private feedback. |
| S14 | `?view=messages` | Private exchange threads and stored read state. |
| S15–S17 | `?view=wallet`, `?view=rewards` | Real ledger, clearly simulated checkout, eligible feedback and referral awards. |
| S19 | `?view=notifications` | Recipient-scoped list links to messages, agreements and the wallet. |
| S20 | Auth header, profile editor, custom 404 and legacy privacy | Language, sign-out, opt-in profile visibility and unavailable states. |
| S21–S22 | `?view=disputes`, `?view=analytics` | Role-gated resolution and two labeled analytics datasets. |
| S23 | `?view=launch` | Named synthetic rehearsal accounts. New-run reset provisions a separate database. |

## Ownership для редизайна E10.1

Сопоставление атласа и исторические решения выше сохраняются. Для новых PR
использовать актуальные маршруты и владельцев ниже. Новый дизайн готовится
после общего утверждения системы и Shell. Полная матрица файлов — [TEAM_PLAN](TEAM_PLAN.md).

| Экран и фактический маршрут | Владелец UI | Сохраняем |
| --- | --- | --- |
| S01 `/`; автономные концепты вне дерева приложения | D1 | Вход в demo, гостевой путь и оба кандидата до выбора. |
| S02 `/login?entry=demo`, `/signup?entry=demo`, `/forgot-password`, `/reset-password` | D3 | Better Auth, redirect и отказные состояния. |
| S03 `/demo` при отсутствии профиля; `/demo?view=profile` | D3 | Onboarding, двунаправленные навыки и сохранение. |
| S04 `/demo` для профиля с данными | D2 | Реальный Home, активность, рекомендации и Wallet summary. |
| S05 `/demo?view=explore`; S06 `/demo?view=explore&profile=…` | D2 для каталога и контейнера; D3 для контента публичного профиля | Сохранённые, фильтры, opt-in, оценки и состояние недоступности. Перенос профиля отдельным компонентом. |
| S07 `/demo?view=match` | D2 | Подтверждённый навык, grounded match и объяснение источника. |
| S08 `/demo?view=offer`; S09–S10 `/demo?view=exchanges`, `&id=…` | D4 | SWAP/LESSON, terms versions, предложения и резерв. |
| S11 `/demo?view=sessions`; S12 `/demo?view=room&exchange=…&lesson=…`; S13 `/demo?view=feedback` | D4 | Слоты, история, два подтверждения, private learning/feedback и симуляция комнаты. |
| S14 `/demo?view=messages` | D4 | Private thread, права и состояние прочтения. |
| S15–S16 `/demo?view=wallet`; S17 `/demo?view=rewards` | D6 | Ledger, simulated checkout, отдельный reward и referrals. |
| S18 `/demo?view=me`, `/demo?view=profile` | D3 | Свой профиль, навыки, доступность, публикация и репутация. |
| S19 `/demo?view=notifications` | D6 | Recipient deep links, read state и badge через Shell D1. |
| S20 `/demo?view=settings`; `/privacy` как legacy | D3 Settings, D6 локализация/legacy privacy, D1 общий Shell | Настоящие настройки, язык, выход и права. |
| S21 `/demo?view=trust`, `/demo?view=disputes` | D5 | Очередь reviewer, владельцы спора, проверенная неявка/решение и компенсация по текущим правилам. |
| S22 `/demo?view=analytics` | D5 | Reviewer boundary и различие synthetic/history/current/projection. |
| S23 `/demo?view=launch` | D1 | Вход в репетицию через обычную авторизацию, изоляция synthetic данных. |

Для маршрутов `/demo?view=…` нельзя обещать содержание неподходящей роли. Разделы,
требующие demo environment, сохраняют проверку сессии и доступности. Приёмочные
скриншоты отделяют состояние пользователя от иллюстративного контента.
