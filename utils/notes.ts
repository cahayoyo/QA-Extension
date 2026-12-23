export const NOTES_STORAGE_KEY = 'qa:notes'
export const NOTE_TITLE_MAX = 120
export const NOTES_EXPORT_APP = 'mea-toolkit-notes'
export const NOTES_EXPORT_VERSION = 1
export const NOTES_IMPORT_MAX_BYTES = 64 * 1024 * 1024
export const NOTES_IMPORT_MAX_MB = Math.round(NOTES_IMPORT_MAX_BYTES / 1024 / 1024)
export const NOTES_IMPORT_MAX_NOTES = 1000
export const NOTES_IMPORT_MAX_IMAGES = 500
export const NOTE_IMAGE_MAX_BYTES = 10 * 1024 * 1024
const MAX_DATE_MS = 8_640_000_000_000_000

export type Note = {
  id: string
  title: string
  html: string
  createdAt: number
  updatedAt: number
}

export type NotesStore = {
  version: 1
  activeId: string | null
  notes: Note[]
}

const ALLOWED_TAGS = new Set([
  'b',
  'strong',
  'i',
  'em',
  'u',
  's',
  'code',
  'br',
  'p',
  'div',
  'h2',
  'h3',
  'ul',
  'ol',
  'li',
  'hr',
  'blockquote',
])

const VOID_TAGS = new Set(['br', 'hr'])

// These raw-text/embedded elements carry content that must never survive as text either.
const DROP_CONTENT_TAGS = new Set(['script', 'style', 'iframe', 'object'])

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  mdash: '—',
  ndash: '–',
  hellip: '…',
  copy: '©',
  reg: '®',
  bull: '•',
  middot: '·',
  laquo: '«',
  raquo: '»',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  aacute: 'á',
  agrave: 'à',
  acirc: 'â',
  auml: 'ä',
  atilde: 'ã',
  aring: 'å',
  aelig: 'æ',
  ccedil: 'ç',
  eacute: 'é',
  egrave: 'è',
  ecirc: 'ê',
  euml: 'ë',
  iacute: 'í',
  igrave: 'ì',
  icirc: 'î',
  iuml: 'ï',
  ntilde: 'ñ',
  oacute: 'ó',
  ograve: 'ò',
  ocirc: 'ô',
  otilde: 'õ',
  ouml: 'ö',
  oslash: 'ø',
  uacute: 'ú',
  ugrave: 'ù',
  ucirc: 'û',
  uuml: 'ü',
  yacute: 'ý',
  szlig: 'ß',
  deg: '°',
  plusmn: '±',
  times: '×',
  divide: '÷',
  euro: '€',
  pound: '£',
  cent: '¢',
  sect: '§',
  para: '¶',
  micro: 'µ',
}

type ParsedTag = {
  name: string
  closing: boolean
  selfClosing: boolean
  end: number
}

const NOTE_IMAGE_ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/
const NOTE_IMAGE_DATA_URL_RE = /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/

export type NoteImageType = 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif'

export type NoteExportImage = {
  id: string
  type: NoteImageType
  data: string
}

export type NoteImageInput = {
  type: string
  data: string
}

export type NoteImageSource = Map<string, NoteImageInput> | Record<string, NoteImageInput>

const NOTE_IMAGE_TYPES: Record<string, NoteImageType> = {
  'image/png': 'image/png',
  'image/jpeg': 'image/jpeg',
  'image/jpg': 'image/jpeg',
  'image/webp': 'image/webp',
  'image/gif': 'image/gif',
}

export function normalizeNoteImageType(value: unknown): NoteImageType | null {
  if (typeof value !== 'string') return null
  return NOTE_IMAGE_TYPES[value.trim().toLowerCase()] ?? null
}

