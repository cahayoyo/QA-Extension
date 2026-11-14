import { browser } from 'wxt/browser'
import { jsonTokens, prettyJson, type JsonToken } from '../../utils/json-highlight'
import { toCurl, toCurlBundle } from '../../utils/curl'
import { groupNetwork } from '../../utils/network-groups'
import {
  consoleMatches,
  hasFilters,
  networkMatches,
  networkPasses,
  NO_FILTERS,
  type NetworkFilters,
  type SearchScope,
} from '../../utils/search'
import type { CaptureData, CaptureResponse, NetworkEntry } from '../../utils/types'

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id)
  if (!node) throw new Error(`Element #${id} not found`)
  return node as T
}

let tabId = Number(new URLSearchParams(location.search).get('tab'))

const ui = {
  statusPill: el<HTMLSpanElement>('status-pill'),
  statusLabel: el<HTMLSpanElement>('status-label'),
  statusText: el<HTMLSpanElement>('status-text'),
  search: el<HTMLInputElement>('search'),
  searchClear: el<HTMLButtonElement>('search-clear'),
  searchBar: el<HTMLDivElement>('search-bar'),
  searchReset: el<HTMLButtonElement>('search-reset'),
  resultCount: el<HTMLSpanElement>('result-count'),
  advanced: el<HTMLDetailsElement>('advanced'),
  filterUrl: el<HTMLInputElement>('filter-url'),
  filterFailed: el<HTMLInputElement>('filter-failed'),
  filterReset: el<HTMLButtonElement>('filter-reset'),
  filterCancel: el<HTMLButtonElement>('filter-cancel'),
  filterApply: el<HTMLButtonElement>('filter-apply'),
  scopes: [...document.querySelectorAll<HTMLButtonElement>('.scope')],
  menu: el<HTMLDetailsElement>('menu'),
  menuCollapse: el<HTMLButtonElement>('menu-collapse'),
  clearAll: el<HTMLButtonElement>('clear-all'),
  start: el<HTMLButtonElement>('start'),
  stop: el<HTMLButtonElement>('stop'),
  consoleCount: el<HTMLSpanElement>('console-count'),
  consoleList: el<HTMLUListElement>('console'),
  consoleEmpty: el<HTMLDivElement>('console-empty'),
  consoleEmptyTitle: el<HTMLHeadingElement>('console-empty-title'),
  consoleEmptyText: el<HTMLParagraphElement>('console-empty-text'),
  clearConsole: el<HTMLButtonElement>('clear-console'),
  networkCount: el<HTMLSpanElement>('network-count'),
  networkList: el<HTMLUListElement>('network'),
  networkEmpty: el<HTMLDivElement>('network-empty'),
  networkEmptyTitle: el<HTMLHeadingElement>('network-empty-title'),
  networkEmptyText: el<HTMLParagraphElement>('network-empty-text'),
  collapseAll: el<HTMLButtonElement>('collapse-all'),
  clearNetwork: el<HTMLButtonElement>('clear-network'),
}

let rendered = ''
let latest: CaptureData | null = null
let query = ''
let scope: SearchScope = 'all'
let filters: NetworkFilters = { ...NO_FILTERS }
let draft: NetworkFilters = { ...NO_FILTERS }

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

type FilterOptionKey = 'method' | 'status' | 'type' | 'duration'
type FilterOption = { value: string; label: string; tone?: string }

const FILTER_OPTIONS: Record<FilterOptionKey, FilterOption[]> = {
  method: [
    { value: '', label: 'All' },
    { value: 'GET', label: 'GET' },
    { value: 'POST', label: 'POST' },
    { value: 'PUT', label: 'PUT' },
    { value: 'PATCH', label: 'PATCH' },
    { value: 'DELETE', label: 'DELETE' },
  ],
  status: [
    { value: '', label: 'All' },
    { value: '2xx', label: '2xx', tone: 'green' },
    { value: '3xx', label: '3xx', tone: 'blue' },
    { value: '4xx', label: '4xx', tone: 'maroon' },
    { value: '5xx', label: '5xx', tone: 'red' },
  ],
  type: [
    { value: '', label: 'All' },
    { value: 'xhr', label: 'XHR' },
    { value: 'fetch', label: 'Fetch' },
  ],
  duration: [
    { value: '', label: 'Any' },
    { value: 'fast', label: '< 200 ms' },
    { value: 'mid', label: '200 - 1.000 ms' },
    { value: 'slow', label: '> 1.000 ms' },
  ],
}

