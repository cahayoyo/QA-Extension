import { browser } from 'wxt/browser'
import overlayCss from '../assets/device-preview.css?raw'
import meaLogo from '../assets/logo-mea-dark.png?inline'
import { wireGlassMotion, type GlassMotionController } from './sidepanel/glass-motion'
import {
  CUSTOM_DEVICES_KEY,
  DEVICE_PRESETS,
  SELECTED_DEVICE_KEY,
  captureCrop,
  customDevice,
  deviceScale,
  rotatePreset,
  type DevicePreset,
} from '../utils/devices'
import { CAPTURE_LIMITS, startClip, type ClipSession } from '../utils/recorder'
import { isTabCaptureUnavailable } from '../utils/video-start'
import type {
  CaptureCrop,
  DevicePreviewMessage,
  ScreenshotResponse,
  VideoClip,
  VideoResponse,
} from '../utils/types'

// The frame is loaded from the page's own URL, so the browser treats it as the
// same origin: the login session is kept and X-Frame-Options: SAMEORIGIN passes.
const BEZEL = 16

type View = {
  root: HTMLElement
  stage: HTMLElement
  phone: HTMLElement
  screen: HTMLElement
  frame: HTMLIFrameElement
  title: HTMLElement
  titleName: HTMLElement
  titleSize: HTMLElement
  size: HTMLElement
  list: HTMLElement
  form: HTMLFormElement
  name: HTMLInputElement
  width: HTMLInputElement
  height: HTMLInputElement
  formError: HTMLElement
  newCustom: HTMLButtonElement
  shot: HTMLButtonElement
  rec: HTMLButtonElement
  recLabel: HTMLElement
  recTime: HTMLElement
  shotCard: HTMLElement
  shotMeta: HTMLElement
  shotImage: HTMLImageElement
  copy: HTMLButtonElement
  recordCard: HTMLElement
  recordMeta: HTMLElement
  recordVideo: HTMLIFrameElement
  recordPlayer: HTMLVideoElement
}

