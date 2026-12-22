import { browser } from 'wxt/browser'
import {
  MAIL_ACCOUNTS_KEY,
  MAIL_ACTIVE_KEY,
  MAIL_LEGACY_LOGIN_KEY,
  MAIL_PROVIDERS,
  accountFromAddress,
  defaultMailProvider,
  mailAccountsFromStorage,
  mailProvider,
  moveMailAccount,
  normalizeMailAddress,
  removeMailAccount,
  upsertMailAccount,
  type MailProvider,
} from '../../utils/mail'
import { buildMailHtmlDocument, MAIL_HTML_LIMIT, MAIL_IMAGE_LIMIT } from '../../utils/mail-format'
import { findCodes } from '../../utils/yopmail'
import type {
  MailAccount,
  MailBody,
  MailCreateRequest,
  MailImage,
  MailReadRequest,
  MailReadResponse,
  MailSummary,
} from '../../utils/types'

const READ_TIMEOUT_MS = 65_000
const CREATE_TIMEOUT_MS = 30_000
const STOP_GUARD_MS = 300
const ADDRESS_MAX = 120
// Layout preference only; read in the same storage get as the mailboxes so the
// rail renders in its stored state on first paint.
const MAIL_RAIL_COLLAPSED_KEY = 'qa:mail-rail-collapsed'

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id)
  if (!node) throw new Error(`Missing element #${id}`)
  return node as T
}

/* DOM helpers */

function div(className: string): HTMLDivElement {
  const node = document.createElement('div')
  node.className = className
  return node
}

function span(className: string): HTMLSpanElement {
  const node = document.createElement('span')
  node.className = className
  return node
}

function buildButton(className: string, label: string): HTMLButtonElement {
  const node = document.createElement('button')
  node.type = 'button'
  node.className = className
  node.textContent = label
  return node
}

function spinner(className = 'mini-spin'): HTMLSpanElement {
  const node = span(className)
  node.setAttribute('aria-hidden', 'true')
  return node
}

type IconName =
  | 'inbox'
  | 'mail'
  | 'search'
  | 'alert'
  | 'info'
  | 'shield'
  | 'trash'
  | 'external'
  | 'folder'
  | 'copy'
  | 'check'
  | 'refresh'
  | 'clock'
  | 'x'
  | 'grip'

type IconShape = ['path' | 'circle' | 'rect', Record<string, string | number>]

const ICONS: Record<IconName, IconShape[]> = {
  inbox: [
    ['path', { d: 'M22 12h-6l-2 3h-4l-2-3H2' }],
    [
      'path',
      {
        d: 'M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z',
      },
    ],
  ],
  mail: [
    ['rect', { x: 2, y: 4, width: 20, height: 16, rx: 2 }],
    ['path', { d: 'm22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7' }],
  ],
  search: [
    ['circle', { cx: 11, cy: 11, r: 8 }],
    ['path', { d: 'm21 21-4.3-4.3' }],
  ],
  alert: [
    [
      'path',
      {
        d: 'm21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3',
      },
    ],
    ['path', { d: 'M12 9v4' }],
    ['path', { d: 'M12 17h.01' }],
  ],
  info: [
    ['circle', { cx: 12, cy: 12, r: 10 }],
    ['path', { d: 'M12 16v-4' }],
    ['path', { d: 'M12 8h.01' }],
  ],
  shield: [
    ['path', { d: 'M12 3 5 6v5c0 4.5 2.9 7.9 7 10 4.1-2.1 7-5.5 7-10V6z' }],
    ['path', { d: 'm9 12 2 2 4-4' }],
  ],
  trash: [
    ['path', { d: 'M3 6h18' }],
    ['path', { d: 'M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2' }],
    ['path', { d: 'M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6' }],
    ['path', { d: 'M10 11v6' }],
    ['path', { d: 'M14 11v6' }],
  ],
  external: [
    ['path', { d: 'M15 3h6v6' }],
    ['path', { d: 'M10 14 21 3' }],
    ['path', { d: 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6' }],
  ],
  folder: [
    [
      'path',
      {
        d: 'M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z',
      },
    ],
  ],
  copy: [
    ['rect', { x: 9, y: 9, width: 11, height: 11, rx: 2 }],
    ['path', { d: 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1' }],
  ],
  check: [['path', { d: 'M20 6 9 17l-5-5' }]],
  refresh: [
    ['path', { d: 'M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8' }],
    ['path', { d: 'M21 3v5h-5' }],
  ],
  clock: [
    ['circle', { cx: 12, cy: 12, r: 10 }],
    ['path', { d: 'M12 6v6l4 2' }],
  ],
  x: [
    ['path', { d: 'M18 6 6 18' }],
    ['path', { d: 'm6 6 12 12' }],
  ],
  grip: [
    ['circle', { cx: 9, cy: 6, r: 1.6 }],
    ['circle', { cx: 15, cy: 6, r: 1.6 }],
    ['circle', { cx: 9, cy: 12, r: 1.6 }],
    ['circle', { cx: 15, cy: 12, r: 1.6 }],
    ['circle', { cx: 9, cy: 18, r: 1.6 }],
    ['circle', { cx: 15, cy: 18, r: 1.6 }],
  ],
}

function icon(name: IconName, size = 16, className = ''): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('width', String(size))
  svg.setAttribute('height', String(size))
  svg.setAttribute('fill', 'none')
  svg.setAttribute('stroke', 'currentColor')
  svg.setAttribute('stroke-width', '1.9')
  svg.setAttribute('stroke-linecap', 'round')
  svg.setAttribute('stroke-linejoin', 'round')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('focusable', 'false')
  if (className) svg.setAttribute('class', className)
  for (const [tag, attrs] of ICONS[name]) {
    const node = document.createElementNS(ns, tag)
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value))
    svg.append(node)
  }
  return svg
}

/* Element lookup */

const ui = {
  shell: el<HTMLDivElement>('shell'),
  activeBadge: el<HTMLSpanElement>('active-badge'),
  activeBadgeText: el<HTMLSpanElement>('active-badge-text'),
  topbarOpen: el<HTMLButtonElement>('topbar-open'),
  topbarOpenLabel: el<HTMLSpanElement>('topbar-open-label'),
  addToggle: el<HTMLButtonElement>('add-toggle'),
  railShow: el<HTMLButtonElement>('rail-show'),
  accountForm: el<HTMLFormElement>('account-form'),
  provider: el<HTMLSelectElement>('provider'),
  address: el<HTMLInputElement>('address'),
  providerNote: el<HTMLParagraphElement>('provider-note'),
  providerAttribution: el<HTMLParagraphElement>('provider-attribution'),
  providerAttributionLink: el<HTMLButtonElement>('provider-attribution-link'),
  formError: el<HTMLParagraphElement>('form-error'),
  connect: el<HTMLButtonElement>('connect'),
  connectIcon: el<HTMLSpanElement>('connect-icon'),
  connectSpinner: el<HTMLSpanElement>('connect-spinner'),
  connectLabel: el<HTMLSpanElement>('connect-label'),
  newMailbox: el<HTMLButtonElement>('new-mailbox'),
  newMailboxIcon: el<HTMLSpanElement>('new-mailbox-icon'),
  newMailboxSpinner: el<HTMLSpanElement>('new-mailbox-spinner'),
  newMailboxLabel: el<HTMLSpanElement>('new-mailbox-label'),
  accountCount: el<HTMLSpanElement>('account-count'),
  accountList: el<HTMLDivElement>('account-list'),
  accountEmpty: el<HTMLDivElement>('account-empty'),
  inboxEyebrow: el<HTMLSpanElement>('inbox-eyebrow'),
  inboxAddress: el<HTMLHeadingElement>('inbox-address'),
  inboxCount: el<HTMLSpanElement>('inbox-count'),
  inboxAttribution: el<HTMLButtonElement>('inbox-attribution'),
  fetch: el<HTMLButtonElement>('fetch'),
  fetchLabel: el<HTMLSpanElement>('fetch-label'),
  search: el<HTMLInputElement>('search'),
  searchClear: el<HTMLButtonElement>('search-clear'),
  status: el<HTMLDivElement>('status'),
  listState: el<HTMLDivElement>('list-state'),
  mailList: el<HTMLDivElement>('mail-list'),
  readerEmpty: el<HTMLDivElement>('reader-empty'),
  reader: el<HTMLElement>('reader'),
  mailSubject: el<HTMLHeadingElement>('mail-subject'),
  mailAvatar: el<HTMLSpanElement>('mail-avatar'),
  mailFrom: el<HTMLSpanElement>('mail-from'),
  mailMeta: el<HTMLSpanElement>('mail-meta'),
  openWebmail: el<HTMLButtonElement>('open-webmail'),
  openWebmailLabel: el<HTMLSpanElement>('open-webmail-label'),
  codesSection: el<HTMLDivElement>('codes-section'),
  codes: el<HTMLDivElement>('codes'),
  readerBody: el<HTMLDivElement>('reader-body'),
  readerVia: el<HTMLSpanElement>('reader-via'),
  copyStatus: el<HTMLSpanElement>('copy-status'),
}

/* State */

type StatusTone = 'loading' | 'muted' | 'warn' | 'error'
type StatusAction = 'open-webmail' | 'retry' | 'retry-open'

type StatusState = {
  tone: StatusTone
  title: string
  detail?: string
  actions?: StatusAction[]
}

type MailReadFailureReason = 'captcha' | 'timeout' | 'cancelled' | 'unsupported' | 'busy'
type CreateKind = 'connect' | 'new'

type ReadOutcome =
  | { ok: true; mails: MailSummary[]; mail: MailBody | null }
  | { ok: false; error: string; reason?: MailReadFailureReason }

let accounts: MailAccount[] = []
let activeId = ''
let mails: MailSummary[] = []
let selectedId = ''
let body: MailBody | null = null
let imagesShownFor = ''
let query = ''
let hasFetched = false
let loadFailed = false
let statusState: StatusState | null = null
let railCollapsed = false
let ready = false

type AccountDrag = {
  id: string
  pointerId: number
  startX: number
  startY: number
  active: boolean
  beforeId: string | null
}
let accountDrag: AccountDrag | null = null
const DRAG_THRESHOLD = 5

let busy = false
let cancelling = false
let busyMode: 'list' | 'mail' = 'list'
let activeRequestId = ''
let requestSeq = 0
let requestStartedAt = 0
let watchdog: number | null = null
let creating: CreateKind | null = null
let createSeq = 0

const copyTimers = new WeakMap<HTMLButtonElement, number>()

/* Derived state */

function activeAccount(): MailAccount | null {
  return accounts.find((account) => account.id === activeId) ?? null
}

function selectedProvider(): MailProvider {
  return mailProvider(ui.provider.value) ?? defaultMailProvider()
}

function selectedMail(): MailSummary | null {
  if (!selectedId) return null
  return mails.find((mail) => mail.id === selectedId) ?? null
}

function visibleMails(): MailSummary[] {
  const needle = query.trim().toLowerCase()
  if (!needle) return mails
  return mails.filter((mail) =>
    [mail.from, mail.subject, mail.date, mail.time].some((value) =>
      value.toLowerCase().includes(needle),
    ),
  )
}

function errorText(error: unknown): string {
  const raw = error instanceof Error ? error.message : typeof error === 'string' ? error : ''
  const text = raw.trim() || 'unknown error'
  return text.length > 180 ? `${text.slice(0, 177)}…` : text
}

function trimText(value: string, max: number): string {
  const text = value.trim()
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error(`the request timed out after ${Math.round(ms / 1000)}s`))
    }, ms)
    promise.then(
      (value) => {
        window.clearTimeout(timer)
        resolve(value)
      },
      (error) => {
        window.clearTimeout(timer)
        reject(error)
      },
    )
  })
}

