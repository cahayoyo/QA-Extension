import { browser } from 'wxt/browser'
import { jsonTokens, prettyJson, type JsonToken } from '../../utils/json-highlight'
import { toCurl, toCurlBundle } from '../../utils/curl'
import { groupNetwork, type NetworkGroup } from '../../utils/network-groups'
import {
  consoleMatches,
  networkMatches,
} from '../../utils/search'
import type {
  CaptureData,
  CaptureResponse,
  ConsoleEntry,
  NetworkEntry,
  NetworkListResponse,
  NetworkLogEntry,
  RuntimeMessage,
} from '../../utils/types'

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id)
  if (!node) throw new Error(`Element #${id} not found`)
  return node as T
}

const params = new URLSearchParams(location.search)
let tabId = Number(params.get('tab'))
if (params.get('embed') === '1') document.body.classList.add('embed')

const ui = {
  statusPill: el<HTMLButtonElement>('status-pill'),
  statusLabel: el<HTMLSpanElement>('status-label'),
  statusText: el<HTMLSpanElement>('status-text'),
  search: el<HTMLInputElement>('search'),
  searchClear: el<HTMLButtonElement>('search-clear'),
  searchBar: el<HTMLDivElement>('search-bar'),
  searchReset: el<HTMLButtonElement>('search-reset'),
  resultCount: el<HTMLSpanElement>('result-count'),
  menu: el<HTMLDetailsElement>('menu'),
  menuCollapse: el<HTMLButtonElement>('menu-collapse'),
  clearAll: el<HTMLButtonElement>('clear-all'),
  start: el<HTMLButtonElement>('start'),
  stop: el<HTMLButtonElement>('stop'),
  consoleCount: el<HTMLSpanElement>('console-count'),
  consoleList: el<HTMLUListElement>('console'),
  consoleFilters: el<HTMLDivElement>('console-filters'),
  consoleEmpty: el<HTMLDivElement>('console-empty'),
  consoleEmptyTitle: el<HTMLHeadingElement>('console-empty-title'),
  consoleEmptyText: el<HTMLParagraphElement>('console-empty-text'),
  consolePane: el<HTMLElement>('console-pane'),
  consoleBody: el<HTMLElement>('console-body'),
  toggleConsole: el<HTMLButtonElement>('toggle-console'),
  networkCount: el<HTMLSpanElement>('network-count'),
  networkList: el<HTMLUListElement>('network'),
  networkEmpty: el<HTMLDivElement>('network-empty'),
  networkEmptyTitle: el<HTMLHeadingElement>('network-empty-title'),
  networkEmptyText: el<HTMLParagraphElement>('network-empty-text'),
  networkPane: el<HTMLElement>('network-pane'),
  networkBody: el<HTMLElement>('network-body'),
  networkSplit: el<HTMLElement>('network-split'),
  networkDetail: el<HTMLElement>('network-detail'),
  toggleNetwork: el<HTMLButtonElement>('toggle-network'),
  clearNetwork: el<HTMLButtonElement>('clear-network'),
}

let rendered = ''
let latest: { data: CaptureData; network: NetworkLogEntry[] } | null = null
let query = ''
let levelFilter: ConsoleEntry['level'] | 'all' = 'all'
// The request whose details fill the right-hand pane. Kept across list rebuilds.
let selectedId: number | null = null
let detailKey = ''
// The pane shows details beside the list only when there is room; below this
// width a request expands inline below its row instead.
const SPLIT_MIN_WIDTH = 620
let wide = ui.networkBody.clientWidth >= SPLIT_MIN_WIDTH

// Network rows live in IndexedDB (unlimited), not in the 1 s capture payload.
// Load once per tab and patch from the background's live broadcasts.
const networkLog = new Map<number, NetworkLogEntry>()
let networkTab = -1

const LEVELS: { key: ConsoleEntry['level'] | 'all'; label: string; glyph: string }[] = [
  { key: 'all', label: 'All', glyph: '' },
  { key: 'log', label: 'Log', glyph: '•' },
  { key: 'info', label: 'Info', glyph: 'i' },
  { key: 'warn', label: 'Warn', glyph: '!' },
  { key: 'error', label: 'Error', glyph: '×' },
]

const chipCounts = new Map<ConsoleEntry['level'], HTMLSpanElement>()