const MARKUP = `
  <div class="root">
    <header class="topbar">
      <img class="mea-logo" src="${meaLogo}" alt="MEA Digital Marketing" />
      <div class="topbar-center">
        <span class="badge g-tile" aria-hidden="true" style="--i:0">
          <span class="mini-phone">
            <span class="mp-screen">
              <span class="mp-notch"></span>
              <span class="mp-line"></span>
              <span class="mp-line mp-line--2"></span>
              <span class="mp-chip"></span>
              <span class="mp-glint"></span>
            </span>
          </span>
        </span>
        <div class="topbar-text">
          <h2>Device Preview</h2>
          <p>Test and view your page on different device sizes</p>
        </div>
      </div>
      <button class="close g-tile" type="button" aria-label="Close device preview" style="--i:1">
        <span class="close-x" aria-hidden="true">✕</span>
      </button>
    </header>
    <section class="stage" aria-label="Device preview">
      <div class="device">
        <div class="device-title g-tile">
          <span class="device-name"></span>
          <span class="device-size"></span>
        </div>
        <div class="phone">
          <span class="side power" aria-hidden="true"></span>
          <span class="side volup" aria-hidden="true"></span>
          <span class="side voldown" aria-hidden="true"></span>
          <div class="screen">
            <iframe title="Device preview"></iframe>
            <span class="island" aria-hidden="true"></span>
          </div>
        </div>
      </div>
    </section>
    <aside class="rail" aria-label="Device presets">
      <div class="size-row g-tile" style="--i:2">
        <span class="size"></span>
        <button class="rotate g-tile" type="button">
          <svg class="rot-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M20 11a8 8 0 1 0-2.3 6.3" />
            <path d="M20 4v7h-7" />
          </svg>
          <span>Rotate</span>
        </button>
      </div>
      <div class="list"></div>
      <form class="custom g-tile" hidden style="--i:30">
        <label>Name<input class="c-name" type="text" maxlength="40" placeholder="My phone" autocomplete="off" /></label>
        <div class="row">
          <label>Width<input class="c-width" type="number" min="200" max="1200" step="1" required /></label>
          <label>Height<input class="c-height" type="number" min="320" max="1600" step="1" required /></label>
        </div>
        <p class="form-error" role="alert" hidden></p>
        <div class="row actions">
          <button class="c-cancel" type="button">Cancel</button>
          <button class="primary" type="submit">Save</button>
        </div>
      </form>
      <button class="new g-tile" type="button" style="--i:31">
        <span class="new-plus" aria-hidden="true">+</span>
        <span>Custom preset</span>
      </button>
      <div class="shot-bar">
        <button class="shot g-tile" type="button" title="Capture the phone and its name" style="--i:32">
          <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M3 8.5A1.5 1.5 0 0 1 4.5 7H7l1.4-2h7.2L17 7h2.5A1.5 1.5 0 0 1 21 8.5v9A1.5 1.5 0 0 1 19.5 19h-15A1.5 1.5 0 0 1 3 17.5z" />
            <circle class="cam-lens" cx="12" cy="13" r="3.2" />
          </svg>
          <span>Screenshot</span>
        </button>
        <button class="rec g-tile" type="button" title="Record the phone and its name" style="--i:33">
          <span class="dot" aria-hidden="true"></span>
          <span class="rec-label">Record</span>
        </button>
        <span class="rec-time" hidden>0:00</span>
      </div>

      <section class="clip-card shot-card g-tile" hidden style="--i:34">
        <div class="clip-head">
          <span class="clip-title">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="9" y="9" width="12" height="12" rx="2" />
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
            </svg>
            <span>Screenshot Preview</span>
          </span>
          <span class="clip-meta"></span>
        </div>
        <div class="clip-stage">
          <img class="clip-shot" alt="Screenshot preview" />
          <button class="clip-copy g-tile" type="button" title="Copy image" aria-label="Copy image">
            <svg class="ico-copy" viewBox="0 0 24 24" aria-hidden="true">
              <rect x="9" y="9" width="12" height="12" rx="2" />
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
            </svg>
            <svg class="ico-check" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M20 6 9 17l-5-5" />
            </svg>
          </button>
        </div>
        <div class="clip-actions">
          <button class="clip-edit primary g-tile" type="button">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 20h9" />
              <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
            </svg>
            <span>Edit</span>
          </button>
          <button class="clip-remove g-tile" type="button">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M3 6h18" />
              <path d="M8 6V4h8v2" />
              <path d="M19 6l-1 14H6L5 6" />
              <path d="M10 11v6M14 11v6" />
            </svg>
            <span>Remove</span>
          </button>
          <button class="clip-download g-tile" type="button">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 3v12" />
              <path d="m7 10 5 5 5-5" />
              <path d="M5 21h14" />
            </svg>
            <span>Download</span>
          </button>
        </div>
      </section>

      <section class="clip-card record-card g-tile" hidden style="--i:35">
        <div class="clip-head">
          <span class="clip-title">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="2.5" y="6" width="13" height="12" rx="2.5" />
              <path d="m15.5 12 6-3.5v7z" />
            </svg>
            <span>Recording Preview</span>
          </span>
          <span class="clip-meta"></span>
        </div>
        <iframe class="clip-video" title="Recording preview" allow="fullscreen" allowfullscreen></iframe>
        <video class="clip-player" controls playsinline hidden></video>
        <div class="clip-actions">
          <button class="clip-download g-tile" type="button">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 3v12" />
              <path d="m7 10 5 5 5-5" />
              <path d="M5 21h14" />
            </svg>
            <span>Download</span>
          </button>
          <button class="clip-remove g-tile" type="button">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M3 6h18" />
              <path d="M8 6V4h8v2" />
              <path d="M19 6l-1 14H6L5 6" />
              <path d="M10 11v6M14 11v6" />
            </svg>
            <span>Remove</span>
          </button>
        </div>
      </section>
    </aside>
  </div>
`

let host: HTMLElement | null = null
let view: View | null = null
let motion: GlassMotionController | null = null
let presetSeq = 3
let preset: DevicePreset = DEVICE_PRESETS[0]!
let customDevices: DevicePreset[] = []
let savedOverflow = ''
let recording = false
let recStartedAt = 0
let recTimer: number | null = null
let session: ClipSession | null = null
let media: MediaStream | null = null
let capTimer: number | null = null
let clipFrom: 'tab' | 'local' = 'tab'
let clipUrl = ''
let clipName = ''
let shotDataUrl = ''
let copyTimer: number | null = null

