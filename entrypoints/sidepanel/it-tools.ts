export type TextStats = {
  characters: number
  charactersNoSpaces: number
  words: number
  lines: number
}

export function textStats(text: string): TextStats {
  const trimmed = text.trim()
  return {
    characters: [...text].length,
    charactersNoSpaces: [...text.replace(/\s/g, '')].length,
    words: trimmed ? trimmed.split(/\s+/).length : 0,
    lines: text ? text.split(/\r\n|\r|\n/).length : 0,
  }
}

function parseJson(text: string): unknown {
  let value: unknown = JSON.parse(text)
  // Unwrap double-encoded payloads (e.g. a response body saved as a JSON string).
  while (typeof value === 'string') {
    let inner: unknown
    try {
      inner = JSON.parse(value)
    } catch {
      break
    }
    if (typeof inner !== 'object' || inner === null) break
    value = inner
  }
  return value
}

export function formatJson(text: string): string | null {
  try {
    return JSON.stringify(parseJson(text), null, 2)
  } catch {
    return null
  }
}

export function minifyJson(text: string): string | null {
  try {
    return JSON.stringify(parseJson(text))
  } catch {
    return null
  }
}

export type RandomStringOptions = {
  length: number
  lowercase: boolean
  uppercase: boolean
  numbers: boolean
  symbols: boolean
}

const POOLS = {
  lowercase: 'abcdefghijklmnopqrstuvwxyz',
  uppercase: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  numbers: '0123456789',
  symbols: '!@#$%^&*()-_=+[]{};:,.<>?',
} as const

export const RANDOM_STRING_MAX = 256

export function generateRandomString(options: RandomStringOptions): string {
  let pool = ''
  for (const key of ['lowercase', 'uppercase', 'numbers', 'symbols'] as const) {
    if (options[key]) pool += POOLS[key]
  }
  const length = Math.min(RANDOM_STRING_MAX, Math.max(0, Math.floor(options.length || 0)))
  if (!pool || !length) return ''
  const out: string[] = []
  const limit = Math.floor(0x100000000 / pool.length) * pool.length
  const buffer = new Uint32Array(1)
  while (out.length < length) {
    crypto.getRandomValues(buffer)
    const value = buffer[0]
    if (value === undefined || value >= limit) continue
    const char = pool[value % pool.length]
    if (char) out.push(char)
  }
  return out.join('')
}
