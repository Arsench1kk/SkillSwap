![SkillSwap — Knowledge grows together](docs/portfolio/SkillSwap.webp)

# SkillSwap 2.0

Imagine a student who teaches Python and wants to learn Figma. A peer wants the opposite. SkillSwap helps university students in Almaty and Astana find each other, schedule both lessons and work on a shared board.

[Open SkillSwap](https://skill-swap.app) · [Architecture](#architecture) · [Run locally](#getting-started) · [Team contributions](#team)

## Product showcase

| Landing | Home |
| --- | --- |
| ![Public SkillSwap landing and its blue koi artwork](docs/showcase/landing.jpg) | ![Signed-in SkillSwap Home with the learning dashboard](docs/showcase/home.jpg) |
| **Marketplace** | **Learning Workspace** |
| ![Marketplace with peer profiles and skill filters](docs/showcase/marketplace.jpg) | ![Participant lesson workspace with the agreed learning goal](docs/showcase/workspace.jpg) |
| **Board** | **Wallet** |
| ![Shared Board with an editable diagram](docs/showcase/board.jpg) | ![Wallet with SkillCoin balance and ledger](docs/showcase/wallet.jpg) |

Screenshots show the running product with synthetic accounts and rehearsal data. [Capture provenance](docs/README.md#showcase).

[Design system](docs/product-demo/DESIGN_SYSTEM.md) · [Search input fix in PR #121](https://github.com/Arsench1kk/SkillSwap/pull/121)

## Live product

The hosted technical pilot runs on **Heroku v27** from [`71fec4ed545ea94b857318093208797f070bfe61`](https://github.com/Arsench1kk/SkillSwap/commit/71fec4ed545ea94b857318093208797f070bfe61). Registration is public and the workspace requires email verification. [Create an account](https://skill-swap.app/signup?entry=demo) or [sign in](https://skill-swap.app/login?entry=demo).

[**v2.0.1 · Mobile & Accessibility Update**](https://github.com/Arsench1kk/SkillSwap/releases/tag/v2.0.1) is the technical prerelease. It improves multilingual Excel recognition and restores availability editing on mobile.

## Product experience

**Teach what you know. Learn what you need.**

- **SWAP.** Two peers agree to teach one lesson each, choose times and confirm each other's completed lessons.
- **LESSON.** A learner books one lesson with a peer using the SkillCoin balance in their account.
- **AI-assisted discovery.** SkillSwap explains suggestions based on stated goals and skills. Students choose a peer and agree on the terms.
- **Collaborative learning.** Each agreement has a private thread, a lesson workspace, a shared Board and optional feedback. The lesson call interface is simulated. External meeting links are supported where configured.
- **Trust.** Students control profile visibility. Reports and disputes go to an authorized reviewer with a recorded decision.

Open Pages expresses reciprocal learning. Satin Pearl and the original blue koi mark carry that identity into the landing page’s Circle of Trust and the Pearl Flow workspace.

## Architecture

```mermaid
flowchart LR
    B["Browser · landing and course workspace"] --> W["Heroku · Next.js App Router"]
    W --> A["Better Auth · account sessions"]
    W --> P["PostgreSQL · Drizzle · agreements, Board and ledger"]
    A --> P
    A --> R["Resend · verification and recovery"]
    W --> D["AI adapter · Selective Live and local fallback"]
    D -. "Eligible Match and Learning Plan requests" .-> L["DeepSeek"]
```

TypeScript, React, Next.js, Tailwind CSS, Zod, Better Auth, PostgreSQL and Drizzle. Vitest exercises domain and database behavior. Playwright covers the browser journeys. Heroku serves the app from `apps/web`. Resend delivers account email. [Architecture and deployment record](docs/README.md#operations).

## AI integration

**Selective Live** is available to verified accounts for AI Match and Learning Plan, subject to the existing attempt and budget limits. The interface identifies the source of each response, including local fallback. Companion provides local guidance. The Shared Board supports manual editing and peer sync. [Release evidence](docs/README.md#ai-verification).

## SkillCoins and trust

SkillCoins are internal credits with **no monetary value**. Checkout is simulated. Accepting an agreement reserves the applicable credits. Completed reciprocal lessons return the SWAP guarantees and may earn an eligible reward. A completed LESSON transfers the reserved price to the teacher. A clean cancellation returns the reserve. Cases such as a disputed no-show go through the existing settlement rules, where an authorized reviewer can compensate an eligible participant. [Wallet and dispute contracts](docs/product-demo/ARCHITECTURE.md).

## Getting started

Use Git, **Node.js 24** with npm, **PostgreSQL 16+** with its command-line tools, and OpenSSL. The example checks out the accepted application source and creates a fresh, loopback-only rehearsal cluster.

```sh
git clone https://github.com/Arsench1kk/SkillSwap.git
cd SkillSwap
git switch --detach v2.0.1
cd apps/web
npm ci

skillswap_pg_dir=$(mktemp -d)
initdb -D "$skillswap_pg_dir/postgres" -U skillswap --auth=trust -E UTF8
pg_ctl -D "$skillswap_pg_dir/postgres" -l "$skillswap_pg_dir/postgres.log" \
  -o "-h 127.0.0.1 -p 55467 -k $skillswap_pg_dir" -w start

export BETTER_AUTH_SECRET="$(openssl rand -hex 32)"
export SKILLSWAP_REHEARSAL_PASSWORD="$(openssl rand -hex 16)"
export BETTER_AUTH_URL=http://localhost:3124 NEXT_PUBLIC_APP_URL=http://localhost:3124
export SKILLSWAP_PRODUCT_DEMO=true SKILLSWAP_DATA_ORIGIN=rehearsal
export SKILLSWAP_HOSTED_COURSE=false AUTH_REQUIRE_EMAIL_VERIFICATION=false
export SKILLSWAP_AI_MODE=demo
unset DEEPSEEK_API_KEY RESEND_API_KEY AUTH_EMAIL_FROM

sh scripts/demo/new-rehearsal.sh readme 55467
export DATABASE_URL=postgres://skillswap@127.0.0.1:55467/skillswap_demo_rehearsal_readme
npm run dev -- --hostname 127.0.0.1 --port 3124
```

The rehearsal script applies `npm run db:migrate` before seeding synthetic profiles and accounts. Visit [the local rehearsal page](http://localhost:3124/demo?view=launch) and use a listed account with the locally generated password. Use a new suffix if you seed again. [Environment variable reference](apps/web/.env.example).

In a second terminal, run these commands from `apps/web`. The test database is separate from the seeded rehearsal.

```sh
export TEST_DATABASE_URL=postgres://skillswap@127.0.0.1:55467/skillswap_test
export BETTER_AUTH_SECRET="$(openssl rand -hex 32)"
export SKILLSWAP_DATA_ORIGIN=rehearsal SKILLSWAP_PRODUCT_DEMO=false
export SKILLSWAP_HOSTED_COURSE=false SKILLSWAP_AI_MODE=demo
unset DEEPSEEK_API_KEY RESEND_API_KEY AUTH_EMAIL_FROM
npm run format:check
npm run lint
npm run typecheck
npm run i18n:check -- --require ru,kk
npm run db:test:prepare
npm run test:db
npx playwright install chromium
npm run e2e
```

Run the opt-in course checks in that test terminal with a disposable demo database.

```sh
export TEST_DATABASE_URL=postgres://skillswap@127.0.0.1:55467/skillswap_demo_course_test
export SKILLSWAP_PRODUCT_DEMO=true AUTH_REQUIRE_EMAIL_VERIFICATION=false
npm run db:test:prepare
DATABASE_URL="$TEST_DATABASE_URL" node --import tsx scripts/demo/seed-profiles.ts
DATABASE_URL="$TEST_DATABASE_URL" node --import tsx scripts/demo/seed-analytics.ts
npm run e2e -- e2e/account/demo-exchanges.spec.ts e2e/account/demo-match-wallet.spec.ts e2e/account/demo-onboarding.spec.ts e2e/account/demo-profiles.spec.ts e2e/account/pearl-shell.spec.ts --workers=2
```

Use the first terminal for a local production build. Stop its dev server before starting the production server on the same port.

```sh
npm run build
npm run start -- --hostname 127.0.0.1 --port 3124
```

After stopping the app and tests, run `pg_ctl -D "$skillswap_pg_dir/postgres" -m fast -w stop`. Keep secrets in your local environment or the hosting secret store. [Web app operations](apps/web/README.md).

## Team

| Team member | Verified work and responsibility |
| --- | --- |
| D1 [Arsen](https://github.com/Arsench1kk) | Product lead and maintainer. Platform, auth, integration, brand, Pearl Flow and hosted release. Led the redesign with Codex. |
| D2 [Ruslan Amrayev](https://github.com/AmrayevRRtr) | Learner request and mentor brief fixes with regression tests. Assigned Home, Marketplace and AI Match, with separate final UI proposals under review. |
| D3 [Amir Raimov](https://github.com/rmvxmir) | Auth recovery and signed-in entry proposal, regression tests and handoff. Owns Auth and Profile acceptance. |
| D4 [Nurlan Askarov](https://github.com/Nurlanaskarov0) | Session lifecycle, feedback and Playwright. Authored the time wheel and offer calendar incorporated into the course workspace. |
| D5 [Togzhan](https://github.com/Togzhan077) | Multilingual pilot work and event CSV export. Owns reviewer workflows and moderation acceptance. |
| D6 [Andrey Kudryakov](https://github.com/zhak0nty) | Test database safety, CI, locale resolution and Next.js upgrade. Owns release QA and localization. |

Assigned scope and implementation credit are recorded in the [contribution log](docs/product-demo/CONTRIBUTION_LOG.md) and [GitHub integration PR](https://github.com/Arsench1kk/SkillSwap/pull/99).

## Project status

Public registration and email verification passed hosted checks before and after the mobile patch. Browser checks covered adding, editing, deleting and saving up to three non-overlapping availability intervals per day. The project owner reported a successful retest on a physical iPhone. [Main CI](https://github.com/Arsench1kk/SkillSwap/actions/runs/48949211469) passed all four jobs, with 510 Vitest passes, 101 Playwright passes and 22 configured skips.

E11, Student Pilot, ET-L1 and final academic acceptance remain open, along with physical Android, Safari Board and hotspot DNS checks. The Product Analytics Dashboard is outside the current scope. The app retains diagnostic events and logs. [Release status and limitations](docs/README.md#current-release).

## Academic context

KBTU Product Analytics course project for **Endterm 2 and Final Exam**. The team used Codex for implementation, integration, tests and documentation. Git history and PRs record the work, and the contribution log distinguishes team assignments from implementation. Browser and hosted QA used synthetic fixtures. Student Pilot evidence is pending. [Documentation index](docs/README.md).