function clearFormError(): void {
  ui.formError.hidden = true
  ui.formError.textContent = ''
}

function showFormError(message: string): void {
  ui.formError.textContent = message
  ui.formError.hidden = false
}

function monogram(name: string): string {
  const at = name.indexOf('@')
  const base = at > 0 ? name.slice(0, at) : name
  const words = base
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (words.length === 0) return '?'
  const letters = words
    .slice(0, 2)
    .map((word) => word.charAt(0))
    .join('')
  return letters.toUpperCase() || '?'
}

/* Status banner */

function setStatus(next: StatusState | null): void {
  statusState = next
  renderStatus()
}

function renderStatus(): void {
  const state = statusState
  ui.status.replaceChildren()
  ui.status.removeAttribute('data-tone')
  ui.status.hidden = !state
  if (!state) return
  ui.status.dataset.tone = state.tone

  const account = activeAccount()
  const provider = account ? mailProvider(account.provider) : null
  const ico = span('status-ico')
  if (state.tone === 'loading') ico.append(spinner())
  else if (state.tone === 'error' || state.tone === 'warn') ico.append(icon('alert', 15))
  else if (state.tone === 'muted') ico.append(icon('info', 15))
  else ico.append(icon('check', 15))

  const bodyEl = div('status-body')
  const title = span('status-title')
  title.textContent = state.title
  bodyEl.append(title)
  if (state.detail) {
    const detail = span('status-detail')
    detail.textContent = state.detail
    bodyEl.append(detail)
  }
  ui.status.append(ico, bodyEl)

  const actions = (state.actions ?? []).filter((action) =>
    action === 'retry' || action === 'retry-open' ? account !== null : provider !== null,
  )
  if (actions.length === 0) return
  const actionRow = div('status-actions')
  for (const action of actions) {
    const label =
      action === 'retry'
        ? 'Fetch again'
        : action === 'retry-open'
          ? 'Open message'
          : `Open ${provider?.label ?? 'webmail'}`
    const btn = buildButton('btn sm', label)
    btn.addEventListener('click', () => {
      if (action === 'retry') retryRead()
      else if (action === 'retry-open') retryOpen()
      else void openWebmail()
    })
    actionRow.append(btn)
  }
  ui.status.append(actionRow)
}

function describeFailure(response: { error: string; reason?: MailReadFailureReason }, opening: boolean): StatusState {
  const reason = response.reason
  const error = response.error.trim()
  const retryAction: StatusAction = opening ? 'retry-open' : 'retry'
  if (reason === 'cancelled') {
    return opening
      ? { tone: 'muted', title: 'Open cancelled', detail: 'The message was not opened. Select it again to read it.' }
      : {
          tone: 'muted',
          title: 'Fetch cancelled',
          detail: mails.length > 0 ? 'The loaded inbox was kept.' : 'No messages were loaded.',
        }
  }
  if (reason === 'captcha') {
    const extra = error && !/captcha|human|verif/i.test(error) ? `${error} ` : ''
    return {
      tone: 'warn',
      title: 'Yopmail verification required',
      detail: `${extra}Complete the verification in the Yopmail tab, then fetch again.`,
      actions: ['open-webmail', 'retry'],
    }
  }
  if (reason === 'unsupported') {
    return {
      tone: 'error',
      title: 'Provider not supported',
      detail: error || 'This mailbox provider is not wired up yet.',
    }
  }
  if (reason === 'busy') {
    return {
      tone: 'warn',
      title: 'Mailbox reader is busy',
      detail: error || 'Another read is still finishing. Wait a moment, then fetch again.',
      actions: ['retry'],
    }
  }
  if (reason === 'timeout') {
    return {
      tone: 'error',
      title: opening ? 'Message timed out' : 'Inbox fetch timed out',
      detail: error || 'The webmail page did not finish loading. Try again.',
      actions: [retryAction],
    }
  }
  return {
    tone: 'error',
    title: opening ? 'Could not open message' : 'Could not fetch inbox',
    detail: error || 'The mailbox reader returned no details. Try again.',
    actions: [retryAction],
  }
}

/* Rendering */

function renderProviderFields(): void {
  const provider = selectedProvider()
  ui.address.placeholder = provider.placeholder
  ui.providerNote.textContent = provider.note

  const busy = creating !== null
  const connectBusy = creating === 'connect'
  const newBusy = creating === 'new'
  ui.provider.disabled = busy
  ui.address.disabled = busy || !provider.supportsCustomAddress
  ui.connect.disabled = busy || !provider.supportsCustomAddress
  ui.connectIcon.hidden = connectBusy
  ui.connectSpinner.hidden = !connectBusy
  ui.connectLabel.textContent = connectBusy ? 'Connecting…' : 'Connect'
  if (connectBusy) ui.connect.setAttribute('aria-busy', 'true')
  else ui.connect.removeAttribute('aria-busy')

  ui.newMailbox.disabled = busy
  ui.newMailboxIcon.hidden = newBusy
  ui.newMailboxSpinner.hidden = !newBusy
  ui.newMailboxLabel.textContent = newBusy ? 'Creating…' : 'New mailbox'
  ui.newMailbox.title = newBusy
    ? 'Creating a mailbox…'
    : 'Create a fresh mailbox with the selected provider'
  ui.newMailbox.setAttribute(
    'aria-label',
    newBusy ? 'Creating a new mailbox…' : 'Create a new mailbox with the selected provider',
  )
  if (newBusy) ui.newMailbox.setAttribute('aria-busy', 'true')
  else ui.newMailbox.removeAttribute('aria-busy')

  const attribution = provider.attribution ?? null
  ui.providerAttribution.hidden = attribution === null
  if (attribution) {
    ui.providerAttributionLink.textContent = attribution.label
    ui.providerAttributionLink.title = `Open ${provider.label} in a new tab`
    ui.providerAttributionLink.setAttribute(
      'aria-label',
      `${attribution.label} (opens in a new tab)`,
    )
  } else {
    ui.providerAttributionLink.textContent = ''
    ui.providerAttributionLink.removeAttribute('title')
    ui.providerAttributionLink.removeAttribute('aria-label')
  }
}

