# Local verification

All accounts, mail and database rows in these checks are synthetic. The separate DeepSeek attempt is reported in [the live ledger](AI_REQUEST_LEDGER.md).

| Check | Result |
| --- | --- |
| Production build and assets | Node 24.15.0, clean lockfile install from the local npm cache, `npm run build --webpack`; separate production Next process on the provided `PORT`. Landing GLB and local font assets were present. |
| Targeted Vitest | 56 passed in four files. Covers request limits, logging redaction, hosted isolation, allowlist, expiry, replay, password reset and revocation, and i18n. |
| Production Chromium | 24 passed. Includes scoped public profiles, First Chapter, course navigation at three widths, two browser contexts, SWAP reserve and release, compensation, one-way LESSON, referral and feedback awards, consent, local Match, Wallet idempotency and simulated payment, and locale persistence. |
| PostgreSQL 16 | Clean migrations and a 0028→0029 upgrade preserved the synthetic account and its wallet. Hostname verification was active under TLS 1.3 and rejected a mismatched hostname. |
| Hosted settings over local HTTPS | Landing, a catalog query, protected Messages, eligible signup and verify, 300+20 SC once, private media and reviewer authorization were checked. An uninvited signup returned a generic response while creating no account and emitting no mail. Lab, Launch, the legacy analytics route and kit were unavailable. Some HTML routes returned the Next streaming 404 marker with HTTP 200; the smoke checks the marker in these cases. |
| Board, Messages and persistence | Four Chromium contexts on one local process. A stored plan and shared Board were still present after the process boundary, the SWAP reserve remained recorded, and a changed Board object was visible from the second account and after reload. During the measured interaction window, Board made 19 reads and Messages made 14. |
| Memory sample | Peak Next RSS about 296 MiB, plus PostgreSQL as a separate process. The test captured 19 samples with 2 Board and 2 Messages tabs. Up to 10 connections in rehearsal; hosted configuration caps the app pool at 8. This is a local sample, with a hosted memory and latency check still pending. |
| External dependencies | Local mail was intercepted by a mock. Live Learning Plan fell back; the other paid AI flows remain untested. Actual Resend delivery, Heroku metrics and physical devices remain outstanding. |

Tests used disposable local databases. The package contains sanitized summaries and selected local images. See the [device matrix](DEVICE_QA_MATRIX.md) and [gate matrix](RELEASE_GATE_MATRIX.md) for the remaining checks.