function node<T extends HTMLElement>(root: ParentNode, selector: string): T {
  const found = root.querySelector(selector)
  if (!found) throw new Error(`Missing ${selector}`)
  return found as T
}

function isPreset(value: unknown): value is DevicePreset {
  const item = value as DevicePreset | null
  return (
    !!item &&
    typeof item.id === 'string' &&
    typeof item.name === 'string' &&
    typeof item.width === 'number' &&
    typeof item.height === 'number'
  )
}

function fit(): void {
  if (!view) return
  const boxWidth = preset.width + BEZEL * 2
  const boxHeight = preset.height + BEZEL * 2
  // The title sits above the phone and is part of screenshots, so it keeps its
  // own size while the phone around it shrinks.
  const chromeHeight = view.title.offsetHeight + 12
  const scale = deviceScale(
    boxWidth,
    boxHeight,
    Math.max(180, view.stage.clientWidth - 56),
    Math.max(180, view.stage.clientHeight - 48 - chromeHeight),
  )
  view.phone.style.transform = `scale(${scale})`
  // transform-origin is top center, so drop the unused layout height
  view.phone.style.marginBottom = `${Math.round(-boxHeight * (1 - scale))}px`
}

function applyLayout(): void {
  if (!view) return
  const width = preset.width
  const height = preset.height
  const boxWidth = width + BEZEL * 2
  const boxHeight = height + BEZEL * 2
  const landscape = height < width

  view.phone.style.width = `${boxWidth}px`
  view.phone.style.height = `${boxHeight}px`
  view.phone.style.padding = `${BEZEL}px`
  view.phone.style.borderRadius = `${Math.round(Math.min(boxWidth, boxHeight) * 0.12)}px`
  view.phone.classList.toggle('notch', preset.notch === true && !landscape)
  view.screen.style.width = `${width}px`
  view.screen.style.height = `${height}px`
  view.titleName.textContent = preset.name
  view.titleSize.textContent = `${width} × ${height}`
  view.size.textContent = `${width} × ${height}`
  fit()
}

// The title above the phone carries the device name and its resolution, which
// is what a developer needs to reproduce the bug, so captures include it.
function captureArea(): { left: number; top: number; right: number; bottom: number } {
  if (!view) return { left: 0, top: 0, right: 0, bottom: 0 }
  const title = view.title.getBoundingClientRect()
  const phone = view.phone.getBoundingClientRect()
  const pad = 24
  return {
    left: Math.min(title.left, phone.left) - pad,
    top: Math.min(title.top, phone.top) - pad,
    right: Math.max(title.right, phone.right) + pad,
    bottom: Math.max(title.bottom, phone.bottom) + pad,
  }
}

function slug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'device'
}

function stamp(): string {
  const pad = (value: number): string => String(value).padStart(2, '0')
  const now = new Date()
  return `${pad(now.getDate())}${pad(now.getMonth() + 1)}${now.getFullYear()}-${pad(now.getHours())}${pad(now.getMinutes())}`
}

function deviceLabel(): string {
  return `${slug(preset.name)}-${preset.width}x${preset.height}-${stamp()}`
}

async function takeShot(): Promise<void> {
  if (!view) return
  view.shot.disabled = true
  try {
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    )
    const response = (await browser.runtime.sendMessage({
      type: 'qa:screenshot',
    })) as ScreenshotResponse
    if (!response?.ok) {
      alert(response?.error ?? 'The screenshot could not be taken')
      return
    }
    const image = new Image()
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('The screenshot could not be loaded'))
      image.src = response.dataUrl
    })

    // The capture may be scaled (HiDPI, browser zoom), so map through its width.
    const area = captureArea()
    const scale = image.naturalWidth / window.innerWidth
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round((area.right - area.left) * scale))
    canvas.height = Math.max(1, Math.round((area.bottom - area.top) * scale))
    const context = canvas.getContext('2d')
    if (!context) return
    context.drawImage(
      image,
      area.left * scale,
      area.top * scale,
      (area.right - area.left) * scale,
      (area.bottom - area.top) * scale,
      0,
      0,
      canvas.width,
      canvas.height,
    )
    const dataUrl = canvas.toDataURL('image/png')
    showShot(dataUrl, canvas.width, canvas.height)
  } catch (error) {
    alert(error instanceof Error ? error.message : String(error))
  } finally {
    if (view) view.shot.disabled = false
  }
}