function renderTopbar(): void {
  const account = activeAccount()
  const provider = account ? mailProvider(account.provider) : null
  ui.activeBadge.classList.toggle('is-connected', account !== null)
  ui.activeBadge.title = account
    ? `Active mailbox: ${account.address}`
    : 'Mailboxes stay in this browser'
  ui.activeBadgeText.textContent = account && provider ? `${provider.label} · ${account.address}` : 'Local only'
  ui.topbarOpen.hidden = account === null
  ui.topbarOpen.disabled = account === null
  ui.topbarOpenLabel.textContent = provider ? `Open ${provider.label}` : 'Open webmail'
}

function buildAccountItem(account: MailAccount, index: number): HTMLElement {
  const provider = mailProvider(account.provider)
  const active = account.id === activeId
  const item = div('account-item')
  item.dataset.id = account.id
  item.setAttribute('role', 'listitem')
  if (active) item.classList.add('is-active')

  const handle = document.createElement('button')
  handle.type = 'button'
  handle.className = 'account-handle'
  handle.title = 'Drag to reorder. Press Arrow Up or Arrow Down to move.'
  handle.setAttribute('aria-label', `Reorder ${account.address}, position ${index + 1} of ${accounts.length}`)
  handle.append(icon('grip', 13))
  handle.addEventListener('pointerdown', (event) => startAccountDrag(event, account.id, handle))
  handle.addEventListener('pointermove', moveAccountDrag)
  handle.addEventListener('pointerup', endAccountDrag)
  handle.addEventListener('pointercancel', cancelAccountDrag)
  handle.addEventListener('keydown', (event) => reorderAccountByKey(event, account.id))

  const main = document.createElement('button')
  main.type = 'button'
  main.className = 'account-main'
  main.title = active ? `Active mailbox: ${account.address}` : `Switch to ${account.address}`
  if (active) main.setAttribute('aria-current', 'true')
  const badge = span('account-monogram')
  badge.setAttribute('aria-hidden', 'true')
  badge.textContent = provider?.badge ?? '?'
  const text = span('account-text')
  const address = span('account-address')
  address.textContent = account.address
  const sub = span('account-provider')
  sub.textContent = `${provider?.label ?? account.provider}${active ? ' · Inbox' : ''}`
  text.append(address, sub)
  main.append(badge, text)
  main.addEventListener('click', () => selectAccount(account))

  const remove = document.createElement('button')
  remove.type = 'button'
  remove.className = 'account-remove'
  remove.title = 'Remove mailbox'
  remove.setAttribute('aria-label', `Remove mailbox ${account.address}`)
  remove.append(icon('trash', 13))
  remove.addEventListener('click', () => removeAccount(account.id))

  item.append(handle, main, remove)
  return item
}

const narrowAccountsQuery = window.matchMedia('(max-width: 960px)')
let revealedActiveId = ''

function revealActiveAccount(): void {
  const active = activeAccount()
  if (!active) {
    revealedActiveId = ''
    return
  }
  if (!narrowAccountsQuery.matches || revealedActiveId === active.id) return
  revealedActiveId = active.id
  window.requestAnimationFrame(() => {
    if (!narrowAccountsQuery.matches) return
    const item = ui.accountList.querySelector<HTMLElement>('.account-item.is-active')
    if (!item) return
    const listRect = ui.accountList.getBoundingClientRect()
    const itemRect = item.getBoundingClientRect()
    const left = ui.accountList.scrollLeft + itemRect.left - listRect.left - 8
    ui.accountList.scrollTo({ left: Math.max(0, left), behavior: 'smooth' })
  })
}

function renderAccounts(): void {
  cancelAccountDrag()
  ui.accountCount.textContent = String(accounts.length)
  ui.accountList.hidden = accounts.length === 0
  ui.accountEmpty.hidden = accounts.length > 0
  ui.accountList.replaceChildren(...accounts.map(buildAccountItem))
  revealActiveAccount()
}

function syncSearchClear(): void {
  ui.searchClear.hidden = query.length === 0
}

function renderInboxHead(): void {
  const account = activeAccount()
  const provider = account ? mailProvider(account.provider) : null
  ui.inboxEyebrow.textContent = provider ? `${provider.label} inbox` : 'Inbox'
  ui.inboxAddress.textContent = account?.address ?? 'No mailbox connected'
  ui.inboxAddress.title = account?.address ?? ''

  const attribution = provider?.attribution ?? null
  ui.inboxAttribution.hidden = attribution === null
  if (attribution) {
    ui.inboxAttribution.textContent = attribution.label
    ui.inboxAttribution.title = `Open ${provider?.label ?? 'provider'} in a new tab`
    ui.inboxAttribution.setAttribute('aria-label', `${attribution.label} (opens in a new tab)`)
  } else {
    ui.inboxAttribution.textContent = ''
    ui.inboxAttribution.removeAttribute('title')
    ui.inboxAttribution.removeAttribute('aria-label')
  }

  let count: string
  if (!account) count = 'No mailbox'
  else if (busy && busyMode === 'list' && mails.length === 0) count = 'Loading messages…'
  else if (!hasFetched && mails.length === 0) count = loadFailed ? 'Inbox not loaded' : 'Not fetched yet'
  else if (query.trim()) {
    const shown = visibleMails().length
    count = `${shown} of ${mails.length} ${mails.length === 1 ? 'message' : 'messages'}`
  } else count = `${mails.length} ${mails.length === 1 ? 'message' : 'messages'}`
  ui.inboxCount.textContent = count

  ui.search.disabled = account === null
  syncSearchClear()

  ui.fetch.dataset.state = busy ? 'busy' : 'idle'
  ui.fetch.disabled = account === null || (busy && cancelling)
  ui.fetch.classList.toggle('primary', !busy)
  ui.fetch.classList.toggle('danger', busy)
  ui.fetchLabel.textContent = busy ? (cancelling ? 'Stopping…' : 'Stop') : hasFetched ? 'Refresh' : 'Fetch'
  if (!account) ui.fetch.title = 'Connect a mailbox first'
  else if (busy) ui.fetch.title = cancelling ? 'Stopping the current read…' : 'Stop the current read'
  else ui.fetch.title = `Fetch inbox from ${provider?.label ?? 'provider'}`
}

function emptyState(options: {
  icon: IconName
  tone?: 'accent' | 'muted' | 'warn'
  title: string
  body: string
  action?: { label: string; run: () => void; primary?: boolean }
}): HTMLElement {
  const wrap = div('pane-state')
  const badge = span(`state-icon${options.tone && options.tone !== 'accent' ? ` ${options.tone}` : ''}`)
  badge.append(icon(options.icon, 22))
  const title = document.createElement('h3')
  title.textContent = options.title
  const text = document.createElement('p')
  text.textContent = options.body
  wrap.append(badge, title, text)
  if (options.action) {
    const btn = buildButton(`btn sm${options.action.primary ? ' primary' : ''}`, options.action.label)
    btn.addEventListener('click', options.action.run)
    wrap.append(btn)
  }
  return wrap
}

function skeletonList(): DocumentFragment {
  const frag = document.createDocumentFragment()
  const label = span('sr-only')
  label.textContent = 'Loading messages…'
  frag.append(label)
  for (let index = 0; index < 4; index += 1) {
    const row = div('mail-skeleton')
    row.setAttribute('aria-hidden', 'true')
    const avatar = div('skel-avatar')
    const lines = div('skel-lines')
    lines.append(div(`skel-line ${index % 2 === 0 ? 'w-60' : 'w-45'}`), div('skel-line w-85'))
    row.append(avatar, lines)
    frag.append(row)
  }
  return frag
}