const filterOptionButtons: {
  key: FilterOptionKey
  value: string
  node: HTMLButtonElement
}[] = []

function renderFilterOptions(key: FilterOptionKey, host: HTMLElement): void {
  host.replaceChildren(
    ...FILTER_OPTIONS[key].map((option) => {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = option.tone ? `adv-option tone-${option.tone}` : 'adv-option'
      button.dataset.value = option.value
      const check = svgIcon(CHECK_PATHS, 13)
      check.setAttribute('class', 'adv-check')
      const label = document.createElement('span')
      label.textContent = option.label
      button.append(check, label)
      button.addEventListener('click', () => {
        draft[key] = option.value
        syncFilterOptions()
      })
      filterOptionButtons.push({ key, value: option.value, node: button })
      return button
    }),
  )
}

function syncFilterOptions(): void {
  for (const item of filterOptionButtons) {
    const active = draft[item.key] === item.value
    item.node.classList.toggle('selected', active)
    item.node.setAttribute('aria-pressed', String(active))
  }
  ui.filterFailed.checked = draft.failed
  if (ui.filterUrl.value !== draft.url) ui.filterUrl.value = draft.url
}

renderFilterOptions('method', el<HTMLDivElement>('filter-methods'))
renderFilterOptions('status', el<HTMLDivElement>('filter-statuses'))
renderFilterOptions('type', el<HTMLDivElement>('filter-types'))
renderFilterOptions('duration', el<HTMLDivElement>('filter-durations'))
syncFilterOptions()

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

function networkItem(entry: NetworkEntry, open: boolean): HTMLLIElement {
  const li = document.createElement('li')
  const details = document.createElement('details')
  details.className = 'request'
  details.dataset.at = String(entry.at)
  details.open = open
  if (entry.status >= 400 || entry.status === 0) details.classList.add('failed')
  const summary = document.createElement('summary')
  summary.title = entry.url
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
  summary.append(chevronBox(), time, method, name, code, dur)
  details.append(summary)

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

  const methodRow = document.createElement('div')
  methodRow.className = 'info-row'
  const methodLabel = document.createElement('span')
  methodLabel.className = 'info-label'
  methodLabel.textContent = 'Method'
  const methodBadge = document.createElement('span')
  methodBadge.className = `method ${entry.method.toLowerCase()}`
  methodBadge.textContent = entry.method
  methodRow.append(methodLabel, methodBadge)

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
  meta.append(pair('Time', timeValue), pair('Status', statusValue), pair('Duration', durationValue))

  info.append(infoHead, urlRow, methodRow, meta)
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

  const detail = document.createElement('div')
  detail.className = 'detail'
  detail.append(overview)
  details.append(detail)

  li.append(details)
  return li
}

function item(at: number, text: string, cls = ''): HTMLLIElement {
  const li = document.createElement('li')
  li.className = cls
  const time = document.createElement('span')
  time.className = 'at'
  time.textContent = stamp(at)
  const icon = document.createElement('span')
  icon.className = 'log-icon'
  icon.textContent = cls === 'error' ? '×' : '!'
  icon.setAttribute('aria-hidden', 'true')
  const msg = document.createElement('span')
  msg.className = 'msg'
  msg.textContent = text
  li.append(time, icon, msg)
  return li
}

function groupHead(group: ReturnType<typeof groupNetwork>[number]): HTMLElement {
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

function groupItem(
  group: ReturnType<typeof groupNetwork>[number],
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
    ...group.entries.map((entry) => networkItem(entry, openRequests.has(String(entry.at)))),
  )
  details.append(groupHead(group), list)
  li.append(details)
  return li
}

