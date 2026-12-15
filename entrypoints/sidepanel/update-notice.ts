import { browser } from 'wxt/browser'
import {
  UPDATE_RELEASE_API,
  UPDATE_RELEASES_URL,
  UPDATE_VERSION_URL,
  updateNotice,
  versionFromPackageJson,
  versionFromRelease,
  versionFromReleasePath,
} from '../../utils/update-check'

const CACHE_KEY = 'qa:update-check'
const DISMISS_KEY = 'qa:update-dismissed'
const CACHE_TTL_MS = 60 * 60 * 1000
const FETCH_TIMEOUT_MS = 8000
const TAB_TIMEOUT_MS = 10_000
const TAB_POLL_MS = 300

type UpdateCache = { checkedAt: number; latest: string | null }
type PublicResult = { status: 'ok'; version: string } | { status: 'not-found' } | null

function isFresh(cache: unknown): cache is UpdateCache {
  if (!cache || typeof cache !== 'object') return false
  const value = cache as Partial<UpdateCache>
  return (
    typeof value.checkedAt === 'number' &&
    Date.now() - value.checkedAt < CACHE_TTL_MS &&
    (value.latest === null || typeof value.latest === 'string')
  )
}

async function publicVersion(): Promise<PublicResult> {
  let notFound = false
  try {
    const res = await fetch(UPDATE_VERSION_URL, {
      cache: 'no-store',
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    })
    if (res.ok) {
      const version = versionFromPackageJson(await res.text())
      if (version) return { status: 'ok', version }
    } else if (res.status === 404) {
      notFound = true
    }
  } catch {
    // Try the releases API before giving up.
  }
  try {
    const res = await fetch(UPDATE_RELEASE_API, {
      cache: 'no-store',
      headers: { Accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    })
    if (res.ok) {
      const version = versionFromRelease(await res.text())
      if (version) return { status: 'ok', version }
    } else if (res.status === 404) {
      notFound = true
    }
  } catch {
    // Offline or blocked; stay silent.
  }
  return notFound ? { status: 'not-found' } : null
}

// Private repos answer 404 to unauthenticated fetches. A hidden tab shares the
// browser's GitHub login and ends up on /releases/tag/<version>, if signed in.
async function sessionVersion(): Promise<string | null> {
  let tabId: number | null = null
  try {
    const tab = await browser.tabs.create({ url: UPDATE_RELEASES_URL, active: false })
    tabId = tab.id ?? null
    if (tabId == null) return null
    const deadline = Date.now() + TAB_TIMEOUT_MS
    while (Date.now() < deadline) {
      const current = await browser.tabs.get(tabId).catch(() => null)
      if (!current) return null
      if (
        current.status === 'complete' &&
        current.url &&
        current.url.startsWith('https://github.com/')
      ) {
        return versionFromReleasePath(current.url)
      }
      await new Promise((resolve) => setTimeout(resolve, TAB_POLL_MS))
    }
    return null
  } catch {
    return null
  } finally {
    if (tabId != null) await browser.tabs.remove(tabId).catch(() => undefined)
  }
}

async function latestVersion(): Promise<string | null> {
  const stored = await browser.storage.local.get(CACHE_KEY).catch(() => ({}))
  const cached = (stored as Record<string, unknown>)[CACHE_KEY]
  if (isFresh(cached)) return cached.latest

  const remote = await publicVersion()
  let latest: string | null = null
  if (remote?.status === 'ok') latest = remote.version
  else if (remote?.status === 'not-found') latest = await sessionVersion()
  // A failed refresh keeps the last known version instead of hiding the notice.
  if (latest == null && cached && typeof cached === 'object') {
    const previous = (cached as Partial<UpdateCache>).latest
    if (typeof previous === 'string') latest = previous
  }

  await browser.storage.local
    .set({ [CACHE_KEY]: { checkedAt: Date.now(), latest } satisfies UpdateCache })
    .catch(() => undefined)
  return latest
}

export async function initUpdateNotice(): Promise<void> {
  try {
    const root = document.getElementById('update-notice')
    const detail = document.getElementById('update-notice-detail')
    const open = document.getElementById('update-notice-open') as HTMLButtonElement | null
    const close = document.getElementById('update-notice-close') as HTMLButtonElement | null
    if (!root || !detail || !open || !close) return

    const current = browser.runtime.getManifest().version
    const notice = updateNotice(current, await latestVersion())
    if (!notice) return

    const dismissed = await browser.storage.session.get(DISMISS_KEY).catch(() => ({}))
    if ((dismissed as Record<string, unknown>)[DISMISS_KEY] === notice.latest) return

    detail.textContent = `v${notice.latest} is available — you have v${notice.current}.`
    root.hidden = false
    open.addEventListener('click', () => {
      void browser.tabs.create({ url: UPDATE_RELEASES_URL })
    })
    close.addEventListener('click', () => {
      root.hidden = true
      void browser.storage.session.set({ [DISMISS_KEY]: notice.latest }).catch(() => undefined)
    })
  } catch {
    // Update notices must never interfere with the panel.
  }
}