function buildMailRow(mail: MailSummary, opening: boolean): HTMLButtonElement {
  const row = document.createElement('button')
  row.type = 'button'
  row.className = 'mail-row'
  const active = mail.id === selectedId
  const isOpening = opening && active
  if (active) {
    row.classList.add('is-active')
    row.setAttribute('aria-current', 'true')
  }
  if (isOpening) {
    row.classList.add('is-opening')
    row.setAttribute('aria-busy', 'true')
  }
  row.disabled = opening
  if (opening) row.title = isOpening ? 'Opening message…' : 'Wait for the current message to finish opening'
  else row.title = mail.subject || '(no subject)'

  const avatar = span('mail-avatar')
  avatar.setAttribute('aria-hidden', 'true')
  avatar.textContent = monogram(mail.from)

  const content = span('mail-row-body')
  const top = span('mail-row-top')
  const from = span('mail-from')
  from.textContent = mail.from || '(no sender)'
  const aside = span('mail-aside')
  if (isOpening) aside.append(spinner())
  const time = span('mail-time')
  time.textContent = mail.time || mail.date
  aside.append(time)
  top.append(from, aside)

  const subject = span('mail-subject')
  subject.textContent = mail.subject || '(no subject)'
  content.append(top, subject)
  row.append(avatar, content)

  row.addEventListener('click', () => openMail(mail))
  return row
}

function showListState(node: HTMLElement): void {
  ui.listState.replaceChildren(node)
  ui.listState.hidden = false
}

function renderList(): void {
  const account = activeAccount()
  ui.listState.hidden = true
  ui.listState.replaceChildren()
  ui.mailList.classList.remove('is-loading')
  ui.mailList.removeAttribute('aria-busy')

  if (!account) {
    ui.mailList.hidden = true
    ui.mailList.replaceChildren()
    showListState(
      emptyState({
        icon: 'inbox',
        tone: 'muted',
        title: 'No mailbox connected',
        body: 'Add a mailbox address to start reading test mail. Saved mailboxes stay in this browser.',
      }),
    )
    return
  }

  if (mails.length === 0 && busy && busyMode === 'list') {
    ui.mailList.hidden = false
    ui.mailList.classList.add('is-loading')
    ui.mailList.setAttribute('aria-busy', 'true')
    ui.mailList.replaceChildren(skeletonList())
    return
  }

  if (mails.length === 0) {
    ui.mailList.hidden = true
    ui.mailList.replaceChildren()
    if (loadFailed) {
      showListState(
        emptyState({
          icon: 'alert',
          tone: 'warn',
          title: 'Inbox not loaded',
          body: 'The last read did not finish. Check the message above, then fetch again.',
          action: { label: 'Fetch again', run: retryRead },
        }),
      )
    } else if (hasFetched) {
      showListState(
        emptyState({
          icon: 'inbox',
          title: 'Inbox is empty',
          body: `No messages for ${account.address} yet. Fetch again to check for new mail.`,
          action: { label: 'Fetch again', run: retryRead },
        }),
      )
    } else {
      showListState(
        emptyState({
          icon: 'inbox',
          tone: 'muted',
          title: 'Inbox not loaded',
          body: 'Fetch the inbox to check for new messages.',
          action: { label: 'Fetch inbox', run: retryRead, primary: true },
        }),
      )
    }
    return
  }

  const visible = visibleMails()
  if (visible.length === 0) {
    ui.mailList.hidden = true
    ui.mailList.replaceChildren()
    showListState(
      emptyState({
        icon: 'search',
        title: 'No messages match',
        body: `Nothing in sender, subject, or date matches “${trimText(query, 48)}”.`,
        action: { label: 'Clear search', run: clearSearch },
      }),
    )
    return
  }

  const opening = busy && busyMode === 'mail'
  const frag = document.createDocumentFragment()
  let lastDate = ''
  for (const mail of visible) {
    if (mail.date && mail.date !== lastDate) {
      lastDate = mail.date
      const sep = div('date-sep')
      sep.setAttribute('role', 'presentation')
      sep.textContent = mail.date
      frag.append(sep)
    }
    frag.append(buildMailRow(mail, opening))
  }
  ui.mailList.hidden = false
  ui.mailList.replaceChildren(frag)
}

function buildReaderEmpty(): HTMLElement {
  const account = activeAccount()
  if (!account) {
    return emptyState({
      icon: 'mail',
      tone: 'muted',
      title: 'No message selected',
      body: 'Connect a mailbox to read test mail in this pane.',
    })
  }
  if (busy && busyMode === 'list' && mails.length === 0) {
    return emptyState({
      icon: 'mail',
      title: 'Waiting for inbox',
      body: 'Messages will appear here once the fetch finishes.',
    })
  }
  if (mails.length === 0) {
    return emptyState({
      icon: 'inbox',
      tone: 'muted',
      title: 'Nothing to read yet',
      body: 'Messages that arrive in this mailbox will appear here.',
    })
  }
  return emptyState({
    icon: 'mail',
    title: 'Select a message',
    body: 'Choose a message from the inbox to read its contents and copy codes.',
  })
}

function buildBodyLoading(): HTMLElement {
  const wrap = div('body-state')
  wrap.setAttribute('role', 'status')
  const title = document.createElement('strong')
  title.textContent = 'Opening message…'
  const text = document.createElement('p')
  text.textContent = 'Fetching the message body from the provider.'
  wrap.append(spinner('mini-spin lg'), title, text)
  return wrap
}

function buildBodyUnopened(mail: MailSummary): HTMLElement {
  const wrap = div('body-state')
  wrap.append(icon('mail', 26, 'body-state-ico'))
  const title = document.createElement('strong')
  title.textContent = 'Message not opened'
  const text = document.createElement('p')
  text.textContent = 'The read was stopped or did not finish. Open the message again to read its body.'
  const btn = buildButton('btn primary sm', 'Open message')
  btn.addEventListener('click', () => openMail(mail))
  wrap.append(title, text, btn)
  return wrap
}

function buildBodyWell(body: MailBody, showImages: boolean, baseUrl?: string): HTMLElement {
  const well = div('mail-well')
  const head = div('well-head')
  const label = span('well-title')
  label.textContent = 'Message body'
  const meta = span('well-meta')
  const html = typeof body.html === 'string' ? body.html : ''
  const doc = html ? buildMailHtmlDocument(html, showImages, baseUrl) : ''
  const useHtml = doc.trim() !== ''
  meta.textContent = `${useHtml ? 'HTML' : 'Plain text'} · ${body.text.length.toLocaleString('en-US')} chars`
  head.append(label, meta)
  if (useHtml) {
    const frame = document.createElement('iframe')
    frame.className = 'mail-html-frame'
    frame.title = 'Message body'
    frame.setAttribute('sandbox', 'allow-same-origin allow-popups allow-popups-to-escape-sandbox')
    frame.referrerPolicy = 'no-referrer'
    frame.setAttribute('loading', 'lazy')
    frame.style.height = '160px'
    frame.srcdoc = doc

    let lastHeight = 0
    let observer: ResizeObserver | null = null
    const fit = (): void => {
      if (!frame.isConnected) {
        observer?.disconnect()
        observer = null
        return
      }
      try {
        const inner = frame.contentDocument
        if (!inner || !inner.documentElement) return
        const raw = Math.max(inner.documentElement.scrollHeight, inner.body?.scrollHeight ?? 0, 120)
        const height = Math.min(raw, 20_000)
        if (Math.abs(height - lastHeight) <= 1 && frame.style.height === `${height}px`) return
        lastHeight = height
        frame.style.height = `${height}px`
      } catch {
        // contentDocument unavailable; keep current height
      }
    }
    frame.addEventListener('load', () => {
      fit()
      try {
        const inner = frame.contentDocument
        if (!inner) return
        for (const img of inner.querySelectorAll('img')) {
          img.addEventListener('load', fit)
          img.addEventListener('error', fit)
        }
        if (typeof ResizeObserver !== 'undefined' && inner.body) {
          observer = new ResizeObserver(() => {
            if (!frame.isConnected) {
              observer?.disconnect()
              observer = null
              return
            }
            fit()
          })
          observer.observe(inner.body)
        }
      } catch {
        // contentDocument unavailable; fixed height remains
      }
    })
    well.append(head, frame)
    return well
  }
  const pre = document.createElement('pre')
  pre.className = 'well-body'
  if (body.text.trim()) pre.textContent = body.text
  else {
    pre.textContent = '(empty message)'
    pre.classList.add('is-empty')
  }
  well.append(head, pre)
  return well
}

