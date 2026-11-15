import { browser } from 'wxt/browser'
import { JARVIS_PROJECT_ID } from '../utils/jarvis'
import type { JarvisFetchResponse } from '../utils/types'

async function getJson(
  path: string,
): Promise<{ ok: true; data: unknown } | { ok: false; status: number; error: string }> {
  try {
    const response = await fetch(path, {
      credentials: 'include',
      headers: { Accept: 'application/json' },
    })
    if (!response.ok) return { ok: false, status: response.status, error: `HTTP ${response.status}` }
    return { ok: true, data: (await response.json()) as unknown }
  } catch (error) {
    return { ok: false, status: 0, error: String(error) }
  }
}

// Read-only GETs against Jarvis. The side panel cannot send the access_token
// cookie itself, so it asks this same-origin content script instead.
async function fetchJarvis(): Promise<JarvisFetchResponse> {
  const me = await getJson('/api/v1/auth/me')
  if (!me.ok) return { ok: false, status: me.status, step: 'me', error: me.error }

  const sprint = await getJson(`/api/v1/projects/${JARVIS_PROJECT_ID}/active-sprint`)
  if (!sprint.ok) return { ok: false, status: sprint.status, step: 'sprint', error: sprint.error }

  return { ok: true, me: me.data, sprint: sprint.data }
}

export default defineContentScript({
  matches: ['https://jarvis.smarketing.id/*'],
  runAt: 'document_idle',

  main() {
    browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if ((message as { type?: string } | null)?.type !== 'jarvis:fetch') return
      void fetchJarvis().then(sendResponse)
      return true
    })
  },
})
