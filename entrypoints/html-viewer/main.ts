import { browser } from 'wxt/browser'
import { wireViewerMotion } from './motion'
import {
  HTML_VIEWER_DOC_MESSAGE,
  HTML_VIEWER_PAGE_KEY,
  HTML_VIEWER_READY_MESSAGE,
  HTML_VIEWER_SHORTCUT_MESSAGE,
  formatHtml,
  highlightHtml,
  htmlSample,
  htmlStats,
  htmlViewerPageDoc,
  type HtmlViewerPageMode,
  type HtmlViewerPagePayload,
} from '../../utils/html-viewer'

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id)
  if (!node) throw new Error(`Missing element #${id}`)
  return node as T
}

const ui = {
  editor: el<HTMLDivElement>('editor'),
  code: el<HTMLTextAreaElement>('code'),
  highlight: el<HTMLPreElement>('highlight'),
  highlightCode: el<HTMLElement>('highlight-code'),
  gutter: el<HTMLDivElement>('gutter'),
  previewFrame: el<HTMLIFrameElement>('preview-frame'),
  stats: el<HTMLSpanElement>('stats'),
  status: el<HTMLSpanElement>('status'),
  previewPage: el<HTMLButtonElement>('preview-page'),
  highlightPage: el<HTMLButtonElement>('highlight-page'),
  format: el<HTMLButtonElement>('format'),
  sample: el<HTMLButtonElement>('sample'),
  importBtn: el<HTMLButtonElement>('import'),
  importFile: el<HTMLInputElement>('import-file'),
  exportBtn: el<HTMLButtonElement>('export'),
  clear: el<HTMLButtonElement>('clear'),
  themeToggle: el<HTMLButtonElement>('toggle-theme'),
  themeLabel: el<HTMLSpanElement>('theme-label'),
  themeSun: el<HTMLElement>('theme-sun'),
  themeMoon: el<HTMLElement>('theme-moon'),
}

const motion = wireViewerMotion({
  root: document.body,
  cardSelector: '.g-tile',
  tiltSelector: '.tool, .topbar-btn',
  pulseSelector: '.tool, .topbar-btn',
})

type Theme = 'dark' | 'light'
const THEME_KEY = 'qa:html-viewer-theme'

let previewTimer: number | null = null
let statusTimer: number | null = null

function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme
  const dark = theme === 'dark'
  ui.themeSun.toggleAttribute('hidden', !dark)
  ui.themeMoon.toggleAttribute('hidden', dark)
  ui.themeLabel.textContent = dark ? 'Light theme' : 'Dark theme'
  const label = dark ? 'Switch to light theme' : 'Switch to dark theme'
  ui.themeToggle.title = label
  ui.themeToggle.setAttribute('aria-label', label)
}

function toggleTheme(): void {
  const theme: Theme = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'
  applyTheme(theme)
  localStorage.setItem(THEME_KEY, theme)
  motion.playDealIn()
}

function showStatus(message: string, state: 'ok' | 'error' = 'ok'): void {
  if (statusTimer !== null) window.clearTimeout(statusTimer)
  ui.status.textContent = message
  ui.status.dataset.state = state
  statusTimer = window.setTimeout(() => {
    statusTimer = null
    ui.status.textContent = ''
    delete ui.status.dataset.state
  }, 3500)
}

let editorHScroll = -1

function syncScroll(): void {
  const hScroll = ui.code.offsetHeight - ui.code.clientHeight
  if (hScroll !== editorHScroll) {
    editorHScroll = hScroll
    ui.editor.style.setProperty('--editor-hscroll', `${hScroll}px`)
  }
  ui.highlight.scrollTop = ui.code.scrollTop
  ui.highlight.scrollLeft = ui.code.scrollLeft
  ui.gutter.scrollTop = ui.code.scrollTop
}

function sendPreview(): void {
  ui.previewFrame.contentWindow?.postMessage({ type: HTML_VIEWER_DOC_MESSAGE, doc: ui.code.value }, '*')
}

function schedulePreview(): void {
  if (previewTimer !== null) window.clearTimeout(previewTimer)
  previewTimer = window.setTimeout(() => {
    previewTimer = null
    sendPreview()
  }, 150)
}