export function isValidNoteImageBase64(data: unknown): data is string {
  if (typeof data !== 'string' || data.length === 0 || data.length % 4 !== 0) return false
  const padding = data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0
  const end = data.length - padding
  if (end < 2) return false
  for (let i = 0; i < end; i++) {
    const code = data.charCodeAt(i)
    const valid =
      (code >= 65 && code <= 90) ||
      (code >= 97 && code <= 122) ||
      (code >= 48 && code <= 57) ||
      code === 43 ||
      code === 47
    if (!valid) return false
  }
  return true
}

function base64DecodedBytes(data: string): number {
  const padding = data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0
  return (data.length / 4) * 3 - padding
}

export function noteImageBase64Bytes(data: string): number {
  return isValidNoteImageBase64(data) ? base64DecodedBytes(data) : 0
}

// Validates one export/import image entry. Data is base64 without a data: prefix.
export function makeNoteExportImage(
  id: string,
  type: unknown,
  data: unknown,
): NoteExportImage | null {
  if (typeof id !== 'string' || !NOTE_IMAGE_ID_RE.test(id)) return null
  const cleanType = normalizeNoteImageType(type)
  if (!cleanType || !isValidNoteImageBase64(data)) return null
  const bytes = base64DecodedBytes(data)
  if (bytes <= 0 || bytes > NOTE_IMAGE_MAX_BYTES) return null
  return { id, type: cleanType, data }
}

export type NoteImageBytes = {
  type: string
  bytes: Uint8Array
}

export type NoteImageImportPlan = {
  id: string
  write: boolean
  remapFrom: string | null
}

function sameNoteImage(existing: NoteImageBytes, incoming: NoteImageBytes): boolean {
  const existingType = normalizeNoteImageType(existing.type)
  if (!existingType || existingType !== normalizeNoteImageType(incoming.type)) return false
  if (existing.bytes.length !== incoming.bytes.length) return false
  for (let i = 0; i < existing.bytes.length; i++) {
    if (existing.bytes[i] !== incoming.bytes[i]) return false
  }
  return true
}

// Existing images are never overwritten: identical content reuses the id, a content
// collision gets a fresh id and the caller remaps imported note references.
export function planNoteImageImport(
  incoming: NoteImageBytes & { id: string },
  existing: NoteImageBytes | null,
  freshId: () => string,
): NoteImageImportPlan {
  if (!existing) return { id: incoming.id, write: true, remapFrom: null }
  if (sameNoteImage(existing, incoming)) return { id: incoming.id, write: false, remapFrom: null }
  return { id: freshId(), write: true, remapFrom: incoming.id }
}

function isAsciiLetter(code: number): boolean {
  return (code >= 65 && code <= 90) || (code >= 97 && code <= 122)
}

function isTagNameChar(code: number): boolean {
  return (
    isAsciiLetter(code) ||
    (code >= 48 && code <= 57) ||
    code === 45 || // -
    code === 58 || // :
    code === 95 // _
  )
}

function isWhitespace(char: string): boolean {
  return char === ' ' || char === '\t' || char === '\n' || char === '\r' || char === '\f'
}

