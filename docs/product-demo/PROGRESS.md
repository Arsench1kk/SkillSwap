# SkillSwap product demo progress

Updated 2026-12-09. Branch `codex/product-demo`. Baseline checked at
`bd9de9282db79e857128a632c3e1748f213e3a46`, GitHub `main` and the supplied
atlas source. E00 and E01 are complete. E02 is in progress.

| Task | Status | Verified result |
| --- | --- | --- |
| E00.1 Checkout | PASS | New attached worktree at the GitHub base. The previous local branch, its edits and audit output were preserved. No app diff against the audit SHA. |
| E00.2 Baseline | PASS | Migrated fresh PostgreSQL and seeded the existing synthetic pilot. Chromium loaded 13 route/width combinations with expected statuses, zero horizontal overflow and zero page/console errors after excluding the intentional 404. Captured seven screenshots. |
| E00.3 Reuse | PASS | [Screen matrix](SCREEN_MATRIX.md) reconciled against all 110 audit IDs. Route, handler, data and new behavior boundaries identified. |
| E00.4 Durable scope | PASS | Master plan copied verbatim. Root and nested instructions, product scope, design scope, decisions, runbook and acceptance tracker added or updated. |
| E00.5 Demo mode | PASS | Chose separate PostgreSQL and Better Auth browser contexts. Existing two-account pilot journey passed. Demo-specific agreements and fixtures still need implementation. |
| E01.1–3 Product and economy | PASS | [Decisions](DECISIONS.md) record the positioning, amounts, settlement cases, dispute rules, prototypes modes and analytics definitions. The exact expiry and dispute durations remain adjustable pending E06. |
| E02.1 Visual direction | IN_PROGRESS | Prepare one review board. Consult the E0 landing handoff as visual provenance. |
| E02.2–4 Connected first slice | IN_PROGRESS | Owner authorized coordinated E02 landing, shell and translation changes in this demo worktree on 2026-12-09. Shared ownership outside E02 remains subject to the team plan. |
| E03–E11 | TODO | Follow master-plan dependencies. All demo acceptance cases A01–A26 remain open. |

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

## Next

Complete E02's landing-to-workspace transition and review the real desktop and
phone browser states. The existing signed-out pilot preview uses unsaved sample
content and its notification and demo meeting actions remain placeholders.
See the [runbook](DEMO_RUNBOOK.md) for isolated start and verification commands.
No production data, live integrations, deployment or remote publication were used.