function buildCodeChip(code: string): HTMLButtonElement {
  const chip = buildButton('code-chip', '')
  chip.title = `Copy ${code}`
  chip.setAttribute('aria-label', `Copy code ${code}`)
  const value = span('code-value')
  value.textContent = code
  const label = span('code-label')
  label.textContent = 'Copy'
  chip.append(value, label)
  chip.addEventListener('click', () => void copyCode(code, chip))
  return chip
}

function imageFallbackDetail(url: string, alt: string, index: number): string {
  if (/^data:/i.test(url)) return alt || `Embedded image ${index + 1}`
  try {
    const host = new URL(url).hostname
    if (host) return host
  } catch {
    // malformed URL falls back to alt or position label
  }
  return alt || `Image ${index + 1}`
}

function buildImageCard(image: MailImage, index: number): HTMLElement {
  const card = document.createElement('figure')
  card.className = 'image-card'

  const frame = div('image-frame')
  const fallback = div('image-fallback')
  fallback.hidden = true
  const fallbackTitle = span('image-fallback-title')
  fallbackTitle.textContent = 'Image could not be loaded'
  const fallbackDetail = span('image-fallback-detail')
  fallbackDetail.textContent = imageFallbackDetail(image.url, image.alt ?? '', index)
  fallback.append(fallbackTitle, fallbackDetail)

  const img = document.createElement('img')
  img.alt = image.alt || `Email image ${index + 1}`
  img.setAttribute('loading', 'lazy')
  img.setAttribute('referrerpolicy', 'no-referrer')
  img.addEventListener('error', () => {
    img.hidden = true
    fallback.hidden = false
    card.classList.add('is-broken')
  })
  img.src = image.url
  frame.append(img, fallback)

  const caption = document.createElement('figcaption')
  caption.className = `image-caption${image.alt ? '' : ' is-empty'}`
  caption.textContent = image.alt || 'No description'
  card.append(frame, caption)
  return card
}

function toggleImages(mailId: string): void {
  if (!body || body.id !== mailId) return
  imagesShownFor = imagesShownFor === mailId ? '' : mailId
  const scrollTop = ui.readerBody.scrollTop
  renderReader()
  ui.readerBody.scrollTop = scrollTop
  ui.readerBody.querySelector<HTMLButtonElement>('.images-toggle')?.focus({ preventScroll: true })
}

function buildImagesPanel(mailId: string, images: MailImage[], shown: boolean, inline = false): HTMLElement {
  const toggle = buildButton(
    `btn sm images-toggle${shown ? '' : ' primary'}`,
    shown ? 'Hide images' : 'Show images',
  )
  toggle.setAttribute('aria-pressed', shown ? 'true' : 'false')
  toggle.addEventListener('click', () => toggleImages(mailId))

  if (inline) {
    const bar = div('images-compact')
    bar.append(toggle)
    return bar
  }

  const panel = document.createElement('section')
  panel.className = 'mail-images'
  panel.setAttribute('aria-labelledby', 'mail-images-title')

  const head = div('mail-images-head')
  const title = document.createElement('h3')
  title.id = 'mail-images-title'
  title.className = 'mail-images-title'
  title.textContent = 'Images in this email'
  const meta = span('mail-images-meta')
  meta.textContent = `${images.length} ${images.length === 1 ? 'image' : 'images'} · ${shown ? 'shown' : 'blocked'}`
  head.append(title, meta)

  const content = div('mail-images-body')
  const gate = div('images-gate')
  const copy = document.createElement('p')
  copy.className = 'images-gate-copy'
  copy.textContent = shown
    ? 'Remote images are shown for this message.'
    : 'Remote images are blocked until you choose to load them.'
  if (shown) toggle.setAttribute('aria-controls', 'mail-images-grid')
  gate.append(copy, toggle)
  content.append(gate)

  if (shown) {
    const grid = div('images-grid')
    grid.id = 'mail-images-grid'
    grid.append(...images.map((image, index) => buildImageCard(image, index)))
    content.append(grid)
  }

  panel.append(head, content)
  return panel
}

function renderReader(): void {
  const account = activeAccount()
  const mail = selectedMail()
  if (!mail || !account) {
    ui.reader.hidden = true
    ui.reader.removeAttribute('aria-busy')
    ui.readerEmpty.hidden = false
    ui.readerEmpty.replaceChildren(buildReaderEmpty())
    ui.readerBody.replaceChildren()
    ui.codes.replaceChildren()
    ui.codesSection.hidden = true
    ui.copyStatus.textContent = ''
    ui.mailSubject.textContent = ''
    ui.mailFrom.textContent = ''
    ui.mailMeta.textContent = ''
    ui.mailAvatar.textContent = ''
    ui.openWebmailLabel.textContent = ''
    ui.readerVia.textContent = ''
    imagesShownFor = ''
    return
  }

  const provider = mailProvider(account.provider)
  const opening = busy && busyMode === 'mail'
  ui.readerEmpty.hidden = true
  ui.readerEmpty.replaceChildren()
  ui.reader.hidden = false
  if (opening) ui.reader.setAttribute('aria-busy', 'true')
  else ui.reader.removeAttribute('aria-busy')

  ui.mailSubject.textContent = mail.subject || '(no subject)'
  ui.mailFrom.textContent = mail.from || '(no sender)'
  ui.mailAvatar.textContent = monogram(mail.from)
  ui.mailMeta.textContent = [mail.date, mail.time].filter(Boolean).join(' · ') || 'Date unavailable'
  ui.openWebmailLabel.textContent = provider ? `Open in ${provider.label}` : 'Open webmail'
  ui.readerVia.textContent = provider ? `via ${provider.label}` : ''

  const currentBody = body && body.id === mail.id ? body : null
  const codes = currentBody ? findCodes(currentBody.text) : []
  ui.codesSection.hidden = codes.length === 0
  ui.codes.replaceChildren(...codes.map(buildCodeChip))

  ui.readerBody.replaceChildren()
  if (currentBody) {
    const images = currentBody.images ?? []
    const shown = imagesShownFor === currentBody.id
    const hasHtml = typeof currentBody.html === 'string' && currentBody.html.trim() !== ''
    if (images.length > 0) ui.readerBody.append(buildImagesPanel(currentBody.id, images, shown, hasHtml))
    const baseUrl = account.provider === 'mailtm' ? 'https://mail.tm/' : undefined
    ui.readerBody.append(buildBodyWell(currentBody, shown, baseUrl))
  } else if (opening) ui.readerBody.append(buildBodyLoading())
  else ui.readerBody.append(buildBodyUnopened(mail))
}

function renderRailToggle(): void {
  ui.shell.classList.toggle('rail-hidden', railCollapsed)
  ui.addToggle.setAttribute('aria-expanded', railCollapsed ? 'false' : 'true')
  const label = railCollapsed ? 'Show mailboxes panel' : 'Hide mailboxes panel'
  ui.addToggle.title = label
  ui.addToggle.setAttribute('aria-label', label)
  ui.railShow.hidden = !railCollapsed
}

function persistRailCollapsed(): void {
  try {
    void browser.storage.local.set({ [MAIL_RAIL_COLLAPSED_KEY]: railCollapsed }).catch(() => undefined)
  } catch {
    // layout preference only; the toggle still works without storage
  }
}

function setRailCollapsed(next: boolean): void {
  railCollapsed = next
  renderRailToggle()
  persistRailCollapsed()
}

function renderAll(): void {
  renderRailToggle()
  renderTopbar()
  renderAccounts()
  renderInboxHead()
  renderList()
  renderReader()
  renderStatus()
}

/* Clipboard */

function flashChip(button: HTMLButtonElement, state: 'copied' | 'failed'): void {
  const label = button.querySelector<HTMLSpanElement>('.code-label')
  const previous = copyTimers.get(button)
  if (previous !== undefined) window.clearTimeout(previous)
  button.classList.toggle('is-copied', state === 'copied')
  button.classList.toggle('is-failed', state === 'failed')
  if (label) label.textContent = state === 'copied' ? 'Copied' : 'Failed'
  const timer = window.setTimeout(() => {
    copyTimers.delete(button)
    button.classList.remove('is-copied', 'is-failed')
    if (label) label.textContent = 'Copy'
  }, 1500)
  copyTimers.set(button, timer)
}