// Reads one tag without ever trusting quotes beyond finding the closing '>'.
// Returns null for malformed markup so the caller can escape the '<' as text.
function parseTag(html: string, start: number): ParsedTag | null {
  let i = start + 1
  let closing = false
  if (html[i] === '/') {
    closing = true
    i++
  }

  const nameStart = i
  if (!isAsciiLetter(html.charCodeAt(i))) return null
  i++
  while (i < html.length && isTagNameChar(html.charCodeAt(i))) i++
  const rawName = html.slice(nameStart, i)

  const boundary = html[i]
  if (boundary === undefined) return null
  if (boundary !== '>' && boundary !== '/' && !isWhitespace(boundary)) return null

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
      while (j > start && isWhitespace(html[j] ?? '')) j--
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

// Returns the first data-note-image value only when it is a safe id.
// All other attributes (src, alt, handlers, styles) are ignored.
function readNoteImageId(tagText: string): string | null {
  let i = 1
  while (i < tagText.length && isTagNameChar(tagText.charCodeAt(i))) i++
  let seen = false
  let value = ''
  while (i < tagText.length) {
    while (i < tagText.length) {
      const char = tagText[i]
      if (char !== undefined && (isWhitespace(char) || char === '/')) i++
      else break
    }
    if (i >= tagText.length || tagText[i] === '>') break
    const nameStart = i
    while (i < tagText.length) {
      const char = tagText[i]
      if (
        char === undefined ||
        isWhitespace(char) ||
        char === '=' ||
        char === '>' ||
        char === '/'
      ) {
        break
      }
      i++
    }
    const attrName = tagText.slice(nameStart, i).toLowerCase()
    while (i < tagText.length) {
      const char = tagText[i]
      if (char !== undefined && isWhitespace(char)) i++
      else break
    }
    let hasValue = false
    let attrValue = ''
    if (tagText[i] === '=') {
      hasValue = true
      i++
      while (i < tagText.length) {
        const char = tagText[i]
        if (char !== undefined && isWhitespace(char)) i++
        else break
      }
      const quote = tagText[i]
      if (quote === '"' || quote === "'") {
        i++
        const valueStart = i
        while (i < tagText.length && tagText[i] !== quote) i++
        attrValue = tagText.slice(valueStart, i)
        if (tagText[i] === quote) i++
      } else {
        const valueStart = i
        while (i < tagText.length) {
          const char = tagText[i]
          if (char === undefined || isWhitespace(char) || char === '>') break
          i++
        }
        attrValue = tagText.slice(valueStart, i)
      }
    }
    if (attrName === 'data-note-image' && !seen) {
      seen = true
      value = hasValue ? attrValue : ''
    }
    if (i <= nameStart) i = nameStart + 1
  }
  return seen && NOTE_IMAGE_ID_RE.test(value) ? value : null
}

// Strict allow-list sanitizer: only formatting tags, no attributes, no comments,
// and dangerous element contents removed. Valid note image refs survive as a
// canonical tag with data-note-image only. Works without a DOM.
export function sanitizeNoteHtml(html: string): string {
  if (typeof html !== 'string' || !html) return ''

  let out = ''
  let i = 0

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

    const tag = parseTag(html, lt)
    if (!tag) {
      out += '&lt;'
      i = lt + 1
      continue
    }

    if (!tag.closing && DROP_CONTENT_TAGS.has(tag.name)) {
      const closeRe = new RegExp(`</${tag.name}\\b[^>]*>`, 'ig')
      closeRe.lastIndex = tag.end
      const close = closeRe.exec(html)
      i = close ? close.index + close[0].length : html.length
      continue
    }

    if (tag.closing) {
      if (ALLOWED_TAGS.has(tag.name) && !VOID_TAGS.has(tag.name)) out += `</${tag.name}>`
    } else if (tag.name === 'img') {
      const id = readNoteImageId(html.slice(lt, tag.end))
      if (id) out += `<img data-note-image="${id}">`
    } else if (ALLOWED_TAGS.has(tag.name)) {
      out += `<${tag.name}>`
    }

    i = tag.end
  }

  return out
}

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]+);/gi, (match, body: string) => {
    if (body.startsWith('#')) {
      const hex = body[1] === 'x' || body[1] === 'X'
      const code = Number.parseInt(body.slice(hex ? 2 : 1), hex ? 16 : 10)
      if (
        !Number.isFinite(code) ||
        code <= 0 ||
        code > 0x10ffff ||
        (code >= 0xd800 && code <= 0xdfff)
      ) {
        return '\uFFFD'
      }
      try {
        return String.fromCodePoint(code)
      } catch {
        return '\uFFFD'
      }
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? match
  })
}

export function noteHtmlToText(html: string): string {
  const safe = sanitizeNoteHtml(html)
  if (!safe) return ''

  let text = safe
    .replace(/<img data-note-image="[a-z0-9][a-z0-9-]{0,63}">/g, '\n[Image]\n')
    .replace(/<br>/gi, '\n')
    .replace(/<hr>/gi, '\n')
    .replace(/<\/(?:p|div|h2|h3|li|blockquote|ul|ol)>/gi, '\n')
    .replace(/<[^>]*>/g, '')

  text = decodeEntities(text)
  text = text.replace(/\r\n?/g, '\n')
  text = text.replace(/[^\S\n]+/g, ' ')
  text = text
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
  text = text.replace(/\n{2,}/g, '\n').trim()
  return text
}

