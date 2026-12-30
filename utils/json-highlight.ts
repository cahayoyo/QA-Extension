export type JsonToken = { text: string; cls: '' | 'k' | 's' | 'n' }

const TOKEN = /("(?:\\.|[^"\\])*")(\s*:)?|(\btrue\b|\bfalse\b|\bnull\b)|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g

export function prettyJson(text: string): string | null {
  try {
    return JSON.stringify(JSON.parse(text), null, 2)
  } catch {
    return null
  }
}

// Tokenize JSON text that is already formatted (or minified) as-is.
export function tokenizeJson(body: string): JsonToken[] {
  const tokens: JsonToken[] = []
  let last = 0
  for (const match of body.matchAll(TOKEN)) {
    const index = match.index ?? 0
    if (index > last) tokens.push({ text: body.slice(last, index), cls: '' })
    const [raw, key, colon, word, number] = match
    if (key) {
      tokens.push({ text: key, cls: colon ? 'k' : 's' })
      if (colon) tokens.push({ text: colon, cls: '' })
    } else {
      tokens.push({ text: word ?? number ?? raw, cls: 'n' })
    }
    last = index + raw.length
  }
  if (last < body.length) tokens.push({ text: body.slice(last), cls: '' })
  return tokens
}

// Pretty-print and color JSON like the browser's own network panel: keys red,
// strings green, numbers and booleans blue. Non-JSON stays one plain token.
export function jsonTokens(text: string): JsonToken[] {
  const body = prettyJson(text)
  if (body === null) return [{ text, cls: '' }]
  return tokenizeJson(body)
}
