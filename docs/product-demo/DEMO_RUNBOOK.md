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
