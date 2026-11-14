import type { ConsoleEntry, NetworkEntry } from './types'

export type SearchScope = 'all' | 'requests' | 'console' | 'response' | 'headers'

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
