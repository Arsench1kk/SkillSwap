# SkillSwap demo runbook

## E00 baseline

Run from `apps/web`. Use a local PostgreSQL cluster independent of any pilot or
audit database. The examples below match the E00 environment (PostgreSQL 16,
Node 22, npm 10, PostgreSQL on `127.0.0.1:55467`). Choose unused ports if these
are occupied.

```sh
npm ci
demo_pg_dir=$(mktemp -d)
initdb -D "$demo_pg_dir/postgres" -U skillswap --auth-local=trust --auth-host=trust -E UTF8
pg_ctl -D "$demo_pg_dir/postgres" -l "$demo_pg_dir/postgres.log" -o "-h 127.0.0.1 -p 55467 -k $demo_pg_dir" -w start
createdb -h 127.0.0.1 -p 55467 -U skillswap skillswap_demo_baseline
createdb -h 127.0.0.1 -p 55467 -U skillswap skillswap_demo_test
createdb -h 127.0.0.1 -p 55467 -U skillswap skillswap_demo_vitest_test

export DATABASE_URL=postgres://skillswap@127.0.0.1:55467/skillswap_demo_baseline
export TEST_DATABASE_URL=postgres://skillswap@127.0.0.1:55467/skillswap_demo_test
export SKILLSWAP_DATA_ORIGIN=rehearsal
export BETTER_AUTH_SECRET="$(openssl rand -hex 32)"
export BETTER_AUTH_URL=http://localhost:3119
export NEXT_PUBLIC_APP_URL=http://localhost:3119
export AUTH_DEV_SKIP_EMAIL_VERIFICATION=true
export NEXT_TELEMETRY_DISABLED=1
unset RESEND_API_KEY

npm run db:migrate
npm run db:seed:rehearsal
npm run db:test:prepare
npm run dev -- --hostname 127.0.0.1 --port 3119
```

The baseline can be opened at `http://localhost:3119`. On E00, the audit copy's
installed dependencies matched the base lockfile and were copied into the
worktree. The repository's documented clean-install command is `npm ci`. The
baseline seed creates deliberately fake pilot rows. It does not create a complete
course fixture or demo logins.

Use Playwright Chromium for the focused legacy browser tests. Stop the baseline
dev server first because two Next dev servers in the same worktree contend for
the same directory. These tests start their own server and create accounts and
pilot fixtures. Give Vitest a fresh database to keep queue tests independent.

```sh
E2E_PORT=3120 npm run e2e -- e2e/account/workspace-auth.spec.ts e2e/public-token-routes.spec.ts e2e/release/account-journey.spec.ts --workers=1
npm run lint
npm run typecheck
TEST_DATABASE_URL=postgres://skillswap@127.0.0.1:55467/skillswap_demo_vitest_test npm run db:test:prepare
TEST_DATABASE_URL=postgres://skillswap@127.0.0.1:55467/skillswap_demo_vitest_test npm run test:db
```

Stop your dev process when finished. To stop only the cluster started above,
keep its original directory path and run `pg_ctl -D "$demo_pg_dir/postgres" -m fast -w stop`.
Do not point any test or seed command at another environment. The test database
has its own name guard. When a fresh rehearsal is needed, start another isolated
cluster. In-app reset and named SWAP/LESSON, compensation and growth fixtures
belong to the later gates in the [master plan](../../SKILLSWAP_MASTER_PLAN.md).

## Defense-mode target

