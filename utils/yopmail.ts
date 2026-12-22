export const YOPMAIL_BASE = 'https://yopmail.com'

const LOGIN_RE = /^[a-z0-9][a-z0-9._+-]{0,93}$/

// Yopmail logs in with the local part only; the domain is always yopmail.com.
export function cleanLogin(input: string): string {
  const trimmed = input.trim().toLowerCase()
  const at = trimmed.indexOf('@')
  return at > 0 ? trimmed.slice(0, at) : trimmed
}

export function loginValid(login: string): boolean {
  return LOGIN_RE.test(login)
}

// Turn a display name into a Yopmail-safe local part: strip accents, lowercase,
// and collapse everything outside the allowed set to a single dot. Names with no
// Latin letters or digits produce '' so the panel can ask for a usable one.
export function loginFromName(input: string): string {
  const slug = input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9._+-]+/g, '.')
    .replace(/^[._+-]+|[._+-]+$/g, '')
    .replace(/\.{2,}/g, '.')
    .slice(0, 94)
    .replace(/[._+-]+$/, '')
  return loginValid(slug) ? slug : ''
}

const ADDRESS_RE = /^([a-z0-9][a-z0-9._+-]{0,93})@yopmail\.com$/i

// The inbox header shows the active address in .bname; the alias next to it
// must not be mistaken for the account being read.
export function addressLogin(value: string): string {
  const match = value.trim().match(ADDRESS_RE)
  return match?.[1]?.toLowerCase() ?? ''
}

const CAPTCHA_RE = /confirm you.{0,3}re human|complete the captcha|verify you are human/i

// Yopmail added a Turnstile dialog that says "Complete the CAPTCHA to
// continue." next to Cloudflare's older "Confirm you're human" wording.
export function captchaShown(text: string): boolean {
  return CAPTCHA_RE.test(text)
}

export function inboxUrl(login: string): string {
  return `${YOPMAIL_BASE}/en/?login=${encodeURIComponent(login)}`
}

export type WmResponse = { kind: string; encodedId?: string }

const WM_KIND_PRIORITY: Record<string, number> = {
  'version-mismatch': 3,
  captcha: 2,
  mail: 1,
}

// webmail.js embeds its JSON response in a script tag whose attribute order
// varies. A response can carry more than one packet, so prefer the decisive
// ones and otherwise keep the last.
export function parseWmResponse(html: string): WmResponse | null {
  const source = String(html ?? '')
  if (!source) return null
  let best: WmResponse | null = null
  let bestPriority = -1
  const scriptRe = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi
  for (const match of source.matchAll(scriptRe)) {
    const attrs = match[1] ?? ''
    if (!/(?:^|\s)data-wm-response(?:\s|=|\/|$)/i.test(attrs)) continue
    if (
      !/(?:^|\s)type\s*=\s*(?:"application\/json"|'application\/json'|application\/json(?:\s|\/|$))/i.test(
        attrs,
      )
    ) {
      continue
    }
    let parsed: unknown
    try {
      parsed = JSON.parse((match[2] ?? '').trim())
    } catch {
      continue
    }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) continue
    const record = parsed as Record<string, unknown>
    if (typeof record.kind !== 'string') continue
    const priority = WM_KIND_PRIORITY[record.kind] ?? 0
    if (priority < bestPriority) continue
    const encodedId = typeof record.encodedId === 'string' ? record.encodedId : undefined
    bestPriority = priority
    best = encodedId !== undefined ? { kind: record.kind, encodedId } : { kind: record.kind }
  }
  return best
}

// Yopmail replaced "This inbox is empty" with a marketing page ("The message
// you're waiting for may still be on its way.") and dropped the "mail" suffix
// from the counter, which is now just "0". An empty counter means the frame is
// still loading, not an empty inbox.
export function inboxEmpty(noInboxText: string, counterText: string): boolean {
  if (/this inbox is empty|may still be on its way/i.test(noInboxText)) return true
  return /^\s*0(\s+mails?)?\s*$/i.test(counterText)
}

// Senders often hide a snowflake-style tracking id (timestamp + random) at the
// bottom of the HTML; innerText still sees it, so drop that trailing line.
export function cleanBody(text: string): string {
  return text.replace(/\n\s*\d{15,}\s*$/, '').trim()
}

const WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
]

function longDate(date: Date): string {
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

// Yopmail labels a group of mails with "Today", "Yesterday", a weekday, or a
// date. Groups run newest first, so each label resolves to a day before the
// previous one, which keeps repeated weekdays (8 day retention) unambiguous.
export function dayDates(labels: string[], now = new Date()): string[] {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  let cursor = today
  return labels.map((label) => {
    const text = label.trim()
    if (!text) return ''
    let date: Date | null = null
    const weekday = WEEKDAYS.findIndex(
      (day) => text.length >= 3 && day.toLowerCase().startsWith(text.toLowerCase()),
    )
    if (weekday >= 0) {
      date = new Date(cursor)
      while (date.getDay() !== weekday) date.setDate(date.getDate() - 1)
    } else if (/^today$/i.test(text)) {
      date = today
    } else if (/^yesterday$/i.test(text)) {
      date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1)
    } else {
      const parsed = new Date(text)
      if (Number.isNaN(parsed.getTime())) return text
      date = parsed
    }
    cursor = new Date(date.getFullYear(), date.getMonth(), date.getDate() - 1)
    return longDate(date)
  })
}

const CODE_RE = /\b\d{4,8}\b/g
const MONEY_RE = /(rp|idr|usd|sgd|myr|\$)\s*$/i
const HINT_RE = /(otp|kode|code|verif|pin|token|sandi|password)/i

// Ranks code-like numbers by nearby OTP wording. Years and money are dropped.
export function findCodes(text: string): string[] {
  const found: { code: string; score: number }[] = []
  const seen = new Set<string>()
  for (const match of text.matchAll(CODE_RE)) {
    const code = match[0]
    if (seen.has(code)) continue
    if (/^(19|20)\d{2}$/.test(code)) continue
    const index = match.index ?? 0
    if (MONEY_RE.test(text.slice(Math.max(0, index - 14), index))) continue
    if (/^[.,]\d/.test(text.slice(index + code.length, index + code.length + 3))) continue
    seen.add(code)
    const around = text.slice(Math.max(0, index - 60), index + code.length + 60)
    found.push({ code, score: HINT_RE.test(around) ? 2 : 0 })
  }
  return found
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .map((hit) => hit.code)
}
