# SkillSwap demo acceptance

These are final P0 checks from the [master plan](../../SKILLSWAP_MASTER_PLAN.md).
A route rendering or an old pilot test cannot pass a new demo acceptance case.
Record the fixture, actual result, evidence path and checked commit when each
case is run. Evidence is scoped to the local release-candidate rehearsals.
Prepared profiles start at 320 SC because the separate 20 SC profile reward
was enabled. All reserve, transfer and compensation deltas match the master
plan's 300 SC example.

| ID | Scenario | Status | Actual / evidence / commit |
| --- | --- | --- | --- |
| A01 | Открыть Landing, Try demo, signup, invalid login, login | PASS | The landing CTA opens Demo. Real signup reaches the shared workspace. Invalid login keeps the form and shows its error. |
| A02 | Новый аккаунт, reload, повторный login | PASS | A fresh owner has 300 SC. Reload and repeated operations keep one welcome grant. |
| A03 | Заполнить teach/learn, изменить навык, claim/reload | PASS | Profile onboarding persists; a second account can find the skill after publication. The profile credit remains one 20 SC entry. |
| A04 | Поиск Figma, category/city, mutual-only, saved, no result, retry | PASS | Search, city, skill direction, category, availability, mutual match, saved, empty and retry are exercised across profile and course browser checks. |
| A05 | A вводит Python→Figma, выбирает Б; повтор без API | PASS | A live goal without the skill name resolves to Figma, produces a specific exercise and opens the exact published partner and SWAP draft. Demo Mode produces a grounded Figma result, SQL gives LESSON, and unsupported goals are empty. `fbc391b`. |
| A06 | A отправляет SWAP, Б открывает и принимает | PASS | A browser sends the offer and the second account accepts it. Both 320/0 wallets become 220/100 and two lesson rooms open. |
| A07 | Б counteroffers, A подтверждает новую версию | PASS | A counteroffer makes the prior revision fail. Accepting the current version creates the agreed reservation. |
| A08 | Одновременные принятия, нехватка у одной стороны, двойной клик | PASS | Repeat acceptance and asymmetric insufficient funds neither duplicate nor partially reserve coins. |
| A09 | Первый урок подтверждён, второй ещё нет | PASS | After one confirmation both accepted-wallet reserves remain 100 SC. |
| A10 | Оба урока подтверждены обоими участниками, reload | PASS | The second confirmation releases both holds and adds the bonus once. Both reloadable wallets show 330/0. |
| A11 | Повторный бонус после лимита | PASS | A repeated swap by the same pair returns guarantees without minting another bonus. |
| A12 | Отмена до исполнения/decline/expiry | PASS | Mutual pre-delivery cancellation refunds. Forced expiry rejects acceptance with no reserve. |
| A13 | A подтвердил свой урок; Б не исполнил; открыть dispute, попытаться штрафовать без решения | PASS | A participant report keeps both guarantees held. A participant cannot resolve the dispute or move the funds. |
| A14 | Админ подтверждает одностороннее нарушение Б, повторить решение | PASS | Separate reviewer confirms default in both directions. Repeat resolution preserves the settled result. |
| A15 | Partial cancel/dispute/both failed | PASS | Attempted cancellation after one lesson is denied. Verified joint default returns both guarantees. |
| A16 | A резервирует и завершает LESSON за 100 SC с Б | PASS | One-way lesson requires one confirmation and moves 100 SC to the teacher exactly once. |
| A17 | LESSON отменён до исполнения | PASS | Mutual cancellation of a scheduled LESSON returns the learner's reserve and leaves the teacher's wallet unchanged. |
| A18 | Simulated topup 100 SC: success, refresh, повтор; отдельный fail/cancel | PASS | A replayed 100 SC order mints once. Declined and cancelled orders preserve balances. |
| A19 | Qualifying referral + reward, повтор/самоприглашение | PASS | Real signup follows the invite, the first confirmed lesson credits 50 SC, and repeated feedback claim preserves the 10 SC award. |
| A20 | A отправляет сообщение, Б открывает notification, отвечает | PASS | The partner opens the persisted message from a notification. Reload retains the thread and read state. |
| A21 | Открыть Upcoming session, завершить через demo room, дать feedback | PASS | Teacher starts and delivers, learner confirms, and feedback saves once. Public profile contains only opted-in scores. |
| A22 | Попытка чужого доступа к профилю (hidden), кошельку, договору, admin/resolve | PASS | Hidden profiles disappear from saved and public results. Guest writes, foreign records and non-admin review are denied. |
| A23 | Analytics current run до/после нового подтверждения; synthetic toggle, filter | PASS | Admin switches datasets and the current-run lesson increments by one. Synthetic history stays labeled and separate. One observed live match appears under matching activity. |
| A24 | 1440/768/390/360, EN/RU/KK core, keyboard, navigation/back | PASS | Chromium checked core views at 1440/768/390/360. Keyboard navigation and EN/RU/KK persistence verified. |
| A25 | Reset изолированного демо, заново полный прогон; внешние интеграции недоступны | PASS | Separate fresh databases support both rehearsals. The offline run blocks external browser requests. |
| A26 | Legacy recovery/report/token/cancel smoke и 404 | PASS | Legacy recovery and private request, session, feedback and report smoke checks pass. Invalid paths continue to return an unavailable state. |
| A27 | Разобрать учебную цель, составить план, получить следующий шаг и открыть прогресс | PASS | The offline browser flow opens the Home assistant with the keyboard, chooses a catalog skill, generates a plan in a scheduled lesson, opens recommendations after confirmation, and shows learned and taught lesson counts on Home. Provider failures and request limits use mocks. |

## Evidence index

- The DeepSeek browser smoke, final offline browser checks and updated screenshots are in `output/product-demo/deepseek/` in the original checkout. The one paid call exercised AI Match. Other learning panels share its mocked adapter and passed offline UI checks.

- Browser rehearsal logs and Runtime screenshots are under
  `output/product-demo/e10/` in the original checkout.
- The E02 baseline tests cover sign-up, sign-in errors, keyboard entry and
  language, with screenshots under `output/product-demo/e02/`.
- The recorded test files are `e2e/account/demo-{profiles,match-wallet,exchanges}.spec.ts`
  and `e2e/public-token-routes.spec.ts`. The six stage notes are in
  [PROGRESS.md](PROGRESS.md).
- The rehearsal used the current machine and Chromium. A separate defense
  device check and the owner's live acceptance are tracked under E11.

## E10.1 handoff for team review

The A01–A27 results document scoped local functional rehearsals. The E10.1
snapshot `b99540a` passed 39 targeted Playwright tests and 409 Vitest tests
with PostgreSQL. The final Wallet-to-lesson link had its own browser check.
The checkout, DeepSeek fallback and old private-link routes have separate
test evidence. A Chromium visual recheck covered 1440, 768, 390 and 360 px,
plus selected keyboard and locale paths.

**Visual acceptance:** E10.1 has not been accepted by the owner.
**Final acceptance:** E11 is open. A full rehearsal on the owner's defense
device and final sign-off remain pending. The earlier Live AI smoke used
one authorized provider call. This publication made no new DeepSeek calls.
