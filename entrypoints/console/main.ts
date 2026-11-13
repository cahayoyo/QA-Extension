import { browser } from 'wxt/browser'
import { jsonTokens, prettyJson } from '../../utils/json-highlight'
import { groupNetwork } from '../../utils/network-groups'
import type { CaptureData, CaptureResponse, NetworkEntry } from '../../utils/types'

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id)
  if (!node) throw new Error(`Element #${id} not found`)
  return node as T
}

const tabId = Number(new URLSearchParams(location.search).get('tab'))

const ui = {
  url: el<HTMLDivElement>('page-url'),
  status: el<HTMLDivElement>('status'),
  start: el<HTMLButtonElement>('start'),
  stop: el<HTMLButtonElement>('stop'),
  consoleCount: el<HTMLSpanElement>('console-count'),
  consoleList: el<HTMLUListElement>('console'),
  clearConsole: el<HTMLButtonElement>('clear-console'),
  networkCount: el<HTMLSpanElement>('network-count'),
  networkList: el<HTMLUListElement>('network'),
  collapseAll: el<HTMLButtonElement>('collapse-all'),
  clearNetwork: el<HTMLButtonElement>('clear-network'),
}

let rendered = ''

function stamp(at: number): string {
  return new Date(at).toLocaleTimeString('en-GB', { hour12: false })
}

function jsonLine(text: string): Node {
  const frag = document.createDocumentFragment()
  for (const token of jsonTokens(text)) {
    if (!token.cls) {
      frag.append(token.text)
      continue
    }
    const span = document.createElement('span')
    span.className = token.cls
    span.textContent = token.text
    frag.append(span)
  }
  return frag
}

function headerLines(list?: [string, string][]): Node {
  const frag = document.createDocumentFragment()
  if (!list?.length) {
    frag.append('(none)')
    return frag
  }
  for (const [name, value] of list) {
    const key = document.createElement('span')
    key.className = 'k'
    key.textContent = `${name}: `
    const val = document.createElement('span')
    val.className = 's'
    val.textContent = value
    frag.append(key, val, '\n')
  }
  return frag
}

function block(title: string, body: Node, copy?: string): HTMLDivElement {
  const wrap = document.createElement('div')
  wrap.className = 'block'
  const head = document.createElement('div')
  head.className = 'block-title'
  head.append(title)
  if (copy !== undefined) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'copy'
    button.textContent = 'Copy'
    button.addEventListener('click', () => {
      navigator.clipboard
        .writeText(copy)
        .then(() => {
          button.textContent = 'Copied'
          setTimeout(() => (button.textContent = 'Copy'), 1200)
        })
        .catch(() => undefined)
    })
    head.append(button)
  }
  const pre = document.createElement('pre')
  pre.append(body)
  wrap.append(head, pre)
  return wrap
}

function nameOf(url: string): string {
  try {
    const parsed = new URL(url)
    const path = parsed.pathname.replace(/\/+$/, '')
    return path.split('/').pop() || parsed.hostname
  } catch {
    return url
  }
}

function networkItem(entry: NetworkEntry): HTMLLIElement {
  const li = document.createElement('li')
  const details = document.createElement('details')
  details.className = 'request'
  details.dataset.at = String(entry.at)
  const summary = document.createElement('summary')
  summary.textContent = `${stamp(entry.at)} ${entry.method} ${entry.status || 'ERR'} ${nameOf(
    entry.url,
  )} (${entry.durationMs} ms)`
  summary.title = entry.url
  if (entry.status >= 400 || entry.status === 0) details.classList.add('failed')

  details.append(summary, block('URL', document.createTextNode(entry.url), entry.url))
  if (entry.error) details.append(block('Error', document.createTextNode(entry.error)))
  details.append(block('Request headers', headerLines(entry.requestHeaders)))
  if (entry.requestBody) {
    details.append(
      block('Request payload', jsonLine(entry.requestBody), prettyJson(entry.requestBody) ?? entry.requestBody),
    )
  }
  details.append(block('Response headers', headerLines(entry.responseHeaders)))
  if (entry.responseBody) {
    details.append(
      block('Response body', jsonLine(entry.responseBody), prettyJson(entry.responseBody) ?? entry.responseBody),
    )
  }
  li.append(details)
  return li
}

function item(at: number, text: string, cls = ''): HTMLLIElement {
  const li = document.createElement('li')
  li.className = cls
  const time = document.createElement('span')
  time.className = 'at'
  time.textContent = stamp(at)
  li.append(time, text)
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
  head.append(time, label, count)
  return head
}

function groupItem(
  group: ReturnType<typeof groupNetwork>[number],
  openGroups: Set<string>,
): HTMLLIElement {
  const li = document.createElement('li')
  li.className = 'group'
  const details = document.createElement('details')
  details.className = 'group-details'
  details.dataset.at = String(group.at)
  details.open = openGroups.has(String(group.at))
  const list = document.createElement('ul')
  list.className = 'group-list'
  list.replaceChildren(...group.entries.map(networkItem))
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

function render(data: CaptureData): void {
  const key = `${data.page?.url ?? ''}|${data.logs}|${data.console.length}|${data.steps.length}:${
    data.steps[data.steps.length - 1]?.at ?? 0
  }|${data.network
    .map((entry) => `${entry.at}:${entry.responseBody?.length ?? 0}:${entry.requestBody?.length ?? 0}`)
    .join(',')}`
  if (key === rendered) return
  rendered = key

  ui.url.textContent = data.page?.url ?? 'No page captured'
  ui.start.disabled = data.logs
  ui.stop.disabled = !data.logs
  ui.status.textContent =
    data.page && !data.logs ? 'Logging is off. Press Start to collect console and API requests.' : ''

  ui.consoleCount.textContent = String(data.console.length)
  ui.consoleList.replaceChildren(
    ...data.console.map((entry) => item(entry.at, entry.message, entry.level)),
  )
  ui.consoleList.scrollTop = ui.consoleList.scrollHeight

  ui.networkCount.textContent = String(data.network.length)
  const openGroups = openKeys('details.group-details')
  const openRequests = openKeys('details.request')
  ui.networkList.replaceChildren(
    ...groupNetwork(data.steps, data.network).map((group) => groupItem(group, openGroups)),
  )
  for (const node of ui.networkList.querySelectorAll<HTMLDetailsElement>('details.request')) {
    node.open = openRequests.has(node.dataset.at ?? '')
  }
  ui.networkList.scrollTop = ui.networkList.scrollHeight
}

async function refresh(): Promise<void> {
  if (!Number.isFinite(tabId)) {
    ui.url.textContent = '-'
    ui.status.textContent = 'Open this page from the QA panel button.'
    return
  }
  try {
    const response = (await browser.runtime.sendMessage({
      type: 'qa:tab-capture',
      payload: { tabId },
    })) as CaptureResponse
    if (response?.ok) render(response.data)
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
ui.collapseAll.addEventListener('click', collapseAll)
ui.clearConsole.addEventListener('click', () => clear('qa:console-clear'))
ui.clearNetwork.addEventListener('click', () => clear('qa:network-clear'))
