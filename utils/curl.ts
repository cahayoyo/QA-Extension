import type { NetworkEntry } from './types'

function quote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`
}

export function toCurl(entry: NetworkEntry): string {
  const parts = [`curl ${quote(entry.url)}`]
  const headers = entry.requestHeaders ?? []
  for (const [name, value] of headers) {
    const key = name.toLowerCase()
    if (key === 'host' || key === 'content-length') continue
    parts.push(`-H ${quote(`${name}: ${value}`)}`)
  }
  // curl does not decode brotli/gzip unless asked, so the copied response stays readable
  if (headers.some(([name]) => name.toLowerCase() === 'accept-encoding')) parts.push('--compressed')
  if (entry.method !== 'GET') parts.push(`-X ${entry.method}`)
  if (entry.requestBody) parts.push(`--data-raw ${quote(entry.requestBody)}`)
  return parts.join(' \\\n  ')
}

export function toCurlBundle(entry: NetworkEntry): string {
  return [
    `cURL : ${toCurl(entry)}`,
    `Payload : ${entry.requestBody ?? ''}`,
    `Response : ${entry.responseBody ?? ''}`,
  ].join('\n')
}