Use separate browser contexts for participant A, participant B and the demo
admin. Keep the success, compensation and lesson examples in separate fixtures.
Use deterministic matching, simulated payments and the local meeting room with
external integrations off. The order of scenes and contingency recording are in
[section 13](../../SKILLSWAP_MASTER_PLAN.md#13-сценарий-защиты--готовый-к-репетиции).

## E03 persistent profile rehearsal

Use a separate local database named `skillswap_demo` or one prefixed
`skillswap_demo_`. The demo profile routes require an explicit local port,
`SKILLSWAP_PRODUCT_DEMO=true` and `SKILLSWAP_DATA_ORIGIN=rehearsal`. Use a
localhost URL with host, port and database in the authority and path.

```sh
createdb -h 127.0.0.1 -p 55467 -U skillswap skillswap_demo_e03_test
export DATABASE_URL=postgres://skillswap@127.0.0.1:55467/skillswap_demo_e03_test
export TEST_DATABASE_URL="$DATABASE_URL"
export SKILLSWAP_PRODUCT_DEMO=true SKILLSWAP_DATA_ORIGIN=rehearsal
export AUTH_DEV_SKIP_EMAIL_VERIFICATION=true NEXT_TELEMETRY_DISABLED=1
export BETTER_AUTH_URL=http://localhost:3121 NEXT_PUBLIC_APP_URL=http://localhost:3121
export BETTER_AUTH_SECRET="$(openssl rand -hex 32)"
unset RESEND_API_KEY
npm run db:test:prepare
node --import tsx scripts/demo/seed-profiles.ts
npm run dev -- --hostname 127.0.0.1 --port 3121
```

Open `http://localhost:3121/demo`. Create synthetic accounts in two separate
browser contexts. Set up a teach-and-learn profile, opt in to publication,
search for it from the second account, save it, and hide it from the first
account. Confirm that the saved result disappears after the next search. With
the same environment and running server, run
`E2E_REUSE_SERVER=1 E2E_PORT=3121 npm run e2e -- e2e/account/demo-profiles.spec.ts`.

## Defense candidate

The course path uses an isolated database, simulated checkout and a local
meeting room. Set `SKILLSWAP_AI_MODE=demo` to run with no external provider. Before the defense, start the dedicated local PostgreSQL cluster as
described above. Run the following from `apps/web` on that machine.

```sh
export BETTER_AUTH_SECRET="$(openssl rand -hex 32)"
export SKILLSWAP_REHEARSAL_PASSWORD="$(openssl rand -hex 16)"
export BETTER_AUTH_URL=http://localhost:3124 NEXT_PUBLIC_APP_URL=http://localhost:3124
export SKILLSWAP_PRODUCT_DEMO=true SKILLSWAP_DATA_ORIGIN=rehearsal
export AUTH_REQUIRE_EMAIL_VERIFICATION=false NEXT_TELEMETRY_DISABLED=1
export SKILLSWAP_AI_MODE=demo DEEPSEEK_API_KEY=''
unset RESEND_API_KEY AUTH_EMAIL_FROM
sh scripts/demo/new-rehearsal.sh defense_1 55467
export DATABASE_URL=postgres://skillswap@127.0.0.1:55467/skillswap_demo_rehearsal_defense_1
npm run build
npm run start -- --hostname 127.0.0.1 --port 3124
```

Keep the generated rehearsal password in the same local terminal and enter it
only in the prepared synthetic account sign-ins. Open
`http://localhost:3124/demo?view=launch` in each browser profile. Use Arsen and
Aisha for the successful SWAP, Aruzhan and Mira for the disputed SWAP, Daniyar
for the one-way Excel lesson and the separate demo reviewer for disputes and
analytics. Each pair starts with 320 SC including the 20 SC profile reward.
The bonus brings both successful SWAP wallets to 330 SC. In the disputed
fixture the one confirmed performer reaches 420 SC and their partner 220 SC.
The matched catalog marks illustrative profiles without credentials and offers
selection of a sign-in-capable partner in the same list.

For a new run, use a unique suffix in `new-rehearsal.sh` and point a new server
at the printed URL. This creates a fresh database and seeds only that database.
It never clears a pilot or previous rehearsal database. The reset is an
operator preparation command, with no public in-app destructive action.
Use independent browser profiles or fresh browser contexts to avoid reusing
cookies across rehearsals.

The [defense talking points](DEFENSE.md) provide the live order. If the live
server is unavailable, use the captured screenshots while explaining that
this is recorded evidence. The older visual reference is illustrative.

## Live AI rehearsal

On the presentation computer, set `DEEPSEEK_API_KEY` in the local server
environment or the ignored `apps/web/.env.local` file. Restart the rehearsal
server with `SKILLSWAP_AI_MODE=live`. The same Demo Mode option is available in
each recommendation panel. Keep the `demo` setting for every automated run,
including runs on a machine with a configured key.

Use Arsen Demo in AI Match. Enter “I can teach Python and want to learn how to
design a mobile interface and build a clickable prototype.” Select Live AI and
submit. Check the live source, the interpreted skill, the goal-specific
exercise, and Aisha's reciprocal card. From that card, open the exact profile
or the existing SWAP draft. The result does not schedule or move coins.
Select Demo Mode to rehearse the same exchange without network access. For a
stable offline scene, name Figma in the goal.

Learning assistant lives on Home. Before confirmation, either participant can
generate a 45-minute plan from their session room. After confirmation, the
learner can request practice suggestions there or after saving feedback.
A learning note is optional for those two actions. The app sends only the
typed learning text and applicable skill labels to DeepSeek. Stored agreement
goals, reviews, identity and wallet data stay in the application.

A live attempt uses `deepseek-flash` and declines to follow redirects. The
provider timeout is 6.5 seconds. Each call is capped at 650 output tokens,
five provider attempts per account and 30 across the rehearsal in a 15-minute
window. A validated response is cached per account for up to ten minutes.
The adapter makes no automatic paid retries. Blank, bad or unavailable
responses select the local path with a visible source. The pricing page
lists $0.30 per million uncached input tokens and $1.20 per million output
tokens at peak for Flash as checked on 9 December 2026. The provider reports
actual usage and may change its rates. See [DeepSeek models and pricing](
https://api-docs.deepseek.com/quick_start/pricing/).

## E10.1 · Repeat the defense

Use the `new-rehearsal.sh` command above with a unique suffix. Keep the AI
provider off with `SKILLSWAP_AI_MODE=demo` and `DEEPSEEK_API_KEY=''` for the run.
The seed prepares the five synthetic students and one reviewer. Their matching
profiles share Monday availability from 17:00 to 19:00, Kazakhstan time.
Open Launch in separate browser profiles. Choosing a different persona uses
normal sign-out and sign-in. Keep the password in your local environment.

- In an Arsen–Aisha SWAP, choose two different suggestions at least 45 minutes
  apart. If rehearsing an exception, mark it on the proposal and acknowledge
  it on the recipient's screen before accepting. The same choices work for a
  new database without hand-editing rows.
- Demonstrate a no-show after a genuinely elapsed rehearsal slot. For a live
  defense on a fresh database, show compensation without the separate no-show
  flag or show the recorded no-show evidence. The flag is only available for
  an eligible past slot.
- Use a fresh rehearsal for the actual defense. The running QA rehearsal may
  contain completed agreements, synthetic moderation decisions and simulated
  top-ups. The [defense script](DEFENSE.md) describes the ordered scenes and the
  [gap matrix](E10.1_GAP_CLOSURE.md) records outstanding evidence.

## Review scope

The commands above exercise the functional demo baseline. Keep the rehearsal
database separate from Playwright and Vitest databases. Generate a new rehearsal
suffix for a repeat run. See the [architecture](ARCHITECTURE.md) for the runtime
boundary and the [acceptance record](ACCEPTANCE.md) for checked scenarios.
Visual acceptance of E10.1 and the final E11 defense on the owner's device
remain open.
