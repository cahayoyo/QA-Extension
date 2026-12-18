const MATCHES = [
  'https://linkreator.id/*',
  'https://staging.linkreator.id/*',
  // Payment QA: the checkout redirect lands on DOKU and its console must be
  // recorded in the same tab run.
  'https://sandbox.doku.com/*',
  // Tiksmart QA shares the same page-side hooks.
  'https://tiksmart.ai/*',
  'https://staging.tiksmart.ai/*',
]
const SOURCE = 'qa-linkreator'
// Chrome records console.error calls made by content script code as extension
// runtime errors, even when the message came from page code. These globals let
// the wrapper hand the native console call to a page-owned function instead, so
// chrome://extensions blames the page and not this extension.
const CONSOLE_EMITTER = '__qaLinkreatorConsole'
const HOOK_INSTALLED = '__qaLinkreatorPageHook'

type ConsoleLevel = 'log' | 'info' | 'warn' | 'error'
type ConsoleEmitter = (level: ConsoleLevel, args: unknown[]) => void

function stringify(value: unknown): string {
  if (value instanceof Error) return value.stack || value.message
  if (typeof value === 'string') return value
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

const MAX_BODY = 20000

function cut(text: string): string {
  return text.length > MAX_BODY ? `${text.slice(0, MAX_BODY)}\n… (truncated)` : text
}

function describeBody(value: unknown): string | undefined {
  if (value == null) return undefined
  if (typeof value === 'string') return cut(value)
  if (value instanceof URLSearchParams) return cut(value.toString())
  if (value instanceof FormData) {
    const parts: string[] = []
    value.forEach((item, key) => parts.push(`${key}=${typeof item === 'string' ? item : item.name}`))
    return cut(parts.join('&'))
  }
  if (value instanceof Blob) return `[blob ${value.type || 'binary'} ${value.size} bytes]`
  try {
    return cut(JSON.stringify(value))
  } catch {
    return undefined
  }
}

function apiUrl(url: string): string | null {
  try {
    const parsed = new URL(url, location.href)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null
    if (/^api-sebari\./.test(parsed.hostname)) return parsed.href
    // DOKU has no /api prefix; every fetch/XHR it makes is a payment API call.
    if (parsed.hostname === 'sandbox.doku.com') return parsed.href
    // Tiksmart API path prefix is unconfirmed; record every fetch/XHR on its hosts.
    if (parsed.hostname === 'tiksmart.ai' || parsed.hostname === 'staging.tiksmart.ai') {
      return parsed.href
    }
    return parsed.pathname.startsWith('/api/') ? parsed.href : null
  } catch {
    return null
  }
}

function readHeaders(text: string): [string, string][] {
  const out: [string, string][] = []
  for (const line of text.split(/\r?\n/)) {
    const at = line.indexOf(':')
    if (at > 0) out.push([line.slice(0, at).trim(), line.slice(at + 1).trim()])
  }
  return out
}

type Post = (type: string, payload: unknown) => void

// An inline script runs as page code, so console calls it makes are attributed
// to the page. Keep the native methods here; by the time the wrapper replaces
// console[level], this function still calls the original browser console.
function installConsoleEmitter(): ConsoleEmitter | null {
  const script = document.createElement('script')
  script.textContent = `(() => {
    const native = {}
    for (const level of ['log', 'info', 'warn', 'error']) native[level] = console[level].bind(console)
    Object.defineProperty(window, ${JSON.stringify(CONSOLE_EMITTER)}, {
      value: (level, args) => {
        const method = native[level]
        if (method) method(...args)
      },
    })
  })()`

  try {
    ;(document.documentElement || document.head).append(script)
  } catch {
    // A strict CSP can reject inline scripts. The wrapper then falls back to
    // calling the native console directly.
  } finally {
    script.remove()
  }

  const emitter = (window as unknown as Record<string, unknown>)[CONSOLE_EMITTER]
  return typeof emitter === 'function' ? (emitter as ConsoleEmitter) : null
}

function hookHttp(post: Post): void {
  const originalFetch = window.fetch
  window.fetch = function (input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    const startedAt = Date.now()
    let url = ''
    let method = 'GET'
    if (typeof input === 'string') url = input
    else if (input instanceof URL) url = input.href
    else {
      url = input.url
      method = input.method
    }
    if (init?.method) method = init.method

    const target = apiUrl(url)
    const requestBody = describeBody(init?.body)
    const requestHeaders: [string, string][] = init?.headers ? [...new Headers(init.headers)] : []

    return originalFetch(input, init).then((response) => {
      if (!target) return response
      void (async () => {
        let responseBody: string | undefined
        try {
          responseBody = cut(await response.clone().text())
        } catch {
          // opaque or already consumed
        }
        try {
          post('http', {
            at: startedAt,
            method: method.toUpperCase(),
            url: target,
            status: response.status,
            durationMs: Date.now() - startedAt,
            type: 'fetch',
            requestBody,
            responseBody,
            requestHeaders,
            responseHeaders: [...response.headers],
          })
        } catch {
          // never break the page if recording fails
        }
      })()
      return response
    })
  } as typeof window.fetch

  type Meta = { method: string; url: string; headers: [string, string][]; at: number }

  const meta = new WeakMap<XMLHttpRequest, Meta>()
  const originalOpen = XMLHttpRequest.prototype.open
  const originalSend = XMLHttpRequest.prototype.send
  const originalSetHeader = XMLHttpRequest.prototype.setRequestHeader

  XMLHttpRequest.prototype.open = function (
    this: XMLHttpRequest,
    method: string,
    url: string | URL,
    ...rest: unknown[]
  ) {
    meta.set(this, { method: String(method).toUpperCase(), url: String(url), headers: [], at: 0 })
    return (originalOpen as unknown as (...args: unknown[]) => void).call(this, method, url, ...rest)
  } as typeof XMLHttpRequest.prototype.open

  XMLHttpRequest.prototype.setRequestHeader = function (
    this: XMLHttpRequest,
    name: string,
    value: string,
  ) {
    meta.get(this)?.headers.push([name, value])
    return originalSetHeader.call(this, name, value)
  }

  XMLHttpRequest.prototype.send = function (
    this: XMLHttpRequest,
    body?: Document | XMLHttpRequestBodyInit | null,
  ) {
    const info = meta.get(this)
    if (!info) return originalSend.call(this, body)

    const target = apiUrl(info.url)
    info.at = Date.now()
    const requestBody = describeBody(body)
    const xhr = this

    xhr.addEventListener('loadend', () => {
      if (!target) return
      let responseBody: string | undefined
      try {
        const type = xhr.getResponseHeader('content-type') ?? ''
        if (!type || /json|text|xml|javascript|x-www-form-urlencoded/i.test(type)) {
          responseBody = cut(xhr.responseText)
        }
      } catch {
        // responseText is unavailable for non-text responses
      }
      try {
        post('http', {
          at: info.at,
          method: info.method,
          url: target,
          status: xhr.status,
          durationMs: Date.now() - info.at,
          type: 'xhr',
          requestBody,
          responseBody,
          requestHeaders: info.headers,
          responseHeaders: readHeaders(xhr.getAllResponseHeaders()),
        })
      } catch {
        // never break the page if recording fails
      }
    })

    return originalSend.call(this, body)
  }
}

export default defineContentScript({
  matches: MATCHES,
  world: 'MAIN',
  runAt: 'document_start',

  main() {
    const globals = window as unknown as Record<string, unknown>
    if (globals[HOOK_INSTALLED]) return
    try {
      // Keep the flag non-configurable so a second injection (extension reload,
      // duplicated registration) does not wrap fetch, XHR, history, or console
      // twice and post every entry twice.
      Object.defineProperty(window, HOOK_INSTALLED, { value: true })
    } catch {
      if (globals[HOOK_INSTALLED]) return
    }

    const post = (type: string, payload: unknown): void => {
      window.postMessage({ source: SOURCE, type, payload }, location.origin)
    }

    const emit = installConsoleEmitter()

    const wrap = (level: ConsoleLevel): void => {
      const original = console[level].bind(console)
      console[level] = (...args: unknown[]): void => {
        try {
          post('console', {
            at: Date.now(),
            level,
            message: args.map(stringify).join(' ').slice(0, 1000),
          })
        } catch {
          // never break the page if recording fails
        }
        try {
          if (emit) emit(level, args)
          else original(...args)
        } catch {
          original(...args)
        }
      }
    }

    wrap('error')
    wrap('warn')
    wrap('info')
    wrap('log')

    window.addEventListener('error', (event) => {
      post('console', {
        at: Date.now(),
        level: 'error',
        message: `${event.message} @ ${event.filename}:${event.lineno}`,
      })
    })

    window.addEventListener('unhandledrejection', (event) => {
      post('console', {
        at: Date.now(),
        level: 'error',
        message: `Unhandled rejection: ${stringify(event.reason)}`,
      })
    })

    const route = (): void => post('route', { url: location.href, at: Date.now() })

    for (const method of ['pushState', 'replaceState'] as const) {
      const original = history[method].bind(history)
      history[method] = ((...args: Parameters<History['pushState']>) => {
        const result = original(...args)
        route()
        return result
      }) as History[typeof method]
    }

    window.addEventListener('popstate', route)
    window.addEventListener('hashchange', route)

    // API calls are captured here because webRequest only sees url and status;
    // payload and response bodies exist only inside the page.
    hookHttp(post)
  },
})