for (const { key, label, glyph } of LEVELS) {
  const chip = document.createElement('button')
  chip.type = 'button'
  chip.className = 'lf'
  chip.dataset.level = key
  if (glyph) {
    const icon = document.createElement('span')
    icon.className = 'lf-ico'
    icon.setAttribute('aria-hidden', 'true')
    icon.textContent = glyph
    chip.append(icon)
  }
  const text = document.createElement('span')
  text.textContent = label
  chip.append(text)
  if (key !== 'all') {
    const count = document.createElement('span')
    count.className = 'lf-count'
    chipCounts.set(key, count)
    chip.append(count)
  }
  chip.addEventListener('click', () => {
    levelFilter = key
    rendered = ''
    if (latest) render(latest.data, latest.network)
  })
  ui.consoleFilters.append(chip)
}

const EMPTY_COPY = {
  console: { title: ui.consoleEmptyTitle.textContent ?? '', text: ui.consoleEmptyText.innerHTML },
  network: { title: ui.networkEmptyTitle.textContent ?? '', text: ui.networkEmptyText.innerHTML },
}

// Follow the tail only while the reader is parked at the bottom; otherwise a
// rebuild every refresh would drag the list away from what they are reading.
const stick = new WeakMap<HTMLUListElement, boolean>()

function trackScroll(list: HTMLUListElement): void {
  stick.set(list, true)
  list.addEventListener(
    'scroll',
    () => stick.set(list, list.scrollHeight - list.scrollTop - list.clientHeight < 24),
    { passive: true },
  )
}

function swapContent(list: HTMLUListElement, nodes: Node[]): void {
  const top = list.scrollTop
  const follow = stick.get(list) ?? true
  list.replaceChildren(...nodes)
  list.scrollTop = follow ? list.scrollHeight : top
}

trackScroll(ui.consoleList)
trackScroll(ui.networkList)

// Rebuild when the pane crosses the split threshold so the layout follows the
// pane size, not the window size.
new ResizeObserver((entries) => {
  const entry = entries[0]
  if (!entry) return
  const next = entry.contentRect.width >= SPLIT_MIN_WIDTH
  if (next === wide) return
  wide = next
  rendered = ''
  if (latest) render(latest.data, latest.network)
}).observe(ui.networkBody)

function stamp(at: number): string {
  return new Date(at).toLocaleTimeString('en-GB', { hour12: false })
}

function jsonLines(text: string): Node[] {
  const lines: DocumentFragment[] = []
  let current = document.createDocumentFragment()
  const append = (token: JsonToken): void => {
    token.text.split('\n').forEach((part, index) => {
      if (index > 0) {
        lines.push(current)
        current = document.createDocumentFragment()
      }
      if (!part) return
      if (!token.cls) {
        current.append(part)
        return
      }
      const span = document.createElement('span')
      span.className = token.cls
      span.textContent = part
      current.append(span)
    })
  }
  for (const token of jsonTokens(text)) append(token)
  lines.push(current)
  return lines
}

function codeBlock(lines: Node[]): HTMLDivElement {
  const wrap = document.createElement('div')
  wrap.className = 'code-block'
  lines.forEach((line, index) => {
    const row = document.createElement('div')
    row.className = 'code-line'
    const no = document.createElement('span')
    no.className = 'no'
    no.setAttribute('aria-hidden', 'true')
    no.textContent = String(index + 1)
    const text = document.createElement('span')
    text.className = 'txt'
    text.append(line)
    row.append(no, text)
    wrap.append(row)
  })
  return wrap
}

function headerBlock(list?: [string, string][]): HTMLElement {
  if (!list?.length) return codeBlock([document.createTextNode('(none)')])
  return codeBlock(
    list.map(([name, value]) => {
      const frag = document.createDocumentFragment()
      const key = document.createElement('span')
      key.className = 'hn'
      key.textContent = `${name}: `
      const val = document.createElement('span')
      val.className = 'hv'
      val.textContent = value
      frag.append(key, val)
      return frag
    }),
  )
}

function jsonBlock(text: string): HTMLElement {
  return codeBlock(jsonLines(text))
}

function detailCard(title: string, content: Node, copy?: string): HTMLElement {
  const card = document.createElement('section')
  card.className = 'detail-card'
  const head = document.createElement('div')
  head.className = 'card-head'
  const heading = document.createElement('h4')
  heading.textContent = title
  head.append(heading)
  if (copy !== undefined) head.append(copyButton(copy))
  card.append(head, content)
  return card
}

