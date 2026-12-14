# SkillSwap v2 architecture

This describes the course prototype in `codex/product-demo`. The default
branch contains the separate operator-led pilot. The prototype is a single
Next.js App Router application in `apps/web`. Better Auth provides sessions,
Zod validates route input, and Drizzle connects to PostgreSQL. There is one
web application and one local database per rehearsal.

| Area | Current implementation |
| --- | --- |
| Entry and identity | `/demo` hosts the course workspace. Better Auth signup and login with `entry=demo` return there. The default account route remains `/prototype`; existing pilot private links keep their route handlers. |
| Profiles and matching | `/api/demo/profile`, catalog and match services use the same published teach-and-learn profiles. The server ranks grounded catalog IDs. When explicitly enabled, the server-only DeepSeek adapter interprets the learning goal and returns validated suggestions. Demo Mode uses the local algorithm and teaching guidance. |
| Scheduling and settlement | The agreement service checks both calendars, booked slots, roles and revisions. Each mutation uses PostgreSQL transactions and consistent wallet locking. Ledger entries have replay protection. Ordinary SWAP completion needs both confirmed lessons. A one-way LESSON transfers the held price after confirmation. |
| Learning and trust | Messages, notifications and feedback live in demo tables. Lesson plans and follow-up practice are private to the requesting participant. A separate demo reviewer can process profile-review requests, reports and agreement disputes. Public profile reputation can use only separately opted-in scores. |
| Growth and reporting | The backend records incentives, referrals, practice outcomes and wallet activity. Checkout is simulated. Admin analytics aggregates demo events and labels synthetic history, observed rehearsal activity and projections independently. |
| Data and isolation | Demo migrations 0019–0024 add course tables alongside the pilot tables. Persistent demo endpoints require `SKILLSWAP_PRODUCT_DEMO=true`, `SKILLSWAP_DATA_ORIGIN=rehearsal` and an explicitly named local database with a port. The rehearsal seed creates synthetic records. A new run provisions a new database. |

See [decisions](DECISIONS.md), [acceptance and evidence](ACCEPTANCE.md) and the
[runbook](DEMO_RUNBOOK.md). The functional core is available for review. The
E10.1 visual result awaits owner acceptance and E11 remains open.
