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

export const MAIL_HTML_LIMIT = 120_000

const MAIL_HTML_ALLOWED_TAGS = new Set([
  'p',
  'div',
  'span',
  'br',
  'hr',
  'b',
  'strong',
  'i',
  'em',
  'u',
  's',
  'small',
  'sub',
  'sup',
  'ul',
  'ol',
  'li',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'td',
  'th',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'blockquote',
  'pre',
  'code',
  'a',
  'img',
])

const MAIL_HTML_VOID_TAGS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
])

// These elements carry content that must never survive as text either.
const MAIL_HTML_DROP_TAGS = new Set([
  'script',
  'style',
  'head',
  'title',
  'noscript',
  'iframe',
  'object',
  'embed',
  'form',
  'select',
  'textarea',
  'button',
  'svg',
  'math',
  'template',
  'video',
  'audio',
  'canvas',
  'link',
  'meta',
  'base',
  'input',
])

// Void elements in MAIL_HTML_DROP_TAGS have no closing tag to search for.
const MAIL_HTML_DROP_VOID_TAGS = new Set(['embed', 'link', 'meta', 'base', 'input'])

type MailParsedTag = {
  name: string
  closing: boolean
  selfClosing: boolean
  end: number
}

function mailIsAsciiLetter(code: number): boolean {
  return (code >= 65 && code <= 90) || (code >= 97 && code <= 122)
}

function mailIsTagNameChar(code: number): boolean {
  return (
    mailIsAsciiLetter(code) ||
    (code >= 48 && code <= 57) ||
    code === 45 ||
    code === 58 ||
    code === 95
  )
}

function mailIsWhitespace(char: string): boolean {
  return char === ' ' || char === '\t' || char === '\n' || char === '\r' || char === '\f'
}

function mailParseTag(html: string, start: number): MailParsedTag | null {
  let i = start + 1
  let closing = false
  if (html[i] === '/') {
    closing = true
    i++
  }

  const nameStart = i
  if (!mailIsAsciiLetter(html.charCodeAt(i))) return null
  i++
  while (i < html.length && mailIsTagNameChar(html.charCodeAt(i))) i++
  const rawName = html.slice(nameStart, i)

  const boundary = html[i]
  if (boundary === undefined) return null
  if (boundary !== '>' && boundary !== '/' && !mailIsWhitespace(boundary)) return null

  let quote: '"' | "'" | null = null
  while (i < html.length) {
    const char = html[i]
    if (char === undefined) return null
    if (quote) {
      if (char === quote) quote = null
      i++
      continue
    }
    if (char === '"' || char === "'") {
      quote = char
      i++
      continue
    }
    if (char === '<') return null
    if (char === '>') {
      let j = i - 1
      while (j > start && mailIsWhitespace(html[j] ?? '')) j--
      return {
        name: rawName.toLowerCase(),
        closing,
        selfClosing: html[j] === '/',
        end: i + 1,
      }
    }
    i++
  }
  return null
}

function escapeMailAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

const MAIL_STYLED_ALLOWED_TAGS = new Set([
  ...MAIL_HTML_ALLOWED_TAGS,
  'center',
  'font',
  'section',
  'article',
  'header',
  'footer',
  'main',
  'figure',
  'figcaption',
])

const MAIL_STYLED_ATTR_ORDER = [
  'class',
  'id',
  'style',
  'title',
  'dir',
  'lang',
  'role',
  'width',
  'height',
  'align',
  'valign',
  'bgcolor',
  'color',
  'border',
  'cellpadding',
  'cellspacing',
  'colspan',
  'rowspan',
  'face',
  'size',
] as const

const MAIL_STYLED_IMG_ATTRS = ['width', 'height', 'align', 'border', 'class', 'style'] as const

