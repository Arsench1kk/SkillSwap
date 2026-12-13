# Monitoring - Grafana Cloud and Prometheus

SkillSwap exposes product and runtime aggregates in the Prometheus text format
at `GET /api/metrics`. Grafana Cloud (managed Prometheus) scrapes it every
minute, stores the history and shows the dashboard and alerts. The monitoring
runs outside the application, so it keeps working and alerting when
skill-swap.app itself is down.

```
skill-swap.app /api/metrics  <--- Bearer token ---  Grafana Cloud Metrics Endpoint scrape
        |                                                   |
   Postgres (aggregates only)                Prometheus (Mimir) -> dashboard, alerts
```

## Privacy

- The endpoint returns counts only: no names, emails, account IDs, profile text
  or event properties. A test asserts that the output contains no `@` and no
  fixture marker.
- `verified` and active-account counts exclude reviewer accounts
  (`demo_admins`), synthetic fixture profiles and the IDs listed in
  `SKILLSWAP_METRICS_EXCLUDED_ACCOUNT_IDS` (team and QA accounts).
- `skillswap_build_info` exposes only the Heroku release number and the first
  12 characters of the commit. No other environment value is read.
- Without `SKILLSWAP_METRICS_TOKEN` (at least 32 characters) the route answers 404. With a wrong token it answers 401. Responses are `no-store` and
  `noindex`.

## Exported metrics

| Metric                                                                              | Type    | Labels                     | Meaning                                                                               |
| ----------------------------------------------------------------------------------- | ------- | -------------------------- | ------------------------------------------------------------------------------------- |
| `skillswap_accounts`                                                                | gauge   | `verified`                 | Accounts by email verification                                                        |
| `skillswap_active_accounts`                                                         | gauge   | `window` = 1d, 7d, 30d     | DAU, WAU, MAU: real accounts with a product event or a session refresh in the window  |
| `skillswap_profiles`                                                                | gauge   | `state` = created, visible | Demo profiles of real accounts                                                        |
| `skillswap_product_events_total`                                                    | counter | `event`                    | All observed product events (append-only `demo_events`), zero-filled for all 33 kinds |
| `skillswap_product_events_last_day`                                                 | gauge   | `event`                    | Same, last 24 hours                                                                   |
| `skillswap_database_up`                                                             | gauge   |                            | 1 when the last product query succeeded                                               |
| `skillswap_database_query_seconds`                                                  | gauge   |                            | Duration of the last product query batch                                              |
| `skillswap_build_info`                                                              | gauge   | `release`, `commit`        | Running Heroku release                                                                |
| `process_resident_memory_bytes`, `nodejs_heap_used_bytes`, `process_uptime_seconds` | gauge   |                            | Node runtime                                                                          |

Product queries are cached for 30 seconds, so frequent scrapes do not load the
Essential-0 database. A new product event kind fails the typecheck until it is
added to `monitoredEvents` in `apps/web/src/services/monitoring/metrics.ts`.

## Setup (D1 - Heroku and Grafana account owner)

1. Create a free Grafana Cloud stack (region EU). Invite the team as Viewers.
2. Generate a token and set the config vars:
   ```sh
   heroku config:set SKILLSWAP_METRICS_TOKEN="$(openssl rand -hex 32)" -a <app>
   heroku config:set SKILLSWAP_METRICS_EXCLUDED_ACCOUNT_IDS="<id1>,<id2>" -a <app>
   ```
   Keep the token only in Heroku and in Grafana. Never commit it or paste it in
   chat.
3. Grafana Cloud -> Connections -> Add new connection -> **Metrics Endpoint**.
   - Scrape job URL: `https://skill-swap.app/api/metrics`
   - Authentication: Bearer, the same token.
   - Scrape interval: 1 minute. Use "Test connection", then save.
4. Dashboards -> New -> Import -> upload
   [monitoring/grafana-dashboard.json](monitoring/grafana-dashboard.json) and
   select the Grafana Cloud Prometheus data source.
5. Optional, recommended:
   - **Synthetic Monitoring**: an HTTP check of `https://skill-swap.app/` every
     minute from two probe locations, for external uptime and latency.
   - **Logs**: Heroku log drain to Grafana Cloud Logs (Loki) via the
     Heroku integration in Connections. Application logs contain no contact
     data; do not add request bodies to logs.
   - Share the dashboard with the instructor via a **public dashboard** link
     (Dashboard -> Share -> Public dashboard). It shows aggregates only.

## Alerts

Create these in Grafana Alerting with a team email contact point:

| Alert                  | Query                                                           | For    | Severity |
| ---------------------- | --------------------------------------------------------------- | ------ | -------- |
| Site or endpoint down  | `max(up) < 1` or no data                                        | 5 min  | critical |
| Database unreachable   | `skillswap_database_up < 1`                                     | 5 min  | critical |
| Memory near dyno limit | `process_resident_memory_bytes > 460e6`                         | 10 min | warning  |
| Restart loop           | `resets(process_uptime_seconds[30m]) > 2`                       | 0      | warning  |
| Dispute spike          | `skillswap_product_events_last_day{event="dispute_opened"} > 5` | 0      | warning  |

## Local check

```sh
cd apps/web
export SKILLSWAP_METRICS_TOKEN=$(openssl rand -hex 32)
npm run dev   # in another terminal with the same token:
curl -H "Authorization: Bearer $SKILLSWAP_METRICS_TOKEN" localhost:3000/api/metrics
```

Tests: `src/services/monitoring/metrics.test.ts` (unit) and
`metrics.integration.test.ts` (needs `DATABASE_URL`; checks exclusions,
windows and that no personal data leaks).
