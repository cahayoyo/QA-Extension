import { browser } from 'wxt/browser'
import overlayCss from '../assets/device-preview.css?raw'
import meaLogo from '../assets/logo-mea-dark.png?inline'
import {
  CUSTOM_DEVICES_KEY,
  DEVICE_PRESETS,
  SELECTED_DEVICE_KEY,
  customDevice,
  deviceScale,
  rotatePreset,
  type DevicePreset,
} from '../utils/devices'
import type { DevicePreviewMessage } from '../utils/types'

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
  document.removeEventListener('keydown', onKey, true)
  window.removeEventListener('resize', fit)
  host.remove()
  document.documentElement.style.overflow = savedOverflow
  host = null
  view = null
}

export default defineContentScript({
  // Any site: the frame reloads the host page itself, so it stays same-origin.
  // Browser pages, the Web Store, and PDFs still cannot host a content script.
  matches: ['<all_urls>'],
  runAt: 'document_idle',

  main() {
    browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      const msg = message as DevicePreviewMessage | null
      if (msg?.type !== 'qa:device-preview') return
      const run = host ? Promise.resolve(close()) : open()
      void run
        .then(() => sendResponse({ ok: true }))
        .catch((error: unknown) =>
          sendResponse({ ok: false, error: error instanceof Error ? error.message : String(error) }),
        )
      return true
    })
  },
})
