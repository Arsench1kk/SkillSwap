# Release gate matrix

| Gate | Status | Evidence and boundary |
| --- | --- | --- |
| RR01 · Live DeepSeek transport | VERIFIED LIVE AI | One allowed request reached DeepSeek Flash and returned HTTP 200 with usage. This verifies transport only. The ordered sequence stopped on the first application failure. |
| RR02 · Live Learning Plan | BLOCKED | The product returned and stored a Local fallback. No plan from the live response was accepted or saved. |
| RR03 · Live Companion and follow-up | NOT TESTED | Both provider steps were skipped by the stop rule. A local mock verified the follow-up and saving to the library. |
| RR04 · Live Board Proposal | NOT TESTED | No provider request. A local mock verified preview, explicit apply and a persisted, editable result visible to the second participant. |
| RR05 · Budget and fallback | VERIFIED LOCAL | Explicit local Live opt-in, bounded input/output/time, deduplication, budgets, and sanitized rejection logging. Hosted uses Demo Mode. |
| RR06 · Heroku | READY FOR HOSTED CHECK | Node 24, cold local production build, `PORT`, asset checks and read-only smoke. Student credit and dyno behavior require confirmation. |
| RR07 · PostgreSQL | VERIFIED LOCAL | Clean and 0028→0029 migration, preserved synthetic wallet, certificate-verified TLS 1.3, hostname mismatch rejected, and local state across processes. |
| RR08 · Hosted Auth and email | READY FOR HOSTED CHECK | Local HTTPS and mocked Resend, real Better Auth tokens, expiry, replay and recovery checks. External mail delivery still requires the verified sender setup. |
| RR09 · Controlled entry | VERIFIED LOCAL | Hosted configuration rejects uninvited signups; invited synthetic account verified through local mail. Reviewer actions and Demo Lab isolated. |
| RR10 · Observability and security | VERIFIED LOCAL | Secure database configuration, protected routes, retained events, redacted failure logging and disabled hosted Live AI. Provider and dyno logs still need hosted inspection. |
| RR11 · Device QA | READY FOR HOSTED CHECK | Chromium course coverage includes mobile/tablet/desktop. Use the Device QA matrix on real browsers and devices after hosting. |
| RR12 · Candidate verification | VERIFIED LOCAL | Production build, 56 targeted Vitest checks, 24 course Playwright checks, local mock and TLS smoke. The package lists CI against the published revision. |
| Hosted website, mail and pilot | DEFERRED | Requires separate owner approval. No cloud resources, actual email, external pilot or billing changes. |

## Blocks for a real pilot

1. Verify the available Heroku credit and budget, then obtain separate approval for the deployment.
2. Provision the approved HTTPS URL and PostgreSQL, verify the exact revision and migrations, and check hosted auth, logs, two accounts and persistence after restart.
3. Verify the sender domain and actual delivery of verification and reset messages before sending pilot invitations.
4. Run physical device checks before inviting 3–5 participants. Hosted Demo Mode must stay in effect for AI. If approval requires Live AI, the failed Learning Plan and subsequent steps require a new authorized verification.
