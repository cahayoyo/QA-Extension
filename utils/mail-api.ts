import type {
  DropMailSecret,
  MailBody,
  MailCreateRequest,
  MailCreateResponse,
  MailProviderId,
  MailSecret,
  MailSummary,
  MailTmSecret,
} from './types'
import {
  mailLocalPart,
  mailProvider,
  makeMailAccount,
  normalizeGenericEmail,
  normalizeMailAddress,
  validLocalPart,
} from './mail'
import {
  MAIL_HTML_LIMIT,
  extractMailImages,
  formatMailTimestamp,
  htmlToText,
  mailBodyText,
  mimeToText,
} from './mail-format'

const FETCH_TIMEOUT_MS = 20_000
const MAX_MAILS = 50
const MAX_BODY_CHARS = 20_000
const MAX_FIELD_CHARS = 300
const MAILTM_BASE = 'https://api.mail.tm'
const MAILTM_PAGE_SIZE = 30
const GUERRILLA_URL = 'https://api.guerrillamail.com/ajax.php'
const MAILDROP_URL = 'https://api.maildrop.cc/graphql'
const DROPMAIL_TOKEN_URL = 'https://dropmail.me/api/token/generate'
const DROPMAIL_GRAPHQL_URL = 'https://dropmail.me/api/graphql/-'
const DROPMAIL_SESSION_QUERY = `query($id: ID!) {
  session(id: $id) {
    id
    expiresAt
    addresses { address }
    mails { id fromAddr headerSubject receivedAt text html }
  }
}`
const DROPMAIL_SESSION_EXPIRED = 'DropMail session expired. Create a new mailbox to get a fresh address.'

export type MailSecretStore = {
  get(accountId: string): Promise<MailSecret | null>
  set(accountId: string, secret: MailSecret): Promise<void>
  remove(accountId: string): Promise<void>
}

export type MailReadResult =
  | { ok: true; mails: MailSummary[]; mail: MailBody | null }
  | {
      ok: false
      error: string
      reason?: 'captcha' | 'timeout' | 'cancelled' | 'unsupported' | 'busy'
    }

type ProviderFailure = { ok: false; error: string; reason?: 'cancelled' | 'timeout' }
type HttpOk = { ok: true; status: number; text: string; json: unknown }
type HttpFail = ProviderFailure
type HttpResult = HttpOk | HttpFail

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function asString(value: unknown): string {
  if (typeof value === 'string') return value
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return ''
}

function asTrimmed(value: unknown): string {
  return asString(value).trim()
}

function clip(value: string, max: number): string {
  return value.length > max ? value.slice(0, max) : value
}

function clampBody(value: string): string {
  return value.slice(0, MAX_BODY_CHARS)
}

function firstNonEmpty(values: string[]): string {
  for (const value of values) if (value.trim()) return value
  return ''
}

