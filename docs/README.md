# SkillSwap documentation

## Current release

The canonical site is [skill-swap.app](https://skill-swap.app). Heroku v9 was released on 12 December 2026 at 05:07 ALMT. The accepted source is [`4f828378144cb5dfaddd87f966d4287fa1bea311`](https://github.com/Arsench1kk/SkillSwap/commit/4f828378144cb5dfaddd87f966d4287fa1bea311), with application tree `fb8e33ad081271fa9a98a4aea545fec787409157` under `apps/web`. Heroku records a separate Git transport commit beginning `0a0f4a55`. The site is public up to the landing and account entry points. New accounts require a maintainer invitation and verification. Hosted AI is in Demo Mode. [Integration PR](https://github.com/Arsench1kk/SkillSwap/pull/99) · [RR03 source CI](https://github.com/Arsench1kk/SkillSwap/actions/runs/48902329851).

RR03 completed the reduced device QA scope with hosted Chromium and separate local Chromium and Firefox Board checks. RR04, testing with 3–5 real target students, remains pending. Physical Android and Safari Board have outstanding verification, and some clients on an iPhone hotspot experienced DNS failure. ET-L1, E11 and final academic acceptance are open. GitHub integration and the proposed `v2.0.0` technical prerelease have separate maintainer decisions. This record describes Heroku v9 and stays valid if integration adds documentation to `main`.

## Operations

- [Getting started and test commands](../README.md#getting-started) and [web app operations](../apps/web/README.md). The [environment template](../apps/web/.env.example) lists the local and hosted settings.
- [Application architecture and persistence](product-demo/ARCHITECTURE.md) and [deployment runbook](product-demo/release-readiness-01/DEPLOYMENT_RUNBOOK.md). The original readiness report records the earlier RR02 deployment and its limitations.
- [DNS and device evidence](product-demo/release-readiness-02/PUBLIC_ACCESSIBILITY.md) and [release checks](product-demo/release-readiness-01/RELEASE_GATE_MATRIX.md). Dated evidence keeps its original revision.
- [Course rehearsal and defense](product-demo/DEMO_RUNBOOK.md), [acceptance protocol](product-demo/ACCEPTANCE.md), and [product scope and ownership](product-demo/TEAM_PLAN.md). Review legacy pilot operations separately via the [launch index](launch/README.md).

## AI verification

[RR01 Live smoke](product-demo/release-readiness-01/LIVE_DEEPSEEK_SMOKE.md) documents the initial structured-output rejection. [RR01.1 recovery](product-demo/release-readiness-01-1/ROOT_CAUSE.md) and the [D1 journal](launch/handoffs/D1_ARSEN.md) record later verification of isolated Live requests, including a plan, Companion and a Board proposal. The hosted v9 application uses Demo Mode. Review generated material before use. No new paid AI requests were required for GitHub finalization.

## Academic and team evidence

[Original context](context/00_READ_ME_FIRST.md) · [A6 scope and validation](context/A6_REQUIREMENTS_AND_SCOPE.md) · [Historical pilot UX specification](UX_SPEC.md) · [Historical launch audit](launch/AUDIT_2026-11-04.md) · [Course screen mapping](product-demo/SCREEN_MATRIX.md) · [Contribution log](product-demo/CONTRIBUTION_LOG.md) · [Author handoffs](launch/HANDOFFS.md).

The product-demo and launch documents preserve decisions for different phases. Earlier analytics dashboard plans record their original scope. The owner removed the dashboard from the current product scope, while keeping base diagnostic events. Synthetic rehearsals and automated checks belong to technical verification. RR04 supplies student pilot evidence.

## Showcase

The [README gallery](../README.md#product-showcase) uses original application captures of Landing, Home, Marketplace, Learning Workspace, Board and Wallet. Capture sources and revision are recorded in [showcase provenance](showcase/README.md).
