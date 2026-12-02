import { browser } from 'wxt/browser'
import overlayCss from '../assets/device-preview.css?raw'
import meaLogo from '../assets/logo-mea-dark.png?inline'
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
import type {
  DevicePreviewMessage,
  ScreenshotResponse,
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
  bar: HTMLElement
}

const MARKUP = `
  <div class="root">
    <header class="topbar">
      <img class="mea-logo" src="${meaLogo}" alt="MEA Digital Marketing" />
      <div class="topbar-center">
        <span class="badge" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round">
            <rect x="7" y="3" width="10" height="18" rx="2.6" />
            <path d="M11 18h2" />
          </svg>
        </span>
        <div class="topbar-text">
          <h2>Device Preview</h2>
          <p>Test and view your page on different device sizes</p>
        </div>
      </div>
      <button class="close" type="button" aria-label="Close device preview">✕</button>
    </header>
    <section class="stage" aria-label="Device preview">
      <div class="device">
        <div class="device-title">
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
      <div class="shot-bar">
        <button class="shot" type="button" title="Save a PNG of the phone and its name">Screenshot</button>
        <button class="rec" type="button" title="Record the phone and its name">
          <span class="dot" aria-hidden="true"></span>
          <span class="rec-label">Record</span>
        </button>
        <span class="rec-time" hidden>0:00</span>
      </div>
    </section>
    <aside class="rail" aria-label="Device presets">
      <div class="size-row">
        <span class="size"></span>
        <button class="rotate" type="button">Rotate</button>
      </div>
      <div class="list"></div>
      <form class="custom" hidden>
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
      <button class="new" type="button">+ Custom preset</button>
    </aside>
  </div>
`

let host: HTMLElement | null = null
let view: View | null = null
let preset: DevicePreset = DEVICE_PRESETS[0]!
let customDevices: DevicePreset[] = []
let savedOverflow = ''
let recording = false
let recStartedAt = 0
let recTimer: number | null = null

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
  // The toolbar sits in the tab, not in the crop; hide it so a small window
  // can never put it inside the evidence.
  view.bar.hidden = true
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
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    if (!blob) {
      alert('The screenshot could not be saved')
      return
    }
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `screenshot-mobile-${deviceLabel()}.png`
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
  } catch (error) {
    alert(error instanceof Error ? error.message : String(error))
  } finally {
    if (view) {
      view.shot.disabled = false
      view.bar.hidden = false
    }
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
    if (!response?.ok || !response.state) {
      alert(response?.error ?? 'The recorder did not start')
      return
    }
    if (!view) {
      // the overlay closed while the recorder was starting
      void browser.runtime.sendMessage({ type: 'qa:video-stop' }).catch(() => undefined)
      return
    }
    recording = true
    recStartedAt = response.state.startedAt
    renderRecording()
  } catch (error) {
    alert(error instanceof Error ? error.message : String(error))
  } finally {
    if (view) view.rec.disabled = false
  }
}

async function stopRecording(): Promise<void> {
  if (!recording) return
  recording = false
  renderRecording()
  try {
    const response = (await browser.runtime.sendMessage({
      type: 'qa:video-stop',
    })) as VideoResponse
    if (!response?.ok) {
      alert(response?.error ?? 'The recording could not be saved')
      return
    }
    await browser.runtime.sendMessage({ type: 'qa:video-download' })
  } catch (error) {
    alert(error instanceof Error ? error.message : String(error))
  }
}

function presetButton(item: DevicePreset): HTMLButtonElement {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'preset'
  button.classList.toggle('active', item.id === preset.id)
  button.addEventListener('click', () => selectPreset(item))

  const mini = document.createElement('span')
  mini.className = 'mini'
  mini.setAttribute('aria-hidden', 'true')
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
    const remove = document.createElement('button')
    remove.type = 'button'
    remove.className = 'remove'
    remove.textContent = '×'
    remove.title = `Delete ${item.name}`
    remove.setAttribute('aria-label', `Delete ${item.name}`)
    remove.addEventListener('click', () => void deleteCustom(item))
    row.append(presetButton(item), remove)
    section.append(row)
  }
  return section
}

function renderPresets(): void {
  if (!view) return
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
    frame: node<HTMLIFrameElement>(shadow, 'iframe'),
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
    bar: node<HTMLElement>(shadow, '.shot-bar'),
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
  view.frame.src = location.href

  document.addEventListener('keydown', onKey, true)
  window.addEventListener('resize', fit)
}

function close(): void {
  if (!host) return
  if (recording) void stopRecording()
  if (recTimer !== null) {
    window.clearInterval(recTimer)
    recTimer = null
  }
  document.removeEventListener('keydown', onKey, true)
  window.removeEventListener('resize', fit)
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
  const msg = message as { type?: string } | null
  if (msg?.type !== 'qa:video-ended' || !recording) return
  recording = false
  renderRecording()
  void browser.runtime.sendMessage({ type: 'qa:video-download' }).catch(() => undefined)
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