function htmlString(value: unknown): string {
  if (typeof value === 'string') return value
  if (Array.isArray(value)) {
    return value.filter((part): part is string => typeof part === 'string').join('\n')
  }
  return ''
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function cancelled(): HttpFail {
  return { ok: false, reason: 'cancelled', error: 'Fetch cancelled.' }
}

async function request(url: string, init: RequestInit, signal?: AbortSignal): Promise<HttpResult> {
  if (signal?.aborted) return cancelled()
  const timeout = AbortSignal.timeout(FETCH_TIMEOUT_MS)
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout
  try {
    const response = await fetch(url, { ...init, signal: combined })
    const text = await response.text()
    let json: unknown = null
    if (text) {
      try {
        json = JSON.parse(text)
      } catch {
        json = null
      }
    }
    return { ok: true, status: response.status, text, json }
  } catch (error) {
    if (signal?.aborted) return cancelled()
    if (timeout.aborted) {
      return {
        ok: false,
        reason: 'timeout',
        error: `The mail provider did not answer within ${FETCH_TIMEOUT_MS / 1000} seconds.`,
      }
    }
    return { ok: false, error: `Could not reach the mail provider: ${errorMessage(error)}` }
  }
}

function listedErrorMessage(value: unknown): string {
  if (!Array.isArray(value)) return ''
  for (const item of value) {
    const entry = asRecord(item)
    const message = entry ? asTrimmed(entry.message) : asTrimmed(item)
    if (message) return clip(message, MAX_FIELD_CHARS)
  }
  return ''
}

function errorDetail(json: unknown, text: string): string {
  const record = asRecord(json)
  if (record) {
    const fromErrors = listedErrorMessage(record.errors)
    if (fromErrors) return fromErrors
    for (const key of [
      'hydra:description',
      'detail',
      'description',
      'message',
      'error',
      'error_description',
    ]) {
      const value = asTrimmed(record[key])
      if (value && value.toLowerCase() !== 'an error occurred') return clip(value, MAX_FIELD_CHARS)
    }
    const fromViolations = listedErrorMessage(record.violations)
    if (fromViolations) return fromViolations
  }
  return clip(text.replace(/\s+/g, ' ').trim(), 200)
}

const MAILTM_ACCOUNT_EXISTS_RE = /already exists|already taken|already used|exists/i

export function mailTmAccountError(
  status: number,
  json: unknown,
  text: string,
  address: string,
): string {
  const detail = errorDetail(json, text)
  if (status === 409 || MAILTM_ACCOUNT_EXISTS_RE.test(detail)) {
    return `An account for ${address} already exists on mail.tm, and its password can't be recovered here. Create a new mailbox instead.`
  }
  return detail
    ? `mail.tm rejected ${address} (HTTP ${status}): ${detail}`
    : `mail.tm rejected ${address} (HTTP ${status}).`
}

function httpError(label: string, res: HttpOk): string {
  const detail = errorDetail(res.json, res.text)
  return detail ? `${label} returned HTTP ${res.status}: ${detail}` : `${label} returned HTTP ${res.status}.`
}

function createFail(failure: { error: string; reason?: 'cancelled' | 'timeout' }): MailCreateResponse {
  return failure.reason === 'cancelled'
    ? { ok: false, reason: 'cancelled', error: failure.error }
    : { ok: false, error: failure.error }
}

function parseMailSecret(value: unknown): MailSecret | null {
  const record = asRecord(value)
  if (!record) return null
  if (record.provider === 'mailtm') {
    const password = asString(record.password)
    if (!password.trim()) return null
    const secret: MailTmSecret = { provider: 'mailtm', password }
    const token = asTrimmed(record.token)
    if (token) {
      secret.token = token
      if (typeof record.tokenAt === 'number' && Number.isFinite(record.tokenAt)) {
        secret.tokenAt = record.tokenAt
      }
    }
    return secret
  }
  if (record.provider === 'dropmail') {
    const token = asTrimmed(record.token)
    const sessionId = asTrimmed(record.sessionId)
    const address = asTrimmed(record.address)
    if (!token || !sessionId || !address) return null
    const secret: DropMailSecret = { provider: 'dropmail', token, sessionId, address }
    if (typeof record.tokenAt === 'number' && Number.isFinite(record.tokenAt)) {
      secret.tokenAt = record.tokenAt
    }
    return secret
  }
  return null
}

// Untrusted storage payload: keep only well-formed secrets, dropping bad entries.
export function parseMailSecrets(raw: unknown): Record<string, MailSecret> {
  const out: Record<string, MailSecret> = {}
  const record = asRecord(raw)
  if (!record) return out
  for (const [accountId, value] of Object.entries(record)) {
    if (!accountId) continue
    const secret = parseMailSecret(value)
    if (!secret || !accountId.startsWith(`${secret.provider}:`)) continue
    out[accountId] = secret
  }
  return out
}

const LOCAL_CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789'
const PASSWORD_CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'

function randomChars(length: number, alphabet: string): string {
  const bytes = new Uint8Array(length)
  crypto.getRandomValues(bytes)
  let out = ''
  for (const byte of bytes) out += alphabet[byte % alphabet.length] ?? 'a'
  return out
}

function randomLocal(prefix: string, length: number): string {
  const local = `${prefix}${randomChars(length, LOCAL_CHARS)}`
  return validLocalPart(local) ? local : `meaqa${randomChars(10, LOCAL_CHARS)}`
}

export async function provisionMailbox(
  request: MailCreateRequest,
  secrets: MailSecretStore,
): Promise<MailCreateResponse> {
  try {
    return await provisionMailboxInner(request, secrets)
  } catch (error) {
    return { ok: false, error: `Could not create mailbox: ${errorMessage(error)}` }
  }
}

async function provisionMailboxInner(
  request: MailCreateRequest,
  secrets: MailSecretStore,
): Promise<MailCreateResponse> {
  const raw = request as { provider?: unknown; address?: unknown } | null | undefined
  const providerId = typeof raw?.provider === 'string' ? raw.provider : ''
  const provider = mailProvider(providerId)
  if (!provider) {
    return { ok: false, reason: 'unsupported', error: 'This provider is not supported yet.' }
  }
  const input = typeof raw?.address === 'string' ? clip(raw.address.trim(), 120) : ''

  switch (provider.id) {
    case 'yopmail': {
      const address = input
        ? normalizeMailAddress('yopmail', input)
        : `${randomLocal('meaqa', 10)}@yopmail.com`
      if (!address) {
        return { ok: false, error: 'Invalid Yopmail address. Use a login or login@yopmail.com.' }
      }
      return { ok: true, provider: 'yopmail', address }
    }
    case 'guerrilla': {
      const address = input
        ? normalizeMailAddress('guerrilla', input)
        : `${randomLocal('meaqa', 10)}@guerrillamailblock.com`
      if (!address) {
        return { ok: false, error: 'Invalid Guerrilla Mail address. Use a Guerrilla Mail domain.' }
      }
      return { ok: true, provider: 'guerrilla', address }
    }
    case 'maildrop': {
      const address = input
        ? normalizeMailAddress('maildrop', input)
        : `${randomLocal('meaqa', 14)}@maildrop.cc`
      if (!address) {
        return { ok: false, error: 'Invalid Maildrop address. Use you@maildrop.cc.' }
      }
      return { ok: true, provider: 'maildrop', address }
    }
    case 'mailtm':
      return await createMailTm(input, secrets)
    case 'dropmail':
      return await createDropMail(input, secrets)
    default:
      return { ok: false, reason: 'unsupported', error: 'This provider is not supported yet.' }
  }
}

// mail.tm answers a plain JSON array for Accept: application/json, and a
// hydra collection for its default negotiation; accept both shapes.
function mailTmItems(json: unknown): unknown[] | null {
  if (Array.isArray(json)) return json
  const members = asRecord(json)?.['hydra:member']
  return Array.isArray(members) ? members : null
}

function mailTmActiveDomains(json: unknown): string[] {
  const members = mailTmItems(json)
  if (!members) return []
  const domains: string[] = []
  for (const item of members) {
    const entry = asRecord(item)
    if (!entry) continue
    if (entry.isActive !== true || entry.isPrivate === true) continue
    const domain = asTrimmed(entry.domain).toLowerCase()
    if (domain && !domains.includes(domain)) domains.push(domain)
  }
  return domains
}

type MintResult = { ok: true; token: string } | ProviderFailure

async function mailTmMint(
  address: string,
  password: string,
  signal?: AbortSignal,
): Promise<MintResult> {
  const res = await request(
    `${MAILTM_BASE}/token`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ address, password }),
    },
    signal,
  )
  if (!res.ok) return res
  if (res.status === 401 || res.status === 403 || res.status === 422) {
    return {
      ok: false,
      error: `mail.tm rejected the saved login for ${address}. Create a new mailbox instead.`,
    }
  }
  if (res.status === 429) {
    return {
      ok: false,
      error: 'mail.tm rate limit reached (8 requests/sec per IP). Wait a moment, then try Fetch again.',
    }
  }
  if (res.status < 200 || res.status >= 300) return { ok: false, error: httpError('mail.tm', res) }
  const token = asTrimmed(asRecord(res.json)?.token)
  if (!token) return { ok: false, error: 'mail.tm did not return a login token.' }
  return { ok: true, token }
}