async function copyCode(code: string, button: HTMLButtonElement): Promise<void> {
  try {
    await navigator.clipboard.writeText(code)
    flashChip(button, 'copied')
    ui.copyStatus.textContent = `Copied ${code}`
  } catch {
    flashChip(button, 'failed')
    ui.copyStatus.textContent = `Could not copy ${code}. Select it from the message body instead.`
  }
}

/* Accounts */

function startAccountDrag(event: PointerEvent, id: string, handle: HTMLButtonElement): void {
  if (event.button !== 0 || !event.isPrimary || accountDrag) return
  accountDrag = {
    id,
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    active: false,
    beforeId: null,
  }
  handle.setPointerCapture(event.pointerId)
}

function moveAccountDrag(event: PointerEvent): void {
  const drag = accountDrag
  if (!drag || drag.pointerId !== event.pointerId) return
  if (!drag.active) {
    const distance = Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY)
    if (distance < DRAG_THRESHOLD) return
    drag.active = true
    ;(event.currentTarget as HTMLElement).closest<HTMLElement>('.account-item')?.classList.add('is-dragging')
  }
  const fromIndex = accounts.findIndex((account) => account.id === drag.id)
  if (fromIndex < 0) return
  const items = Array.from(ui.accountList.querySelectorAll<HTMLElement>('.account-item'))
  const narrow = narrowAccountsQuery.matches
  const pointer = narrow ? event.clientX : event.clientY
  let targetIndex = items.length
  for (let i = 0; i < items.length; i += 1) {
    const rect = items[i]!.getBoundingClientRect()
    const mid = narrow ? rect.left + rect.width / 2 : rect.top + rect.height / 2
    if (pointer < mid) {
      targetIndex = i
      break
    }
  }
  clearAccountDropMarker()
  if (targetIndex === fromIndex || targetIndex === fromIndex + 1) {
    drag.beforeId = null
    return
  }
  drag.beforeId = targetIndex >= items.length ? '' : (accounts[targetIndex]?.id ?? '')
  if (targetIndex < items.length) items[targetIndex]?.classList.add('is-drop-before')
  else items[items.length - 1]?.classList.add('is-drop-after')
}

function endAccountDrag(event: PointerEvent): void {
  const drag = accountDrag
  if (!drag || drag.pointerId !== event.pointerId) return
  cancelAccountDrag()
  if (drag.active && drag.beforeId !== null) {
    commitAccountOrder(moveMailAccount(accounts, drag.id, drag.beforeId), drag.id)
  }
}

function clearAccountDropMarker(): void {
  for (const item of ui.accountList.querySelectorAll('.account-item')) {
    item.classList.remove('is-drop-before', 'is-drop-after')
  }
}

function cancelAccountDrag(): void {
  if (!accountDrag) return
  accountDrag = null
  clearAccountDropMarker()
  for (const item of ui.accountList.querySelectorAll('.account-item')) {
    item.classList.remove('is-dragging')
  }
}

function commitAccountOrder(next: MailAccount[], focusId = ''): void {
  if (next.length === accounts.length && next.every((account, index) => account.id === accounts[index]?.id)) {
    return
  }
  accounts = next
  void persistAccounts()
  renderAccounts()
  if (!focusId) return
  for (const node of ui.accountList.querySelectorAll<HTMLElement>('.account-item')) {
    if (node.dataset.id !== focusId) continue
    node.querySelector<HTMLButtonElement>('.account-handle')?.focus()
    break
  }
}

function reorderAccountByKey(event: KeyboardEvent, id: string): void {
  if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
  event.preventDefault()
  const index = accounts.findIndex((account) => account.id === id)
  if (index < 0) return
  if (event.key === 'ArrowUp') {
    const previous = accounts[index - 1]
    if (!previous) return
    commitAccountOrder(moveMailAccount(accounts, id, previous.id), id)
  } else {
    if (index === accounts.length - 1) return
    commitAccountOrder(moveMailAccount(accounts, id, accounts[index + 2]?.id ?? ''), id)
  }
}

async function persistAccounts(): Promise<void> {
  const active = activeAccount()
  const snapshot = {
    [MAIL_ACCOUNTS_KEY]: accounts.map((account) => ({ ...account })),
    [MAIL_ACTIVE_KEY]: activeId,
    [MAIL_LEGACY_LOGIN_KEY]: active?.address ?? '',
  }
  try {
    await browser.storage.local.set(snapshot)
  } catch (error) {
    setStatus({
      tone: 'error',
      title: 'Could not save mailboxes',
      detail: `Browser storage rejected the change. ${errorText(error)}`,
    })
  }
}

// Another Mail tab changed the saved mailboxes: adopt its list/active account
// so two open tabs cannot silently overwrite each other.
function applyRemoteAccounts(rawAccounts: unknown, rawActive: unknown): void {
  const nextAccounts = mailAccountsFromStorage(rawAccounts)
  const preferred = typeof rawActive === 'string' ? rawActive : activeId
  const nextActive = nextAccounts.some((account) => account.id === preferred)
    ? preferred
    : (nextAccounts[0]?.id ?? '')
  if (
    nextActive === activeId &&
    JSON.stringify(nextAccounts) === JSON.stringify(accounts)
  ) {
    return
  }
  const activeChanged = nextActive !== activeId
  accounts = nextAccounts
  activeId = nextActive
  if (activeChanged) {
    clearInboxState()
    setStatus(null)
    renderAll()
    const next = activeAccount()
    if (next) void readMailbox(next)
    return
  }
  renderAll()
}

browser.storage.onChanged.addListener((changes, areaName) => {
  if (!ready || areaName !== 'local') return
  const accountChange = changes[MAIL_ACCOUNTS_KEY]
  const activeChange = changes[MAIL_ACTIVE_KEY]
  if (!accountChange && !activeChange) return
  applyRemoteAccounts(
    accountChange ? accountChange.newValue : accounts,
    activeChange ? activeChange.newValue : activeId,
  )
})

function clearInboxState(): void {
  mails = []
  selectedId = ''
  body = null
  imagesShownFor = ''
  hasFetched = false
  loadFailed = false
  query = ''
  ui.search.value = ''
}

function selectAccount(account: MailAccount, forceFetch = false): void {
  const isActive = account.id === activeId
  if (isActive && !forceFetch) return
  if (isActive) {
    void persistAccounts()
    renderAccounts()
  } else {
    activeId = account.id
    clearInboxState()
    setStatus(null)
    void persistAccounts()
    renderAll()
  }
  const current = activeAccount()
  if (current) void readMailbox(current)
}

function forgetMailboxSecrets(id: string): void {
  try {
    void Promise.resolve(
      browser.runtime.sendMessage({ type: 'qa:mail-forget', payload: { accountId: id } }),
    ).catch(() => undefined)
  } catch {
    // removal still succeeds if the background is unavailable
  }
}

function removeAccount(id: string): void {
  const removed = accounts.find((account) => account.id === id)
  if (!removed) return
  const removingActive = removed.id === activeId
  accounts = removeMailAccount(accounts, removed.id)
  forgetMailboxSecrets(removed.id)
  if (!removingActive) {
    void persistAccounts()
    renderAccounts()
    return
  }
  const next = accounts[0] ?? null
  if (!next) abandonActiveRead()
  activeId = next?.id ?? ''
  clearInboxState()
  setStatus(null)
  void persistAccounts()
  renderAll()
  if (next) void readMailbox(next)
}

function addAccountFromForm(): void {
  if (creating) return
  const provider = selectedProvider()
  if (!provider.supportsCustomAddress) {
    showFormError(`${provider.label} assigns the address itself. Use New mailbox to create one.`)
    return
  }
  const raw = ui.address.value
  if (provider.provisionOnAdd) {
    const address = raw.trim()
    if (!address) {
      const example = provider.placeholder ? `, for example ${provider.placeholder}` : ''
      showFormError(`Enter a ${provider.label} address or local part${example}.`)
      ui.address.focus()
      return
    }
    void provisionMailbox(provider, address, 'connect')
    return
  }
  const address = normalizeMailAddress(provider.id, raw)
  if (!address) {
    const example = provider.placeholder ? `, for example ${provider.placeholder}` : ''
    showFormError(
      raw.trim()
        ? `That is not a valid ${provider.label} address. Use letters, numbers, or . _ + -${example}.`
        : `Enter a ${provider.label} address${example}.`,
    )
    ui.address.focus()
    return
  }
  clearFormError()
  const account = accountFromAddress(address, provider.id)
  if (!account) return
  ui.address.value = ''
  accounts = upsertMailAccount(accounts, account)
  selectAccount(account, true)
}

