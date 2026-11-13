import { browser } from 'wxt/browser'
import type { CaptureData, ConsoleEntry, PageInfo, StepEvent } from '../utils/types'
import { envOf } from '../utils/env'

const MATCHES = ['https://linkreator.id/*', 'https://staging.linkreator.id/*']
const SOURCE = 'qa-linkreator'

function readBuildId(): string | null {
  const node = document.getElementById('__NEXT_DATA__')
  if (!node?.textContent) return null
  try {
    const next = JSON.parse(node.textContent) as { buildId?: string }
    return next.buildId ?? null
  } catch {
    return null
  }
}

function readUser(): PageInfo['user'] {
  const raw = localStorage.getItem('userData')
  if (!raw) return null
  try {
    const user = JSON.parse(raw) as Record<string, unknown>
    return {
      id: String(user.id ?? user.user_id ?? ''),
      name: String(user.name ?? user.full_name ?? ''),
      email: String(user.email ?? ''),
      role: String(user.role ?? user.type ?? ''),
    }
  } catch {
    return null
  }
}

function readPage(): PageInfo {
  return {
    url: location.href,
    title: document.title,
    buildId: readBuildId(),
    env: envOf(location.href),
    user: readUser(),
    capturedAt: Date.now(),
  }
}

function describeElement(element: Element | null): string {
  if (!element) return ''
  const text = (element.getAttribute('aria-label') || element.textContent || '')
    .replace(/\s+/g, ' ')
    .trim()
  const tag = element.tagName.toLowerCase()
  const label = text ? ` "${text.slice(0, 80)}"` : ''
  return `<${tag}>${label}`
}

function sendPage(): void {
  void browser.runtime.sendMessage({ type: 'qa:page', payload: readPage() })
}

function sendStep(step: StepEvent): void {
  void browser.runtime.sendMessage({ type: 'qa:step', payload: step })
}

function sendConsole(entry: ConsoleEntry): void {
  void browser.runtime.sendMessage({ type: 'qa:console', payload: entry })
}

export default defineContentScript({
  matches: MATCHES,
  runAt: 'document_idle',

  main() {
    sendPage()

    document.addEventListener(
      'click',
      (event) => {
        const target = event.target instanceof Element ? event.target : null
        const clickable = target?.closest('a, button, [role="button"], input[type="submit"], label')
        if (!clickable) return
        sendStep({ at: Date.now(), kind: 'click', label: `Click ${describeElement(clickable)}` })
      },
      true,
    )

    document.addEventListener(
      'change',
      (event) => {
        const target = event.target
        if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement)) return
        const isSecret = target instanceof HTMLInputElement && target.type === 'password'
        const name = target.getAttribute('name') || target.getAttribute('placeholder') || target.tagName.toLowerCase()
        const value = isSecret ? '***' : target.value.slice(0, 80)
        sendStep({ at: Date.now(), kind: 'input', label: `Fill ${name} = ${value || '(empty)'}` })
      },
      true,
    )

    window.addEventListener('message', (event) => {
      if (event.source !== window || !event.data || event.data.source !== SOURCE) return
      const { type, payload } = event.data as { type?: string; payload?: unknown }
      if (!payload || typeof payload !== 'object') return

      if (type === 'console') {
        const entry = payload as ConsoleEntry
        if (typeof entry.message !== 'string') return
        sendConsole({
          at: typeof entry.at === 'number' ? entry.at : Date.now(),
          level: entry.level === 'warn' ? 'warn' : 'error',
          message: entry.message.slice(0, 1000),
        })
      }

      if (type === 'route') {
        sendPage()
        sendStep({ at: Date.now(), kind: 'route', label: `Open ${location.pathname}` })
      }
    })
  },
})

export type { CaptureData }