export function noteImageIds(html: string): string[] {
  const safe = sanitizeNoteHtml(html)
  if (!safe) return []
  const ids: string[] = []
  const seen = new Set<string>()
  const re = /<img data-note-image="([a-z0-9][a-z0-9-]{0,63})">/g
  let match: RegExpExecArray | null = re.exec(safe)
  while (match) {
    const id = match[1]
    if (id && !seen.has(id)) {
      seen.add(id)
      ids.push(id)
    }
    match = re.exec(safe)
  }
  return ids
}

function lookupMapping(
  mapping: Map<string, string> | Record<string, string>,
  id: string,
): string | undefined {
  if (mapping instanceof Map) return mapping.get(id)
  if (!Object.prototype.hasOwnProperty.call(mapping, id)) return undefined
  const value = mapping[id]
  return typeof value === 'string' ? value : undefined
}

// Remaps valid data-note-image ids on canonical image tags; invalid targets are left alone.
export function remapNoteImageIds(
  html: string,
  mapping: Map<string, string> | Record<string, string>,
): string {
  const safe = sanitizeNoteHtml(html)
  if (!safe || !mapping) return safe
  return safe.replace(
    /<img data-note-image="([a-z0-9][a-z0-9-]{0,63})">/g,
    (tag, id: string) => {
      const next = lookupMapping(mapping, id)
      return typeof next === 'string' && NOTE_IMAGE_ID_RE.test(next)
        ? `<img data-note-image="${next}">`
        : tag
    },
  )
}

function lookupDataUrl(
  dataUrls: Map<string, string> | Record<string, string>,
  id: string,
): string | undefined {
  if (dataUrls instanceof Map) return dataUrls.get(id)
  if (!Object.prototype.hasOwnProperty.call(dataUrls, id)) return undefined
  const value = dataUrls[id]
  return typeof value === 'string' ? value : undefined
}

export function exportNoteHtml(
  html: string,
  dataUrls: Map<string, string> | Record<string, string>,
): string {
  const safe = sanitizeNoteHtml(html)
  if (!safe) return ''
  return safe.replace(
    /<img data-note-image="([a-z0-9][a-z0-9-]{0,63})">/g,
    (_tag, id: string) => {
      const url = lookupDataUrl(dataUrls, id)
      if (typeof url !== 'string' || !NOTE_IMAGE_DATA_URL_RE.test(url)) return ''
      return `<img src="${url}" alt="Image">`
    },
  )
}

type GraphemeSegmenter = {
  segment(input: string): Iterable<{ segment: string }>
}

const SegmenterCtor = (
  Intl as unknown as {
    Segmenter?: new (
      locale: string | undefined,
      options: { granularity: 'grapheme' },
    ) => GraphemeSegmenter
  }
).Segmenter

const graphemeSegmenter = SegmenterCtor
  ? new SegmenterCtor(undefined, { granularity: 'grapheme' })
  : null

// Truncates by UTF-16 length (matching maxlength) without splitting code points or graphemes.
export function truncateText(text: string, max: number): string {
  if (typeof text !== 'string' || !text) return ''
  const safe = text.replace(
    /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g,
    '\uFFFD',
  )
  const limit = Math.floor(max)
  if (!Number.isFinite(limit) || limit <= 0) return ''
  if (safe.length <= limit) return safe
  let out = ''
  let units = 0
  if (graphemeSegmenter) {
    for (const { segment } of graphemeSegmenter.segment(safe)) {
      if (units + segment.length > limit) break
      out += segment
      units += segment.length
    }
    return out
  }
  for (const char of safe) {
    if (units + char.length > limit) break
    out += char
    units += char.length
  }
  return out
}

