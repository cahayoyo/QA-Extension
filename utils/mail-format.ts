// Text and date helpers for provider mail bodies. Kept DOM-free so Node tests
// can run them directly.
import type { MailImage } from './types'

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  copy: '©',
  reg: '®',
  trade: '™',
  bull: '•',
  euro: '€',
  pound: '£',
  yen: '¥',
  cent: '¢',
  laquo: '«',
  raquo: '»',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
}

export function decodeHtmlEntities(input: string): string {
  return input.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]+);/gi, (whole, entity: string) => {
    const lower = entity.toLowerCase()
    if (lower.startsWith('#x')) {
      const code = Number.parseInt(lower.slice(2), 16)
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole
    }
    if (lower.startsWith('#')) {
      const code = Number.parseInt(lower.slice(1), 10)
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole
    }
    return NAMED_ENTITIES[lower] ?? whole
  })
}

function tidyText(input: string): string {
  return input
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export function htmlToText(input: string): string {
  let html = String(input ?? '')
  html = html.replace(/<!--[\s\S]*?-->/g, '')
  html = html.replace(/<(script|style|head|title|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
  html = html.replace(/<br\s*\/?>/gi, '\n')
  html = html.replace(/<\/(p|div|tr|li|h[1-6]|table|section|article|blockquote|pre)\s*>/gi, '\n')
  html = html.replace(/<li\b[^>]*>/gi, '• ')
  html = html.replace(/<\/(td|th)\s*>/gi, ' ')
  html = html.replace(/<[^>]+>/g, '')
  return tidyText(decodeHtmlEntities(html))
}

// Plain-text bodies keep their line breaks; HTML bodies are converted.
export function mailBodyText(input: string): string {
  const raw = String(input ?? '')
  if (/<\/?[a-z][^>]*>/i.test(raw)) return htmlToText(raw)
  return tidyText(decodeHtmlEntities(raw))
}

function decodeBase64(input: string): string {
  const clean = input.replace(/\s+/g, '')
  if (!clean) return ''
  try {
    const binary = atob(clean)
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes)
  } catch {
    return input
  }
}

function decodeQuotedPrintable(input: string): string {
  const unfolded = input.replace(/=\r?\n/g, '')
  const bytes: number[] = []
  for (let index = 0; index < unfolded.length; index += 1) {
    const char = unfolded[index] ?? ''
    if (char === '=' && /^[0-9a-f]{2}$/i.test(unfolded.slice(index + 1, index + 3))) {
      bytes.push(Number.parseInt(unfolded.slice(index + 1, index + 3), 16))
      index += 2
      continue
    }
    const code = char.charCodeAt(0)
    if (code < 128) bytes.push(code)
    else {
      for (const byte of new TextEncoder().encode(char)) bytes.push(byte)
    }
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(new Uint8Array(bytes))
}

type MimePart = {
  headers: Record<string, string>
  body: string
}

function splitMime(raw: string): { headers: Record<string, string>; body: string } {
  const normalized = String(raw ?? '').replace(/\r\n?/g, '\n')
  const separator = normalized.indexOf('\n\n')
  if (separator < 0) return { headers: {}, body: normalized }
  const headerBlock = normalized.slice(0, separator)
  const headers: Record<string, string> = {}
  let current = ''
  for (const line of headerBlock.split('\n')) {
    if (/^[ \t]/.test(line) && current) {
      headers[current] = `${headers[current] ?? ''} ${line.trim()}`.trim()
      continue
    }
    const colon = line.indexOf(':')
    if (colon <= 0) continue
    current = line.slice(0, colon).trim().toLowerCase()
    headers[current] = line.slice(colon + 1).trim()
  }
  return { headers, body: normalized.slice(separator + 2) }
}

function decodePartBody(part: MimePart): string {
  const encoding = (part.headers['content-transfer-encoding'] ?? '').toLowerCase()
  if (encoding.includes('base64')) return decodeBase64(part.body)
  if (encoding.includes('quoted-printable')) return decodeQuotedPrintable(part.body)
  return part.body
}

function findHeaderParam(header: string, key: string): string {
  const match = header.match(new RegExp(`${key}\\s*=\\s*(?:"([^"]+)"|([^;\\s]+))`, 'i'))
  return match?.[1] ?? match?.[2] ?? ''
}

function collectMimeText(part: MimePart, out: { plain: string[]; html: string[] }, depth: number): void {
  if (depth > 6) return
  const contentType = (part.headers['content-type'] ?? 'text/plain').toLowerCase()
  const disposition = (part.headers['content-disposition'] ?? '').toLowerCase()
  if (disposition.startsWith('attachment')) return
  if (contentType.startsWith('multipart/')) {
    const boundary = findHeaderParam(part.headers['content-type'] ?? '', 'boundary')
    if (!boundary) return
    const chunks = part.body.split(`--${boundary}`)
    for (const chunk of chunks.slice(1)) {
      if (chunk.startsWith('--')) break
      const trimmed = chunk.replace(/^\n/, '')
      const child = splitMime(trimmed)
      collectMimeText(
        {
          headers: {
            'content-type': child.headers['content-type'] ?? 'text/plain',
            'content-transfer-encoding': child.headers['content-transfer-encoding'] ?? '',
            'content-disposition': child.headers['content-disposition'] ?? '',
          },
          body: child.body,
        },
        out,
        depth + 1,
      )
    }
    return
  }
  if (contentType.startsWith('text/plain')) {
    const text = tidyText(decodePartBody(part))
    if (text) out.plain.push(text)
    return
  }
  if (contentType.startsWith('text/html')) {
    const text = htmlToText(decodePartBody(part))
    if (text) out.html.push(text)
  }
}

// Turns a raw MIME message into readable plain text, preferring text/plain and
// falling back to HTML. Unknown or malformed input returns agent-friendly text.
export function mimeToText(raw: string): string {
  const root = splitMime(raw)
  // No headers at all: treat the input as a body, converting HTML when present.
  if (Object.keys(root.headers).length === 0) {
    return /<\/?[a-z][^>]*>/i.test(root.body)
      ? htmlToText(root.body)
      : tidyText(root.body)
  }
  const out: { plain: string[]; html: string[] } = { plain: [], html: [] }
  collectMimeText(
    {
      headers: {
        'content-type': root.headers['content-type'] ?? 'text/plain',
        'content-transfer-encoding': root.headers['content-transfer-encoding'] ?? '',
        'content-disposition': root.headers['content-disposition'] ?? '',
      },
      body: root.body,
    },
    out,
    0,
  )
  if (out.plain.length) return out.plain.join('\n\n')
  if (out.html.length) return out.html.join('\n\n')
  const fallback = tidyText(root.body)
  return /<\/?[a-z][^>]*>/i.test(fallback) ? htmlToText(fallback) : fallback
}

export const MAIL_IMAGE_LIMIT = 24

const TRACKER_IMAGE_RE =
  /(?:pixel\.(?:gif|png|webp)|returnpath\.net\/pixel|\/tr\/op\/|\/wf\/open|\/track\/open|\/open\.aspx|\/beacon(?:\.gif|\?|$)|\/pixel(?:\?|\/|$)|\/o\/[a-z0-9_-]+\.gif)/i

const SAFE_IMAGE_URL_RE = /^(?:https?:\/\/|data:image\/(?:png|jpe?g|gif|webp|bmp);base64,)/i

function htmlAttrs(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {}
  const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g
  for (const match of tag.matchAll(re)) {
    const name = (match[1] ?? '').toLowerCase()
    if (!name) continue
    attrs[name] = decodeHtmlEntities(match[2] ?? match[3] ?? match[4] ?? '').trim()
  }
  return attrs
}

function firstSrcsetUrl(value: string): string {
  const candidate = value.split(',')[0]?.trim().split(/\s+/)[0] ?? ''
  return candidate
}

function imageCandidate(attrs: Record<string, string>, baseUrl?: string): string {
  let raw =
    attrs.src ||
    attrs['data-src'] ||
    attrs['data-original'] ||
    firstSrcsetUrl(attrs.srcset || attrs['data-srcset'] || '') ||
    ''
  if (!raw && attrs.style) {
    const bg = /url\(\s*['"]?([^'")]+)['"]?\s*\)/i.exec(attrs.style)
    raw = bg?.[1]?.trim() ?? ''
  }
  if (!raw) return ''
  if (baseUrl && !/^(?:https?:|data:)/i.test(raw)) {
    try {
      raw = new URL(raw, baseUrl).href
    } catch {
      return ''
    }
  }
  return raw
}

function isTinyOrHiddenImage(attrs: Record<string, string>): boolean {
  const size = (value: string | undefined): number => {
    if (!value) return 0
    const match = value.trim().match(/^(\d+(?:\.\d+)?)\s*(?:px)?$/i)
    return match ? Number(match[1]) : 0
  }
  const width = size(attrs.width)
  const height = size(attrs.height)
  if ((width > 0 && width <= 2) || (height > 0 && height <= 2)) return true
  const style = (attrs.style ?? '').toLowerCase().replace(/\s+/g, '')
  if (style.includes('display:none') || style.includes('visibility:hidden')) return true
  return /(?:^|;)(?:width|height):(?:0|1|2)(?:px)?(?:;|$)/.test(style)
}

// Pulls displayable image URLs from an HTML email body. Trackers, hidden
// pixels, and unsafe schemes are dropped; relative URLs need a baseUrl.
export function extractMailImages(html: string, baseUrl?: string): MailImage[] {
  const source = String(html ?? '')
  if (!source || !/<\s*(?:img|source)\b/i.test(source)) return []
  const images: MailImage[] = []
  const seen = new Set<string>()
  for (const match of source.matchAll(/<\s*(?:img|source)\b[^>]*>/gi)) {
    const tag = match[0]
    const attrs = htmlAttrs(tag)
    if (isTinyOrHiddenImage(attrs)) continue
    const url = imageCandidate(attrs, baseUrl)
    if (!url || !SAFE_IMAGE_URL_RE.test(url)) continue
    if (!/^data:/i.test(url) && (TRACKER_IMAGE_RE.test(url) || /\.svg(?:[?#]|$)/i.test(url))) continue
    const key = /^data:/i.test(url) ? url : url.replace(/#.*$/, '')
    if (seen.has(key)) continue
    seen.add(key)
    const alt = (attrs.alt ?? '').slice(0, 200)
    images.push(alt ? { url, alt } : { url })
    if (images.length >= MAIL_IMAGE_LIMIT) break
  }
  return images
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

// Normalized summary timestamps. Epoch numbers below 1e12 are treated as seconds.
export function formatMailTimestamp(value: unknown): { time: string; date: string } {
  let date: Date | null = null
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    date = new Date(value < 1e12 ? value * 1000 : value)
  } else if (typeof value === 'string' && value.trim()) {
    const raw = value.trim()
    if (/^-?\d+$/.test(raw)) {
      const numeric = Number(raw)
      if (!Number.isFinite(numeric) || numeric <= 0) return { time: '', date: '' }
      date = new Date(numeric < 1e12 ? numeric * 1000 : numeric)
    } else {
      const parsed = new Date(raw)
      if (!Number.isNaN(parsed.getTime())) date = parsed
    }
  }
  if (!date || Number.isNaN(date.getTime())) return { time: '', date: '' }
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return {
    time: `${hours}:${minutes}`,
    date: `${date.getDate()} ${MONTHS[date.getMonth()] ?? ''} ${date.getFullYear()}`.replace(/\s+/g, ' ').trim(),
  }
}
