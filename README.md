# SkillSwap 2.0

SkillSwap связывает студентов, которые могут научить друг друга конкретным навыкам. Next.js-приложение находится в `apps/web`.

**Общая база команды — [`codex/product-demo`](https://github.com/Arsench1kk/SkillSwap/tree/codex/product-demo).** [PR #95](https://github.com/Arsench1kk/SkillSwap/pull/95) объединил утверждённый лендинг и Pearl Flow. SHA принятого снимка задаёт [`skillswap-2.0-team-baseline`](https://github.com/Arsench1kk/SkillSwap/tree/skillswap-2.0-team-baseline). E11 остаётся открытым.

## Локальная репетиция

Понадобятся Git, Node.js 24 с npm, PostgreSQL 16+ с клиентскими утилитами и OpenSSL. Следующий пример использует отдельный кластер с ролью `skillswap` и слушает только loopback. На Windows его можно запустить в WSL.

```sh
git clone https://github.com/Arsench1kk/SkillSwap.git
cd SkillSwap
git switch --track origin/codex/product-demo
cd apps/web
npm ci

skillswap_pg_dir=$(mktemp -d)
initdb -D "$skillswap_pg_dir/postgres" -U skillswap --auth-local=trust --auth-host=trust -E UTF8
pg_ctl -D "$skillswap_pg_dir/postgres" -l "$skillswap_pg_dir/postgres.log" -o "-h 127.0.0.1 -p 55467 -k $skillswap_pg_dir" -w start

export BETTER_AUTH_SECRET="$(openssl rand -hex 32)"
export SKILLSWAP_REHEARSAL_PASSWORD="$(openssl rand -hex 16)"
export BETTER_AUTH_URL=http://localhost:3124 NEXT_PUBLIC_APP_URL=http://localhost:3124
export SKILLSWAP_PRODUCT_DEMO=true SKILLSWAP_DATA_ORIGIN=rehearsal
export AUTH_REQUIRE_EMAIL_VERIFICATION=false SKILLSWAP_AI_MODE=demo
unset DEEPSEEK_API_KEY RESEND_API_KEY AUTH_EMAIL_FROM

sh scripts/demo/new-rehearsal.sh team_1 55467
export DATABASE_URL=postgres://skillswap@127.0.0.1:55467/skillswap_demo_rehearsal_team_1
npm run dev -- --hostname 127.0.0.1 --port 3124
```

Откройте [лендинг](http://localhost:3124/), [приложение](http://localhost:3124/demo) или [Demo Mode](http://localhost:3124/demo?view=launch). Используйте учебные аккаунты, перечисленные на странице подготовки, и локальное значение `SKILLSWAP_REHEARSAL_PASSWORD`. Учётка reviewer выдана отдельному учебному пользователю. Заменяйте `team_1` при создании новой БД. Остановка своего кластера и полный сценарий описаны в [Demo Runbook](docs/product-demo/DEMO_RUNBOOK.md#defense-candidate).

Для production-проверки остановите dev и выполните из `apps/web` с тем же окружением:

```sh
npm run build
npm run start -- --hostname 127.0.0.1 --port 3124
```

## Работа команды

- [Направления D1–D6 и GitHub Issues](docs/product-demo/TEAM_PLAN.md#github-issues), [дизайн-система](docs/product-demo/DESIGN_SYSTEM.md), [dev-only UI Kit](http://localhost:3124/dev/kit/pearl).
- [Правила веток, PR и QA](docs/product-demo/CONTRIBUTION_GUIDE.md), [состояние интеграции](docs/product-demo/PROGRESS.md), [журнал вклада](docs/product-demo/CONTRIBUTION_LOG.md), [журналы передач](docs/launch/HANDOFFS.md). Пилот ведётся по [правилам запуска](docs/launch/PLAN.md).
- Для новой задачи выполните `git fetch origin` и `git switch -c codex/<ваш-код>-<экран> origin/codex/product-demo`. PR направляйте в `codex/product-demo`. Укажите Issue, границы владельца и сценарии проверки.

Запускайте проверки из `apps/web`. Browser E2E требует отдельной базы с именем `*_test` или `*_test_*`, см. [настройку тестов](docs/product-demo/DEMO_RUNBOOK.md#e00-baseline).
