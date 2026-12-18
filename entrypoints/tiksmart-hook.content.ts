import { browser } from 'wxt/browser'
import type { ConsoleEntry, NetworkEntry, PageInfo, TiksmartProfileResponse } from '../utils/types'
import { envOf } from '../utils/env'
import {
  parseTiksmartPackage,
  parseTiksmartProfile,
  parseTiksmartShopeeStatus,
} from '../utils/tiksmart'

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

// Tiksmart pages carry no Linkreator account, so only page identity, console
// logs, and API calls are bridged; the panel refuses to start logging without a page.
export default defineContentScript({
  matches: ['https://tiksmart.ai/*', 'https://staging.tiksmart.ai/*'],
  runAt: 'document_start',

  main() {
    type UaBrand = { brand: string; version: string }

    let exactVersion: string | null | undefined

    // The UA string freezes the version to the major number, so ask the client
    // hints for the real build. Resolves once per page load.
    async function readBrowserVersion(): Promise<string | null> {
      if (exactVersion !== undefined) return exactVersion
      const uaData = (
        navigator as Navigator & {
          userAgentData?: {
            getHighEntropyValues(keys: string[]): Promise<{ fullVersionList?: UaBrand[] }>
          }
        }
      ).userAgentData
      exactVersion = null
      if (uaData) {
        try {
          const values = await uaData.getHighEntropyValues(['fullVersionList'])
          const brands = values.fullVersionList ?? []
          const brand = brands.find((item) => !/not.?a.?brand/i.test(item.brand)) ?? brands[0]
          exactVersion = brand ? `${brand.brand} ${brand.version}` : null
        } catch {
          exactVersion = null
        }
      }
      return exactVersion
    }

    const readPage = (browserVersion: string | null): PageInfo => ({
      url: location.href,
      env: envOf(location.href),
      viewport: { width: window.innerWidth, height: window.innerHeight },
      userAgent: navigator.userAgent,
      browserVersion,
      user: null,
      stats: null,
    })

    void (async () => {
      try {
        const browserVersion = await readBrowserVersion()
        await browser.runtime.sendMessage({
          type: 'qa:page',
          payload: readPage(browserVersion),
        })
      } catch {
        // page info is best-effort
      }
    })()

    const fetchJson = async (url: string): Promise<{ status: number; body: unknown }> => {
      const res = await fetch(url, {
        credentials: 'include',
        headers: { 'Request-From': 'user' },
        signal: AbortSignal.timeout(10_000),
      })
      const body = await res.json().catch(() => null)
      return { status: res.status, body }
    }

    const readProfile = async (): Promise<TiksmartProfileResponse> => {
      let profileRes: { status: number; body: unknown }
      try {
        profileRes = await fetchJson('/api/user/profile')
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : String(error) }
      }
      if (profileRes.status === 401 || profileRes.status === 403) {
        return { ok: true, data: null }
      }
      if (profileRes.status >= 400) {
        return { ok: false, error: `Profile request failed (${profileRes.status}).` }
      }
      const envelope =
        profileRes.body && typeof profileRes.body === 'object'
          ? (profileRes.body as Record<string, unknown>)
          : null
      const envelopeCode = Number(envelope?.status)
      if (envelopeCode === 401 || envelopeCode === 403) return { ok: true, data: null }
      if (Number.isFinite(envelopeCode) && envelopeCode >= 400) {
        return {
          ok: false,
          error:
            typeof envelope?.message === 'string'
              ? envelope.message
              : `Profile request failed (${envelopeCode}).`,
        }
      }
      const profile = parseTiksmartProfile(profileRes.body)
      if (!profile || !profile.userId) return { ok: true, data: null }

      const [pkgRes, shopeeRes] = await Promise.all([
        fetchJson(`/api/user/${encodeURIComponent(profile.userId)}/package`).catch(() => null),
        fetchJson('/api/shopeasytools/user-product/status').catch(() => null),
      ])
      const pkg =
        pkgRes && pkgRes.status < 300 ? parseTiksmartPackage(pkgRes.body) : null
      const shopee =
        shopeeRes && shopeeRes.status < 300
          ? parseTiksmartShopeeStatus(shopeeRes.body)
          : null
      return {
        ok: true,
        data: { profile, package: pkg, shopee, page: readPage(await readBrowserVersion()) },
      }
    }

    // The console asks for page info when storage lost it after an extension reload.
    browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      const type = (message as { type?: string } | null)?.type
      if (type === 'qa:refresh') {
        void readBrowserVersion().then((browserVersion) => sendResponse(readPage(browserVersion)))
        return true
      }
      if (type === 'qa:tiksmart-profile') {
        void readProfile().then(sendResponse)
        return true
      }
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
