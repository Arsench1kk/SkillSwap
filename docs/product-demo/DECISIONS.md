# SkillSwap product demo decisions

| ID | Date | Decision | Reason and P0 effect |
| --- | --- | --- | --- |
| E00-D01 | 2026-12-09 | Build on `codex/product-demo` from GitHub `main` at `bd9de92`. Apply the master plan to the demo. | The current default branch matches the supplied audit commit. The existing local checkout has work in progress. Preserve its files and use an attached worktree. Pilot evidence and procedures remain reference material for legacy flows. |
| E00-D02 | 2026-12-09 | Use a dedicated local PostgreSQL database, Drizzle and Better Auth. Run as two separately signed-in synthetic participants and a separately authorized demo administrator. | A server-backed database gives both browser contexts the same records and verifies access and persistence. Keep the Playwright database separate. Use local matching, simulated checkout, a local session room and stored notifications without external credentials. |
| E00-D03 | 2026-12-09 | Defer a file-backed storage adapter unless PostgreSQL blocks delivery. If needed, use server-owned persistent state behind the same app API. | Browser-only state cannot support shared outcomes across independent accounts. PostgreSQL successfully ran locally during E00. |
| E01-D01 | 2026-12-09 | Serve students in Almaty and Astana who can offer a practical skill and need help with another one. Use the plan's positioning, “Teach what you know. Learn what you need.” | A 45-minute lesson is the basic unit. SWAP offers two reciprocal lessons with returned guarantees on completion. LESSON offers one lesson with a transfer of SkillCoins. |
| E01-D02 | 2026-12-09 | Adopt the plan's proposed economic values below as configurable demo defaults. Put the values in one server-owned configuration before the E05 wallet connects to these rules. | Accepted offers snapshot their price or guarantee. Wallet, offers, checkout and growth surfaces read the same values. These are working assumptions for the prototype. |
| E01-D03 | 2026-12-09 | Two confirmations are required per lesson. A dispute or a missed execution deadline freezes remaining reserves until adjudication. | A report cannot transfer a deposit. Cancellation before any verified lesson can return the reserve under the agreed cancellation rules. Partial delivery requires an agreed reschedule or adjudication. The offer expiry, fulfillment deadline and dispute window are separate server-owned parameters. Exact demo durations are open before E06. |
| E01-D04 | 2026-12-09 | Validate the P0 journey in an isolated rehearsal. Separate synthetic history from current-run events and label the matching, checkout and meeting modes. | Use the [plan's priority table](../../SKILLSWAP_MASTER_PLAN.md#12-приоритеты-не-расширять-бесконечно) and [analytics hypotheses](../../SKILLSWAP_MASTER_PLAN.md#9-product-analytics--смысл-предмета-а-не-красивый-фейковый-dashboard). Advanced AI, premium and calendar work are later scope. Real payments, cash-out, production email and video are outside the course demo. |
| E04-D02 | 2026-12-09 | Add opt-in requests to DeepSeek V4.1 Flash through the guarded course server, while keeping local matching and the entire local exchange path available. | JSON Output is validated by Zod against current catalog skills. The app calculates compatibility and owns identity, scheduling and SkillCoins. Mode and fallback are tracked on matching events. Checkout stays in the existing explicit simulation and analytics stays local. |

## Economy defaults for E05–E08

| Operation | Working value and condition |
| --- | --- |
| Welcome | 300 SC once per new account |
| Profile completion | 20 SC once after teach/learn levels and availability are present |
| SWAP guarantee | 100 SC per participant, reserved atomically on mutual acceptance |
| LESSON price | 100 SC, reserved by the learner and transferred once after confirmation |
| Successful SWAP bonus | 10 SC per eligible participant, at most two award-bearing swaps per person and one with the same pair in seven days |
| Referral | 50 SC to the referrer once per invited student after that student's first confirmed lesson, up to three rewards in 30 days. Self-referrals are ineligible. |
| Feedback reward | 10 SC once after the first eligible substantive review, independent of rating |
| Simulated checkout | 100 SC for 500 ₸, 300 SC for 1,500 ₸, or 600 SC for 3,000 ₸ |
| SWAP and LESSON commission | 0 SC |

The acceptance fixtures below start with 300 SC each and exclude unrelated rewards.
Values are available / reserved. Both reciprocal lessons must be confirmed before
ordinary SWAP settlement. Each settlement, reward and top-up is idempotent.

| Fixture | A | B |
| --- | --- | --- |
| Proposed SWAP | 300 / 0 | 300 / 0 |
| Accepted SWAP, including after the first confirmed lesson | 200 / 100 | 200 / 100 |
| Both complete and qualify for the bonus | 310 / 0 | 310 / 0 |
| Both complete, bonus caps reached | 300 / 0 | 300 / 0 |
| A completes, B's failure confirmed by an administrator | 400 / 0 | 200 / 0 |
| B completes, A's failure confirmed by an administrator | 200 / 0 | 400 / 0 |
| Both cancel before delivery, or adjudication confirms neither fulfilled | 300 / 0 | 300 / 0 |
| Dispute pending | 200 / 100 | 200 / 100 |
| A reserves 100 SC for one lesson from B | 200 / 100 | 300 / 0 |
| LESSON completed | 200 / 0 | 400 / 0 |
| LESSON cancelled before delivery or eligible for refund | 300 / 0 | 300 / 0 |

Available and reserved balances are nonnegative integers. Reserve and release
preserve the owner's total. Transfers preserve total supply. Rewards and successful
simulated top-ups issue SC once. Failed authorization, insufficient funds, expiry
before acceptance and unsuccessful checkout preserve balances. Use the plan's
WUSL definition and report confirmed sessions and rating coverage separately.

## Demo timing defaults

E06 uses a 48-hour offer window, a 14-day slot horizon and a 48-hour confirmation
window after the last scheduled lesson. These apply to the isolated course
demo. Participants can open a simulated room before the scheduled time for
the defense. A missed confirmation deadline preserves the reserve for review.
The existing pilot windows continue to govern legacy private links.

## E10.1 decisions for the handoff

| ID | Decision | Consequence |
| --- | --- | --- |
| E10.1-D01 | Schedule against both published calendars and already booked lessons. | A slot outside regular hours needs an explicit proposal and recipient acknowledgement for that revision. Existing bookings still block a collision. |
| E10.1-D02 | Store lesson plans and follow-up guidance privately per participant. | Reviews are private by default. Consent can contribute scores to public aggregates. A demo skill review and profile report go through the reviewer queue. |
| E10.1-D03 | Separate synthetic analytics, observed rehearsal events and financial projections. | A reviewer records verified no-show separately from a dispute. The scenario calculator displays hypothetical gross revenue, costs and contribution. |
| E10.1-D04 | Publish the functional baseline for review and pause further redesign. | The visual result and E11 remain open. The next landing, visual identity and six-person work split are separate decisions. |