function dataCard(title: string, body?: string): HTMLElement {
  if (!body) {
    const empty = document.createElement('p')
    empty.className = 'detail-empty'
    empty.textContent = '(none)'
    return detailCard(title, empty)
  }
  return detailCard(title, jsonBlock(body), prettyJson(body) ?? body)
}

function headerColumns(entry: NetworkEntry): HTMLElement {
  const copyText = (list?: [string, string][]): string | undefined =>
    list?.length ? list.map(([name, value]) => `${name}: ${value}`).join('\n') : undefined
  const cols = document.createElement('div')
  cols.className = 'detail-cols'
  cols.append(
    detailCard('Request Headers', headerBlock(entry.requestHeaders), copyText(entry.requestHeaders)),
    detailCard('Response Headers', headerBlock(entry.responseHeaders), copyText(entry.responseHeaders)),
  )
  return cols
}

const SVG_NS = 'http://www.w3.org/2000/svg'

function svgIcon(paths: string[], size = 14): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('width', String(size))
  svg.setAttribute('height', String(size))
  svg.setAttribute('fill', 'none')
  svg.setAttribute('stroke', 'currentColor')
  svg.setAttribute('stroke-width', '2')
  svg.setAttribute('stroke-linecap', 'round')
  svg.setAttribute('stroke-linejoin', 'round')
  svg.setAttribute('aria-hidden', 'true')
  for (const d of paths) {
    const path = document.createElementNS(SVG_NS, 'path')
    path.setAttribute('d', d)
    svg.append(path)
  }
  return svg
}

const COPY_PATHS = [
  'M8 8h11a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z',
  'M5 16H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1',
]
const CHECK_PATHS = ['M20 6 9 17l-5-5']
const CODE_PATHS = ['m16 18 6-6-6-6', 'm8 6-6 6 6 6']


function copyButton(text: string): HTMLButtonElement {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'copy'
  button.title = 'Copy'
  const copy = svgIcon(COPY_PATHS)
  copy.setAttribute('class', 'i-copy')
  const check = svgIcon(CHECK_PATHS)
  check.setAttribute('class', 'i-check')
  button.append(copy, check)
  button.addEventListener('click', () => {
    navigator.clipboard
      .writeText(text)
      .then(() => {
        button.classList.add('copied')
        setTimeout(() => button.classList.remove('copied'), 1200)
      })
      .catch(() => undefined)
  })
  return button
}

function labeledButton(text: string, labelText: string, title: string): HTMLButtonElement {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'curl'
  button.title = title
  const code = svgIcon(CODE_PATHS)
  code.setAttribute('class', 'i-code')
  const check = svgIcon(CHECK_PATHS)
  check.setAttribute('class', 'i-check')
  const label = document.createElement('span')
  label.textContent = labelText
  button.append(code, label, check)
  button.addEventListener('click', () => {
    navigator.clipboard
      .writeText(text)
      .then(() => {
        button.classList.add('copied')
        label.textContent = 'Copied'
        setTimeout(() => {
          button.classList.remove('copied')
          label.textContent = labelText
        }, 1200)
      })
      .catch(() => undefined)
  })
  return button
}

function chevron(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('width', '14')
  svg.setAttribute('height', '14')
  svg.setAttribute('fill', 'none')
  svg.setAttribute('stroke', 'currentColor')
  svg.setAttribute('stroke-width', '2.5')
  svg.setAttribute('stroke-linecap', 'round')
  svg.setAttribute('stroke-linejoin', 'round')
  svg.setAttribute('aria-hidden', 'true')
  const path = document.createElementNS(SVG_NS, 'path')
  path.setAttribute('d', 'm9 18 6-6-6-6')
  svg.append(path)
  return svg
}

function chevronBox(): HTMLSpanElement {
  const box = document.createElement('span')
  box.className = 'chev'
  box.setAttribute('aria-hidden', 'true')
  box.append(chevron())
  return box
}

function nameOf(url: string): string {
  try {
    const parsed = new URL(url)
    const path = parsed.pathname.replace(/\/+$/, '')
    const last = path.split('/').pop()
    return last ? `/${last}` : parsed.hostname
  } catch {
    return url
  }
}