function createFailureMessage(raw: unknown, fallback: string): string {
  if (raw && typeof raw === 'object') {
    const value = raw as Record<string, unknown>
    const detail = typeof value.error === 'string' ? value.error.trim() : ''
    if (detail) return trimText(detail, 180)
    if (value.reason === 'busy') return 'Another mailbox task is still running. Wait a moment, then try again.'
    if (value.reason === 'unsupported') return 'This provider is not supported by the background yet.'
    if (value.reason === 'cancelled') return 'Mailbox creation was cancelled. Try again.'
  }
  return fallback
}

async function provisionMailbox(
  provider: MailProvider,
  address: string | undefined,
  kind: CreateKind,
): Promise<void> {
  if (creating) return
  creating = kind
  const token = ++createSeq
  clearFormError()
  renderProviderFields()
  try {
    const payload: MailCreateRequest =
      address === undefined ? { provider: provider.id } : { provider: provider.id, address }
    const raw = await withTimeout(
      Promise.resolve(browser.runtime.sendMessage({ type: 'qa:mail-create', payload })),
      CREATE_TIMEOUT_MS,
    )
    if (token !== createSeq || creating !== kind) return
    const value = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null
    const rawAddress =
      value && value.ok === true && typeof value.address === 'string' ? value.address.trim() : ''
    const account = rawAddress ? accountFromAddress(rawAddress, provider.id) : null
    if (!account) {
      showFormError(
        createFailureMessage(
          raw,
          rawAddress
            ? `The provider returned “${trimText(rawAddress, 60)}”, which is not a valid ${provider.label} address.`
            : `Could not create a ${provider.label} mailbox. Reload the extension and try again.`,
        ),
      )
      return
    }
    ui.address.value = ''
    clearFormError()
    accounts = upsertMailAccount(accounts, account)
    selectAccount(account, true)
  } catch (error) {
    if (token !== createSeq) return
    showFormError(`Could not create the ${provider.label} mailbox (${errorText(error)}). Try again.`)
  } finally {
    if (token === createSeq) {
      creating = null
      renderProviderFields()
    }
  }
}

/* Status actions */

function retryRead(): void {
  if (busy) return
  const account = activeAccount()
  if (!account) return
  void readMailbox(account)
}

function retryOpen(): void {
  if (busy) return
  const account = activeAccount()
  if (!account || !selectedId) return
  void readMailbox(account, selectedId)
}

async function openWebmail(): Promise<void> {
  const account = activeAccount()
  const provider = account ? mailProvider(account.provider) : null
  if (!account || !provider) return
  try {
    await browser.tabs.create({ url: provider.webmailUrl(account.address) })
  } catch (error) {
    setStatus({
      tone: 'error',
      title: 'Could not open webmail',
      detail: `The browser refused to open ${provider.label}. ${errorText(error)}`,
    })
  }
}

async function openAttribution(provider: MailProvider | null): Promise<void> {
  const attribution = provider?.attribution
  if (!attribution) return
  try {
    await browser.tabs.create({ url: attribution.url })
  } catch (error) {
    setStatus({
      tone: 'error',
      title: 'Could not open the provider link',
      detail: `The browser refused to open ${attribution.url}. ${errorText(error)}`,
    })
  }
}

function clearSearch(): void {
  query = ''
  ui.search.value = ''
  renderInboxHead()
  renderList()
  ui.search.focus()
}

function openMail(mail: MailSummary): void {
  const account = activeAccount()
  if (!account) return
  if (busy && busyMode === 'mail') return
  if (!busy && selectedId === mail.id && body && body.id === mail.id) return
  imagesShownFor = ''
  void readMailbox(account, mail.id)
}

/* Reading */

function clearWatchdog(): void {
  if (watchdog !== null) {
    window.clearTimeout(watchdog)
    watchdog = null
  }
}

function cancelRemote(requestId: string): void {
  if (!requestId) return
  try {
    void Promise.resolve(
      browser.runtime.sendMessage({ type: 'qa:mail-cancel', payload: { requestId } }),
    ).catch(() => undefined)
  } catch {
    // the read may already have settled
  }
}

// Invalidates any in-flight read and asks the background to close it. The late
// response still arrives but is dropped by the request token check.
function abandonActiveRead(): boolean {
  clearWatchdog()
  const requestId = activeRequestId
  activeRequestId = ''
  requestSeq += 1
  busy = false
  cancelling = false
  if (requestId) cancelRemote(requestId)
  return requestId !== ''
}

function cleanMails(raw: unknown): MailSummary[] {
  if (!Array.isArray(raw)) return []
  const list: MailSummary[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const entry = item as Record<string, unknown>
    if (typeof entry.id !== 'string' || !entry.id) continue
    list.push({
      id: entry.id,
      from: typeof entry.from === 'string' ? entry.from : '',
      subject: typeof entry.subject === 'string' ? entry.subject : '',
      time: typeof entry.time === 'string' ? entry.time : '',
      date: typeof entry.date === 'string' ? entry.date : '',
    })
  }
  return list
}

function cleanMailImages(raw: unknown): MailImage[] {
  if (!Array.isArray(raw)) return []
  const safeUrl = /^(?:https?:\/\/|data:image\/(?:png|jpe?g|gif|webp|bmp);base64,)/i
  const seen = new Set<string>()
  const images: MailImage[] = []
  for (const item of raw) {
    if (images.length >= MAIL_IMAGE_LIMIT) break
    if (!item || typeof item !== 'object') continue
    const entry = item as Record<string, unknown>
    if (typeof entry.url !== 'string') continue
    const url = entry.url.trim()
    if (!url || !safeUrl.test(url) || seen.has(url)) continue
    seen.add(url)
    const alt = typeof entry.alt === 'string' ? trimText(entry.alt, 200) : ''
    images.push(alt ? { url, alt } : { url })
  }
  return images
}

function parseReadResponse(raw: unknown): ReadOutcome | null {
  if (!raw || typeof raw !== 'object') return null
  const value = raw as Record<string, unknown>
  if (value.ok === true) {
    const mailRaw = value.mail && typeof value.mail === 'object' ? (value.mail as Record<string, unknown>) : null
    let mail: MailBody | null = null
    if (mailRaw && typeof mailRaw.id === 'string' && typeof mailRaw.text === 'string') {
      const images = cleanMailImages(mailRaw.images)
      mail =
        images.length > 0
          ? { id: mailRaw.id, text: mailRaw.text, images }
          : { id: mailRaw.id, text: mailRaw.text }
      const rawHtml = typeof mailRaw.html === 'string' ? mailRaw.html : ''
      if (rawHtml.trim()) mail.html = rawHtml.slice(0, MAIL_HTML_LIMIT)
    }
    return { ok: true, mails: cleanMails(value.mails), mail }
  }
  if (value.ok === false) {
    const reason = value.reason
    const known: MailReadFailureReason[] = ['captcha', 'timeout', 'cancelled', 'unsupported', 'busy']
    return {
      ok: false,
      error: typeof value.error === 'string' ? value.error : '',
      reason: known.includes(reason as MailReadFailureReason) ? (reason as MailReadFailureReason) : undefined,
    }
  }
  return null
}

async function stopRead(): Promise<void> {
  if (!busy || cancelling || !activeRequestId) return
  // A quick double-click on Fetch lands on Stop; do not cancel the fresh read.
  if (Date.now() - requestStartedAt < STOP_GUARD_MS) return
  const requestId = activeRequestId
  cancelling = true
  setStatus({ tone: 'loading', title: 'Stopping read…' })
  renderInboxHead()
  renderList()
  renderReader()
  try {
    await browser.runtime.sendMessage({ type: 'qa:mail-cancel', payload: { requestId } })
  } catch {
    if (requestId === activeRequestId) {
      cancelling = false
      setStatus({
        tone: 'error',
        title: 'Could not stop the read',
        detail: 'The cancel request did not reach the background. Wait for the read to finish, then try again.',
      })
      renderInboxHead()
      renderReader()
    }
  }
}

