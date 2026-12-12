# Release QA: localization, layout and browsers

Owner: D6 (issue #90). This protocol applies to the demo, auth and public entry
routes before a defense or a merge into `codex/product-demo`. Screen owners
still accept their own logic. This document covers language, layout and the
browser matrix.

## Single dictionary

- Interface copy lives in `apps/web/messages/en.ts`, with RU and KK in
  `apps/web/src/i18n/translations.ts`. The onboarding and landing hints in
  `apps/web/app/demo-polish-copy.ts` (D1) are the only other catalog.
- `src/i18n/source-copy.test.ts` fails when a demo, auth or Shell component
  renders text or a literal `aria-label`, `placeholder`, `title`, `alt` or
  `label` outside the catalogs. The allowed exceptions are only the `SC` unit
  and the fixed `UTC+5` label. The same test checks that RU and KK in
  `demo-polish-copy.ts` have every key and the same placeholders.
- `npm run i18n:check -- --require ru,kk` (CI) fails on a missing production
  key or a placeholder mismatch.
- To add copy, add the key to `messages/en.ts` with RU and KK in the same PR.
  A native speaker reviews RU and KK before the defense.

## Automated gates

| Gate                               | Where           | Command                                                     |
| ---------------------------------- | --------------- | ----------------------------------------------------------- |
| Format, lint, types                | CI              | `npm run format:check`, `npm run lint`, `npm run typecheck` |
| Catalog coverage                   | CI              | `npm run i18n:check -- --require ru,kk`                     |
| Catalog-only copy                  | CI (Vitest)     | `npm test -- src/i18n`                                      |
| Language switch and redirect guard | CI (Playwright) | `npm run e2e -- e2e/i18n.spec.ts`                           |
| Locale and width matrix            | Local, demo DB  | see below                                                   |

CI does not enable the product demo, so the demo matrix runs locally on an
isolated database as in [DEMO_RUNBOOK.md](DEMO_RUNBOOK.md#e03-persistent-profile-rehearsal),
after `node --import tsx scripts/demo/seed-profiles.ts`:

```sh
E2E_PORT=3131 npm run e2e -- e2e/release/demo-locale-matrix.spec.ts --workers=2
```

For each language and width the matrix checks the public entry and auth pages
(`/`, `/login`, `/signup`, `/forgot-password`), every student view (Home,
Explore, Match, Sessions, Exchanges, Messages, Notifications, Wallet, Rewards,
Profile, Settings) and the reviewer views (Trust, Disputes, Analytics) with
reduced motion. Seed analytics first with
`node --import tsx scripts/demo/seed-analytics.ts`. Each page must show its
heading, keep `html[lang]` in sync, render no raw catalog key or ICU date
fallback and never scroll horizontally.

## Browser and device matrix

| Browser                | Widths                      | How                                                    | Status           |
| ---------------------- | --------------------------- | ------------------------------------------------------ | ---------------- |
| Chromium (Playwright)  | 360, 390, 768, 1440         | Automated matrix, EN/RU/KK, reduced motion: 36 runs    | Passing          |
| Chromium               | 360, 1440                   | Keyboard-only path through the screen under review     | Per screen PR    |
| Safari (macOS)         | 390 (responsive mode), 1440 | Manual: main path, focus ring, language switch         | To agree with D1 |
| Firefox                | 1440                        | Manual: main path, focus ring, language switch         | To agree with D1 |
| Owner's defense device | Native                      | Manual: the defense script in [DEFENSE.md](DEFENSE.md) | Before E11       |

Record manual runs in the PR with browser and version, window size, the
account used (synthetic only), screenshots and any limitation.

## Release steps

1. Rebase on `codex/product-demo` and run the automated gates.
2. Run the locale and width matrix on a fresh isolated database.
3. Attach desktop (1440) and mobile (360) screenshots of the changed screens in
   the language most likely to break the layout (usually KK).
4. List the manual browser runs and any open limitation in the PR.
5. A screen change needs approval from the screen owner, plus the contract
   owner when a shared contract is touched.

## Known limitations

- The landing story narration is English by design. Only the entry, navigation
  and FAQ are translated (`app/landing/document.ts`, D1).
- RU and KK strings have not had a native review yet.
- Chrome ships without Kazakh ICU data. Dates from `formatKazakhstanTime`
  (`src/domain/time.ts`) therefore use built-in CLDR abbreviations for KK,
  such as `11 жел., жм, 12:58`. The matrix fails on Chrome's fallback form
  `M12 11, Fri`. `Intl.NumberFormat("kk")` in Chrome still groups digits as
  `1,234` instead of `1 234`. This only affects amounts of 1,000 or more.
- Better Auth limits requests per client IP in the demo, and its counter only
  resets after ten idle seconds. Many browser profiles on one machine share
  `127.0.0.1`. After about 100 session checks without a pause, the workspace
  shows the request error until the user retries. The matrix gives each run its
  own test address. The limit itself belongs to the auth owner (`src/lib/auth.ts`).
