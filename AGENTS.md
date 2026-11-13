# AGENTS.md

## Project

QA Linkreator is a Manifest V3 Chrome/Brave extension (WXT) for manual QA of
`linkreator.id`. The UI is plain TypeScript and DOM; there is no UI framework,
no runtime dependency, no backend, and no data leaves the browser.

## Commands

- `npm run dev` — WXT dev mode. Auto-reloads the side panel, content scripts, and
  background; prefer it over manually reloading the extension.
- `npm run compile` — TypeScript check (`tsc --noEmit`).
- `npm test` — Node assert script in `tests/report.test.ts`.
- `npm run build` — production build in `.output/chrome-mv3`.

A code change is done when `compile`, `test`, and `build` all pass.

## Layout

- `entrypoints/background.ts` — per-tab state, `qa:*` messages, `webRequest`
  capture, screenshot capture.
- `entrypoints/content.ts` — page, user, and stats collection; click/input steps;
  bridge for page-world console events.
- `entrypoints/page-hook.content.ts` — MAIN-world console and history hooks.
- `entrypoints/sidepanel/` — panel HTML, CSS, and TypeScript.
- `utils/types.ts` — shared message and data contracts. Update this first when
  adding or changing a message.
- `utils/env.ts` — production/staging detection and labels.
- `utils/report.ts` — Markdown bug report builder.
- `public/icon/` — extension icons at 16/32/48/96/128 px.
- `docs/` — product exploration, feature scope, and framework decisions. Read it
  before changing scope or architecture.

## Conventions

- Import `browser` from `wxt/browser`; do not call `chrome.*` directly.
- Keep host permissions and content-script matches limited to `linkreator.id`,
  `staging.linkreator.id`, and the `api-sebari` hosts.
- `qa:*` runtime messages form a typed union in `utils/types.ts`. Validate
  untrusted payloads in the content script before forwarding them.
- Store per-tab state only in `browser.storage.session` from the background.
  Service-worker globals are lost when it idles.
- The content script fetches same-origin `/api/...` endpoints with
  `credentials: 'include'` and the `Request-From: user` header.
- Status colors: Verified green, Unverified yellow, In Process blue (KYC
  `kyc_approval_status: "pending"` only), Rejected red (KYC only).
- `email_verified` and `phone_verified` are numeric `1 | 0`;
  `account_verified` is boolean. Map all through `isVerifiedFlag`.
- Dashboard totals: landing page = `total_landing_page_custom` +
  `total_landing_page_template`; creator link = `total_landing_page_creator_link`.
- Format balance and pending balance as `Rp 100.000` with `Intl.NumberFormat`
  (`id-ID`). Remaining withdrawal limit is a raw number.
- The side panel uses plain DOM with `el()` lookups by ID. Keep element IDs in
  `index.html`, `ui`, and `render()` in sync.
- Keep `[hidden] { display: none !important; }` in the panel CSS; `.actions`
  uses `display: flex`, which otherwise overrides the `hidden` attribute.
- Clear only resets the metadata card. Screenshot, steps, console, network, form,
  and report preview must survive a clear.
- Bundle fonts and logos through relative paths from CSS/HTML. No CDN, remote
  fonts, or new UI dependencies without an explicit request.
