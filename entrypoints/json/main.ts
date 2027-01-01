import { formatJson, minifyJson } from '../sidepanel/it-tools'
import { tokenizeJson } from '../../utils/json-highlight'
import { wireJsonMotion } from './motion'

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id)
  if (!node) throw new Error(`Missing element #${id}`)
  return node as T
}

const ui = {
  input: el<HTMLTextAreaElement>('json-input'),
  output: el<HTMLPreElement>('json-output'),
  outputCode: el<HTMLElement>('json-output-code'),
  format: el<HTMLButtonElement>('json-format'),
  minify: el<HTMLButtonElement>('json-minify'),
  clear: el<HTMLButtonElement>('json-clear'),
  copy: el<HTMLButtonElement>('json-copy'),
  copyLabel: el<HTMLSpanElement>('json-copy-label'),
  status: el<HTMLSpanElement>('status'),
  inputStats: el<HTMLSpanElement>('input-stats'),
  outputStats: el<HTMLSpanElement>('output-stats'),
  search: el<HTMLInputElement>('json-search'),
  searchCount: el<HTMLSpanElement>('json-search-count'),
  searchPrev: el<HTMLButtonElement>('json-search-prev'),
  searchNext: el<HTMLButtonElement>('json-search-next'),
}

const motion = wireJsonMotion({
  root: document.body,
  cardSelector: '.g-tile',
  tiltSelector: '.tool, .local-badge',
  pulseSelector: '.tool, .local-badge',
})

const KEY_COLOR_COUNT = 12

let statusTimer: number | null = null
let copyTimer: number | null = null
let outputText = ''
let searchQuery = ''
let activeMatch = 0
let matchCount = 0

function appendPiece(
  parent: Node,
  text: string,
  className: string,
  match: 'none' | 'hit' | 'current',
): void {
  if (!text) return
  const span = className ? document.createElement('span') : null
  if (span) {
    span.className = className
    parent.appendChild(span)
  }
  const target: Node = span ?? parent
  if (match === 'none') {
    target.appendChild(document.createTextNode(text))
    return
  }
  const mark = document.createElement('mark')
  mark.className = match === 'current' ? 'hit current' : 'hit'
  mark.textContent = text
  target.appendChild(mark)
}

function updateSearchControls(): void {
  const hasQuery = searchQuery.length > 0
  ui.searchCount.textContent = hasQuery ? `${matchCount ? activeMatch + 1 : 0}/${matchCount}` : ''
  ui.searchPrev.disabled = matchCount === 0
  ui.searchNext.disabled = matchCount === 0
}

// Color keys by object nesting depth: every key at the same level shares a
// color, so siblings like name/enabled/impressionData/variant look alike.
// Arrays are skipped in the depth count, matching how people read JSON levels.
function renderOutput(scrollToMatch = false): void {
  const fragment = document.createDocumentFragment()
  const query = searchQuery.toLowerCase()
  let depth = 0
  let matchIndex = 0
  for (const token of tokenizeJson(outputText)) {
    let className: string = token.cls
    if (token.cls === 'k') {
      const level = Math.max(1, depth)
      className = `k key-${(level - 1) % KEY_COLOR_COUNT}`
    } else if (!token.cls) {
      for (const char of token.text) {
        if (char === '{') depth++
        else if (char === '}') depth = Math.max(0, depth - 1)
      }
    }
    if (!query) {
      appendPiece(fragment, token.text, className, 'none')
      continue
    }
    const haystack = token.text.toLowerCase()
    let from = 0
    let hit = haystack.indexOf(query, from)
    if (hit === -1) {
      appendPiece(fragment, token.text, className, 'none')
      continue
    }
    while (hit !== -1) {
      appendPiece(fragment, token.text.slice(from, hit), className, 'none')
      appendPiece(
        fragment,
        token.text.slice(hit, hit + query.length),
        className,
        matchIndex === activeMatch ? 'current' : 'hit',
      )
      matchIndex++
      from = hit + query.length
      hit = haystack.indexOf(query, from)
    }
    if (from < token.text.length) appendPiece(fragment, token.text.slice(from), className, 'none')
  }
  matchCount = matchIndex
  if (matchCount === 0) activeMatch = 0
  ui.outputCode.replaceChildren(fragment)
  updateSearchControls()
  if (scrollToMatch) {
    ui.outputCode.querySelector('mark.current')?.scrollIntoView({ block: 'center', inline: 'nearest' })
  }
}

