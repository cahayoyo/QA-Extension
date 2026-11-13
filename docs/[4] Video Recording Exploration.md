# Video Recording Exploration

Date: 13 November 2026
Status: exploration only, no code written
Scope: record a browser tab while doing manual QA, pair it with the existing screenshot

---

## 1. Verdict

Feasible with the current stack (MV3 + WXT + tabCapture + offscreen document).
Not a small change: it adds a second execution context (offscreen document), three
permissions, and a recording lifecycle that outlives the side panel.

Rough effort: **2 to 3 working days** for a solid MVP. A crude 1-day demo is possible
if edge cases are ignored.

The screenshot and the recorder share the same capture stream, so they should be
merged into one "Evidence" control block instead of two unrelated buttons.

---

## 2. Current state

| Item | Today |
|---|---|
| Screenshot | `browser.tabs.captureVisibleTab()` in the service worker, active tab only |
| Video | none |
| Permissions | `storage`, `activeTab`, `sidePanel`, `webRequest`, `scripting` |
| Feature list | `docs/[2] Feature List.md` lists "Continuous video recording" under *Not building* |

This exploration keeps the reason behind that decision: file size and buyer data.
The proposal below is a short, capped recording, not continuous recording.

---

## 3. How it has to work (MV3)

The service worker cannot hold a `MediaStream` or a `MediaRecorder`, so recording
needs a hidden offscreen document:

1. User clicks Record in the side panel (user gesture).
2. Background creates a re-usable offscreen document
   (`reasons: ['USER_MEDIA']`, permission `offscreen`).
3. Background calls `browser.tabCapture.getMediaStreamId({ targetTabId })`
   (Chrome 116+; Brave inherits this).
4. Background sends the stream id to the offscreen document.
5. Offscreen calls `getUserMedia` with
   `chromeMediaSource: 'tab'` and `chromeMediaSourceId: streamId`.
6. Offscreen feeds the stream to `MediaRecorder`, keeps chunks in memory.
7. Audio: the captured tab is muted for the user unless the offscreen document
   re-plays it through an `AudioContext` (`createMediaStreamSource` → destination).
   This is mandatory, otherwise the tester loses page sound while recording.
8. Stop: build a `Blob`, create an object URL in the offscreen document, and call
   `browser.downloads.download()` (permission `downloads`) so a 50 MB file never
   crosses the message channel. Then close the offscreen document.

Recording survives the side panel closing, tab switching, and service worker
idling, because the stream lives in the offscreen document. State must be kept in
`storage.session`, not in service worker globals, so a reopened panel can re-sync
the timer and offer Stop.

---

## 4. What to prepare

| Area | Change |
|---|---|
| `wxt.config.ts` | add `tabCapture`, `offscreen`, `downloads` permissions |
| `entrypoints/offscreen/` | new hidden page: getUserMedia, MediaRecorder, chunk buffer, frame grab, download |
| `entrypoints/background.ts` | create/reuse offscreen doc, `getMediaStreamId`, recording state in `storage.session`, new `qa:*` messages |
| `utils/types.ts` | `RecordState`, `qa:record-start`, `qa:record-stop`, `qa:capture-frame` |
| `entrypoints/sidepanel/` | Record/Stop toggle, elapsed timer, size estimate, error states, report note |
| `utils/report.ts` | one line in the report: recording attached, duration, file name |
| `tests/report.test.ts` | cover the recording note |
| `docs/[2] Feature List.md` | move recording out of *Not building* into a capped version |
| `docs/[3] Tech Spec Framework.md` | permissions table and risk notes |

No new runtime dependency is needed. `MediaRecorder`, `ImageCapture`, and
`OffscreenCanvas` are platform APIs.

---

## 5. Screenshot + recorder: recommended pairing

One control block, two actions, one stream:

- **Record** starts the tab stream and the timer.
- **Screenshot** while recording grabs a frame from the same stream inside the
  offscreen document (`ImageCapture.grabFrame()` on the video track, drawn to a
  canvas, exported as PNG) and sends the data URL to the panel.