function renderEditor(sendNow = false): void {
  const value = ui.code.value
  ui.highlightCode.innerHTML = highlightHtml(value)
  const stats = htmlStats(value)
  ui.gutter.textContent = Array.from({ length: stats.lines }, (_, index) => String(index + 1)).join('\n')
  ui.stats.textContent = `${stats.lines} ${stats.lines === 1 ? 'line' : 'lines'} · ${stats.chars} ${stats.chars === 1 ? 'char' : 'chars'}`
  syncScroll()
  if (!sendNow) {
    schedulePreview()
    return
  }
  if (previewTimer !== null) {
    window.clearTimeout(previewTimer)
    previewTimer = null
  }
  sendPreview()
}

function setSource(value: string): void {
  ui.code.value = value
  renderEditor(true)
}

function formatSource(): void {
  setSource(formatHtml(ui.code.value))
  showStatus('Formatted')
}

function loadSample(): void {
  setSource(htmlSample)
  showStatus('Sample loaded')
}

function clearSource(): void {
  setSource('')
  ui.code.focus()
}

function chooseImport(): void {
  ui.importFile.value = ''
  ui.importFile.click()
}

function importFile(file: File): void {
  void file
    .text()
    .then((text) => {
      setSource(text)
      showStatus(`Imported ${file.name}`)
    })
    .catch(() => showStatus('Import failed', 'error'))
}

function exportSource(): void {
  const blob = new Blob([ui.code.value], { type: 'text/html;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'html-viewer.html'
  link.style.display = 'none'
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
  showStatus('Exported html-viewer.html')
}

async function openPage(mode: HtmlViewerPageMode): Promise<void> {
  const payload: HtmlViewerPagePayload = { doc: htmlViewerPageDoc(mode, ui.code.value) }
  try {
    await browser.storage.local.set({ [HTML_VIEWER_PAGE_KEY]: payload })
    await browser.tabs.create({ url: browser.runtime.getURL('/html-preview.html') })
  } catch (error) {
    showStatus(error instanceof Error ? error.message : String(error), 'error')
  }
}

const shortcuts: Record<string, () => void> = {
  Digit1: () => void openPage('preview'),
  Digit2: () => void openPage('highlight'),
  Digit3: formatSource,
  Digit4: loadSample,
  Digit5: clearSource,
  Digit6: chooseImport,
  Digit7: exportSource,
}

function runShortcut(code: string): boolean {
  if (!Object.hasOwn(shortcuts, code)) return false
  shortcuts[code]!()
  return true
}

ui.previewFrame.addEventListener('load', sendPreview)
window.addEventListener('message', (event) => {
  if (event.source !== ui.previewFrame.contentWindow) return
  const data: unknown = event.data
  if (!data || typeof data !== 'object') return
  const message = data as { type?: unknown; code?: unknown }
  if (message.type === HTML_VIEWER_READY_MESSAGE) sendPreview()
  else if (message.type === HTML_VIEWER_SHORTCUT_MESSAGE && typeof message.code === 'string') {
    runShortcut(message.code)
  }
})

window.addEventListener('keydown', (event) => {
  if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  if (!Object.hasOwn(shortcuts, event.code)) return
  event.preventDefault()
  runShortcut(event.code)
})

window.addEventListener('resize', syncScroll)

ui.code.addEventListener('input', () => renderEditor())
ui.code.addEventListener('scroll', syncScroll)
ui.code.addEventListener('keydown', (event) => {
  if (event.key !== 'Tab' || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return
  event.preventDefault()
  ui.code.setRangeText('    ', ui.code.selectionStart, ui.code.selectionEnd, 'end')
  renderEditor()
})

ui.previewPage.addEventListener('click', () => void openPage('preview'))
ui.highlightPage.addEventListener('click', () => void openPage('highlight'))
ui.format.addEventListener('click', formatSource)
ui.sample.addEventListener('click', loadSample)
ui.clear.addEventListener('click', clearSource)
ui.importBtn.addEventListener('click', chooseImport)
ui.importFile.addEventListener('change', () => {
  const file = ui.importFile.files?.[0]
  ui.importFile.value = ''
  if (file) importFile(file)
})
ui.exportBtn.addEventListener('click', exportSource)
ui.themeToggle.addEventListener('click', toggleTheme)

applyTheme(localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark')
ui.code.value = htmlSample
renderEditor(true)
motion.playDealIn()
