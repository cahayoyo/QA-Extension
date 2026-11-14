import type { ConsoleEntry, NetworkEntry } from './types'

export type SearchScope = 'all' | 'requests' | 'console' | 'response' | 'headers'

export type NetworkFilters = {
  method: string
  status: string
  type: string
  url: string
  duration: string
  failed: boolean
}

export const NO_FILTERS: NetworkFilters = {
  method: '',
  status: '',
  type: '',
  url: '',
  duration: '',
  failed: false,
}

export function hasFilters(filters: NetworkFilters): boolean {
  return Boolean(
    filters.method || filters.status || filters.type || filters.url || filters.duration || filters.failed,
  )
}

// Empty values mean "no restriction"; a url filter is already trimmed on apply.
export function networkPasses(entry: NetworkEntry, filters: NetworkFilters): boolean {
  if (filters.method && entry.method.toUpperCase() !== filters.method) return false
  if (filters.status && `${Math.floor(entry.status / 100)}xx` !== filters.status) return false
  if (filters.type && entry.type !== filters.type) return false
  if (filters.url && !entry.url.toLowerCase().includes(filters.url.toLowerCase())) return false
  if (filters.duration === 'fast' && entry.durationMs >= 200) return false
  if (filters.duration === 'mid' && (entry.durationMs < 200 || entry.durationMs > 1000)) return false
  if (filters.duration === 'slow' && entry.durationMs <= 1000) return false
  // status 0 is a network error, failed even though it has no 4xx/5xx code
  if (filters.failed && !(entry.status >= 400 || entry.status === 0)) return false
  return true
}

// The needle must already be lowercase; every field is lowercased before comparing.
function fields(entry: NetworkEntry, scope: SearchScope): string {
  if (scope === 'requests') {
    return `${entry.method} ${entry.status} ${entry.url} ${entry.requestBody ?? ''} ${entry.error ?? ''}`
  }
  if (scope === 'response') return entry.responseBody ?? ''
  return [...(entry.requestHeaders ?? []), ...(entry.responseHeaders ?? [])]
    .map(([name, value]) => `${name}: ${value}`)
    .join('\n')
}

export function networkMatches(entry: NetworkEntry, scope: SearchScope, needle: string): boolean {
  if (scope === 'console') return false
  if (scope === 'all') {
    return (
      networkMatches(entry, 'requests', needle) ||
      networkMatches(entry, 'response', needle) ||
      networkMatches(entry, 'headers', needle)
    )
  }
  return fields(entry, scope).toLowerCase().includes(needle)
}

export function consoleMatches(entry: ConsoleEntry, scope: SearchScope, needle: string): boolean {
  return (scope === 'all' || scope === 'console') && entry.message.toLowerCase().includes(needle)
}
