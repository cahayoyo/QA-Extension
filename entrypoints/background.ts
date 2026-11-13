import { browser } from 'wxt/browser'
import type {
  CaptureData,
  CaptureResponse,
  ConsoleEntry,
  MetaResponse,
  NetworkEntry,
  PageInfo,
  RuntimeMessage,
  ScreenshotResponse,
  StepEvent,
} from '../utils/types'

const MAX_STEPS = 50
const MAX_CONSOLE = 30
const MAX_NETWORK = 40
const STATE_PREFIX = 'qa:state:'
const API_FILTER = {
  urls: [
    'https://linkreator.id/api/*',
    'https://staging.linkreator.id/api/*',
    'https://api-sebari.linkreator.id/*',
    'https://api-sebari.staging.linkreator.id/*',
  ],
}

type TabState = {
  page: PageInfo | null
  steps: StepEvent[]
  console: ConsoleEntry[]
  network: NetworkEntry[]
  recording: boolean
}

const pending = new Map<number, Map<string, number>>()

function stateKey(tabId: number): string {
  return `${STATE_PREFIX}${tabId}`
}

async function loadState(tabId: number): Promise<TabState> {
  const key = stateKey(tabId)
  const stored = await browser.storage.session.get(key)
  const raw = stored[key] as Partial<TabState> | undefined
  return {
    page: raw?.page ?? null,
    steps: raw?.steps ?? [],
    console: raw?.console ?? [],
    network: raw?.network ?? [],
    recording: raw?.recording ?? false,
  }
}

async function saveState(tabId: number, state: TabState): Promise<void> {
  await browser.storage.session.set({ [stateKey(tabId)]: state })
}

async function mutate(tabId: number, change: (state: TabState) => void): Promise<void> {
  const state = await loadState(tabId)
  change(state)
  await saveState(tabId, state)
}

function push<T>(list: T[], item: T, max: number): void {
  list.push(item)
  if (list.length > max) list.splice(0, list.length - max)
}

function pendingOf(tabId: number): Map<string, number> {
  let map = pending.get(tabId)
  if (!map) {
    map = new Map()
    pending.set(tabId, map)
  }
  return map
}

async function activeTabId(): Promise<number | null> {
  const tabs = await browser.tabs.query({ active: true, currentWindow: true })
  return tabs[0]?.id ?? null
}

async function requestPage(tabId: number): Promise<PageInfo | null> {
  try {
    return (await browser.tabs.sendMessage(tabId, { type: 'qa:refresh' })) as PageInfo
  } catch {
    return null
  }
}

async function refreshTabPage(tabId: number): Promise<PageInfo | null> {
  let page = await requestPage(tabId)
  if (!page) {
    // content script may be missing after an extension reload; inject it once
    try {
      await browser.scripting.executeScript({
        target: { tabId },
        // WXT types force a leading slash, Chrome expects it relative to the extension root.
        files: ['content-scripts/content.js'] as never,
      })
      page = await requestPage(tabId)
    } catch {
      page = null
    }
  }
  if (page) {
    await mutate(tabId, (state) => {
      state.page = page
    })
    return page
  }
  return (await loadState(tabId)).page
}

async function handle(
  message: RuntimeMessage,
  sender: { tab?: { id?: number } },
): Promise<CaptureResponse | MetaResponse | ScreenshotResponse | { ok: true }> {
  const senderTabId = sender.tab?.id

  switch (message.type) {
    case 'qa:page': {
      if (senderTabId != null) {
        await mutate(senderTabId, (state) => {
          state.page = message.payload
        })
      }
      return { ok: true }
    }
    case 'qa:step': {
      if (senderTabId != null) {
        await mutate(senderTabId, (state) => {
          if (!state.recording) return
          push(state.steps, message.payload, MAX_STEPS)
        })
      }
      return { ok: true }
    }
    case 'qa:console': {
      if (senderTabId != null) {
        await mutate(senderTabId, (state) => {
          if (!state.recording) return
          push(state.console, message.payload, MAX_CONSOLE)
        })
      }
      return { ok: true }
    }
    case 'qa:record': {
      const tabId = await activeTabId()
      if (tabId != null) {
        await mutate(tabId, (state) => {
          state.recording = message.payload.active
        })
      }
      return { ok: true }
    }
    case 'qa:meta': {
      const tabId = await activeTabId()
      if (tabId == null) return { ok: true, data: null }
      return { ok: true, data: await refreshTabPage(tabId) }
    }
    case 'qa:capture': {
      const tabId = await activeTabId()
      const data: CaptureData = tabId != null
        ? await loadState(tabId)
        : { page: null, steps: [], console: [], network: [], recording: false }
      return { ok: true, data }
    }
    case 'qa:clear': {
      const tabId = await activeTabId()
      if (tabId != null) {
        await mutate(tabId, (state) => {
          state.steps = []
          state.console = []
          state.network = []
        })
      }
      return { ok: true }
    }
    case 'qa:screenshot': {
      try {
        const dataUrl = await browser.tabs.captureVisibleTab({ format: 'png' })
        return { ok: true, dataUrl }
      } catch (error) {
        const text = error instanceof Error ? error.message : String(error)
        return { ok: false, error: `${text}. Click the extension icon first, then try again.` }
      }
    }
    default:
      return { ok: false, error: 'Unknown message' }
  }
}

export default defineBackground(() => {
  // Open from the action click so activeTab is granted for screenshots.
  browser.action.onClicked.addListener((tab) => {
    void browser.sidePanel.open({ windowId: tab.windowId }).catch(() => undefined)
  })

  browser.tabs.onRemoved.addListener((tabId) => {
    pending.delete(tabId)
    void browser.storage.session.remove(stateKey(tabId))
  })

  browser.webRequest.onBeforeRequest.addListener((details) => {
    if (details.tabId < 0) return
    pendingOf(details.tabId).set(details.requestId, Date.now())
  }, API_FILTER)

  browser.webRequest.onCompleted.addListener((details) => {
    if (details.tabId < 0) return
    const startedAt = pendingOf(details.tabId).get(details.requestId) ?? Date.now()
    pendingOf(details.tabId).delete(details.requestId)
    void mutate(details.tabId, (state) => {
      if (!state.recording) return
      push(
        state.network,
        {
          at: Date.now(),
          method: details.method,
          url: details.url,
          status: details.statusCode ?? 0,
          durationMs: Date.now() - startedAt,
        },
        MAX_NETWORK,
      )
    })
  }, API_FILTER)

  browser.webRequest.onErrorOccurred.addListener((details) => {
    if (details.tabId < 0) return
    pendingOf(details.tabId).delete(details.requestId)
    void mutate(details.tabId, (state) => {
      if (!state.recording) return
      push(
        state.network,
        {
          at: Date.now(),
          method: details.method,
          url: details.url,
          status: 0,
          durationMs: 0,
          error: details.error,
        },
        MAX_NETWORK,
      )
    })
  }, API_FILTER)

  browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
    handle(message as RuntimeMessage, sender)
      .then(sendResponse)
      .catch((error: unknown) => sendResponse({ ok: false, error: String(error) }))
    return true
  })
})