const MAIL_CSS_CLASS_ID_RE = /^[a-zA-Z0-9_\-\s]{1,200}$/
const MAIL_CSS_DIMENSION_RE = /^\d{1,4}(?:%|px)?$/i
const MAIL_CSS_ALIGN_RE = /^(?:left|right|center|top|middle|bottom|justify)$/i
const MAIL_CSS_COLOR_RE = /^(?:#[0-9a-f]{3,8}|[a-z]{3,20}|rgba?\(\s*[\d.,%\s]+\))$/i
const MAIL_CSS_DIGITS_RE = /^\d{1,3}$/
const MAIL_CSS_FACE_RE = /^[a-zA-Z0-9 ,\-]{1,80}$/
const MAIL_CSS_SIZE_RE = /^[1-7]$/
const MAIL_CSS_ROLE_RE = /^[a-z]{1,20}$/
const MAIL_CSS_LANG_RE = /^[a-zA-Z0-9-]{1,20}$/
const MAIL_CSS_DIR_RE = /^(?:ltr|rtl|auto)$/i

// Removes a balanced (...) call by name from CSS, tolerating spaces before "(".
function stripCssCall(css: string, name: string): string {
  const lower = css.toLowerCase()
  const needle = name.toLowerCase()
  let out = ''
  let i = 0
  while (i < css.length) {
    const idx = lower.indexOf(needle, i)
    if (idx === -1) {
      out += css.slice(i)
      break
    }
    const prev = idx > 0 ? (lower[idx - 1] ?? '') : ''
    const after = idx + needle.length
    let j = after
    while (j < css.length && /\s/.test(css[j] ?? '')) j++
    if (/[a-z0-9_-]/.test(prev) || css[j] !== '(') {
      out += css.slice(i, after)
      i = after
      continue
    }
    out += css.slice(i, idx)
    let depth = 0
    let quote: string | null = null
    let k = j
    for (; k < css.length; k++) {
      const ch = css[k] ?? ''
      if (quote) {
        if (ch === '\\') {
          k++
          continue
        }
        if (ch === quote) quote = null
        continue
      }
      if (ch === '"' || ch === "'") {
        quote = ch
        continue
      }
      if (ch === '(') depth++
      else if (ch === ')') {
        depth--
        if (depth === 0) {
          k++
          break
        }
      }
    }
    i = k
  }
  return out
}

function findMatchingBrace(css: string, open: number): number {
  let depth = 0
  let quote: string | null = null
  for (let i = open; i < css.length; i++) {
    const ch = css[i] ?? ''
    if (quote) {
      if (ch === '\\') {
        i++
        continue
      }
      if (ch === quote) quote = null
      continue
    }
    if (ch === '"' || ch === "'") {
      quote = ch
      continue
    }
    if (ch === '{') depth++
    else if (ch === '}') {
      depth--
      if (depth === 0) return i + 1
    }
  }
  return css.length
}

function stripCssAtRules(css: string, names: readonly string[]): string {
  let out = ''
  let i = 0
  while (i < css.length) {
    if (css[i] !== '@') {
      out += css[i]
      i++
      continue
    }
    let j = i + 1
    while (j < css.length && /\s/.test(css[j] ?? '')) j++
    const start = j
    while (j < css.length && /[a-zA-Z0-9_-]/.test(css[j] ?? '')) j++
    const name = css.slice(start, j).toLowerCase()
    if (!names.includes(name)) {
      out += css[i]
      i++
      continue
    }
    let quote: string | null = null
    let blockStart = -1
    let k = j
    for (; k < css.length; k++) {
      const ch = css[k] ?? ''
      if (quote) {
        if (ch === '\\') {
          k++
          continue
        }
        if (ch === quote) quote = null
        continue
      }
      if (ch === '"' || ch === "'") {
        quote = ch
        continue
      }
      if (ch === ';') {
        k++
        break
      }
      if (ch === '{') {
        blockStart = k
        break
      }
    }
    i = blockStart >= 0 ? findMatchingBrace(css, blockStart) : k
  }
  return out
}

// Strips CSS features that can execute script or load legacy bindings and
// neutralizes style-tag breakouts. Network loads stay gated by the document CSP.
export function sanitizeMailCss(css: string): string {
  if (typeof css !== 'string' || !css) return ''
  let out = css.replace(/\/\*[\s\S]*?\*\//g, '')
  out = stripCssAtRules(out, ['import', 'charset'])
  out = stripCssCall(out, 'expression')
  out = out.replace(/(^|[;{])\s*[*_]?(?:behavior|-moz-binding)\s*:[^;}]*;?/gi, '$1')
  out = out.replace(/(?:behavior|-moz-binding)\s*:/gi, '')
  out = out.replace(/\bj\s*a\s*v\s*a\s*s\s*c\s*r\s*i\s*p\s*t\s*:/gi, '')
  out = out.replace(/<\s*\/\s*style/gi, '<\\/style')
  return out.trim().slice(0, MAIL_HTML_LIMIT)
}

function validateMailStyledAttr(name: string, value: string): string | null {
  if (!value) return null
  switch (name) {
    case 'class':
    case 'id':
      return MAIL_CSS_CLASS_ID_RE.test(value) ? value : null
    case 'style': {
      const css = sanitizeMailCss(value)
      return css || null
    }
    case 'title':
      return value.slice(0, 300)
    case 'dir':
      return MAIL_CSS_DIR_RE.test(value) ? value.toLowerCase() : null
    case 'lang':
      return MAIL_CSS_LANG_RE.test(value) ? value : null
    case 'role':
      return MAIL_CSS_ROLE_RE.test(value) ? value : null
    case 'width':
    case 'height':
      return MAIL_CSS_DIMENSION_RE.test(value) ? value : null
    case 'align':
    case 'valign':
      return MAIL_CSS_ALIGN_RE.test(value) ? value.toLowerCase() : null
    case 'bgcolor':
    case 'color':
      return MAIL_CSS_COLOR_RE.test(value) ? value : null
    case 'border':
    case 'cellpadding':
    case 'cellspacing':
    case 'colspan':
    case 'rowspan':
      return MAIL_CSS_DIGITS_RE.test(value) ? value : null
    case 'face':
      return MAIL_CSS_FACE_RE.test(value) ? value : null
    case 'size':
      return MAIL_CSS_SIZE_RE.test(value) ? value : null
    default:
      return null
  }
}

function styledMailAttrs(attrs: Record<string, string>, names: readonly string[]): string {
  let out = ''
  for (const name of names) {
    const value = validateMailStyledAttr(name, attrs[name] ?? '')
    if (value !== null) out += ` ${name}="${escapeMailAttr(value)}"`
  }
  return out
}

function sanitizeMailFragment(
  html: string,
  showImages: boolean,
  baseUrl: string | undefined,
  styled: boolean,
): string {
  if (typeof html !== 'string' || !html) return ''
  const allowedTags = styled ? MAIL_STYLED_ALLOWED_TAGS : MAIL_HTML_ALLOWED_TAGS

  let out = ''
  let i = 0
  let imageCount = 0

  while (i < html.length) {
    const lt = html.indexOf('<', i)
    if (lt === -1) {
      out += html.slice(i)
      break
    }
    if (lt > i) out += html.slice(i, lt)

    if (html.startsWith('<!--', lt)) {
      const end = html.indexOf('-->', lt + 4)
      if (end === -1) break
      i = end + 3
      continue
    }

    if (html.startsWith('<![CDATA[', lt)) {
      const end = html.indexOf(']]>', lt + 9)
      if (end === -1) break
      i = end + 3
      continue
    }

    const next = html[lt + 1]
    if (next === '!' || next === '?') {
      const end = html.indexOf('>', lt + 2)
      if (end === -1) break
      i = end + 1
      continue
    }

    const tag = mailParseTag(html, lt)
    if (!tag) {
      out += '&lt;'
      i = lt + 1
      continue
    }

    if (!tag.closing && MAIL_HTML_DROP_TAGS.has(tag.name)) {
      if (tag.selfClosing || MAIL_HTML_DROP_VOID_TAGS.has(tag.name)) {
        i = tag.end
        continue
      }
      const closeRe = new RegExp(`</${tag.name}\\b[^>]*>`, 'ig')
      closeRe.lastIndex = tag.end
      const close = closeRe.exec(html)
      i = close ? close.index + close[0].length : html.length
      continue
    }

    const tagText = html.slice(lt, tag.end)

    if (tag.closing) {
      if (allowedTags.has(tag.name) && !MAIL_HTML_VOID_TAGS.has(tag.name)) {
        out += `</${tag.name}>`
      }
      i = tag.end
      continue
    }

    if (tag.name === 'img') {
      if (showImages && imageCount < MAIL_IMAGE_LIMIT) {
        const attrs = htmlAttrs(tagText)
        if (!isTinyOrHiddenImage(attrs)) {
          const url = imageCandidate(attrs, baseUrl)
          if (
            url &&
            SAFE_IMAGE_URL_RE.test(url) &&
            !TRACKER_IMAGE_RE.test(url) &&
            !/\.svg(?:[?#]|$)/i.test(url)
          ) {
            const alt = attrs.alt ? ` alt="${escapeMailAttr(attrs.alt)}"` : ''
            if (styled) {
              const extra = styledMailAttrs(attrs, MAIL_STYLED_IMG_ATTRS)
              out += `<img src="${escapeMailAttr(url)}"${alt}${extra} loading="lazy" referrerpolicy="no-referrer">`
            } else {
              out += `<img src="${escapeMailAttr(url)}"${alt} loading="lazy" referrerpolicy="no-referrer">`
            }
            imageCount++
          }
        }
      }
      i = tag.end
      continue
    }

    if (!allowedTags.has(tag.name)) {
      i = tag.end
      continue
    }

    if (styled) {
      const attrs = htmlAttrs(tagText)
      if (tag.name === 'a') {
        const href = attrs.href ?? ''
        let anchor = '<a'
        if (/^(https?:|mailto:)/i.test(href)) {
          anchor += ` href="${escapeMailAttr(href)}" target="_blank" rel="noopener noreferrer"`
        }
        out += `${anchor}${styledMailAttrs(attrs, MAIL_STYLED_ATTR_ORDER)}>`
      } else {
        out += `<${tag.name}${styledMailAttrs(attrs, MAIL_STYLED_ATTR_ORDER)}>`
      }
    } else if (tag.name === 'a') {
      const href = htmlAttrs(tagText).href ?? ''
      if (/^(https?:|mailto:)/i.test(href)) {
        out += `<a href="${escapeMailAttr(href)}" target="_blank" rel="noopener noreferrer">`
      } else {
        out += '<a>'
      }
    } else if (tag.name === 'td' || tag.name === 'th') {
      const attrs = htmlAttrs(tagText)
      let cell = `<${tag.name}`
      for (const key of ['colspan', 'rowspan'] as const) {
        const value = attrs[key]
        if (value && /^\d{1,3}$/.test(value)) cell += ` ${key}="${value}"`
      }
      out += `${cell}>`
    } else {
      out += `<${tag.name}>`
    }
    i = tag.end
  }

  return out
}

// Strict allow-list sanitizer for provider HTML: formatting tags survive with
// no attributes except safe links and numeric table spans; dangerous elements
// lose their content; images are emitted only when the user opts in. Works
// without a DOM so Node tests and the panel share one implementation.
export function sanitizeMailHtml(html: string, showImages: boolean, baseUrl?: string): string {
  return sanitizeMailFragment(html, showImages, baseUrl, false)
}

const MAIL_BASE_CSS =
  'html,body{margin:0;min-height:100%;background:#fff;color:#111;font:16px/1.45 Arial,sans-serif}' +
  '#wm-body-wrap{padding:16px;box-sizing:border-box}' +
  '#wm-body-wrap img{max-width:100%;height:auto;display:block}' +
  'table{border-collapse:collapse;max-width:100%}' +
  'a{color:#5b4bff}'

function safeBaseHref(baseUrl?: string): string {
  if (typeof baseUrl !== 'string') return ''
  const trimmed = baseUrl.trim()
  if (!trimmed) return ''
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return ''
    return parsed.href
  } catch {
    return ''
  }
}

// Builds a standalone srcdoc document for the sandboxed reading frame. User
// styles are lifted into <head> and the CSP blocks scripts, forms, fonts, and
// remote images until the user opts in.
export function buildMailHtmlDocument(
  html: string,
  showImages: boolean,
  baseUrl?: string,
): string {
  if (typeof html !== 'string' || !html.trim()) return ''

  const styles: string[] = []
  for (const match of html.matchAll(/<style\b([^>]*)>([\s\S]*?)<\/style\s*>/gi)) {
    const css = sanitizeMailCss(match[2] ?? '')
    if (css) styles.push(`<style>${css}</style>`)
  }

  const baseHref = safeBaseHref(baseUrl)
  const baseTag = baseHref ? `<base href="${escapeMailAttr(baseHref)}">` : ''
  const csp =
    [
      "default-src 'none'",
      "script-src 'none'",
      "object-src 'none'",
      "frame-src 'none'",
      "base-uri 'none'",
      "form-action 'none'",
      "connect-src 'none'",
      "style-src 'unsafe-inline'",
      "font-src 'none'",
      showImages ? 'img-src https: http: data:' : "img-src 'none'",
      "media-src 'none'",
    ].join('; ') + ';'
  const body = sanitizeMailFragment(html, showImages, baseUrl, true)

  return (
    '<!doctype html><html><head><meta charset="utf-8">' +
    `<meta http-equiv="Content-Security-Policy" content="${csp}">` +
    '<meta name="referrer" content="no-referrer">' +
    baseTag +
    `<style>${MAIL_BASE_CSS}</style>` +
    styles.join('') +
    `</head><body><div id="wm-body-wrap">${body}</div></body></html>`
  )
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