function closeButton(): HTMLButtonElement {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'copy detail-close'
  button.title = 'Close details'
  button.setAttribute('aria-label', 'Close request details')
  button.append(svgIcon(['M18 6 6 18', 'm6 6 12 12']))
  button.addEventListener('click', () => closeDetail())
  return button
}

function detailHead(): HTMLElement {
  const head = document.createElement('div')
  head.className = 'net-detail-head'
  const title = document.createElement('span')
  title.textContent = 'Request details'
  head.append(title, closeButton())
  return head
}

// The detail pane content; the list only carries a row per request.
function requestDetail(entry: NetworkEntry): HTMLElement {
  const detail = document.createElement('div')
  detail.className = 'detail'

  const overview = document.createElement('div')
  overview.className = 'detail-body'

  const info = document.createElement('section')
  info.className = 'detail-card info-card'
  const infoHead = document.createElement('div')
  infoHead.className = 'card-head'
  const infoTitle = document.createElement('h4')
  infoTitle.textContent = 'Request'
  const actions = document.createElement('div')
  actions.className = 'card-actions'
  if (entry.method.toUpperCase() === 'POST') {
    actions.append(
      labeledButton(
        toCurlBundle(entry),
        'Copy cURL + Payload + Response',
        'Copy cURL, payload and response',
      ),
    )
  }
  actions.append(labeledButton(toCurl(entry), 'Copy cURL', 'Copy as cURL'))
  infoHead.append(infoTitle, actions)

  const urlRow = document.createElement('div')
  urlRow.className = 'info-row'
  const urlLabel = document.createElement('span')
  urlLabel.className = 'info-label'
  urlLabel.textContent = 'URL'
  const urlBox = document.createElement('div')
  urlBox.className = 'url-box'
  const urlText = document.createElement('code')
  urlText.textContent = entry.url
  urlBox.append(urlText, copyButton(entry.url))
  urlRow.append(urlLabel, urlBox)

  const methodBadge = document.createElement('span')
  methodBadge.className = `method ${entry.method.toLowerCase()}`
  methodBadge.textContent = entry.method

  const meta = document.createElement('div')
  meta.className = 'info-meta'
  const pair = (label: string, value: Node): HTMLDivElement => {
    const wrap = document.createElement('div')
    wrap.className = 'info-pair'
    const key = document.createElement('span')
    key.className = 'info-label'
    key.textContent = label
    wrap.append(key, value)
    return wrap
  }
  const timeValue = document.createElement('span')
  timeValue.className = 'info-value'
  timeValue.textContent = stamp(entry.at)
  const statusValue = document.createElement('span')
  statusValue.className = `code ${entry.status >= 400 || entry.status === 0 ? 'bad' : 'ok'}`
  statusValue.textContent =
    entry.status >= 400 || entry.status === 0 ? String(entry.status || 'ERR') : `${entry.status} OK`
  const durationValue = document.createElement('span')
  durationValue.className = 'info-value'
  durationValue.textContent = `${entry.durationMs} ms`
  meta.append(
    pair('Method', methodBadge),
    pair('Time', timeValue),
    pair('Status', statusValue),
    pair('Duration', durationValue),
  )

  info.append(infoHead, urlRow, meta)
  overview.append(info)

  if (entry.error) {
    const error = document.createElement('p')
    error.className = 'detail-error'
    error.textContent = entry.error
    overview.append(error)
  }

  overview.append(headerColumns(entry))
  if (entry.requestBody) overview.append(dataCard('Request Payload', entry.requestBody))
  overview.append(dataCard('Response Body', entry.responseBody))

  detail.append(overview)
  return detail
}

function rowParts(entry: NetworkLogEntry): HTMLElement[] {
  const time = document.createElement('span')
  time.className = 'at'
  time.textContent = stamp(entry.at)
  const method = document.createElement('span')
  method.className = `method ${entry.method.toLowerCase()}`
  method.textContent = entry.method
  const name = document.createElement('span')
  name.className = 'req-name'
  name.textContent = nameOf(entry.url)
  const code = document.createElement('span')
  code.className = `code ${entry.status >= 400 || entry.status === 0 ? 'bad' : 'ok'}`
  code.textContent = String(entry.status || 'ERR')
  const dur = document.createElement('span')
  dur.className = 'dur'
  dur.textContent = `${entry.durationMs} ms`
  return [time, method, name, code, dur]
}