// Nothing is saved on capture: the card keeps the PNG until Download.
function showShot(dataUrl: string, width: number, height: number): void {
  if (!view) return
  shotDataUrl = dataUrl
  view.shotImage.src = dataUrl
  view.shotMeta.textContent = `${width.toLocaleString('en-US')} × ${height.toLocaleString('en-US')} • PNG`
  view.shotCard.hidden = false
  view.shotCard.scrollIntoView({ block: 'nearest' })
}

function hideShot(): void {
  if (!view) return
  shotDataUrl = ''
  view.shotImage.removeAttribute('src')
  view.shotCard.hidden = true
}

function shotFilename(): string {
  return `screenshot-mobile-${deviceLabel()}.png`
}

async function downloadShot(): Promise<void> {
  if (!shotDataUrl) return
  const blob = await (await fetch(shotDataUrl)).blob()
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = shotFilename()
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

async function copyShot(): Promise<void> {
  if (!view || !shotDataUrl) return
  try {
    const blob = await (await fetch(shotDataUrl)).blob()
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
  } catch {
    alert('The screenshot could not be copied')
    return
  }
  const button = view.copy
  button.classList.add('done')
  button.setAttribute('aria-label', 'Copied')
  if (copyTimer !== null) window.clearTimeout(copyTimer)
  copyTimer = window.setTimeout(() => {
    button.classList.remove('done')
    button.setAttribute('aria-label', 'Copy image')
    copyTimer = null
  }, 1500)
}

async function editShot(): Promise<void> {
  if (!shotDataUrl) return
  try {
    const response = (await browser.runtime.sendMessage({
      type: 'qa:shot-edit',
      payload: { dataUrl: shotDataUrl, filename: shotFilename() },
    })) as { ok?: boolean; error?: string }
    if (!response?.ok) alert(response?.error ?? 'The editor could not be opened')
  } catch (error) {
    alert(error instanceof Error ? error.message : String(error))
  }
}

function duration(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

function showClip(clip: VideoClip): void {
  if (!view) return
  const mb = (clip.bytes / 1_048_576).toFixed(1)
  view.recordMeta.textContent = `${duration(clip.durationMs)} • ${mb} MB`
  // The clip is a blob in the extension origin, which this page cannot play, so
  // a small extension page loads it inside the card. A page CSP without
  // chrome-extension: in frame-src would block that.
  view.recordPlayer.hidden = true
  view.recordVideo.hidden = false
  view.recordVideo.src = browser.runtime.getURL('/clip.html')
  view.recordCard.hidden = false
  view.recordCard.scrollIntoView({ block: 'nearest' })
  clipFrom = 'tab'
}

// The share-dialog fallback records in the page, so its blob plays directly.
function showLocalClip(url: string, durationMs: number, bytes: number): void {
  if (!view) return
  const mb = (bytes / 1_048_576).toFixed(1)
  view.recordMeta.textContent = `${duration(durationMs)} • ${mb} MB`
  view.recordVideo.hidden = true
  view.recordPlayer.hidden = false
  view.recordPlayer.src = url
  view.recordCard.hidden = false
  view.recordCard.scrollIntoView({ block: 'nearest' })
  clipFrom = 'local'
}

function clearPreview(): void {
  if (!view) return
  view.recordVideo.removeAttribute('src')
  view.recordPlayer.pause()
  view.recordPlayer.removeAttribute('src')
  view.recordPlayer.load()
  view.recordCard.hidden = true
  if (clipUrl) URL.revokeObjectURL(clipUrl)
  clipUrl = ''
  clipName = ''
}

function downloadBlob(url: string, filename: string): void {
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
}

async function downloadClip(): Promise<void> {
  if (clipFrom === 'local') {
    if (clipUrl) downloadBlob(clipUrl, clipName)
    return
  }
  try {
    const response = (await browser.runtime.sendMessage({ type: 'qa:video-download' })) as VideoResponse
    if (!response?.ok) alert(response?.error ?? 'The recording could not be downloaded')
  } catch (error) {
    alert(error instanceof Error ? error.message : String(error))
  }
}

async function removeClip(): Promise<void> {
  const fromTab = clipFrom === 'tab'
  clearPreview()
  if (!fromTab) return
  try {
    await browser.runtime.sendMessage({ type: 'qa:video-discard' })
  } catch {
    // the preview is already gone
  }
}

function tick(): void {
  if (!view || !recording) return
  const seconds = Math.max(0, Math.floor((Date.now() - recStartedAt) / 1000))
  view.recTime.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

function renderRecording(): void {
  if (!view) return
  view.root.classList.toggle('recording', recording)
  view.recLabel.textContent = recording ? 'Stop' : 'Record'
  view.recTime.hidden = !recording
  if (recTimer !== null) {
    window.clearInterval(recTimer)
    recTimer = null
  }
  if (!recording) {
    view.recTime.textContent = '0:00'
    return
  }
  tick()
  recTimer = window.setInterval(tick, 1000)
}

// Silent capture records the tab in the offscreen document and crops it to the
// device frame. Chrome only allows it after the extension was invoked on that
// tab (activeTab), so the page's own share dialog is the fallback.
async function startRecording(): Promise<void> {
  if (!view) return
  const crop = captureCrop(captureArea(), {
    width: window.innerWidth,
    height: window.innerHeight,
  })
  if (crop.width <= 0 || crop.height <= 0) {
    alert('The device frame is off screen')
    return
  }
  view.rec.disabled = true
  try {
    const response = (await browser.runtime.sendMessage({
      type: 'qa:video-start',
      payload: { crop, label: `mobile-${slug(preset.name)}-${preset.width}x${preset.height}` },
    })) as VideoResponse
    if (response?.ok && response.state) {
      if (!view) {
        // the overlay closed while the recorder was starting
        void browser.runtime.sendMessage({ type: 'qa:video-stop' }).catch(() => undefined)
        return
      }
      recording = true
      recStartedAt = response.state.startedAt
      // Starting a recording discards any clip still waiting in the preview.
      clearPreview()
      renderRecording()
      return
    }
    if (
      response?.reason !== 'tab-capture-unavailable' &&
      !isTabCaptureUnavailable(response?.error)
    ) {
      alert(response?.error ?? 'The recorder did not start')
      return
    }
    await startLocalRecording(crop)
  } catch (error) {
    // Cancelling the browser share dialog is not an error worth an alert.
    if (error instanceof DOMException && error.name === 'NotAllowedError') return
    alert(error instanceof Error ? error.message : String(error))
  } finally {
    if (view) view.rec.disabled = false
  }
}

async function startLocalRecording(crop: CaptureCrop): Promise<void> {
  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: { frameRate: CAPTURE_LIMITS.maxFrameRate },
    audio: false,
    // Chrome still shows its dialog; this only preselects the tab so the crop
    // matches what the recorder keeps.
    preferCurrentTab: true,
    selfBrowserSurface: 'include',
  } as DisplayMediaStreamOptions)
  if (!view) {
    stream.getTracks().forEach((track) => track.stop())
    return
  }
  try {
    session = await startClip(stream, crop)
  } catch (error) {
    stream.getTracks().forEach((track) => track.stop())
    throw error
  }
  media = stream
  // Chrome's own "Stop sharing" bar ends the track without touching our UI.
  stream.getVideoTracks()[0]?.addEventListener('ended', () => void stopRecording(), { once: true })
  recording = true
  recStartedAt = Date.now()
  clearPreview()
  renderRecording()
  capTimer = window.setTimeout(() => void stopRecording(), 5 * 60 * 1000)
}

async function stopRecording(): Promise<void> {
  if (!recording) return
  recording = false
  renderRecording()
  if (capTimer !== null) {
    window.clearTimeout(capTimer)
    capTimer = null
  }
  if (session) {
    await stopLocalRecording()
    return
  }
  try {
    const response = (await browser.runtime.sendMessage({
      type: 'qa:video-stop',
    })) as VideoResponse
    if (!response?.ok) {
      alert(response?.error ?? 'The recording could not be saved')
      return
    }
    if (!response.clip) return
    // Closed mid-recording: there is no card left to preview, so keep the clip.
    if (view) showClip(response.clip)
    else void browser.runtime.sendMessage({ type: 'qa:video-download' }).catch(() => undefined)
  } catch (error) {
    alert(error instanceof Error ? error.message : String(error))
  }
}

async function stopLocalRecording(): Promise<void> {
  const active = session
  const stream = media
  session = null
  media = null
  if (!active) return
  const durationMs = Date.now() - recStartedAt
  if (view) view.rec.disabled = true
  try {
    const recorded = await active.stop()
    stream?.getTracks().forEach((track) => track.stop())
    const url = URL.createObjectURL(recorded.blob)
    clipUrl = url
    clipName = `video-mobile-${deviceLabel()}.${recorded.extension}`
    if (view) showLocalClip(url, durationMs, recorded.blob.size)
    else downloadBlob(url, clipName)
  } catch (error) {
    alert(error instanceof Error ? error.message : String(error))
  } finally {
    if (view) view.rec.disabled = false
  }
}

function presetButton(item: DevicePreset): HTMLButtonElement {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'preset g-tile'
  button.style.setProperty('--i', String(presetSeq++))
  button.classList.toggle('active', item.id === preset.id)
  button.addEventListener('click', () => selectPreset(item))

  const mini = document.createElement('span')
  mini.className = 'mini'
  mini.setAttribute('aria-hidden', 'true')
  const screen = document.createElement('span')
  screen.className = 'mini-screen'
  const notch = document.createElement('span')
  notch.className = 'mini-notch'
  const glint = document.createElement('span')
  glint.className = 'mini-glint'
  screen.append(notch, glint)
  mini.append(screen)
  const name = document.createElement('span')
  name.className = 'preset-name'
  name.textContent = item.name
  const size = document.createElement('span')
  size.className = 'preset-size'
  size.textContent = `${item.width} × ${item.height}`

  button.append(mini, name, size)
  return button
}

function group(title: string, items: DevicePreset[]): HTMLElement {
  const section = document.createElement('section')
  const heading = document.createElement('h3')
  heading.className = 'group-title'
  heading.textContent = title
  section.append(heading)
  for (const item of items) {
    if (!item.custom) {
      section.append(presetButton(item))
      continue
    }
    const row = document.createElement('div')
    row.className = 'custom-row'
    const presetBtn = presetButton(item)
    const remove = document.createElement('button')
    remove.type = 'button'
    remove.className = 'remove g-tile'
    remove.style.setProperty('--i', presetBtn.style.getPropertyValue('--i'))
    const cross = document.createElement('span')
    cross.className = 'remove-x'
    cross.setAttribute('aria-hidden', 'true')
    cross.textContent = '×'
    remove.append(cross)
    remove.title = `Delete ${item.name}`
    remove.setAttribute('aria-label', `Delete ${item.name}`)
    remove.addEventListener('click', () => void deleteCustom(item))
    row.append(presetBtn, remove)
    section.append(row)
  }
  return section
}

function renderPresets(): void {
  if (!view) return
  presetSeq = 3
  const personal = DEVICE_PRESETS.filter((item) => item.personal)
  view.list.replaceChildren(group('Popular phones', DEVICE_PRESETS.filter((item) => !item.personal)))
  if (personal.length) view.list.append(group('My devices', personal))
  if (customDevices.length) view.list.append(group('Custom', customDevices))
}

function selectPreset(next: DevicePreset): void {
  preset = { ...next }
  void browser.storage.local.set({ [SELECTED_DEVICE_KEY]: preset }).catch(() => undefined)
  renderPresets()
  applyLayout()
}

async function saveCustom(): Promise<void> {
  await browser.storage.local.set({ [CUSTOM_DEVICES_KEY]: customDevices })
}

async function deleteCustom(item: DevicePreset): Promise<void> {
  customDevices = customDevices.filter((device) => device.id !== item.id)
  await saveCustom()
  if (preset.id === item.id) selectPreset(DEVICE_PRESETS[0]!)
  else renderPresets()
}

function bind(): void {
  if (!view) return
  node<HTMLButtonElement>(view.root, '.close').addEventListener('click', close)
  view.shot.addEventListener('click', () => void takeShot())
  view.rec.addEventListener('click', () => {
    if (recording) void stopRecording()
    else void startRecording()
  })
  node<HTMLButtonElement>(view.root, '.rotate').addEventListener('click', () => {
    preset = rotatePreset(preset)
    applyLayout()
  })
  node<HTMLButtonElement>(view.root, '.new').addEventListener('click', () => {
    if (!view) return
    view.form.hidden = false
    view.newCustom.hidden = true
    view.formError.hidden = true
    view.width.value = String(preset.width)
    view.height.value = String(preset.height)
    view.name.value = ''
    view.name.focus()
  })
  node<HTMLButtonElement>(view.root, '.c-cancel').addEventListener('click', () => {
    if (!view) return
    view.form.hidden = true
    view.newCustom.hidden = false
    view.formError.hidden = true
  })
  view.form.addEventListener('submit', (event) => {
    event.preventDefault()
    if (!view) return
    const device = customDevice(view.name.value, Number(view.width.value), Number(view.height.value))
    if (!device) {
      view.formError.textContent = 'Width 200–1200 and height 320–1600.'
      view.formError.hidden = false
      return
    }
    customDevices.push(device)
    void saveCustom()
    view.form.hidden = true
    view.newCustom.hidden = false
    selectPreset(device)
  })
  node<HTMLButtonElement>(view.root, '.shot-card .clip-edit').addEventListener('click', () => void editShot())
  node<HTMLButtonElement>(view.root, '.shot-card .clip-copy').addEventListener('click', () => void copyShot())
  node<HTMLButtonElement>(view.root, '.shot-card .clip-download').addEventListener('click', () => void downloadShot())
  node<HTMLButtonElement>(view.root, '.shot-card .clip-remove').addEventListener('click', hideShot)
  node<HTMLButtonElement>(view.root, '.record-card .clip-download').addEventListener('click', () => void downloadClip())
  node<HTMLButtonElement>(view.root, '.record-card .clip-remove').addEventListener('click', () => void removeClip())
}

function onKey(event: KeyboardEvent): void {
  if (event.key !== 'Escape') return
  event.preventDefault()
  event.stopPropagation()
  close()
}

async function open(): Promise<void> {
  if (host) return
  // An overlay left behind by a previous extension build would cover the page
  // but no longer answer messages, so clear it before mounting a new one.
  document.getElementById('mea-device-preview')?.remove()

  const stored = await browser.storage.local.get([CUSTOM_DEVICES_KEY, SELECTED_DEVICE_KEY])
  const savedCustom = stored[CUSTOM_DEVICES_KEY]
  customDevices = Array.isArray(savedCustom) ? savedCustom.filter(isPreset) : []
  const saved = stored[SELECTED_DEVICE_KEY]
  if (isPreset(saved)) preset = saved

  const container = document.createElement('div')
  container.id = 'mea-device-preview'
  const shadow = container.attachShadow({ mode: 'open' })
  shadow.innerHTML = `<style>${overlayCss}</style>${MARKUP}`

  view = {
    root: node<HTMLElement>(shadow, '.root'),
    stage: node<HTMLElement>(shadow, '.stage'),
    phone: node<HTMLElement>(shadow, '.phone'),
    screen: node<HTMLElement>(shadow, '.screen'),
    frame: node<HTMLIFrameElement>(shadow, '.screen iframe'),
    title: node<HTMLElement>(shadow, '.device-title'),
    titleName: node<HTMLElement>(shadow, '.device-name'),
    titleSize: node<HTMLElement>(shadow, '.device-size'),
    size: node<HTMLElement>(shadow, '.size'),
    list: node<HTMLElement>(shadow, '.list'),
    form: node<HTMLFormElement>(shadow, '.custom'),
    name: node<HTMLInputElement>(shadow, '.c-name'),
    width: node<HTMLInputElement>(shadow, '.c-width'),
    height: node<HTMLInputElement>(shadow, '.c-height'),
    formError: node<HTMLElement>(shadow, '.form-error'),
    newCustom: node<HTMLButtonElement>(shadow, '.new'),
    shot: node<HTMLButtonElement>(shadow, '.shot'),
    rec: node<HTMLButtonElement>(shadow, '.rec'),
    recLabel: node<HTMLElement>(shadow, '.rec-label'),
    recTime: node<HTMLElement>(shadow, '.rec-time'),
    shotCard: node<HTMLElement>(shadow, '.shot-card'),
    shotMeta: node<HTMLElement>(shadow, '.shot-card .clip-meta'),
    shotImage: node<HTMLImageElement>(shadow, '.clip-shot'),
    copy: node<HTMLButtonElement>(shadow, '.shot-card .clip-copy'),
    recordCard: node<HTMLElement>(shadow, '.record-card'),
    recordMeta: node<HTMLElement>(shadow, '.record-card .clip-meta'),
    recordVideo: node<HTMLIFrameElement>(shadow, '.clip-video'),
    recordPlayer: node<HTMLVideoElement>(shadow, '.clip-player'),
  }
  host = container
  savedOverflow = document.documentElement.style.overflow
  document.documentElement.style.overflow = 'hidden'
  document.body.append(container)

  // Phones have overlay scrollbars; the framed document would otherwise lose
  // 15px of layout width to a desktop scrollbar.
  const frame = view.frame
  frame.addEventListener('load', () => {
    try {
      const doc = frame.contentDocument
      if (!doc?.head) return
      const style = doc.createElement('style')
      style.textContent =
        'html,body{scrollbar-width:none}html::-webkit-scrollbar,body::-webkit-scrollbar{width:0;height:0}'
      doc.head.append(style)
    } catch {
      // navigated to another origin, leave it alone
    }
  })

  bind()
  renderPresets()
  applyLayout()
  motion = wireGlassMotion({
    root: view.root,
    cardSelector: '.g-tile',
    tiltSelector: '.g-tile:not(.device-title)',
    pulseSelector: 'button',
    dealMs: 1400,
  })
  motion.playDealIn()
  view.frame.src = location.href

  document.addEventListener('keydown', onKey, true)
  window.addEventListener('resize', fit)
}

function close(): void {
  if (!host) return
  motion?.cancel()
  motion = null
  if (recording) void stopRecording()
  if (recTimer !== null) {
    window.clearInterval(recTimer)
    recTimer = null
  }
  document.removeEventListener('keydown', onKey, true)
  window.removeEventListener('resize', fit)
  hideShot()
  clearPreview()
  host.remove()
  document.documentElement.style.overflow = savedOverflow
  host = null
  view = null
}

function onMessage(
  message: unknown,
  _sender: unknown,
  sendResponse: (response: unknown) => void,
): boolean | undefined {
  const msg = message as DevicePreviewMessage | null
  if (msg?.type !== 'qa:device-preview') return
  const run = host ? Promise.resolve(close()) : open()
  void run
    .then(() => sendResponse({ ok: true }))
    .catch((error: unknown) =>
      sendResponse({ ok: false, error: error instanceof Error ? error.message : String(error) }),
    )
  return true
}

// The recorder stops itself at the duration cap and saves the clip; the overlay
// still shows a running timer unless it hears about it.
function onVideoEnded(message: unknown): void {
  const msg = message as { type?: string; payload?: VideoClip } | null
  if (msg?.type !== 'qa:video-ended' || !recording) return
  recording = false
  renderRecording()
  if (msg.payload) showClip(msg.payload)
}

type PreviewRuntime = { stop: () => void }
const RUNTIME_KEY = '__meaDevicePreviewRuntime'

// The panel injects this file again when a page still runs an older copy, so a
// new instance takes over from the previous one instead of stacking a second
// overlay and a second message listener.
function start(): void {
  const scope = window as unknown as Record<string, PreviewRuntime | undefined>
  scope[RUNTIME_KEY]?.stop()

  const runtime: PreviewRuntime = {
    stop: () => {
      close()
      browser.runtime.onMessage.removeListener(onMessage)
      browser.runtime.onMessage.removeListener(onVideoEnded)
      if (scope[RUNTIME_KEY] === runtime) delete scope[RUNTIME_KEY]
    },
  }
  scope[RUNTIME_KEY] = runtime
  browser.runtime.onMessage.addListener(onMessage)
  browser.runtime.onMessage.addListener(onVideoEnded)
}

export default defineContentScript({
  // Any site: the frame reloads the host page itself, so it stays same-origin.
  // Browser pages, the Web Store, and PDFs still cannot host a content script.
  matches: ['<all_urls>'],
  runAt: 'document_idle',

  main() {
    start()
  },
})
