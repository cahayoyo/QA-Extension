import { AI_MAX_ATTACHMENTS, AI_MAX_ATTACHMENT_BYTES, type AiAttachment } from './ai-chat.ts'
import { envLabel } from './env.ts'
import type { ConsoleEntry, NetworkEntry, PageInfo, StepEvent } from './types'

export const BUG_CONTEXT_MAX_STEPS = 10
export const BUG_CONTEXT_MAX_ERRORS = 10
export const BUG_CONTEXT_MAX_REQUESTS = 10
export const BUG_CONTEXT_MAX_MESSAGE = 400
export const BUG_CONTEXT_MAX_BODY = 600

export type BugContextShot = {
  filename: string
  dataUrl: string
}

export type BugContextInput = {
  page: PageInfo | null
  steps: StepEvent[]
  console: ConsoleEntry[]
  network: NetworkEntry[]
  shots: BugContextShot[]
}

export type BugContext = {
  text: string
  attachments: AiAttachment[]
}

const SECRET_HEADER =
  /^(\s*(?:authorization|proxy-authorization|cookie|set-cookie|x-api-key|x-auth-token|api-key|token)\s*[:=]\s*).+$/gim
const SECRET_JSON =
  /("(?:authorization|cookie|token|access_token|refresh_token|id_token|api_key|apikey|password|passwd|secret|session|session_id)"\s*:\s*)"(?:[^"\\]|\\.)*"/gi
const SECRET_QUERY =
  /([?&](?:token|access_token|refresh_token|id_token|api_key|apikey|key|secret|password|signature|sig|auth|authorization)=)[^&\s"'`<>]+/gi

export function redactSecrets(value: string): string {
  return value
    .replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi, '$1 [REDACTED]')
    .replace(SECRET_HEADER, '$1[REDACTED]')
    .replace(SECRET_JSON, '$1"[REDACTED]"')
    .replace(SECRET_QUERY, '$1[REDACTED]')
}