// Wide pane: the row only selects the request; details render on the right.
function networkItem(entry: NetworkLogEntry, selected: boolean): HTMLLIElement {
  const li = document.createElement('li')
  const row = document.createElement('button')
  row.type = 'button'
  row.className = selected ? 'req-row selected' : 'req-row'
  row.dataset.id = String(entry.id)
  row.title = entry.url
  if (selected) row.setAttribute('aria-current', 'true')
  row.append(chevronBox(), ...rowParts(entry))
  row.addEventListener('click', () => selectRequest(entry.id))
  li.append(row)
  return li
}

// Narrow pane: keep the original accordion so the request expands below itself.
function networkItemInline(entry: NetworkLogEntry, open: boolean): HTMLLIElement {
  const li = document.createElement('li')
  const details = document.createElement('details')
  details.className = 'request'
  details.dataset.id = String(entry.id)
  details.open = open
  const summary = document.createElement('summary')
  summary.title = entry.url
  summary.append(chevronBox(), ...rowParts(entry))
  details.append(summary, requestDetail(entry))
  details.addEventListener('toggle', () => {
    if (details.open) selectedId = entry.id
  })
  li.append(details)
  return li
}

const LEVEL_ICON = { log: '•', info: 'i', warn: '!', error: '×' } as const

function item(at: number, text: string, level: ConsoleEntry['level']): HTMLLIElement {
  const li = document.createElement('li')
  li.className = level
  const time = document.createElement('span')
  time.className = 'at'
  time.textContent = stamp(at)
  const icon = document.createElement('span')
  icon.className = 'log-icon'
  icon.textContent = LEVEL_ICON[level] ?? '!'
  icon.setAttribute('aria-hidden', 'true')
  const msg = document.createElement('span')
  msg.className = 'msg'
  msg.textContent = text
  li.append(time, icon, msg)
  return li
}

function groupHead(group: NetworkGroup): HTMLElement {
  const head = document.createElement('summary')
  head.className = 'group-head'
  const time = document.createElement('span')
  time.className = 'at'
  time.textContent = group.at ? stamp(group.at) : ''
  const label = document.createElement('span')
  label.className = 'group-label'
  label.textContent = group.label
  const count = document.createElement('span')
  count.className = 'count'
  count.textContent = `${group.entries.length} req`
  head.append(chevronBox(), time, label, count)
  return head
}

function networkTools(): HTMLLIElement {
  const li = document.createElement('li')
  li.className = 'network-tools'
  // keep the same button node so its listener survives every rebuild
  li.append(ui.clearNetwork)
  return li
}

function groupItem(
  group: NetworkGroup<NetworkLogEntry>,
  openGroups: Set<string>,
  openRequests: Set<string>,
): HTMLLIElement {
  const li = document.createElement('li')
  li.className = 'group'
  const details = document.createElement('details')
  details.className = 'group-details'
  details.dataset.at = String(group.at)
  details.open = openGroups.has(String(group.at))
  const list = document.createElement('ul')
  list.className = 'group-list'
  list.replaceChildren(
    ...group.entries.map((entry) =>
      wide
        ? networkItem(entry, entry.id === selectedId)
        : networkItemInline(entry, openRequests.has(String(entry.id))),
    ),
  )
  details.append(groupHead(group), list)
  li.append(details)
  return li
}

function openKeys(selector: string, key: 'at' | 'id' = 'at'): Set<string> {
  return new Set(
    [...ui.networkList.querySelectorAll<HTMLDetailsElement>(selector)]
      .filter((node) => node.open)
      .map((node) => node.dataset[key] ?? ''),
  )
}

function markSelected(): void {
  for (const row of ui.networkList.querySelectorAll<HTMLButtonElement>('.req-row')) {
    const active = row.dataset.id === String(selectedId)
    row.classList.toggle('selected', active)
    if (active) row.setAttribute('aria-current', 'true')
    else row.removeAttribute('aria-current')
  }
}

