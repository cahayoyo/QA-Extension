# Tech Spec Framework - QA Linkreator Extension

Date: 13 November 2026
Status: initial decision, not yet scaffolded
Target browsers: Chrome and Brave

---

## 1. Decision

| Item | Choice |
|---|---|
| Language | TypeScript |
| Extension framework | WXT |
| Panel UI | HTML, CSS, plain DOM |
| UI framework | None (no React/Vue) |
| Backend | None, all data stays local |
| Build output | MV3, folder `.output/chrome-mv3` |
| Installation | Load unpacked in `chrome://extensions` or `brave://extensions` |

---

## 2. Rationale

1. Chrome and Brave are both Chromium, so one manifest and one codebase are enough.
2. WXT handles the manifest, service worker, content scripts, and side panel automatically.
3. Hot reload during development.
4. The output is still a standard MV3 extension, not permanently tied to WXT.
5. TypeScript catches incorrect field names and data shapes before runtime.

---

## 3. Option comparison

| Option | Pros | Cons |
|---|---|---|
| TypeScript + WXT | Least initial code, hot reload, good documentation | One build dependency |
| TypeScript + Vite + CRXJS | More explicit, visible configuration | More setup, extra plugin |
| Plain JavaScript, no build | Zero tooling, load directly | No type checking, harder as features grow |

Decision: TypeScript + WXT.

---

## 4. Project structure

```
QA-Extension/
  entrypoints/
    background.ts          brain: storage, downloads, coordination
    content.ts             eyes and ears on the Linkreator page
    page-hook.content.ts   console and navigation recorder in page world
    sidepanel/
      index.html
      main.ts
      style.css
  utils/
    env.ts                 environment detection and labels
    report.ts              build the Markdown report
    types.ts               shared message and data types
  tests/
    report.test.ts         report builder check
  wxt.config.ts            manifest and permissions
  tsconfig.json
  package.json
```

WXT uses the `entrypoints/` folder. Every file inside becomes part of the extension. Build output goes to `.output/`.

---

## 5. Responsibilities

| Part | Responsibility | Must not |
|---|---|---|
| Content script | Read URL, build ID, active account, console errors, user steps | Store data permanently |
| Page hook | Wrap console and history in the page world | Access chrome APIs |
| Background | Store settings, collect steps, download files | Modify page DOM |
| Side panel | Report form, step list, screenshot annotation | Access page DOM directly without messaging |
| Storage | Settings, test account list, report templates | Store tokens without a warning |

Data flow:

1. Content script captures events on the page.
2. Events are sent to the background via messages.
3. The background keeps the last 50 steps in `storage.session`.
4. When capture is pressed, the side panel requests the data.
5. The report is built and downloaded through the downloads API.

---

## 6. Manifest permissions

| Permission | Reason |
|---|---|
| `storage` | Store settings and the test account list |
| `activeTab` | Capture a screenshot of the active tab on demand |
| `sidePanel` | QA panel beside the browser |
| `webRequest` | Record failed API requests (URL, status, duration) |

`scripting` and `downloads` are not used. Content scripts are registered through the manifest, and downloads use a normal download link from the panel.

Host permissions are limited to:

- `https://linkreator.id/*`
- `https://staging.linkreator.id/*`
- `https://api-sebari.linkreator.id/*`
- `https://api-sebari.staging.linkreator.id/*`

No access to all sites. No `debugger` permission in v1.

---

## 7. MV3 technical constraints

1. `webRequest` cannot read response bodies. v1 only records URL, status, and duration.
2. Full-page screenshots require scroll stitching or the debugger API. v1 captures the active viewport only.
3. Console errors are captured by wrapping `console.error` and `window.onerror`, not by a browser API.
4. The service worker can stop while idle. Important data lives in `chrome.storage`, not in global variables.
5. Extension pages cannot use inline scripts (MV3 CSP).

Implementation note: to capture errors from the page context, the content script runs in an isolated world and injects a small script into the main world. Communication uses `window.postMessage`. Incoming messages are validated before use.

---

## 8. Local data plan

| Data | Location | Retention |
|---|---|---|
| Settings | `chrome.storage.local` | Until deleted |
| Test account list | `chrome.storage.local` | Until deleted |
| Report templates | `chrome.storage.local` | Until deleted |
| Last 50 steps | `chrome.storage.session` | Lost when the browser closes |
| Screenshot | Panel memory | Lost after download |

No data is sent to a server.

---

## 9. How to run

1. `npm install`
2. `npm run dev`
3. Open `chrome://extensions` or `brave://extensions`
4. Enable Developer mode
5. Load unpacked and select `.output/chrome-mv3`
6. Open `linkreator.id`, click the extension icon, and the panel opens

---

## 10. Deliberately not used

| Item | Reason |
|---|---|
| React/Vue | The panel only has a few tabs and forms |
| Backend or database | v1 must run without a server |
| Playwright | For automation, not a manual QA companion |
| `debugger` permission | Too broad for v1 |
| Access to all sites | Unnecessary and risky |

---

## 11. Undecided

1. Extension name and version.
2. Whether the report is copied as Markdown or sent directly to Google Sheets.
3. The report format used by the team.
4. Whether the test account list is encrypted or stored as plain text.
5. Whether admin is tested through the same extension.

---

## 12. Risks

1. WXT adds one build layer. If it becomes a problem, the output is still standard MV3 and can be detached.
2. Storing test account sign-in tokens is risky if used with production accounts.
3. The `webRequest` permission and host permissions appear as install warnings. Explain them to users.
4. Changes to Linkreator's page structure can break the step recorder.