function statsText(text: string): string {
  const lines = text ? text.split(/\r\n|\r|\n/).length : 0
  const chars = [...text].length
  return `${lines} ${lines === 1 ? 'line' : 'lines'} · ${chars} ${chars === 1 ? 'char' : 'chars'}`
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

function clearStatus(): void {
  if (statusTimer !== null) window.clearTimeout(statusTimer)
  statusTimer = null
  ui.status.textContent = ''
  delete ui.status.dataset.state
}

function syncStats(): void {
  ui.inputStats.textContent = statsText(ui.input.value)
  ui.outputStats.textContent = statsText(outputText)
}

function setOutput(result: string | null, label: string): void {
  activeMatch = 0
  if (result === null) {
    outputText = ''
    renderOutput()
    ui.copy.disabled = true
    syncStats()
    showStatus('Invalid JSON', 'error')
    return
  }
  outputText = result
  renderOutput()
  ui.copy.disabled = !result
  syncStats()
  showStatus(label)
}

function applyFormat(): void {
  if (!ui.input.value.trim()) {
    showStatus('Paste JSON first', 'error')
    return
  }
  setOutput(formatJson(ui.input.value), 'Formatted')
}

function applyMinify(): void {
  if (!ui.input.value.trim()) {
    showStatus('Paste JSON first', 'error')
    return
  }
  setOutput(minifyJson(ui.input.value), 'Minified')
}

function clearAll(): void {
  ui.input.value = ''
  outputText = ''
  activeMatch = 0
  renderOutput()
  ui.copy.disabled = true
  clearStatus()
  syncStats()
  ui.input.focus()
}

function setSearchQuery(value: string): void {
  searchQuery = value
  activeMatch = 0
  renderOutput(true)
}

function stepMatch(delta: number): void {
  if (matchCount === 0) return
  activeMatch = (activeMatch + delta + matchCount) % matchCount
  renderOutput(true)
}

async function copyOutput(): Promise<void> {
  if (!outputText) return
  try {
    await navigator.clipboard.writeText(outputText)
    ui.copyLabel.textContent = 'Copied'
    if (copyTimer !== null) window.clearTimeout(copyTimer)
    copyTimer = window.setTimeout(() => {
      copyTimer = null
      ui.copyLabel.textContent = 'Copy'
    }, 1500)
    showStatus('Copied to clipboard')
  } catch {
    showStatus('Copy failed', 'error')
  }
}

const shortcuts: Record<string, () => void> = {
  Digit1: applyFormat,
  Digit2: applyMinify,
  Digit3: clearAll,
}

window.addEventListener('keydown', (event) => {
  if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  if (!Object.hasOwn(shortcuts, event.code)) return
  event.preventDefault()
  shortcuts[event.code]!()
})

ui.input.addEventListener('input', syncStats)
// Run Format right after the browser inserts pasted text, so a paste is enough.
ui.input.addEventListener('paste', () => window.setTimeout(applyFormat, 0))
ui.format.addEventListener('click', applyFormat)
ui.minify.addEventListener('click', applyMinify)
ui.clear.addEventListener('click', clearAll)
ui.copy.addEventListener('click', () => void copyOutput())
ui.search.addEventListener('input', () => setSearchQuery(ui.search.value))
ui.search.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault()
    stepMatch(event.shiftKey ? -1 : 1)
  } else if (event.key === 'Escape' && ui.search.value) {
    event.preventDefault()
    ui.search.value = ''
    setSearchQuery('')
  }
})
ui.searchPrev.addEventListener('click', () => stepMatch(-1))
ui.searchNext.addEventListener('click', () => stepMatch(1))

syncStats()
ui.input.focus()
motion.playDealIn()