// Rebuild the side pane only when the shown request (or the search) changes, so
// a polling refresh does not reset the reader's scroll position.
function renderDetail(): void {
  if (!wide) {
    detailKey = ''
    ui.networkSplit.classList.remove('open')
    ui.networkDetail.hidden = true
    ui.networkDetail.replaceChildren()
    return
  }
  const entry = selectedId === null ? null : latest?.network.find((item) => item.id === selectedId)
  if (!entry) selectedId = null
  const key = entry ? `${entry.id}:${entry.rev}:${query}` : ''
  if (key === detailKey) return
  detailKey = key
  ui.networkSplit.classList.toggle('open', Boolean(entry))
  ui.networkDetail.hidden = !entry
  if (!entry) {
    ui.networkDetail.replaceChildren()
    return
  }
  ui.networkDetail.replaceChildren(detailHead(), requestDetail(entry))
  ui.networkDetail.scrollTop = 0
  if (query) highlight(ui.networkDetail, query.toLowerCase())
}

function selectRequest(id: number): void {
  selectedId = id
  detailKey = ''
  markSelected()
  renderDetail()
}

function closeDetail(): void {
  selectedId = null
  // Keep detailKey so renderDetail() sees the change and hides the pane.
  markSelected()
  renderDetail()
}

// Wrap every match inside the rendered lists so the result is visible in place.
function highlight(root: HTMLElement, needle: string): void {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const nodes: Text[] = []
  while (walker.nextNode()) nodes.push(walker.currentNode as Text)

  for (const node of nodes) {
    const text = node.nodeValue ?? ''
    const lower = text.toLowerCase()
    let at = lower.indexOf(needle)
    if (at === -1) continue
    const parts = document.createDocumentFragment()
    let from = 0
    while (at !== -1) {
      if (at > from) parts.append(text.slice(from, at))
      const mark = document.createElement('mark')
      mark.className = 'hit'
      mark.textContent = text.slice(at, at + needle.length)
      parts.append(mark)
      from = at + needle.length
      at = lower.indexOf(needle, from)
    }
    if (from < text.length) parts.append(text.slice(from))
    node.replaceWith(parts)
  }
}

function emptyMessage(
  kind: 'console' | 'network',
  available: number,
  shown: number,
  searching: boolean,
  note = '',
): void {
  const block = kind === 'console' ? ui.consoleEmpty : ui.networkEmpty
  block.hidden = shown > 0
  if (shown > 0) return

  const title = kind === 'console' ? ui.consoleEmptyTitle : ui.networkEmptyTitle
  const text = kind === 'console' ? ui.consoleEmptyText : ui.networkEmptyText
  if (available === 0 || (!searching && !note)) {
    title.textContent = EMPTY_COPY[kind].title
    text.innerHTML = EMPTY_COPY[kind].text
    return
  }
  title.textContent = 'No matches here'
  text.textContent =
    note || `Nothing in ${kind === 'console' ? 'console logs' : 'API requests'} matches "${query}".`
}