- **Screenshot** while idle keeps the current `captureVisibleTab()` path.

Why this is better than keeping them separate:

1. Frame grab does not require the tab to be focused or even active, while
   `captureVisibleTab()` captures whatever tab is visible and fails when the
   panel window has no active tab.
2. It removes the "click the extension icon first, then try again" error, because
   the `activeTab` grant is no longer needed for a frame grab.
3. The screenshot matches exactly what the recording shows, which matters when a
   bug is only reproducible mid-animation or after a specific state.

Cost is small: one extra message plus ~40 lines in the offscreen document.
Risk to verify first: `ImageCapture.grabFrame()` on a tab-capture video track.
Fallback if it fails: draw the offscreen `<video>` element to a canvas on demand.

---

## 6. Effort breakdown

| Step | Estimate | Notes |
|---|---|---|
| Spike: permission gesture + offscreen record + frame grab + audio passthrough | 3-4 h | Run once in Chrome and Brave before writing UI |
| Offscreen recorder + background orchestration + message types | 1 day | ~200-250 lines, the real work |
| Panel UI: toggle, timer, stop, errors, report note | 0.5-1 day | ~120-150 lines, plain DOM |
| Screenshot from stream + idle fallback | 2-4 h | includes the spike above |
| Edge cases: tab close, navigation, panel reopen, download failure, size cap | 0.5-1 day | where most surprises live |
| Manual test matrix Chrome + Brave | 2-3 h | recording, audio, screenshot, 3-min cap |

Total: **2-3 days** for something usable daily, **~1 day** for a throwaway demo.

---

## 7. Constraints and risks

1. **User gesture.** `tabCapture` must follow an extension invocation. Opening the
   panel from the action click is that invocation, so a click on Record in the
   panel should qualify, but this must be proven in the spike. If it does not,
   the fallback is to start/stop from the action click, which changes the panel
   opening behavior. This is risk number one.
2. **Audio mute.** Without the `AudioContext` replay, the tab goes silent while
   recording. Easy to miss, very visible to testers.
3. **File size.** 720p at ~2.5 Mbps is ~18 MB per minute. Default cap: 3 minutes,
   ~55 MB. No index, no storage, download-only. Nothing leaves the machine.
4. **Format.** MediaRecorder outputs WebM (VP8/VP9 + Opus). MP4/H.264 support is
   incomplete in Chromium. WebM opens in Chrome, Slack, GitHub, and Jira; convert
   later only if the team's tool rejects it.
5. **Sensitive data.** Buyer names, phone numbers, and balances will appear in the
   video. Same rule as screenshots: local only, no auto-upload, warn before save.
6. **Lifecycle.** Recording continues when the panel closes. The panel must read
   recording state from `storage.session` on open, or the user can lose track of a
   running recording.
7. **Brave.** Same Chromium APIs, but download prompts and offscreen support must
   be checked once on the Brave build the team actually uses.
8. **Policy.** The feature list currently says "not building". This needs an
   explicit decision, not a silent scope change.

---

## 8. Recommended MVP scope

In:

1. Record the current tab, audio included, 3-minute cap, 720p, ~2.5 Mbps.
2. Save as `.webm` through the downloads API, named with environment and timestamp.
3. Record/Stop toggle plus elapsed timer in the panel, survives panel close.
4. Screenshot button grabs a frame from the live stream when recording; falls back
   to `captureVisibleTab()` when idle.
5. One line in the Markdown report: recording attached, duration, file name.

Out (deliberately, for later):

1. Annotation, blur, trimming.
2. Microphone narration.
3. Full-screen or window capture.
4. Evidence-pack zip of images + video.
5. Uploading anywhere.

---

## 9. Open questions

1. Is 3 minutes enough for a real bug reproduction, or is 5 needed?
2. Does the team's bug tracker accept WebM attachments, or is MP4 required?
3. Should the recording be the tab only, or sometimes a full screen including the
   panel (a screenshot of the panel itself is not useful, so tab only is assumed)?
4. Does the video need a visible cursor/click highlight, or is raw capture enough?