function openKeys(selector: string): Set<string> {
  return new Set(
    [...ui.networkList.querySelectorAll<HTMLDetailsElement>(selector)]
      .filter((node) => node.open)
      .map((node) => node.dataset.at ?? ''),
  )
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
  raw: number,
  available: number,
  shown: number,
  searching: boolean,
): void {
  const block = kind === 'console' ? ui.consoleEmpty : ui.networkEmpty
  block.hidden = shown > 0
  if (shown > 0) return

  const title = kind === 'console' ? ui.consoleEmptyTitle : ui.networkEmptyTitle
  const text = kind === 'console' ? ui.consoleEmptyText : ui.networkEmptyText
  const excluded = kind === 'console' ? scope !== 'all' && scope !== 'console' : scope === 'console'
  if (raw > 0 && excluded) {
    title.textContent = kind === 'console' ? 'No console in this scope' : 'No requests in this scope'
    text.textContent = 'Switch to All to search every section.'
    return
  }
  if (available === 0) {
    if (kind === 'network' && raw > 0 && hasFilters(filters)) {
      title.textContent = 'No requests match the filters'
      text.textContent = 'Adjust Advanced Filter or reset it.'
      return
    }
    title.textContent = EMPTY_COPY[kind].title
    text.innerHTML = EMPTY_COPY[kind].text
    return
  }
  if (!searching) {
    title.textContent = EMPTY_COPY[kind].title
    text.innerHTML = EMPTY_COPY[kind].text
    return
  }
  title.textContent = 'No matches here'
  text.textContent = `Nothing in ${kind === 'console' ? 'console logs' : 'API requests'} matches "${query}".`
}

function render(data: CaptureData): void {
  latest = data
  const key = `${data.page?.url ?? ''}|${data.logs}|${data.console.length}|${data.steps.length}:${
    data.steps[data.steps.length - 1]?.at ?? 0
  }|${data.network
    .map((entry) => `${entry.at}:${entry.responseBody?.length ?? 0}:${entry.requestBody?.length ?? 0}`)
    .join(',')}|${query}|${scope}|${JSON.stringify(filters)}`
  if (key === rendered) return
  rendered = key

  ui.start.disabled = data.logs || !data.page
  ui.stop.disabled = !data.logs

  const ready = Boolean(data.page)
  ui.statusPill.className = `pill ${ready ? (data.logs ? 'live' : 'ready') : 'idle'}`
  ui.statusLabel.textContent = ready ? (data.logs ? 'Logging' : 'Ready') : 'No page'
  ui.statusText.textContent = !ready
    ? 'Open a Linkreator page, then press Start.'
    : data.logs
      ? 'Logging is on. Console and API requests are being collected.'
      : 'Logging is off. Press Start to collect console and API requests.'

  const needle = query.toLowerCase()
  const searching = needle.length > 0
  const consoleData = data.console
  const networkData = data.network.filter((entry) => networkPasses(entry, filters))

  let consoleItems = scope === 'all' || scope === 'console' ? consoleData : []
  let networkItems = scope === 'console' ? [] : networkData

  if (searching) {
    consoleItems = consoleItems.filter((entry) => consoleMatches(entry, scope, needle))
    networkItems = networkItems.filter((entry) => networkMatches(entry, scope, needle))
    const total = consoleItems.length + networkItems.length
    ui.resultCount.textContent = `${total} result${total === 1 ? '' : 's'} found`
  }

  ui.consoleCount.textContent = String(consoleItems.length)
  ui.consoleList.hidden = consoleItems.length === 0
  swapContent(
    ui.consoleList,
    consoleItems.map((entry) => item(entry.at, entry.message, entry.level)),
  )
  if (searching) highlight(ui.consoleList, needle)
  emptyMessage('console', data.console.length, consoleData.length, consoleItems.length, searching)

  ui.networkCount.textContent = String(networkItems.length)
  ui.networkList.hidden = networkItems.length === 0
  const openGroups = openKeys('details.group-details')
  const openRequests = openKeys('details.request')
  swapContent(
    ui.networkList,
    groupNetwork(data.steps, networkItems).map((group) =>
      groupItem(group, openGroups, openRequests),
    ),
  )
  if (searching) highlight(ui.networkList, needle)
  emptyMessage('network', data.network.length, networkData.length, networkItems.length, searching)
}