function render(data: CaptureData, network: NetworkLogEntry[]): void {
  latest = { data, network }
  const key = `${data.page?.url ?? ''}|${data.logs}|${data.console.length}|${data.steps.length}:${
    data.steps[data.steps.length - 1]?.at ?? 0
  }|${network.map((entry) => `${entry.id}:${entry.rev}`).join(',')}|${query}|${levelFilter}`
  if (key === rendered) return
  rendered = key

  ui.start.disabled = data.logs || !data.page
  ui.stop.disabled = !data.logs

  const ready = Boolean(data.page)
  ui.statusPill.disabled = ready
  ui.statusPill.title = ready ? '' : 'Check again for a Linkreator or DOKU page'
  ui.statusPill.className = `pill ${ready ? (data.logs ? 'live' : 'ready') : 'idle'}`
  ui.statusLabel.textContent = ready ? (data.logs ? 'Logging' : 'Ready') : 'No page'
  ui.statusText.textContent = !ready
    ? 'Open a Linkreator or DOKU page, then press Start.'
    : data.logs
      ? 'Logging is on. Console and API requests are being collected.'
      : 'Logging is off. Press Start to collect console and API requests.'

  const needle = query.toLowerCase()
  const searching = needle.length > 0
  const consoleData = data.console
  const networkData = network

  let consoleItems = consoleData
  let networkItems = networkData

  if (searching) {
    consoleItems = consoleItems.filter((entry) => consoleMatches(entry, 'all', needle))
    networkItems = networkItems.filter((entry) => networkMatches(entry, 'all', needle))
    const total = consoleItems.length + networkItems.length
    ui.resultCount.textContent = `${total} result${total === 1 ? '' : 's'} found`
  }

  const counts: Record<ConsoleEntry['level'], number> = { log: 0, info: 0, warn: 0, error: 0 }
  for (const entry of consoleItems) counts[entry.level] += 1
  for (const [key, node] of chipCounts) node.textContent = `(${counts[key]})`
  for (const chip of ui.consoleFilters.children) {
    chip.classList.toggle('active', (chip as HTMLElement).dataset.level === levelFilter)
  }

  const shownConsole =
    levelFilter === 'all' ? consoleItems : consoleItems.filter((entry) => entry.level === levelFilter)

  ui.consoleCount.textContent = String(shownConsole.length)
  ui.consoleList.hidden = shownConsole.length === 0
  swapContent(
    ui.consoleList,
    shownConsole.map((entry) => item(entry.at, entry.message, entry.level)),
  )
  if (searching) highlight(ui.consoleList, needle)
  emptyMessage(
    'console',
    consoleData.length,
    shownConsole.length,
    searching,
    searching || levelFilter === 'all' ? '' : `No ${levelFilter} messages captured yet.`,
  )

  ui.networkCount.textContent = String(networkItems.length)
  ui.clearNetwork.hidden = networkData.length === 0
  ui.networkList.hidden = networkItems.length === 0
  ui.networkSplit.hidden = networkItems.length === 0
  const openGroups = openKeys('details.group-details')
  const openRequests = wide ? new Set<string>() : openKeys('details.request', 'id')
  swapContent(
    ui.networkList,
    [
      networkTools(),
      ...groupNetwork(data.steps, networkItems).map((group) =>
        groupItem(group, openGroups, openRequests),
      ),
    ],
  )
  renderDetail()
  if (searching) highlight(ui.networkList, needle)
  emptyMessage('network', networkData.length, networkItems.length, searching)
}

async function loadNetwork(tab: number): Promise<void> {
  networkLog.clear()
  selectedId = null
  detailKey = ''
  networkTab = tab
  rendered = ''
  try {
    const response = (await browser.runtime.sendMessage({
      type: 'qa:network-list',
      payload: { tabId: tab },
    })) as NetworkListResponse
    if (response?.ok) {
      for (const entry of response.data) {
        const known = networkLog.get(entry.id)
        if (!known || known.rev <= entry.rev) networkLog.set(entry.id, entry)
      }
    } else {
      // force the next refresh to retry
      networkTab = -1
    }
  } catch {
    // the next refresh retries once the background is reachable again
    networkTab = -1
  }
}

async function refresh(): Promise<void> {
  try {
    const response = (await browser.runtime.sendMessage({
      type: 'qa:tab-capture',
      // -1 asks the background to look for a Linkreator tab when none is known
      payload: { tabId: Number.isFinite(tabId) && tabId >= 0 ? tabId : -1 },
    })) as CaptureResponse
    if (response?.ok) {
      if (response.tabId != null && response.tabId >= 0) tabId = response.tabId
      const nextTab = response.tabId ?? -1
      if (nextTab !== networkTab) {
        if (nextTab >= 0) {
          await loadNetwork(nextTab)
        } else {
          networkLog.clear()
          networkTab = -1
          rendered = ''
        }
      }
      render(response.data, [...networkLog.values()])
      return
    }
  } catch (error) {
    // A reload of the extension detaches this page from the background.
    ui.statusText.textContent = /context invalidated|receiving end does not exist/i.test(
      String(error),
    )
      ? 'The extension was reloaded. Reopen the side panel to reconnect.'
      : 'Reopen the side panel to reconnect.'
  }
  ui.statusPill.className = 'pill idle'
  ui.statusPill.disabled = false
  ui.statusLabel.textContent = 'No page'
}

void refresh()
setInterval(() => void refresh(), 1000)

ui.statusPill.addEventListener('click', () => {
  // forget the remembered tab so the next refresh looks for a Linkreator one
  tabId = -1
  rendered = ''
  ui.statusPill.classList.add('loading')
  void refresh().finally(() => ui.statusPill.classList.remove('loading'))
})

