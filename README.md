# SkillSwap

SkillSwap is a peer-to-peer student learning platform for specific, urgent tasks. Product context, scope, UX, engineering rules and build prompts live at the repository root and in `docs/`.

The Next.js application lives in `apps/web/`. This keeps the product specification and historical context at the repository root without colliding with generated app files.

## Course product demo

See the [master plan](SKILLSWAP_MASTER_PLAN.md),
[current gate](docs/product-demo/PROGRESS.md), and
[local runbook](docs/product-demo/DEMO_RUNBOOK.md) for the separate course
prototype. The team launch instructions below describe the manual pilot.

The runnable rehearsal uses a dedicated local PostgreSQL database. See the
[defense setup](docs/product-demo/DEMO_RUNBOOK.md#defense-candidate) and
[talking points](docs/product-demo/DEFENSE.md).

## Команде и ИИ-агентам — начать здесь

Актуальные задания с именами, порядок параллельной работы и границы файлов:
**[docs/launch/README.md](docs/launch/README.md)**.
Codex: правила в `AGENTS.md`. Claude Code: `CLAUDE.md` импортирует те же правила.
Перед изменениями выберите назначение своего участника; не выполняйте все задачи
одновременно и не меняйте общие файлы без их владельца.

## Run locally

```sh
cd apps/web
cp .env.example .env
docker compose up -d db
npm run dev
```

Useful checks from the repository root:

```sh
npm --prefix apps/web run format:check
npm --prefix apps/web run lint
npm --prefix apps/web run typecheck
npm --prefix apps/web test
npm --prefix apps/web run e2e
```

The app includes accounts, domain tables and migrations, request/private-link
flows, and a partly demo workspace. It is not yet ready for real-user launch.
Follow `docs/launch/PLAN.md` for the manual-pilot team work; `docs/PROMPTS.md` is the
earlier screen-by-screen build sequence. Do not treat hypotheses as findings.
See `apps/web/README.md` for database/auth setup. Run migrations before local use,
and verify a separate test database before commands that create fixtures or seeds.
