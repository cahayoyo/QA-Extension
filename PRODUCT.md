# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Mixed internal MEA teams: QA engineers testing Linkreator staging and production, support/CS staff reproducing user issues and checking account or transaction state, and developers or leads filing and tracking Jarvis tasks and deploy checklists. They work inside a browser already signed into Linkreator staging/production and Jarvis, in an Indonesian creator-commerce context.

## Product Purpose

An internal browser side-panel toolkit that puts the QA workflow in one place: capture evidence (steps, screenshots, console, network), inspect the signed-in Linkreator account and transaction state, manage Jarvis tasks and tickets, simulate DOKU/SingaPay payments, and ask an AI assistant. Success means less tab-hopping and faster, evidence-rich QA work without leaving the side panel.

## Positioning

A single QA cockpit bound to the real signed-in Linkreator/Jarvis browser session: it joins live account data, network and console evidence, ticket creation, and payment-sandbox simulation in one side panel. A generic bug-report extension or public devtools recorder does not carry the Linkreator account model, the Jarvis workflow, or the DOKU/SingaPay simulators.

## Operating Context

- A hand-loaded QA browser holds the Linkreator login; WXT's own browser launch is disabled because it would open a signed-out second copy.
- QA runs against both Linkreator staging and production, and against Jarvis (`jarvis.smarketing.id`).
- Payment testing uses the DOKU sandbox and the SingaPay VA simulator; Yopmail supplies disposable test inboxes.
- The extension ships a side panel plus separate console, editor, DOKU, and clip pages; recording and screenshots feed the bug-report workflow.
- Amounts are in IDR; Indonesian banks, e-wallets, and Bahasa Indonesia product terms are normal working material.
- Tests run as Node scripts through `npm test`; the build is WXT.

## Capabilities and Constraints

Implemented capabilities: Linkreator user/package/token/transaction/withdrawal dashboard; step recorder with screenshots and video; bug-report generator with copy-ready output; Jarvis my-tasks, filters, progress, deploy checklist, and ticket form; DOKU VA and SingaPay simulation; console/network capture with search, grouping, and cURL export; AI chat across several providers with model and usage views; product generator; Yopmail reader; device preview; bookmarks.

Constraints: Manifest V3 browser extension built with WXT and TypeScript; internal-only distribution (hand-loaded or zipped), never a public store listing; runs against the live signed-in Linkreator/Jarvis session, not a mock or a separate signed-out browser; captured client data stays in the browser except content the user explicitly sends to a configured AI provider or Jarvis.

## Brand Commitments

The MEA Digital Marketing name and logo, plus the Linkreator and Jarvis product marks, are fixed identity assets. The toolkit speaks as an internal MEA tool.

## Evidence on Hand

Real brand and product assets live in `assets/`: MEA logo, Linkreator logo, Jarvis logo, DOKU and SingaPay marks, bank logos, Inter font files, product cover presets in `public/preset/`, and the architecture diagram `assets/Archify.png`. No testimonials, customer logos, pricing claims, or public marketing evidence exist; future work must not fabricate them.

## Product Principles

1. One cockpit: QA context the user needs belongs in the side panel, not another tab.
2. Evidence first: capture the real environment and reproduction steps before writing the report.
3. Live session, not mock: act on the signed-in Linkreator/Jarvis state and never assume a separate signed-out browser.
4. Internal trust: keep client data local; send only what the user explicitly chooses.
5. Local context: IDR, Indonesian payment channels, and Bahasa terms are first-class, not localization afterthoughts.