function clearAll(): void {
  if (!Number.isFinite(tabId)) return
  const payload = { tabId }
  networkLog.clear()
  selectedId = null
  detailKey = ''
  rendered = ''
  void Promise.all([
    browser.runtime.sendMessage({ type: 'qa:console-clear', payload }),
    browser.runtime.sendMessage({ type: 'qa:network-clear', payload }),
  ])
    .then(() => refresh())
    .catch(() => undefined)
}

function runSearch(): void {
  query = ui.search.value.trim()
  ui.searchClear.hidden = !ui.search.value
  ui.searchBar.hidden = !query
  if (latest) render(latest.data, latest.network)
}

function clearSearch(): void {
  ui.search.value = ''
  query = ''
  ui.searchClear.hidden = true
  ui.searchBar.hidden = true
  ui.search.focus()
}

function setLogs(active: boolean): void {
  if (!Number.isFinite(tabId)) return
  void browser.runtime
    .sendMessage({ type: 'qa:logs', payload: { active, tabId } })
    .then(() => refresh())
    .catch(() => undefined)
}

// First press folds the open requests (or closes the side details), the next
// press folds the action groups themselves.
function collapseAll(): void {
  if (wide) {
    if (selectedId !== null) {
      closeDetail()
      return
    }
  } else {
    const open = [
      ...ui.networkList.querySelectorAll<HTMLDetailsElement>('details.request'),
    ].filter((node) => node.open)
    if (open.length) {
      selectedId = null
      for (const node of open) node.open = false
      return
    }
  }
  const targets = [
    ...ui.networkList.querySelectorAll<HTMLDetailsElement>('details.group-details'),
  ].filter((node) => node.open)
  for (const node of targets) node.open = false
}

function togglePane(pane: HTMLElement, body: HTMLElement, button: HTMLButtonElement): void {
  const collapsed = pane.classList.toggle('collapsed')
  body.hidden = collapsed
  button.setAttribute('aria-expanded', String(!collapsed))
}

ui.start.addEventListener('click', () => setLogs(true))
ui.stop.addEventListener('click', () => setLogs(false))
ui.search.addEventListener('input', runSearch)
ui.search.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return
  event.preventDefault()
  clearSearch()
})
ui.searchClear.addEventListener('click', clearSearch)
ui.searchReset.addEventListener('click', clearSearch)
ui.consolePane
  .querySelector<HTMLElement>('.pane-head')
  ?.addEventListener('click', () => togglePane(ui.consolePane, ui.consoleBody, ui.toggleConsole))
ui.networkPane
  .querySelector<HTMLElement>('.pane-head')
  ?.addEventListener('click', () => togglePane(ui.networkPane, ui.networkBody, ui.toggleNetwork))
ui.clearNetwork.addEventListener('click', () => {
  networkLog.clear()
  // force the next refresh to re-read the store, so a broadcast that was
  // already in flight cannot put a cleared row back on screen
  networkTab = -1
  rendered = ''
  void browser.runtime
    .sendMessage({ type: 'qa:network-clear-all' })
    .then(() => refresh())
    .catch(() => undefined)
})
document.addEventListener('keydown', (event) => {
  if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') return
  event.preventDefault()
  ui.search.focus()
  ui.search.select()
})
ui.clearAll.addEventListener('click', () => {
  clearAll()
  ui.menu.open = false
})
ui.menuCollapse.addEventListener('click', () => {
  collapseAll()
  ui.menu.open = false
})

document.addEventListener('click', (event) => {
  if (!ui.menu.contains(event.target as Node)) ui.menu.open = false
})

browser.runtime.onMessage.addListener((message) => {
  const msg = message as RuntimeMessage | null
  if (msg?.type === 'qa:network-update') {
    const { tabId: tab, entry } = msg.payload
    if (tab !== networkTab) return
    const known = networkLog.get(entry.id)
    if (known && known.rev > entry.rev) return
    networkLog.set(entry.id, entry)
    rendered = ''
    return
  }
  if (msg?.type === 'qa:network-cleared' && msg.payload.tabId === networkTab) {
    networkLog.clear()
    selectedId = null
    detailKey = ''
    rendered = ''
    return
  }
  if (msg?.type === 'qa:network-reset') {
    networkLog.clear()
    selectedId = null
    detailKey = ''
    // reload the empty store on the next refresh instead of trusting memory
    networkTab = -1
    rendered = ''
  }
})