async function createMailTm(input: string, secrets: MailSecretStore): Promise<MailCreateResponse> {
  const domainsRes = await request(`${MAILTM_BASE}/domains`, {
    headers: { Accept: 'application/json' },
  })
  if (!domainsRes.ok) return createFail(domainsRes)
  if (domainsRes.status < 200 || domainsRes.status >= 300) {
    return { ok: false, error: httpError('mail.tm', domainsRes) }
  }
  const domains = mailTmActiveDomains(domainsRes.json)
  const firstDomain = domains[0]
  if (!firstDomain) return { ok: false, error: 'mail.tm has no active public domains right now.' }

  let address = ''
  const raw = input.toLowerCase()
  if (raw) {
    if (raw.includes('@')) {
      const normalized = normalizeGenericEmail(raw)
      if (!normalized) return { ok: false, error: 'Invalid mail.tm email address.' }
      const domain = normalized.slice(normalized.indexOf('@') + 1)
      if (!domains.includes(domain)) {
        return {
          ok: false,
          error: `Domain ${domain} is not active on mail.tm. Active: ${domains.join(', ')}.`,
        }
      }
      address = normalized
    } else {
      const normalized = normalizeGenericEmail(`${raw}@${firstDomain}`)
      if (!normalized) return { ok: false, error: 'Invalid mail.tm local part.' }
      address = normalized
    }
  } else {
    const normalized = normalizeGenericEmail(`${randomLocal('meaqa', 10)}@${firstDomain}`)
    if (!normalized) return { ok: false, error: 'Could not generate a mail.tm address.' }
    address = normalized
  }

  const accountId = makeMailAccount('mailtm', address).id
  const existing = await secrets.get(accountId)
  if (existing && existing.provider === 'mailtm' && existing.password) {
    return { ok: true, provider: 'mailtm', address }
  }

  const password = randomChars(32, PASSWORD_CHARS)
  const created = await request(`${MAILTM_BASE}/accounts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ address, password }),
  })
  if (!created.ok) return createFail(created)
  if (created.status === 422 || created.status === 409) {
    return {
      ok: false,
      error: mailTmAccountError(created.status, created.json, created.text, address),
    }
  }
  if (created.status !== 200 && created.status !== 201) {
    return { ok: false, error: httpError('mail.tm', created) }
  }

  // mail.tm canonicalizes the local part (e.g. strips dots), so the server's
  // returned address is the only mailbox the password/token will work for.
  const createdBody = asRecord(created.json)
  const returnedRaw = firstNonEmpty([
    asTrimmed(createdBody?.address),
    asTrimmed(asRecord(createdBody?.account)?.address),
  ])
  let actual = address
  if (returnedRaw) {
    const normalized = normalizeGenericEmail(returnedRaw)
    if (!normalized) {
      return { ok: false, error: `mail.tm returned an invalid account address for ${address}.` }
    }
    actual = normalized
  }

  const actualAccountId = makeMailAccount('mailtm', actual).id
  const secret: MailTmSecret = { provider: 'mailtm', password }
  await secrets.set(actualAccountId, secret)
  const minted = await mailTmMint(actual, password)
  if (!minted.ok) {
    await secrets.remove(actualAccountId).catch(() => undefined)
    if (actualAccountId !== accountId) await secrets.remove(accountId).catch(() => undefined)
    return {
      ok: false,
      error: `mail.tm created ${actual} but could not sign in: ${minted.error}`,
    }
  }
  await secrets.set(actualAccountId, { ...secret, token: minted.token, tokenAt: Date.now() })
  return { ok: true, provider: 'mailtm', address: actual }
}

async function createDropMail(input: string, secrets: MailSecretStore): Promise<MailCreateResponse> {
  if (input) {
    return {
      ok: false,
      error: 'DropMail assigns its own address. Leave the address empty to create a new mailbox.',
    }
  }
  const tokenRes = await request(DROPMAIL_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ type: 'af', lifetime: '1h' }),
  })
  if (!tokenRes.ok) return createFail(tokenRes)
  const tokenJson = asRecord(tokenRes.json)
  if (
    tokenRes.status === 402 ||
    asTrimmed(tokenJson?.error) === 'captcha_required' ||
    Boolean(tokenJson?.captcha)
  ) {
    return {
      ok: false,
      error:
        'DropMail requires a captcha before it will issue a free token. Open dropmail.me or try again later.',
    }
  }
  if (tokenRes.status !== 200) return { ok: false, error: httpError('DropMail', tokenRes) }
  const token = asTrimmed(tokenJson?.token)
  if (!token.startsWith('af_')) {
    return { ok: false, error: 'DropMail did not return a valid API token.' }
  }

  const sessionCall = await dropmailPost(
    token,
    {
      query: 'mutation { introduceSession { id expiresAt addresses { address } } }',
    },
    undefined,
    'DropMail',
  )
  if (!sessionCall.ok) return createFail(sessionCall)
  const sessionJson = asRecord(sessionCall.res.json)
  if (!sessionJson) return { ok: false, error: 'DropMail returned an unexpected response.' }
  const errors = sessionJson.errors
  if (Array.isArray(errors) && errors.length > 0) {
    const first = errors[0]
    const message = asRecord(first) ? asTrimmed(asRecord(first)?.message) : asTrimmed(first)
    const lower = message.toLowerCase()
    if (lower.includes('rate_limit') || lower.includes('rate limit')) {
      return { ok: false, error: 'DropMail rate limit reached. Wait a moment, then try again.' }
    }
    return { ok: false, error: `DropMail error: ${message || 'unknown error'}` }
  }
  const session = asRecord(asRecord(sessionJson.data)?.introduceSession)
  if (!session) return { ok: false, error: 'DropMail did not create a session.' }
  const sessionId = asTrimmed(session.id)
  if (!sessionId) return { ok: false, error: 'DropMail did not return a session id.' }
  const addresses = Array.isArray(session.addresses) ? session.addresses : []
  const address = normalizeGenericEmail(asTrimmed(asRecord(addresses[0])?.address))
  if (!address) return { ok: false, error: 'DropMail did not return a valid address.' }

  const secret: DropMailSecret = {
    provider: 'dropmail',
    token,
    tokenAt: Date.now(),
    sessionId,
    address,
  }
  await secrets.set(makeMailAccount('dropmail', address).id, secret)
  return { ok: true, provider: 'dropmail', address }
}

export async function readProviderMail(
  provider: MailProviderId,
  address: string,
  mailId: string | undefined,
  signal: AbortSignal,
  secrets: MailSecretStore,
): Promise<MailReadResult> {
  try {
    const target = typeof mailId === 'string' ? mailId.trim().slice(0, 120) : ''
    switch (provider) {
      case 'mailtm':
        return await readMailTm(address, target, signal, secrets)
      case 'guerrilla':
        return await readGuerrilla(address, target, signal)
      case 'maildrop':
        return await readMaildrop(address, target, signal)
      case 'dropmail':
        return await readDropMail(address, target, signal, secrets)
      default:
        return { ok: false, reason: 'unsupported', error: 'This provider is not supported yet.' }
    }
  } catch (error) {
    if (signal.aborted) return cancelled()
    return { ok: false, error: `Mail provider request failed: ${errorMessage(error)}` }
  }
}

function mailTmSummary(raw: unknown): MailSummary | null {
  const item = asRecord(raw)
  if (!item) return null
  const id = asTrimmed(item.id)
  if (!id) return null
  const fromRecord = asRecord(item.from)
  let from = ''
  if (fromRecord) {
    const name = asTrimmed(fromRecord.name)
    const addr = asTrimmed(fromRecord.address)
    from = name && addr && name !== addr ? `${name} <${addr}>` : name || addr
  } else {
    from = asTrimmed(item.from)
  }
  const subject = asTrimmed(item.subject)
  const ts = formatMailTimestamp(item.createdAt)
  return {
    id,
    from: clip(from, MAX_FIELD_CHARS),
    subject: clip(subject, MAX_FIELD_CHARS),
    time: ts.time,
    date: ts.date,
  }
}

async function readMailTm(
  address: string,
  mailId: string,
  signal: AbortSignal,
  secrets: MailSecretStore,
): Promise<MailReadResult> {
  const accountId = makeMailAccount('mailtm', address).id
  const stored = await secrets.get(accountId)
  if (!stored || stored.provider !== 'mailtm' || !stored.password) {
    return {
      ok: false,
      error: `No saved mail.tm login for ${address} in this browser. Create a new mailbox to get a fresh address.`,
    }
  }
  let secret: MailTmSecret = { ...stored }
  let token = secret.token ?? ''
  const headers = (value: string): Record<string, string> => ({
    Authorization: `Bearer ${value}`,
    Accept: 'application/json',
  })
  const refresh = async (): Promise<MintResult> => {
    const minted = await mailTmMint(address, secret.password, signal)
    if (!minted.ok) return minted
    token = minted.token
    secret = { ...secret, token, tokenAt: Date.now() }
    await secrets.set(accountId, secret)
    return minted
  }
  const getAuthed = async (path: string): Promise<{ ok: true; res: HttpOk } | ProviderFailure> => {
    let res = await request(`${MAILTM_BASE}${path}`, { headers: headers(token) }, signal)
    if (!res.ok) return res
    if (res.status === 401) {
      const refreshed = await refresh()
      if (!refreshed.ok) return refreshed
      res = await request(`${MAILTM_BASE}${path}`, { headers: headers(token) }, signal)
      if (!res.ok) return res
    }
    return { ok: true, res }
  }
  const responseError = (res: HttpOk, detail = false): ProviderFailure => {
    if (res.status === 401) {
      return {
        ok: false,
        error: `mail.tm rejected the saved login for ${address}. Create a new mailbox instead.`,
      }
    }
    if (res.status === 429) {
      return {
        ok: false,
        error:
          'mail.tm rate limit reached (8 requests/sec per IP). Wait a moment, then try Fetch again.',
      }
    }
    if (detail && res.status === 404) {
      return { ok: false, error: 'mail.tm could not find that message. It may have been deleted.' }
    }
    return { ok: false, error: httpError('mail.tm', res) }
  }

  if (!token) {
    const refreshed = await refresh()
    if (!refreshed.ok) return refreshed
    token = refreshed.token
  }

  const first = await getAuthed('/messages?page=1')
  if (!first.ok) return first
  if (first.res.status < 200 || first.res.status >= 300) return responseError(first.res)
  const firstItems = mailTmItems(first.res.json)
  if (!firstItems) return { ok: false, error: 'mail.tm returned an unexpected message list.' }

  const rawItems: unknown[] = [...firstItems]
  if (firstItems.length >= MAILTM_PAGE_SIZE) {
    const second = await getAuthed('/messages?page=2')
    if (!second.ok) return second
    if (second.res.status === 429 || second.res.status === 401) return responseError(second.res)
    if (second.res.status >= 200 && second.res.status < 300) {
      const secondItems = mailTmItems(second.res.json)
      if (secondItems) rawItems.push(...secondItems)
    }
  }

  const mails: MailSummary[] = []
  for (const raw of rawItems) {
    const summary = mailTmSummary(raw)
    if (summary) mails.push(summary)
    if (mails.length >= MAX_MAILS) break
  }

  const targetId = mailId || mails[0]?.id || ''
  if (!targetId) return { ok: true, mails, mail: null }
  const detail = await getAuthed(`/messages/${encodeURIComponent(targetId)}`)
  if (!detail.ok) return detail
  if (detail.res.status < 200 || detail.res.status >= 300) {
    return responseError(detail.res, true)
  }
  const record = asRecord(detail.res.json)
  if (!record) return { ok: false, error: 'mail.tm returned an unexpected message.' }
  const html = htmlString(record.html)
  const text = firstNonEmpty([
    asString(record.text),
    html ? htmlToText(html) : '',
    asString(record.intro),
  ])
  const images = html ? extractMailImages(html, 'https://mail.tm/') : []
  return {
    ok: true,
    mails,
    mail: {
      id: targetId,
      text: clampBody(text),
      ...(images.length ? { images } : {}),
      ...(html.trim() ? { html: html.slice(0, MAIL_HTML_LIMIT) } : {}),
    },
  }
}

function guerrillaUrl(params: Record<string, string>): string {
  return `${GUERRILLA_URL}?${new URLSearchParams(params).toString()}`
}

async function guerrillaGet(
  params: Record<string, string>,
  signal: AbortSignal,
): Promise<{ ok: true; res: HttpOk } | ProviderFailure> {
  const res = await request(guerrillaUrl(params), { headers: { Accept: 'application/json' } }, signal)
  if (!res.ok) return res
  return { ok: true, res }
}

function guerrillaError(res: HttpOk): ProviderFailure {
  if (res.status === 429) {
    return {
      ok: false,
      error: 'Guerrilla Mail rate limit reached. Wait a moment, then try Fetch again.',
    }
  }
  return { ok: false, error: httpError('Guerrilla Mail', res) }
}

function guerrillaApiError(record: Record<string, unknown> | null): ProviderFailure | null {
  const message = asTrimmed(record?.error)
  return message ? { ok: false, error: `Guerrilla Mail error: ${message}` } : null
}

function guerrillaSummary(item: Record<string, unknown>, id: string): MailSummary {
  const from = clip(asTrimmed(item.mail_from), MAX_FIELD_CHARS)
  const subject = clip(asTrimmed(item.mail_subject), MAX_FIELD_CHARS)
  let { time, date } = formatMailTimestamp(item.mail_timestamp)
  if (!time && !date) {
    const rawDate = asTrimmed(item.mail_date)
    const match = rawDate.match(/^(\d{1,2}):(\d{2})/)
    if (match) {
      time = `${(match[1] ?? '').padStart(2, '0')}:${match[2] ?? ''}`
      date = ''
    } else if (rawDate) {
      date = clip(rawDate, 80)
    }
  }
  return { id, from, subject, time, date }
}

async function readGuerrilla(
  address: string,
  mailId: string,
  signal: AbortSignal,
): Promise<MailReadResult> {
  const sessionCall = await guerrillaGet({ f: 'get_email_address', lang: 'en' }, signal)
  if (!sessionCall.ok) return sessionCall
  const sessionRes = sessionCall.res
  if (sessionRes.status < 200 || sessionRes.status >= 300) return guerrillaError(sessionRes)
  const session = asRecord(sessionRes.json)
  if (!session) return { ok: false, error: 'Guerrilla Mail returned an unexpected response.' }
  const sessionError = guerrillaApiError(session)
  if (sessionError) return sessionError
  let sid = asTrimmed(session.sid_token)
  if (!sid) return { ok: false, error: 'Guerrilla Mail did not start a session.' }
  const fallbackLocal = mailLocalPart(asTrimmed(session.email_addr))
  const local = mailLocalPart(address) || fallbackLocal
  if (!local || !validLocalPart(local)) {
    return { ok: false, error: 'Invalid Guerrilla Mail address.' }
  }

  const selectCall = await guerrillaGet(
    { f: 'set_email_user', email_user: local, lang: 'en', sid_token: sid },
    signal,
  )
  if (!selectCall.ok) return selectCall
  const selectRes = selectCall.res
  if (selectRes.status < 200 || selectRes.status >= 300) return guerrillaError(selectRes)
  const selected = asRecord(selectRes.json)
  const selectError = guerrillaApiError(selected)
  if (selectError) return selectError
  const selectedSid = asTrimmed(selected?.sid_token)
  if (selectedSid) sid = selectedSid

  const listCall = await guerrillaGet(
    { f: 'check_email', seq: '0', lang: 'en', sid_token: sid },
    signal,
  )
  if (!listCall.ok) return listCall
  const listRes = listCall.res
  if (listRes.status < 200 || listRes.status >= 300) return guerrillaError(listRes)
  const listJson = asRecord(listRes.json)
  const listError = guerrillaApiError(listJson)
  if (listError) return listError
  if (!listJson || !Array.isArray(listJson.list)) {
    return { ok: false, error: 'Guerrilla Mail returned an unexpected inbox.' }
  }

  const entries: { summary: MailSummary; body: string }[] = []
  for (const raw of listJson.list.slice(0, MAX_MAILS)) {
    const item = asRecord(raw)
    if (!item) continue
    const id = asTrimmed(item.mail_id)
    if (!id) continue
    entries.push({ summary: guerrillaSummary(item, id), body: asString(item.mail_body) })
  }
  const mails = entries.map((entry) => entry.summary)
  const targetId = mailId || mails[0]?.id || ''
  if (!targetId) return { ok: true, mails, mail: null }

  const listed = entries.find((entry) => entry.summary.id === targetId)
  let rawBody = listed?.body ?? ''
  if (!rawBody.trim()) {
    const fetchCall = await guerrillaGet(
      { f: 'fetch_email', email_id: targetId, sid_token: sid },
      signal,
    )
    if (!fetchCall.ok) return fetchCall
    const fetchRes = fetchCall.res
    if (fetchRes.status < 200 || fetchRes.status >= 300) return guerrillaError(fetchRes)
    const fetched = asRecord(fetchRes.json)
    if (!fetched) return { ok: false, error: 'Guerrilla Mail returned an unexpected message.' }
    const fetchError = guerrillaApiError(fetched)
    if (fetchError) return fetchError
    rawBody = asString(fetched.mail_body)
    if (!rawBody.trim()) return { ok: false, error: 'Guerrilla Mail returned an empty message.' }
  }
  const images = extractMailImages(rawBody)
  const looksHtml = /<\s*[a-z][^>]*>/i.test(rawBody)
  return {
    ok: true,
    mails,
    mail: {
      id: targetId,
      text: clampBody(mailBodyText(rawBody)),
      ...(images.length ? { images } : {}),
      ...(looksHtml ? { html: rawBody.slice(0, MAIL_HTML_LIMIT) } : {}),
    },
  }
}

async function maildropRequest(
  query: string,
  variables: Record<string, string>,
  signal: AbortSignal,
): Promise<{ ok: true; data: Record<string, unknown> } | ProviderFailure> {
  const res = await request(
    MAILDROP_URL,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query, variables }),
    },
    signal,
  )
  if (!res.ok) return res
  if (res.status === 429) {
    return { ok: false, error: 'Maildrop rate limit reached. Wait a moment, then try Fetch again.' }
  }
  if (res.status < 200 || res.status >= 300) {
    return { ok: false, error: httpError('Maildrop', res) }
  }
  const record = asRecord(res.json)
  if (!record) return { ok: false, error: 'Maildrop returned an unexpected response.' }
  const errors = record.errors
  if (Array.isArray(errors) && errors.length > 0) {
    const first = errors[0]
    const message = asRecord(first) ? asTrimmed(asRecord(first)?.message) : asTrimmed(first)
    return { ok: false, error: `Maildrop error: ${message || 'unknown error'}` }
  }
  const data = asRecord(record.data)
  if (!data) return { ok: false, error: 'Maildrop returned no data.' }
  return { ok: true, data }
}

function combineFrom(header: string, envelope: string): string {
  const h = header.trim()
  const e = envelope.trim()
  if (!h) return e
  if (!e) return h
  if (h.includes('@')) return h
  const email = e.match(/<([^<>@\s]+@[^<>\s]+)>/)?.[1] ?? (e.includes('@') && !/\s/.test(e) ? e : '')
  return email ? `${h} <${email}>` : h
}

function maildropSummary(item: Record<string, unknown>, id: string): MailSummary {
  const from = clip(combineFrom(asTrimmed(item.headerfrom), asTrimmed(item.mailfrom)), MAX_FIELD_CHARS)
  const subject = clip(asTrimmed(item.subject), MAX_FIELD_CHARS)
  const rawDate = asTrimmed(item.date)
  const ts = formatMailTimestamp(rawDate)
  if (!ts.time && !ts.date && rawDate) {
    return { id, from, subject, time: '', date: clip(rawDate, 80) }
  }
  return { id, from, subject, time: ts.time, date: ts.date }
}

async function readMaildrop(
  address: string,
  mailId: string,
  signal: AbortSignal,
): Promise<MailReadResult> {
  const local = mailLocalPart(address)
  if (!local || !validLocalPart(local)) {
    return { ok: false, error: 'Invalid Maildrop address.' }
  }
  const inboxRes = await maildropRequest(
    'query($mailbox: String!){ inbox(mailbox: $mailbox){ id headerfrom mailfrom subject date } }',
    { mailbox: local },
    signal,
  )
  if (!inboxRes.ok) return inboxRes
  const inboxRaw = inboxRes.data.inbox
  if (inboxRaw != null && !Array.isArray(inboxRaw)) {
    return { ok: false, error: 'Maildrop returned an unexpected inbox.' }
  }
  const mails: MailSummary[] = []
  if (Array.isArray(inboxRaw)) {
    for (const raw of inboxRaw.slice(0, MAX_MAILS)) {
      const item = asRecord(raw)
      if (!item) continue
      const id = asTrimmed(item.id)
      if (!id) continue
      mails.push(maildropSummary(item, id))
    }
  }
  const targetId = mailId || mails[0]?.id || ''
  if (!targetId) return { ok: true, mails, mail: null }

  const msgRes = await maildropRequest(
    'query($mailbox: String!, $id: String!){ message(mailbox: $mailbox, id: $id){ id headerfrom subject date data html } }',
    { mailbox: local, id: targetId },
    signal,
  )
  if (!msgRes.ok) return msgRes
  const message = asRecord(msgRes.data.message)
  if (!message) {
    return { ok: false, error: 'Maildrop could not find that message. It may have been deleted.' }
  }
  const data = asString(message.data)
  const html = htmlString(message.html)
  let text = data.trim() ? mimeToText(data) : ''
  if (!text.trim() && html.trim()) text = htmlToText(html)
  let images = html.trim() ? extractMailImages(html) : []
  if (!images.length && /<\s*img\b/i.test(data)) images = extractMailImages(data)
  return {
    ok: true,
    mails,
    mail: {
      id: targetId,
      text: clampBody(text),
      ...(images.length ? { images } : {}),
      ...(html.trim() ? { html: html.slice(0, MAIL_HTML_LIMIT) } : {}),
    },
  }
}

async function dropmailPost(
  token: string,
  payload: { query: string; variables?: Record<string, unknown> },
  signal: AbortSignal | undefined,
  label: string,
): Promise<{ ok: true; res: HttpOk } | ProviderFailure> {
  const res = await request(
    DROPMAIL_GRAPHQL_URL,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    },
    signal,
  )
  if (!res.ok) return res
  if (res.status === 401 || res.status === 403) {
    return {
      ok: false,
      error: 'DropMail token expired or invalid. Create a new mailbox to get a fresh address.',
    }
  }
  if (res.status === 429) {
    return { ok: false, error: 'DropMail rate limit reached. Wait a moment, then try Fetch again.' }
  }
  if (res.status < 200 || res.status >= 300) {
    return { ok: false, error: httpError(label, res) }
  }
  return { ok: true, res }
}

function dropmailGraphqlFailure(message: string): ProviderFailure {
  const lower = message.toLowerCase()
  if (lower.includes('rate_limit') || lower.includes('rate limit')) {
    return { ok: false, error: 'DropMail rate limit reached. Wait a moment, then try Fetch again.' }
  }
  if (
    lower.includes('session') ||
    lower.includes('expired') ||
    lower.includes('not_found') ||
    lower.includes('not found') ||
    lower.includes('unauthorized') ||
    lower.includes('token')
  ) {
    return { ok: false, error: DROPMAIL_SESSION_EXPIRED }
  }
  return { ok: false, error: `DropMail error: ${message || 'unknown error'}` }
}

function dropmailSummary(item: Record<string, unknown>, id: string): MailSummary {
  let from = ''
  const rawFrom = item.fromAddr
  if (typeof rawFrom === 'string') {
    from = rawFrom.trim()
  } else {
    const fromRecord = asRecord(rawFrom)
    if (fromRecord) {
      const name = asTrimmed(fromRecord.name)
      const addr = asTrimmed(fromRecord.address)
      from = name && addr && name !== addr ? `${name} <${addr}>` : name || addr
    }
  }
  const subject = asTrimmed(item.headerSubject)
  const ts = formatMailTimestamp(item.receivedAt)
  return {
    id,
    from: clip(from, MAX_FIELD_CHARS),
    subject: clip(subject, MAX_FIELD_CHARS),
    time: ts.time,
    date: ts.date,
  }
}

async function readDropMail(
  address: string,
  mailId: string,
  signal: AbortSignal,
  secrets: MailSecretStore,
): Promise<MailReadResult> {
  const missing = `No saved DropMail session for ${address} in this browser. Sessions expire after about 10 minutes idle; use New mailbox to get a fresh address.`
  const accountId = makeMailAccount('dropmail', address).id
  const stored = await secrets.get(accountId)
  if (!stored || stored.provider !== 'dropmail' || !stored.token || !stored.sessionId) {
    return { ok: false, error: missing }
  }
  if (stored.address && stored.address !== address) return { ok: false, error: missing }

  const call = await dropmailPost(
    stored.token,
    { query: DROPMAIL_SESSION_QUERY, variables: { id: stored.sessionId } },
    signal,
    'DropMail',
  )
  if (!call.ok) return call
  const record = asRecord(call.res.json)
  if (!record) return { ok: false, error: 'DropMail returned an unexpected response.' }
  const errors = record.errors
  if (Array.isArray(errors) && errors.length > 0) {
    const first = errors[0]
    const message = asRecord(first) ? asTrimmed(asRecord(first)?.message) : asTrimmed(first)
    return dropmailGraphqlFailure(message)
  }
  const data = asRecord(record.data)
  if (!data) return { ok: false, error: 'DropMail returned no data.' }
  const session = asRecord(data.session)
  if (!session) return { ok: false, error: DROPMAIL_SESSION_EXPIRED }

  const entries: { summary: MailSummary; text: string; html: string }[] = []
  if (Array.isArray(session.mails)) {
    for (const raw of session.mails.slice(0, MAX_MAILS)) {
      const item = asRecord(raw)
      if (!item) continue
      const id = asTrimmed(item.id)
      if (!id) continue
      entries.push({
        summary: dropmailSummary(item, id),
        text: asString(item.text),
        html: htmlString(item.html),
      })
    }
  }
  const mails = entries.map((entry) => entry.summary)
  const targetId = mailId || mails[0]?.id || ''
  if (!targetId) return { ok: true, mails, mail: null }
  const target = entries.find((entry) => entry.summary.id === targetId)
  if (!target) return { ok: false, error: 'DropMail could not find that message. Refresh the inbox.' }
  let text = target.text
  if (!text.trim() && target.html.trim()) text = htmlToText(target.html)
  const images = extractMailImages(target.html)
  return {
    ok: true,
    mails,
    mail: {
      id: targetId,
      text: clampBody(text),
      ...(images.length ? { images } : {}),
      ...(target.html.trim() ? { html: target.html.slice(0, MAIL_HTML_LIMIT) } : {}),
    },
  }
}