export function notePreview(html: string, max = 120): string {
  const text = noteHtmlToText(html).replace(/\s+/g, ' ').trim()
  const limit = Math.floor(max)
  if (!Number.isFinite(limit) || limit <= 0) return ''
  if (text.length <= limit) return text
  return `${truncateText(text, limit).trimEnd()}…`
}

export function wordCount(html: string): number {
  const text = noteHtmlToText(html)
  if (!text) return 0
  return text.split(/\s+/).filter(Boolean).length
}

export function filterNotes(notes: Note[], query: string): Note[] {
  const terms = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
  if (terms.length === 0) return notes.slice()

  return notes.filter((note) => {
    const haystack = `${note.title}\n${noteHtmlToText(note.html)}`.toLowerCase()
    return terms.every((term) => haystack.includes(term))
  })
}

function normalizeStamp(value: unknown, fallback: number): number {
  return typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= MAX_DATE_MS
    ? Math.trunc(value)
    : fallback
}

function normalizeId(value: unknown): string {
  if (typeof value !== 'string') return ''
  return truncateText(value.replace(/[\u0000-\u001f\u007f]/g, '').trim(), 120)
}

function normalizeTitle(value: unknown): string {
  if (typeof value !== 'string') return ''
  return truncateText(
    value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim(),
    NOTE_TITLE_MAX,
  ).trimEnd()
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function freshGeneratedId(now: number, sequence: number, taken: Set<string>): string {
  const base = `note-${now.toString(36)}-${sequence}`
  let id = base
  let suffix = 1
  while (taken.has(id)) {
    suffix++
    id = `${base}-${suffix}`
  }
  return id
}

export function createNote(now: number = Date.now(), id?: string): Note {
  const stamp = normalizeStamp(now, Date.now())
  const cleanId = normalizeId(id)
  return {
    id: cleanId || `note-${stamp.toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    title: '',
    html: '',
    createdAt: stamp,
    updatedAt: stamp,
  }
}

// Accepts current store objects, legacy arrays/single note objects, and garbage.
// Always returns a valid store with at least one note and a valid activeId.
export function normalizeNotesStore(raw: unknown, now: number = Date.now()): NotesStore {
  const stamp = normalizeStamp(now, Date.now())
  let candidates: unknown[] = []
  let rawActiveId: unknown = null

  if (Array.isArray(raw)) {
    candidates = raw
  } else if (isRecord(raw)) {
    if (Array.isArray(raw.notes)) {
      candidates = raw.notes
    } else if (
      typeof raw.html === 'string' ||
      typeof raw.body === 'string' ||
      typeof raw.title === 'string'
    ) {
      candidates = [raw]
    }
    rawActiveId = raw.activeId
  }

  const reserved = new Set<string>()
  for (const item of candidates) {
    if (!isRecord(item)) continue
    const id = normalizeId(item.id)
    if (id) reserved.add(id)
  }

  const used = new Set<string>()
  const notes: Note[] = []
  let sequence = 0

  for (const item of candidates) {
    if (!isRecord(item)) continue
    let id = normalizeId(item.id)
    if (!id || used.has(id)) {
      sequence++
      id = freshGeneratedId(stamp, sequence, new Set([...reserved, ...used]))
    }
    used.add(id)
    reserved.add(id)

    const createdAt = normalizeStamp(item.createdAt, stamp)
    const updatedAt = Math.max(createdAt, normalizeStamp(item.updatedAt, createdAt))
    const htmlSource =
      typeof item.html === 'string' ? item.html : typeof item.body === 'string' ? item.body : ''

    notes.push({
      id,
      title: normalizeTitle(item.title),
      html: sanitizeNoteHtml(htmlSource),
      createdAt,
      updatedAt,
    })
  }

  if (notes.length === 0) {
    sequence++
    const id = freshGeneratedId(stamp, sequence, new Set([...reserved, ...used]))
    notes.push(createNote(stamp, id))
  }

  const activeCandidate = normalizeId(rawActiveId)
  const activeId =
    activeCandidate && notes.some((note) => note.id === activeCandidate)
      ? activeCandidate
      : (notes[0]?.id ?? null)

  return {
    version: 1,
    activeId,
    notes,
  }
}

export type NotesImportResult =
  | {
      ok: true
      notes: Note[]
      imported: number
      skipped: number
      images: NoteExportImage[]
    }
  | { ok: false; error: string }

// Image ids are storage locators: the same note can carry a remapped id after an
// import collision, so dedupe keys normalize valid image tags while keeping tag
// positions/counts. Distinct text/title/timestamps still keep notes apart.
function dedupeHtml(html: string): string {
  return html.replace(/<img data-note-image="[a-z0-9][a-z0-9-]{0,63}">/g, '<img data-note-image="*">')
}

function noteContentKey(note: Pick<Note, 'title' | 'html' | 'createdAt' | 'updatedAt'>): string {
  return JSON.stringify([note.title, dedupeHtml(note.html), note.createdAt, note.updatedAt])
}

function noteIdContentKey(note: Pick<Note, 'id' | 'title' | 'html'>): string {
  return JSON.stringify([note.id, note.title, dedupeHtml(note.html)])
}

function lookupImageInput(source: NoteImageSource, id: string): unknown {
  if (source instanceof Map) return source.get(id)
  if (!Object.prototype.hasOwnProperty.call(source, id)) return undefined
  return source[id]
}

// Compact versioned snapshot of note fields plus referenced image data when supplied.
export function exportNotesJson(
  notes: Note[],
  now: number = Date.now(),
  images?: NoteImageSource,
): string {
  const stamp = normalizeStamp(now, Date.now())
  const used = new Set<string>()
  const exported: Note[] = []
  let sequence = 0

  for (const item of Array.isArray(notes) ? notes : []) {
    if (!isRecord(item)) continue
    if (typeof item.title !== 'string' || typeof item.html !== 'string') continue
    let id = normalizeId(item.id)
    if (!id || used.has(id)) {
      do {
        sequence++
        id = freshGeneratedId(stamp, sequence, used)
      } while (used.has(id))
    }
    used.add(id)
    const createdAt = normalizeStamp(item.createdAt, stamp)
    exported.push({
      id,
      title: normalizeTitle(item.title),
      html: sanitizeNoteHtml(item.html),
      createdAt,
      updatedAt: Math.max(createdAt, normalizeStamp(item.updatedAt, createdAt)),
    })
  }

  const exportedImages: NoteExportImage[] = []
  if (images) {
    const seenImageIds = new Set<string>()
    for (const note of exported) {
      for (const imageId of noteImageIds(note.html)) {
        if (seenImageIds.has(imageId)) continue
        seenImageIds.add(imageId)
        const raw = lookupImageInput(images, imageId)
        if (!isRecord(raw)) continue
        const image = makeNoteExportImage(imageId, raw.type, raw.data)
        if (image) exportedImages.push(image)
      }
    }
  }

  const payload: Record<string, unknown> = {
    app: NOTES_EXPORT_APP,
    version: NOTES_EXPORT_VERSION,
    exportedAt: new Date(stamp).toISOString(),
    notes: exported,
  }
  if (exportedImages.length > 0) payload.images = exportedImages
  return JSON.stringify(payload)
}

// Additive merge: existing notes are kept, imported notes append, id collisions get
// fresh ids, and exact duplicates (id+content or content+timestamps) are skipped.
export function parseNotesImport(
  raw: string,
  existingNotes: Note[] = [],
  now: number = Date.now(),
): NotesImportResult {
  if (typeof raw !== 'string') return { ok: false, error: 'Choose a notes export file.' }
  const text = raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw
  if (!text.trim()) return { ok: false, error: 'The file is empty.' }
  if (raw.length > NOTES_IMPORT_MAX_BYTES) {
    return { ok: false, error: `The file is too large (max ${NOTES_IMPORT_MAX_MB} MB).` }
  }
  try {
    if (new TextEncoder().encode(raw).length > NOTES_IMPORT_MAX_BYTES) {
      return { ok: false, error: `The file is too large (max ${NOTES_IMPORT_MAX_MB} MB).` }
    }
  } catch {
    return { ok: false, error: 'Could not read the file.' }
  }

  let payload: unknown
  try {
    payload = JSON.parse(text)
  } catch {
    return { ok: false, error: 'The file is not valid JSON.' }
  }
  if (!isRecord(payload) || payload.app !== NOTES_EXPORT_APP) {
    return { ok: false, error: 'This is not a MEA Toolkit notes export.' }
  }
  if (payload.version !== NOTES_EXPORT_VERSION) {
    return { ok: false, error: 'Unsupported notes export version.' }
  }
  if (!Array.isArray(payload.notes)) {
    return { ok: false, error: 'The notes export is missing its notes list.' }
  }
  if (payload.notes.length > NOTES_IMPORT_MAX_NOTES) {
    return { ok: false, error: `Too many notes (max ${NOTES_IMPORT_MAX_NOTES}).` }
  }
  if (Array.isArray(payload.images) && payload.images.length > NOTES_IMPORT_MAX_IMAGES) {
    return { ok: false, error: `Too many images (max ${NOTES_IMPORT_MAX_IMAGES}).` }
  }

  const stamp = normalizeStamp(now, Date.now())
  const notes: Note[] = []
  const usedIds = new Set<string>()
  const seenKeys = new Set<string>()

  for (const item of Array.isArray(existingNotes) ? existingNotes : []) {
    if (!isRecord(item)) continue
    if (
      typeof item.id !== 'string' ||
      typeof item.title !== 'string' ||
      typeof item.html !== 'string' ||
      typeof item.createdAt !== 'number' ||
      typeof item.updatedAt !== 'number'
    ) {
      continue
    }
    const copy = cloneNote(item)
    notes.push(copy)
    usedIds.add(copy.id)
    seenKeys.add(noteContentKey(copy))
    if (copy.id) seenKeys.add(noteIdContentKey(copy))
  }

  let imported = 0
  let skipped = 0
  let sequence = 0
  const importedImageIds: string[] = []
  const importedImageIdSet = new Set<string>()

  for (const item of payload.notes) {
    if (!isRecord(item) || typeof item.title !== 'string' || typeof item.html !== 'string') {
      skipped++
      continue
    }
    const originalId = normalizeId(item.id)
    const createdAt = normalizeStamp(item.createdAt, stamp)
    const candidate: Note = {
      id: originalId,
      title: normalizeTitle(item.title),
      html: sanitizeNoteHtml(item.html),
      createdAt,
      updatedAt: Math.max(createdAt, normalizeStamp(item.updatedAt, createdAt)),
    }
    const idKey = originalId ? noteIdContentKey(candidate) : ''
    const contentKey = noteContentKey(candidate)
    if (seenKeys.has(contentKey) || (idKey && seenKeys.has(idKey))) {
      skipped++
      continue
    }

    let id = originalId
    if (!id || usedIds.has(id)) {
      do {
        sequence++
        id = freshGeneratedId(stamp, sequence, usedIds)
      } while (usedIds.has(id))
    }
    usedIds.add(id)
    const note: Note = { ...candidate, id }
    notes.push(note)
    if (originalId) seenKeys.add(noteIdContentKey(candidate))
    seenKeys.add(noteIdContentKey(note))
    seenKeys.add(contentKey)
    imported++
    for (const imageId of noteImageIds(note.html)) {
      if (importedImageIdSet.has(imageId)) continue
      importedImageIdSet.add(imageId)
      importedImageIds.push(imageId)
    }
  }

  const images: NoteExportImage[] = []
  if (Array.isArray(payload.images) && importedImageIds.length > 0) {
    const byId = new Map<string, NoteExportImage>()
    for (const entry of payload.images) {
      if (!isRecord(entry)) continue
      if (typeof entry.id !== 'string') continue
      if (!importedImageIdSet.has(entry.id) || byId.has(entry.id)) continue
      const image = makeNoteExportImage(entry.id, entry.type, entry.data)
      if (image) byId.set(image.id, image)
    }
    for (const imageId of importedImageIds) {
      const image = byId.get(imageId)
      if (image) images.push(image)
    }
  }

  return { ok: true, notes, imported, skipped, images }
}

export type MergeNotesOptions = {
  // Unsaved local active note. Its content always wins over the remote copy.
  protectedNote?: Note | null
}

function isPristineNote(note: Note | undefined): boolean {
  if (!note || typeof note.id !== 'string') return false
  return (
    note.title.trim() === '' &&
    noteHtmlToText(note.html) === '' &&
    !/<hr>/i.test(note.html) &&
    note.updatedAt <= note.createdAt
  )
}

function cloneNote(note: Note): Note {
  return {
    id: note.id,
    title: note.title,
    html: note.html,
    createdAt: note.createdAt,
    updatedAt: note.updatedAt,
  }
}

function pickNewerNote(a: Note, b: Note): Note {
  if (a.updatedAt !== b.updatedAt) return a.updatedAt > b.updatedAt ? a : b
  if (a.createdAt !== b.createdAt) return a.createdAt > b.createdAt ? a : b
  if (a.title !== b.title) return a.title > b.title ? a : b
  if (a.html !== b.html) return a.html > b.html ? a : b
  return a
}

// Merges two store snapshots by note id. Deterministic: conflicts go to the newer
// updatedAt (then createdAt, title, html), unique notes survive, and output order is
// stable (createdAt desc, id asc).
export function mergeNotesStores(
  local: NotesStore,
  remote: NotesStore,
  options: MergeNotesOptions = {},
): NotesStore {
  const protectedNote = options.protectedNote ?? null
  const localNotes = Array.isArray(local.notes) ? local.notes : []
  const remoteNotes = Array.isArray(remote.notes) ? remote.notes : []
  const byId = new Map<string, Note>()

  // A fresh tab's only note is an empty Untitled placeholder; do not turn it into
  // a phantom note when another tab already has real notes.
  const dropSolePristineLocal =
    localNotes.length === 1 &&
    remoteNotes.length > 0 &&
    isPristineNote(localNotes[0]) &&
    (!protectedNote || protectedNote.id !== localNotes[0]?.id)

  if (!dropSolePristineLocal) {
    for (const note of localNotes) {
      if (!note || typeof note.id !== 'string') continue
      const candidate =
        protectedNote && note.id === protectedNote.id ? protectedNote : note
      const existing = byId.get(candidate.id)
      byId.set(
        candidate.id,
        existing
          ? pickNewerNote(existing, cloneNote(candidate))
          : cloneNote(candidate),
      )
    }
  }

  if (protectedNote && typeof protectedNote.id === 'string' && !byId.has(protectedNote.id)) {
    byId.set(protectedNote.id, cloneNote(protectedNote))
  }

  for (const note of remoteNotes) {
    if (!note || typeof note.id !== 'string') continue
    if (protectedNote && note.id === protectedNote.id) continue
    const existing = byId.get(note.id)
    byId.set(note.id, existing ? pickNewerNote(existing, cloneNote(note)) : cloneNote(note))
  }

  const notes = [...byId.values()].sort((a, b) => {
    if (a.createdAt !== b.createdAt) return b.createdAt - a.createdAt
    if (a.id < b.id) return -1
    if (a.id > b.id) return 1
    return 0
  })

  const hasNote = (id: unknown): id is string =>
    typeof id === 'string' && byId.has(id)

  let activeId: string | null = null
  if (hasNote(local.activeId)) activeId = local.activeId
  else if (hasNote(remote.activeId)) activeId = remote.activeId
  else activeId = notes[0]?.id ?? null

  return {
    version: 1,
    activeId,
    notes,
  }
}