async function refresh(): Promise<void> {
  if (!Number.isFinite(tabId)) {
    ui.statusPill.className = 'pill idle'
    ui.statusLabel.textContent = 'No page'
    ui.statusText.textContent = 'Open this page from the QA panel button.'
    return
  }
  try {
    const response = (await browser.runtime.sendMessage({
      type: 'qa:tab-capture',
      payload: { tabId },
    })) as CaptureResponse
    if (response?.ok) {
      if (response.tabId != null) tabId = response.tabId
      render(response.data)
    }
  } catch {
    // extension reloaded; the page keeps showing the last snapshot
  }
}

void refresh()
setInterval(() => void refresh(), 1000)

function clear(type: 'qa:console-clear' | 'qa:network-clear'): void {
  if (!Number.isFinite(tabId)) return
  void browser.runtime
    .sendMessage({ type, payload: { tabId } })
    .then(() => refresh())
    .catch(() => undefined)
}

function clearAll(): void {
  if (!Number.isFinite(tabId)) return
  const payload = { tabId }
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
  if (latest) render(latest)
}

function setScope(next: SearchScope): void {
  scope = next
  for (const button of ui.scopes) {
    const active = button.dataset.scope === scope
    button.classList.toggle('active', active)
    button.setAttribute('aria-pressed', String(active))
  }
  if (latest) render(latest)
}

function clearSearch(): void {
  ui.search.value = ''
  query = ''
  ui.searchClear.hidden = true
  ui.searchBar.hidden = true
  setScope('all')
  ui.search.focus()
}

function setLogs(active: boolean): void {
  if (!Number.isFinite(tabId)) return
  void browser.runtime
    .sendMessage({ type: 'qa:logs', payload: { active, tabId } })
    .then(() => refresh())
    .catch(() => undefined)
}

// First press folds the open requests inside a group, the next press folds the
// action groups themselves.
function collapseAll(): void {
  const openRequests = [...ui.networkList.querySelectorAll<HTMLDetailsElement>('details.request')].filter(
    (node) => node.open && node.closest<HTMLDetailsElement>('details.group-details')?.open,
  )
  const targets = openRequests.length
    ? openRequests
    : [...ui.networkList.querySelectorAll<HTMLDetailsElement>('details.group-details')].filter(
        (node) => node.open,
      )
  for (const node of targets) node.open = false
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
for (const button of ui.scopes) {
  button.addEventListener('click', () => setScope((button.dataset.scope as SearchScope) ?? 'all'))
}
ui.filterUrl.addEventListener('input', () => {
  draft.url = ui.filterUrl.value
})
ui.filterFailed.addEventListener('change', () => {
  draft.failed = ui.filterFailed.checked
})
ui.filterReset.addEventListener('click', () => {
  draft = { ...NO_FILTERS }
  syncFilterOptions()
})
ui.filterCancel.addEventListener('click', () => {
  ui.advanced.open = false
})
ui.filterApply.addEventListener('click', () => {
  filters = { ...draft, url: draft.url.trim() }
  ui.advanced.classList.toggle('active', hasFilters(filters))
  ui.advanced.open = false
  if (latest) render(latest)
})
ui.advanced.addEventListener('toggle', () => {
  if (!ui.advanced.open) return
  draft = { ...filters }
  syncFilterOptions()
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
ui.collapseAll.addEventListener('click', collapseAll)
ui.clearConsole.addEventListener('click', () => clear('qa:console-clear'))
ui.clearNetwork.addEventListener('click', () => clear('qa:network-clear'))

document.addEventListener('click', (event) => {
  if (!ui.menu.contains(event.target as Node)) ui.menu.open = false
  if (!ui.advanced.contains(event.target as Node)) ui.advanced.open = false
})