async function readMailbox(account: MailAccount, mailId?: string): Promise<void> {
  const superseded = abandonActiveRead()
  const token = ++requestSeq
  const requestId = `mail-${token}-${Date.now().toString(36)}`
  activeRequestId = requestId
  busy = true
  cancelling = false
  busyMode = mailId ? 'mail' : 'list'
  requestStartedAt = Date.now()
  loadFailed = false
  if (mailId) {
    imagesShownFor = ''
    selectedId = mailId
    body = null
  }
  setStatus(null)
  if (busyMode === 'list') {
    setStatus({
      tone: 'loading',
      title: hasFetched ? 'Refreshing inbox…' : 'Fetching inbox…',
      detail: account.address,
    })
  }
  renderInboxHead()
  renderList()
  renderReader()

  watchdog = window.setTimeout(() => {
    if (token !== requestSeq) return
    watchdog = null
    requestSeq += 1
    const staleId = activeRequestId
    activeRequestId = ''
    busy = false
    cancelling = false
    loadFailed = true
    if (staleId) cancelRemote(staleId)
    setStatus({
      tone: 'error',
      title: busyMode === 'mail' ? 'Message timed out' : 'Inbox fetch timed out',
      detail: 'The mailbox reader did not respond in time. Try again.',
      actions: [busyMode === 'mail' ? 'retry-open' : 'retry'],
    })
    renderAll()
  }, READ_TIMEOUT_MS)

  const request: MailReadRequest = {
    provider: account.provider,
    address: account.address,
    requestId,
  }
  if (mailId) request.mailId = mailId

  try {
    // Give the background a beat to release the cancelled read before asking
    // for the next one, so it does not bounce the new request as busy.
    if (superseded) await new Promise((resolve) => setTimeout(resolve, 150))
    if (token !== requestSeq) return
    if (cancelling) {
      setStatus(describeFailure({ error: '', reason: 'cancelled' }, !!mailId))
      return
    }
    const raw = (await browser.runtime.sendMessage({
      type: 'qa:mail-inbox',
      payload: request,
    })) as MailReadResponse | undefined
    if (token !== requestSeq) return
    clearWatchdog()
    const response = parseReadResponse(raw)
    if (!response) {
      loadFailed = true
      setStatus({
        tone: 'error',
        title: 'Unexpected response',
        detail: 'The mailbox reader returned an unreadable result. Reload the extension and try again.',
        actions: [mailId ? 'retry-open' : 'retry'],
      })
      return
    }
    if (!response.ok) {
      loadFailed = response.reason !== 'cancelled'
      setStatus(describeFailure(response, !!mailId))
      return
    }

    loadFailed = false
    hasFetched = true
    setStatus(null)
    if (mailId) {
      if (response.mails.length > 0) mails = response.mails
      selectedId = response.mail?.id ?? mailId
      body = response.mail
      if (imagesShownFor && imagesShownFor !== body?.id) imagesShownFor = ''
      if (!response.mail) {
        setStatus({
          tone: 'warn',
          title: 'Message could not be opened',
          detail: 'Select the message again to retry.',
        })
      }
      return
    }

    mails = response.mails
    if (response.mail) {
      if (selectedId !== response.mail.id) imagesShownFor = ''
      selectedId = response.mail.id
      body = response.mail
    } else if (mails.length === 0) {
      selectedId = ''
      body = null
      imagesShownFor = ''
    } else if (selectedId && !mails.some((mail) => mail.id === selectedId)) {
      selectedId = ''
      body = null
      imagesShownFor = ''
    } else if (body && body.id !== selectedId) {
      body = null
      imagesShownFor = ''
    }
  } catch (error) {
    if (token !== requestSeq) return
    clearWatchdog()
    loadFailed = true
    setStatus({
      tone: 'error',
      title: mailId ? 'Could not open message' : 'Could not fetch inbox',
      detail: `The mailbox reader did not answer (${errorText(error)}). Reload the extension and try again.`,
      actions: [mailId ? 'retry-open' : 'retry'],
    })
  } finally {
    if (token === requestSeq) {
      clearWatchdog()
      activeRequestId = ''
      busy = false
      cancelling = false
      renderAll()
    }
  }
}

/* Init */

function populateProviders(): void {
  ui.provider.replaceChildren(
    ...MAIL_PROVIDERS.map((provider) => {
      const option = document.createElement('option')
      option.value = provider.id
      option.textContent = provider.label
      return option
    }),
  )
  ui.provider.value = defaultMailProvider().id
  renderProviderFields()
}

async function init(): Promise<void> {
  populateProviders()
  let autoFetch: MailAccount | null = null

  try {
    const stored = await browser.storage.local.get([
      MAIL_ACCOUNTS_KEY,
      MAIL_ACTIVE_KEY,
      MAIL_LEGACY_LOGIN_KEY,
      MAIL_RAIL_COLLAPSED_KEY,
    ])
    railCollapsed = stored[MAIL_RAIL_COLLAPSED_KEY] === true
    let loaded = mailAccountsFromStorage(stored[MAIL_ACCOUNTS_KEY])
    const storedActive = typeof stored[MAIL_ACTIVE_KEY] === 'string' ? stored[MAIL_ACTIVE_KEY] : ''
    const legacyRaw = typeof stored[MAIL_LEGACY_LOGIN_KEY] === 'string' ? stored[MAIL_LEGACY_LOGIN_KEY] : ''

    const params = new URLSearchParams(location.search)
    const rawAddress = (params.get('address') ?? '').trim()
    const rawProvider = (params.get('provider') ?? '').trim().toLowerCase()
    let active: MailAccount | null = null
    let shouldPersist = false

    if (rawAddress) {
      try {
        history.replaceState(null, '', location.pathname)
      } catch {
        // history may be locked down; the query is harmless
      }
      const fromUrl = rawAddress.length <= ADDRESS_MAX ? accountFromAddress(rawAddress, rawProvider || null) : null
      if (fromUrl) {
        loaded = upsertMailAccount(loaded, fromUrl)
        active = fromUrl
        shouldPersist = true
      } else {
        const providerHint = rawProvider ? `${rawProvider} ` : ''
        showFormError(
          `The address in the link (${trimText(rawAddress, 48)}) is not a valid ${providerHint}mailbox address.`,
        )
      }
    }

    if (!active) {
      const storedAccount = loaded.find((account) => account.id === storedActive) ?? null
      const firstAccount = loaded[0] ?? null
      if (storedAccount) active = storedAccount
      else if (firstAccount) {
        active = firstAccount
        shouldPersist = true
      } else {
        const legacy = accountFromAddress(legacyRaw)
        if (legacy) {
          loaded = upsertMailAccount(loaded, legacy)
          active = legacy
          shouldPersist = true
        }
      }
    }

    accounts = loaded
    activeId = active?.id ?? ''
    if (shouldPersist) void persistAccounts()
    autoFetch = active
  } catch (error) {
    accounts = []
    activeId = ''
    railCollapsed = false
    setStatus({
      tone: 'error',
      title: 'Could not load saved mailboxes',
      detail: `Browser storage could not be read (${errorText(error)}). Reload the extension or open Mail again.`,
    })
  }

  renderAll()
  ui.shell.removeAttribute('inert')
  ready = true
  if (autoFetch) void readMailbox(autoFetch)
}

/* Events */

ui.accountForm.addEventListener('submit', (event) => {
  event.preventDefault()
  addAccountFromForm()
})

ui.addToggle.addEventListener('click', () => {
  const next = !railCollapsed
  setRailCollapsed(next)
  if (next) ui.railShow.focus()
})

ui.railShow.addEventListener('click', () => {
  setRailCollapsed(false)
  ui.addToggle.focus()
})

ui.address.addEventListener('input', () => {
  if (!ui.formError.hidden) clearFormError()
})

ui.provider.addEventListener('change', () => {
  if (!selectedProvider().supportsCustomAddress) ui.address.value = ''
  renderProviderFields()
  clearFormError()
})

ui.newMailbox.addEventListener('click', () => {
  if (creating) return
  void provisionMailbox(selectedProvider(), undefined, 'new')
})

ui.providerAttributionLink.addEventListener('click', (event) => {
  event.preventDefault()
  void openAttribution(selectedProvider())
})

ui.inboxAttribution.addEventListener('click', (event) => {
  event.preventDefault()
  const account = activeAccount()
  void openAttribution(account ? mailProvider(account.provider) : null)
})

ui.fetch.addEventListener('click', () => {
  if (busy) void stopRead()
  else retryRead()
})

ui.search.addEventListener('input', () => {
  query = ui.search.value
  renderInboxHead()
  renderList()
})

ui.search.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && (query || ui.search.value)) {
    event.preventDefault()
    clearSearch()
  }
})

ui.searchClear.addEventListener('click', clearSearch)
ui.topbarOpen.addEventListener('click', () => void openWebmail())
ui.openWebmail.addEventListener('click', () => void openWebmail())

narrowAccountsQuery.addEventListener('change', (event) => {
  if (!event.matches) {
    revealedActiveId = ''
    return
  }
  revealActiveAccount()
})

void init()