function oneLine(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

function clip(value: string, limit: number): string {
  const text = value.replace(/\r\n?/g, '\n').trim()
  return text.length > limit ? `${text.slice(0, limit)}… (+${text.length - limit} chars)` : text
}

function headersText(headers?: [string, string][]): string {
  if (!headers?.length) return ''
  // Keep one header per line so the line-based redactor masks Cookie values whole.
  return headers.map(([name, value]) => `${name}: ${value}`).join('\n')
}

function networkLines(entry: NetworkEntry): string[] {
  const status = entry.status > 0 ? String(entry.status) : 'network error'
  const lines = [
    `- ${entry.method} ${clip(oneLine(redactSecrets(entry.url)), 300)} -> ${status} (${entry.durationMs}ms)`,
  ]
  if (entry.error) lines.push(`  - Error: ${clip(oneLine(redactSecrets(entry.error)), 200)}`)
  if (entry.requestHeaders?.length) {
    lines.push(
      `  - Request headers: ${clip(oneLine(redactSecrets(headersText(entry.requestHeaders))), 400)}`,
    )
  }
  if (entry.requestBody) {
    lines.push(
      `  - Request body: ${clip(oneLine(redactSecrets(entry.requestBody)), BUG_CONTEXT_MAX_BODY)}`,
    )
  }
  if (entry.responseBody) {
    lines.push(
      `  - Response body: ${clip(oneLine(redactSecrets(entry.responseBody)), BUG_CONTEXT_MAX_BODY)}`,
    )
  }
  return lines
}

function shotBytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(',')
  if (!/^data:image\//i.test(dataUrl) || comma < 0) return Infinity
  return Math.floor(((dataUrl.length - comma - 1) * 3) / 4)
}

function pickShotAttachments(shots: BugContextShot[]): {
  attachments: AiAttachment[]
  skipped: string[]
} {
  const attachments: AiAttachment[] = []
  const skipped: string[] = []
  for (let index = shots.length - 1; index >= 0; index--) {
    const shot = shots[index]!
    const bytes = shotBytes(shot.dataUrl)
    if (!Number.isFinite(bytes)) {
      skipped.push(`${shot.filename} (invalid image)`)
      continue
    }
    if (bytes > AI_MAX_ATTACHMENT_BYTES) {
      skipped.push(`${shot.filename} (>1 MB)`)
      continue
    }
    if (attachments.length >= AI_MAX_ATTACHMENTS) {
      skipped.push(shot.filename)
      continue
    }
    attachments.push({ name: shot.filename, image: true, data: shot.dataUrl })
  }
  attachments.reverse()
  skipped.reverse()
  return { attachments, skipped }
}

export function buildBugContext(input: BugContextInput): BugContext {
  const { page, steps, console: consoleEntries, network, shots } = input
  const user = page?.user ?? null
  const lines: string[] = []

  lines.push(
    'Tolong bantu investigasi bug berikut berdasarkan konteks QA ini (nilai sensitif sudah disensor):',
  )
  lines.push('')
  lines.push('**Halaman & Environment**')
  lines.push(`- URL: ${page?.url ? clip(redactSecrets(page.url), 300) : '-'}`)
  lines.push(`- Environment: ${page ? envLabel(page.env) : '-'}`)
  lines.push(`- Viewport: ${page ? `${page.viewport.width} × ${page.viewport.height}` : '-'}`)
  lines.push(
    `- Browser: ${clip(oneLine(redactSecrets(page?.browserVersion || page?.userAgent || '-')), 200)}`,
  )
  if (user) {
    lines.push(`- User ID: ${user.id || '-'}`)
    lines.push(`- User: ${user.name || '-'} (${user.email || '-'})`)
    lines.push(`- Package: ${user.package || '-'} · KYC: ${user.kyc || '-'}`)
  } else {
    lines.push('- User: -')
  }

  lines.push('')
  const recentSteps = steps.slice(-BUG_CONTEXT_MAX_STEPS)
  lines.push(`**Langkah Terakhir (${recentSteps.length}/${steps.length})**`)
  if (recentSteps.length) {
    recentSteps.forEach((step, index) => {
      lines.push(`${index + 1}. [${step.kind}] ${clip(oneLine(redactSecrets(step.label)), 200)}`)
    })
  } else {
    lines.push('- (tidak ada langkah terekam)')
  }

  lines.push('')
  const allErrors = consoleEntries.filter((entry) => entry.level === 'error')
  const errors = allErrors.slice(-BUG_CONTEXT_MAX_ERRORS)
  lines.push(`**Console Error Terbaru (${errors.length}/${allErrors.length})**`)
  if (errors.length) {
    for (const entry of errors) {
      lines.push(`- ${clip(oneLine(redactSecrets(entry.message)), BUG_CONTEXT_MAX_MESSAGE)}`)
    }
  } else {
    lines.push('- (tidak ada console error)')
  }

  lines.push('')
  const failed = network.filter(
    (entry) => entry.status >= 400 || entry.status === 0 || Boolean(entry.error),
  )
  const recentFailed = failed.slice(-BUG_CONTEXT_MAX_REQUESTS)
  lines.push(`**Request Gagal / 4xx-5xx Terbaru (${recentFailed.length}/${failed.length})**`)
  if (recentFailed.length) {
    for (const entry of recentFailed) lines.push(...networkLines(entry))
  } else {
    lines.push('- (tidak ada request gagal)')
  }

  lines.push('')
  const { attachments, skipped } = pickShotAttachments(shots)
  const attachedNames = new Set(attachments.map((item) => item.name))
  lines.push(`**Screenshot Evidence (${shots.length})**`)
  if (shots.length) {
    for (const shot of shots) {
      lines.push(`- ${shot.filename}${attachedNames.has(shot.filename) ? ' (terlampir)' : ''}`)
    }
    if (skipped.length) {
      lines.push(
        `Catatan: ${attachments.length} screenshot dilampirkan (maks ${AI_MAX_ATTACHMENTS} file, ${Math.round(AI_MAX_ATTACHMENT_BYTES / 1000)} KB per file). Tidak dilampirkan: ${skipped.join(', ')}`,
      )
    }
  } else {
    lines.push('- (tidak ada screenshot)')
  }

  return { text: lines.join('\n'), attachments }
}
