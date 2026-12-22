import { YOPMAIL_BASE, cleanLogin, inboxUrl, loginValid } from './yopmail'
import type { MailAccount, MailProviderId } from './types'

export const MAIL_ACCOUNTS_KEY = 'qa:mail-accounts'
export const MAIL_ACTIVE_KEY = 'qa:mail-active'
// Shared with the side panel so both surfaces open the same last address.
export const MAIL_LEGACY_LOGIN_KEY = 'qa:mail-login'
export const MAIL_SECRETS_KEY = 'qa:mail-secrets'
export const MAIL_ACCOUNT_LIMIT = 20

export type MailAttribution = {
  label: string
  url: string
}

export type MailProvider = {
  id: MailProviderId
  label: string
  badge: string
  // Domains used to recognise an address when no provider hint is given.
  // Rotating provider domains can be passed explicitly to accountFromAddress.
  domains: readonly string[]
  placeholder: string
  note: string
  // False when the provider assigns the address itself (DropMail).
  supportsCustomAddress: boolean
  // True when Connect must provision the address through qa:mail-create.
  provisionOnAdd: boolean
  attribution?: MailAttribution
  normalizeAddress(raw: string): string
  webmailUrl(address: string): string
}

const GENERIC_LOCAL_RE = /^[a-z0-9][a-z0-9._+-]{0,63}$/
const GENERIC_EMAIL_RE =
  /^([a-z0-9][a-z0-9._+-]{0,63})@([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+)$/

export function mailLocalPart(address: string): string {
  const trimmed = address.trim().toLowerCase()
  const at = trimmed.indexOf('@')
  return at > 0 ? trimmed.slice(0, at) : trimmed
}

export function validLocalPart(local: string): boolean {
  return GENERIC_LOCAL_RE.test(local) && !local.includes('..') && !/[._+-]$/.test(local)
}

export function normalizeGenericEmail(raw: string): string {
  const trimmed = raw.trim().toLowerCase()
  const match = trimmed.match(GENERIC_EMAIL_RE)
  if (!match) return ''
  const local = match[1] ?? ''
  const domain = match[2] ?? ''
  if (!validLocalPart(local)) return ''
  return `${local}@${domain}`
}

function normalizeKnownDomain(raw: string, domains: readonly string[]): string {
  const trimmed = raw.trim().toLowerCase()
  const at = trimmed.indexOf('@')
  if (at < 0) {
    return validLocalPart(trimmed) && domains[0] ? `${trimmed}@${domains[0]}` : ''
  }
  const local = trimmed.slice(0, at)
  const domain = trimmed.slice(at + 1)
  if (!domains.includes(domain) || !validLocalPart(local)) return ''
  return `${local}@${domain}`
}

// Unlike cleanLogin, the Mail Client rejects a different domain instead of
// silently turning it into a Yopmail address.
function normalizeYopmail(raw: string): string {
  const trimmed = raw.trim().toLowerCase()
  const at = trimmed.indexOf('@')
  if (at >= 0) {
    if (trimmed.slice(at + 1) !== 'yopmail.com') return ''
    const login = trimmed.slice(0, at)
    return loginValid(login) ? `${login}@yopmail.com` : ''
  }
  const login = cleanLogin(trimmed)
  return loginValid(login) ? `${login}@yopmail.com` : ''
}

const YOPMAIL: MailProvider = {
  id: 'yopmail',
  label: 'Yopmail',
  badge: 'Y',
  domains: ['yopmail.com'],
  placeholder: 'testing@yopmail.com',
  note: 'Reads through a real Yopmail tab; complete verification there if Cloudflare asks.',
  supportsCustomAddress: true,
  provisionOnAdd: false,
  normalizeAddress: normalizeYopmail,
  webmailUrl(address) {
    const login = cleanLogin(address)
    return loginValid(login) ? inboxUrl(login) : `${YOPMAIL_BASE}/en/`
  },
}

const GUERRILLA_DOMAINS = [
  'guerrillamailblock.com',
  'sharklasers.com',
  'guerrillamail.info',
  'grr.la',
  'guerrillamail.biz',
  'guerrillamail.com',
  'guerrillamail.de',
  'guerrillamail.net',
  'guerrillamail.org',
  'pokemail.net',
  'spam4.me',
] as const

const GUERRILLA: MailProvider = {
  id: 'guerrilla',
  label: 'Guerrilla Mail',
  badge: 'G',
  domains: GUERRILLA_DOMAINS,
  placeholder: 'you@guerrillamailblock.com',
  note: 'No signup or password. Mail expires after about 1 hour; custom local parts work on Guerrilla domains.',
  supportsCustomAddress: true,
  provisionOnAdd: false,
  normalizeAddress: (raw) => normalizeKnownDomain(raw, GUERRILLA_DOMAINS),
  webmailUrl: () => 'https://www.guerrillamail.com/',
}

const MAILTM_DOMAINS = ['euploading.com', 'mail.tm'] as const

const MAILTM: MailProvider = {
  id: 'mailtm',
  label: 'mail.tm',
  badge: 'T',
  domains: MAILTM_DOMAINS,
  placeholder: 'you@euploading.com',
  note: 'Creates an account with a generated password saved in this browser. Mail is kept 7 days; active domains can rotate.',
  supportsCustomAddress: true,
  provisionOnAdd: true,
  attribution: { label: 'Powered by mail.tm', url: 'https://mail.tm/' },
  // The live domain comes from /domains; stored addresses stay valid while rotating.
  normalizeAddress: normalizeGenericEmail,
  webmailUrl: () => 'https://mail.tm/',
}

const MAILDROP_DOMAINS = ['maildrop.cc'] as const

const MAILDROP: MailProvider = {
  id: 'maildrop',
  label: 'Maildrop',
  badge: 'M',
  domains: MAILDROP_DOMAINS,
  placeholder: 'you@maildrop.cc',
  note: 'No signup. Inboxes are public and hold up to 10 mails for 24 hours, so use an unguessable local part.',
  supportsCustomAddress: true,
  provisionOnAdd: false,
  normalizeAddress: (raw) => normalizeKnownDomain(raw, MAILDROP_DOMAINS),
  webmailUrl: () => 'https://maildrop.cc/',
}

// shortcut: DropMail rotates domains, so newly seen domains must be added to this static hint list (explicit provider/account still works).
const DROPMAIL_DOMAINS = [
  'dropmail.me',
  'mimimail.me',
  '10mail.org',
  '10mail.info',
  '10mail.com',
  'yomail.info',
  'emlhub.com',
  'emlpro.com',
  'emltmp.com',
  'freeml.net',
  'mailtowin.com',
  'mailrun.run',
] as const

const DROPMAIL: MailProvider = {
  id: 'dropmail',
  label: 'DropMail.me',
  badge: 'D',
  domains: DROPMAIL_DOMAINS,
  placeholder: 'Server-assigned address',
  note: 'DropMail assigns the address. Sessions expire after about 10 minutes idle and their mail is deleted; use New mailbox for a fresh session.',
  supportsCustomAddress: false,
  provisionOnAdd: false,
  normalizeAddress: normalizeGenericEmail,
  webmailUrl: () => 'https://dropmail.me/',
}

export const MAIL_PROVIDERS: readonly MailProvider[] = [
  YOPMAIL,
  MAILTM,
  GUERRILLA,
  MAILDROP,
  DROPMAIL,
]

export function defaultMailProvider(): MailProvider {
  return YOPMAIL
}

export function mailProvider(id: string): MailProvider | null {
  return MAIL_PROVIDERS.find((provider) => provider.id === id) ?? null
}

export function normalizeMailAddress(providerId: string, raw: string): string {
  return mailProvider(providerId)?.normalizeAddress(raw) ?? ''
}

export function validMailAddress(providerId: string, raw: string): boolean {
  return normalizeMailAddress(providerId, raw) !== ''
}

function providerForInput(raw: string, providerId?: string | null): MailProvider | null {
  if (providerId) return mailProvider(providerId)
  const trimmed = raw.trim().toLowerCase()
  const at = trimmed.lastIndexOf('@')
  if (at < 0) return defaultMailProvider()
  const domain = trimmed.slice(at + 1)
  return MAIL_PROVIDERS.find((provider) => (provider.domains as readonly string[]).includes(domain)) ?? null
}

export function makeMailAccount(provider: MailProviderId, address: string): MailAccount {
  return { id: `${provider}:${address}`, provider, address }
}

// Accepts legacy side-panel values (login-only or a full address), an optional
// provider hint, and optional URL-query values. Returns null when invalid.
export function accountFromAddress(raw: string, providerId?: string | null): MailAccount | null {
  const provider = providerForInput(raw, providerId)
  if (!provider) return null
  const address = provider.normalizeAddress(raw)
  return address ? makeMailAccount(provider.id, address) : null
}

export function mailAccountsFromStorage(raw: unknown): MailAccount[] {
  if (!Array.isArray(raw)) return []
  const accounts: MailAccount[] = []
  const seen = new Set<string>()
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const entry = item as { provider?: unknown; address?: unknown }
    if (typeof entry.provider !== 'string' || typeof entry.address !== 'string') continue
    const account = accountFromAddress(entry.address, entry.provider)
    if (!account || seen.has(account.id)) continue
    seen.add(account.id)
    accounts.push(account)
    if (accounts.length >= MAIL_ACCOUNT_LIMIT) break
  }
  return accounts
}

export function upsertMailAccount(accounts: MailAccount[], account: MailAccount): MailAccount[] {
  return [account, ...accounts.filter((entry) => entry.id !== account.id)].slice(
    0,
    MAIL_ACCOUNT_LIMIT,
  )
}

export function removeMailAccount(accounts: MailAccount[], id: string): MailAccount[] {
  return accounts.filter((entry) => entry.id !== id)
}

// Moves fromId to sit before beforeId; '' moves it to the end.
export function moveMailAccount(accounts: MailAccount[], fromId: string, beforeId: string): MailAccount[] {
  const index = accounts.findIndex((entry) => entry.id === fromId)
  if (index < 0 || fromId === beforeId) return [...accounts]
  const moved = accounts[index]!
  const rest = accounts.filter((entry) => entry.id !== fromId)
  const at = beforeId === '' ? rest.length : rest.findIndex((entry) => entry.id === beforeId)
  if (at < 0) return [...accounts]
  rest.splice(at, 0, moved)
  return rest
}
