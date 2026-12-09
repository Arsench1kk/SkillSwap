# SkillSwap

SkillSwap is a peer-to-peer student learning platform for specific, urgent tasks. Product context, scope, UX, engineering rules and build prompts live at the repository root and in `docs/`.

The Next.js application lives in `apps/web/`. This keeps the product specification and historical context at the repository root without colliding with generated app files.

## Course product demo

The branch `codex/product-demo` contains the functional foundation for the course
prototype. See the [master plan](SKILLSWAP_MASTER_PLAN.md),
[implementation status](docs/product-demo/PROGRESS.md),
[acceptance record](docs/product-demo/ACCEPTANCE.md), and
[current architecture](docs/product-demo/ARCHITECTURE.md). The E10.1 visual
result is awaiting owner approval. E11 remains open.

Use the [local rehearsal setup](docs/product-demo/DEMO_RUNBOOK.md#defense-candidate)
to start Demo Mode on an isolated PostgreSQL database, then open
[Launch](http://localhost:3124/demo?view=launch). The setup creates five synthetic student accounts and
a separate reviewer account. The [defense script](docs/product-demo/DEFENSE.md)
explains the end-to-end flow. The team launch instructions below describe
the manual pilot.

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

For the manual pilot, follow the [team plan](docs/launch/PLAN.md) and the
[web app setup](apps/web/README.md). The historical [build prompts](docs/PROMPTS.md)
describe the original screen sequence. Run migrations before local use and
verify the database target before running fixture or seed commands.
