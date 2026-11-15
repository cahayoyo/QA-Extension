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

export function inboxUrl(login: string): string {
  return `${YOPMAIL_BASE}/en/?login=${encodeURIComponent(login)}`
}

// Senders often hide a snowflake-style tracking id (timestamp + random) at the
// bottom of the HTML; innerText still sees it, so drop that trailing line.
export function cleanBody(text: string): string {
  return text.replace(/\n\s*\d{15,}\s*$/, '').trim()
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
