import { browser } from 'wxt/browser'
import type { CaptureData, CaptureResponse } from '../../utils/types'

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id)
  if (!node) throw new Error(`Element #${id} not found`)
  return node as T
}

const tabId = Number(new URLSearchParams(location.search).get('tab'))

const ui = {
  url: el<HTMLDivElement>('page-url'),
  status: el<HTMLDivElement>('status'),
  consoleCount: el<HTMLSpanElement>('console-count'),
  consoleList: el<HTMLUListElement>('console'),
  networkCount: el<HTMLSpanElement>('network-count'),
  networkList: el<HTMLUListElement>('network'),
}

let rendered = ''

function stamp(at: number): string {
  return new Date(at).toLocaleTimeString('en-GB', { hour12: false })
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

function render(data: CaptureData): void {
  const key = `${data.page?.url ?? ''}|${data.recording}|${data.console.length}|${data.network.length}`
  if (key === rendered) return
  rendered = key

  ui.url.textContent = data.page?.url ?? 'No page captured'
  ui.status.textContent =
    data.page && !data.recording
      ? 'Recording is off. Press Start in the QA panel to collect console and API requests.'
      : ''

  ui.consoleCount.textContent = String(data.console.length)
  ui.consoleList.replaceChildren(
    ...data.console.map((entry) => item(entry.at, entry.message, entry.level)),
  )
  ui.consoleList.scrollTop = ui.consoleList.scrollHeight

  ui.networkCount.textContent = String(data.network.length)
  ui.networkList.replaceChildren(
    ...data.network.map((entry) =>
      item(
        entry.at,
        `${entry.method} ${entry.status || 'ERR'} ${entry.url} (${entry.durationMs} ms)${
          entry.error ? ` ${entry.error}` : ''
        }`,
        entry.status >= 400 || entry.error ? 'failed' : '',
      ),
    ),
  )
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
