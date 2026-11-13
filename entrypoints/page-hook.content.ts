const MATCHES = ['https://linkreator.id/*', 'https://staging.linkreator.id/*']
const SOURCE = 'qa-linkreator'

function stringify(value: unknown): string {
  if (value instanceof Error) return value.stack || value.message
  if (typeof value === 'string') return value
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

export default defineContentScript({
  matches: MATCHES,
  world: 'MAIN',
  runAt: 'document_start',

  main() {
    const post = (type: string, payload: unknown): void => {
      window.postMessage({ source: SOURCE, type, payload }, location.origin)
    }

    const wrap = (level: 'error' | 'warn'): void => {
      const original = console[level].bind(console)
      console[level] = (...args: unknown[]): void => {
        try {
          post('console', {
            at: Date.now(),
            level,
            message: args.map(stringify).join(' ').slice(0, 1000),
          })
        } catch {
          // jangan ganggu halaman kalau pencatatan gagal
        }
        original(...args)
      }
    }

    wrap('error')
    wrap('warn')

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
  },
})
