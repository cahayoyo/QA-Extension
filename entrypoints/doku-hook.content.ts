import { browser } from 'wxt/browser'
import type { ConsoleEntry, NetworkEntry, PageInfo } from '../utils/types'

// Same postMessage channel page-hook.content.ts uses on Linkreator pages.
const SOURCE = 'qa-linkreator'

const headers = (value: unknown): [string, string][] =>
  Array.isArray(value)
    ? value
        .filter(
          (item): item is [string, string] =>
            Array.isArray(item) &&
            typeof item[0] === 'string' &&
            typeof item[1] === 'string',
        )
        .slice(0, 60)
    : []

// DOKU pages carry no Linkreator account, so only page identity, console logs,
// and API calls are bridged; the panel refuses to start logging without a page.
export default defineContentScript({
  matches: ['https://sandbox.doku.com/*'],
  runAt: 'document_start',

  main() {
    const readPage = (): PageInfo => ({
      url: location.href,
      env: 'unknown',
      viewport: { width: window.innerWidth, height: window.innerHeight },
      userAgent: navigator.userAgent,
      browserVersion: null,
      user: null,
      stats: null,
    })

    void browser.runtime
      .sendMessage({ type: 'qa:page', payload: readPage() })
      .catch(() => undefined)

    // The console asks for page info when storage lost it after an extension reload.
    browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if ((message as { type?: string } | null)?.type !== 'qa:refresh') return
      sendResponse(readPage())
    })

    window.addEventListener('message', (event) => {
      if (event.source !== window || !event.data || event.data.source !== SOURCE) return
      const { type, payload } = event.data as { type?: string; payload?: unknown }
      if (!payload || typeof payload !== 'object') return

      if (type === 'console') {
        const entry = payload as ConsoleEntry
        if (typeof entry.message !== 'string') return
        void browser.runtime
          .sendMessage({
            type: 'qa:console',
            payload: {
              at: typeof entry.at === 'number' ? entry.at : Date.now(),
              level:
                entry.level === 'warn' || entry.level === 'info' || entry.level === 'log'
                  ? entry.level
                  : 'error',
              message: entry.message.slice(0, 1000),
            },
          })
          .catch(() => undefined)
      }

      if (type === 'http') {
        const entry = payload as NetworkEntry
        if (typeof entry.url !== 'string' || typeof entry.method !== 'string') return
        void browser.runtime
          .sendMessage({
            type: 'qa:http',
            payload: {
              at: typeof entry.at === 'number' ? entry.at : Date.now(),
              method: entry.method.slice(0, 10),
              url: entry.url.slice(0, 2000),
              status: typeof entry.status === 'number' ? entry.status : 0,
              durationMs: typeof entry.durationMs === 'number' ? entry.durationMs : 0,
              type: entry.type === 'xhr' ? 'xhr' : entry.type === 'fetch' ? 'fetch' : undefined,
              error: typeof entry.error === 'string' ? entry.error.slice(0, 500) : undefined,
              requestBody:
                typeof entry.requestBody === 'string' ? entry.requestBody.slice(0, 20000) : undefined,
              responseBody:
                typeof entry.responseBody === 'string'
                  ? entry.responseBody.slice(0, 20000)
                  : undefined,
              requestHeaders: headers(entry.requestHeaders),
              responseHeaders: headers(entry.responseHeaders),
            } satisfies NetworkEntry,
          })
          .catch(() => undefined)
      }
    })
  },
})
