import { browser } from 'wxt/browser'
import type {
  AutoConfig,
  AutoItem,
  ConsoleEntry,
  NetworkEntry,
  PageInfo,
  PageStats,
  RegisterPayload,
  RegisterResponse,
  StepEvent,
} from '../utils/types'
import { envOf } from '../utils/env'
import { appendQaValue } from '../utils/qa-insert'
import { autoName, AUTO_PROTOCOL, productPayload } from '../utils/product'

const MATCHES = ['https://linkreator.id/*', 'https://staging.linkreator.id/*']
const SOURCE = 'qa-linkreator'
const USER_CACHE_MS = 30_000
// The register API never times out on its own; an aborted fetch keeps the
// panel from sitting on "Creating account…" forever.
const REGISTER_TIMEOUT_MS = 15_000

let cachedUser: PageInfo['user'] = null
let cachedAt = 0
let cachedStats: PageStats | null = null
let statsCachedAt = 0
let autoStop = false
let qaField: HTMLElement | null = null

function pick(source: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = source[key]
    if (typeof value === 'string' && value) return value
    if (typeof value === 'number') return String(value)
  }
  return ''
}

function normalizePackage(value: string): string {
  const lower = value.toLowerCase()
  if (lower.includes('corporate')) return 'Corporate'
  if (lower.includes('starter')) return 'Starter'
  if (lower.includes('pro')) return 'Pro'
  if (lower.includes('free') || lower.includes('gratis')) return 'Free'
  return value
}

function packageNameOf(data: Record<string, unknown>): string {
  const direct = data.package
  if (typeof direct === 'string') return normalizePackage(direct)
  if (direct && typeof direct === 'object' && !Array.isArray(direct)) {
    const name = pick(direct as Record<string, unknown>, ['package_name', 'name', 'title'])
    if (name) return normalizePackage(name)
  }
  return normalizePackage(pick(data, ['package_name', 'sebari_package_name']))
}

function isVerifiedFlag(value: unknown): boolean {
  return value === true || value === 1 || value === '1' || value === 'true'
}

function flagOrNull(value: unknown): boolean | null {
  if (value === undefined || value === null || value === '') return null
  return isVerifiedFlag(value)
}

function kycOf(data: Record<string, unknown>): string {
  const status = String(data.kyc_approval_status ?? '').toLowerCase()
  if (status === 'rejected') return 'Rejected'
  if (status === 'approved' || status === 'verified' || isVerifiedFlag(data.kyc_verified)) return 'Verified'
  if (status === 'pending') return 'In Process'
  if (status) return 'Unverified'
  if (typeof data.kyc_verified === 'number' || typeof data.kyc_verified === 'boolean') {
    return isVerifiedFlag(data.kyc_verified) ? 'Verified' : 'Unverified'
  }
  return ''
}

function normalizeUser(raw: Record<string, unknown>): NonNullable<PageInfo['user']> {
  const nested = raw.user
  const data = nested && typeof nested === 'object' ? (nested as Record<string, unknown>) : raw
  return {
    id: pick(data, ['user_id', 'id']),
    name: pick(data, ['full_name', 'name', 'username']),
    email: pick(data, ['email']),
    emailVerified: isVerifiedFlag(data.email_verified),
    phone: pick(data, ['phone', 'phone_number', 'whatsapp', 'whatsapp_number', 'no_hp']),
    phoneVerified: isVerifiedFlag(data.phone_verified),
    accountVerified: isVerifiedFlag(data.account_verified),
    twoFaEnabled: flagOrNull(data.two_fa_login_enabled),
    physicalProductBanned: null,
    hasPhysicalProduct: null,
    package: packageNameOf(data),
    packageRemainingDays: null,
    packageExpiredAt: '',
    packageWithdrawalLimit: null,
    kyc: kycOf(data),
  }
}

function localUser(): PageInfo['user'] {
  for (const key of ['userData', 'user']) {
    let raw: string | null = null
    try {
      raw = localStorage.getItem(key)
    } catch {
      // sandboxed or storage-blocked document
      return null
    }
    if (!raw) continue
    try {
      const user = normalizeUser(JSON.parse(raw) as Record<string, unknown>)
      if (user.id || user.email || user.name) return user
    } catch {
      // ignore malformed storage values
    }
  }
  return null
}

async function getJson(path: string): Promise<unknown | null> {
  try {
    const response = await fetch(path, {
      credentials: 'include',
      headers: { 'Request-From': 'user' },
    })
    if (!response.ok) return null
    const json = (await response.json()) as { status?: number; data?: unknown }
    if (typeof json.status === 'number' && json.status >= 300) return null
    return json.data ?? json
  } catch {
    return null
  }
}

function packageFromResponse(value: unknown): string {
  if (Array.isArray(value)) {
    for (const item of value) {
      if (item && typeof item === 'object') {
        const name = packageNameOf(item as Record<string, unknown>)
        if (name) return name
      }
    }
    return ''
  }
  if (value && typeof value === 'object') return packageNameOf(value as Record<string, unknown>)
  return ''
}

type PackageDetails = {
  name: string
  remainingDays: number | null
  expiredAt: string
  withdrawalLimit: number | null
}

function packageDetailsOf(value: unknown): PackageDetails | null {
  if (!recordOf(value) && !Array.isArray(value)) return null
  const expiredAt = findValue(value, 'Time') ?? findValue(value, 'expired_at')
  return {
    name: packageFromResponse(value),
    remainingDays: toNumber(findValue(value, 'remaining_days')),
    expiredAt: typeof expiredAt === 'string' ? expiredAt : '',
    withdrawalLimit: toNumber(findValue(value, 'max_withdrawal_frequency_per_day')),
  }
}

async function fetchPackage(userId: string): Promise<PackageDetails | null> {
  if (!userId) return null
  return packageDetailsOf(await getJson(`/api/user/${userId}/package`))
}

async function fetchKyc(): Promise<string> {
  const data = await getJson('/api/user/kyc/status')
  if (!data || typeof data !== 'object' || Array.isArray(data)) return ''
  return kycOf(data as Record<string, unknown>)
}

type ProductStatus = {
  physicalProductBanned: boolean | null
  hasPhysicalProduct: boolean | null
}

async function fetchProductStatus(): Promise<ProductStatus | null> {
  const data = recordOf(await getJson('/api/user/product/status'))
  if (!data) return null
  return {
    physicalProductBanned: flagOrNull(data.is_physical_product_banned),
    hasPhysicalProduct: flagOrNull(data.has_physical_product),
  }
}

function recordOf(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function findValue(data: unknown, key: string, depth = 3): unknown {
  const record = recordOf(data)
  if (record) {
    if (key in record) return record[key]
    if (depth > 0) {
      for (const value of Object.values(record)) {
        const found = findValue(value, key, depth - 1)
        if (found !== undefined) return found
      }
    }
    return undefined
  }
  if (Array.isArray(data) && depth > 0) {
    for (const item of data) {
      const found = findValue(item, key, depth - 1)
      if (found !== undefined) return found
    }
  }
  return undefined
}

function toNumber(value: unknown): number | null {
  if (value === undefined || value === null || value === '') return null
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

function numberOf(data: Record<string, unknown> | null, key: string): number {
  const value = data?.[key]
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string') {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) return parsed
  }
  return 0
}

function numberList(data: Record<string, unknown> | null, key: string): number[] | null {
  const value = data?.[key]
  if (typeof value === 'number') return [value]
  if (!Array.isArray(value)) return null
  return value
    .map((item) => (typeof item === 'number' ? item : Number(item)))
    .filter((item) => Number.isFinite(item))
}

// /api/credit/{id} returns rows of { product_type, total_credit }.
function creditsOf(value: unknown): Record<string, number> | null {
  const credits: Record<string, number> = {}
  if (Array.isArray(value)) {
    for (const item of value) {
      const row = recordOf(item)
      const type = row?.product_type
      const amount = toNumber(row?.total_credit)
      if (typeof type === 'string' && amount !== null) {
        credits[type.toLowerCase().replace(/[\s-]+/g, '_')] = amount
      }
    }
    return Object.keys(credits).length ? credits : null
  }

  // Keep the old keyed-object shape working for older API builds.
  const raw = recordOf(recordOf(value)?.total_credit)
  if (!raw) return null
  for (const [key, amount] of Object.entries(raw)) {
    credits[key.toLowerCase().replace(/[\s-]+/g, '_')] = toNumber(amount) ?? 0
  }
  return credits
}

async function fetchStats(userId: string): Promise<PageStats | null> {
  if (!userId) return null
  if (Date.now() - statsCachedAt < USER_CACHE_MS) return cachedStats

  const [status, balance, withdrawal, summary, credit] = await Promise.all([
    getJson('/api/user/dashboard/status'),
    getJson(`/api/user/${userId}/balance`),
    getJson('/api/user/withdrawal/status'),
    getJson('/api/user/transaction/summary'),
    getJson(`/api/credit/${userId}`),
  ])
  const statusData = recordOf(status)
  const balanceData = recordOf(balance)
  const withdrawalData = recordOf(withdrawal)
  const summaryData = recordOf(summary)
  const credits = creditsOf(credit)
  if (!statusData && !balanceData && !withdrawalData && !summaryData && !credits) return null

  cachedStats = {
    totalProduct: numberOf(statusData, 'total_product'),
    totalSubdomain: numberOf(statusData, 'total_subdomain'),
    totalLandingPage:
      numberOf(statusData, 'total_landing_page_custom') +
      numberOf(statusData, 'total_landing_page_template'),
    totalCreatorLink: numberOf(statusData, 'total_landing_page_creator_link'),
    totalOwnedGroupChat: numberOf(statusData, 'total_owned_group_chat'),
    totalPaidGroupChat: numberOf(statusData, 'total_paid_group_chat'),
    totalPaidCourse: numberOf(statusData, 'total_paid_course'),
    totalAffiliateTransaction: numberOf(statusData, 'total_affiliate_transaction'),
    totalSellerPaidTransaction: numberOf(summaryData, 'total_seller_paid_transaction'),
    totalSellerPendingTransaction: numberOf(summaryData, 'total_seller_pending_transaction'),
    totalSellerExpiredTransaction: numberOf(summaryData, 'total_seller_expired_transaction'),
    totalAffiliatePaidTransaction: numberOf(summaryData, 'total_affiliate_paid_transaction'),
    totalAffiliatePendingTransaction: numberOf(summaryData, 'total_affiliate_pending_transaction'),
    totalAffiliateExpiredTransaction: numberOf(summaryData, 'total_affiliate_expired_transaction'),
    totalDirectPaymentPaidTransaction: numberOf(summaryData, 'total_direct_payment_paid_transaction'),
    totalDirectPaymentPendingTransaction: numberOf(summaryData, 'total_direct_payment_pending_transaction'),
    totalDirectPaymentExpiredTransaction: numberOf(summaryData, 'total_direct_payment_expired_transaction'),
    tokenCsAiPro: credits?.waba ?? 0,
    tokenDigital: credits?.digital ?? 0,
    tokenEvent: credits?.event ?? 0,
    tokenAppointment: credits?.appointment ?? 0,
    tokenGroupChat: credits?.group_chat ?? 0,
    tokenOnlineCourse: credits?.course ?? 0,
    balance: numberOf(balanceData, 'balance'),
    pendingBalance: numberOf(balanceData, 'pending_balance'),
    remainingWithdrawalLimit: numberOf(withdrawalData, 'remaining_withdrawal_limit_per_day'),
    autoWithdrawalEnabled: flagOrNull(withdrawalData?.auto_withdrawal_enabled),
    autoWithdrawalMode: String(withdrawalData?.auto_withdrawal_mode ?? ''),
    autoWithdrawalHours: numberList(withdrawalData, 'auto_withdrawal_hours'),
    autoWithdrawalMinAmount: toNumber(withdrawalData?.auto_withdrawal_min_amount),
  }
  statsCachedAt = Date.now()
  return cachedStats
}

async function fetchUser(): Promise<PageInfo['user']> {
  if (Date.now() - cachedAt < USER_CACHE_MS) return cachedUser

  const profile = await getJson('/api/user/profile')
  if (!profile || typeof profile !== 'object' || Array.isArray(profile)) {
    cachedUser = localUser()
    cachedAt = Date.now()
    return cachedUser
  }

  const user = normalizeUser(profile as Record<string, unknown>)
  const [kyc, pkg, product] = await Promise.all([
    fetchKyc(),
    fetchPackage(user.id),
    fetchProductStatus(),
  ])
  if (kyc) user.kyc = kyc
  if (pkg) {
    if (pkg.name) user.package = pkg.name
    user.packageRemainingDays = pkg.remainingDays
    user.packageExpiredAt = pkg.expiredAt
    user.packageWithdrawalLimit = pkg.withdrawalLimit
  }
  if (product) {
    user.physicalProductBanned = product.physicalProductBanned
    user.hasPhysicalProduct = product.hasPhysicalProduct
  }

  cachedUser = user
  cachedAt = Date.now()
  return cachedUser
}

function readPage(user: PageInfo['user'], stats: PageStats | null, browserVersion: string | null): PageInfo {
  return {
    url: location.href,
    env: envOf(location.href),
    viewport: { width: window.innerWidth, height: window.innerHeight },
    userAgent: navigator.userAgent,
    browserVersion,
    user,
    stats,
  }
}

type UaBrand = { brand: string; version: string }

let exactVersion: string | null | undefined

// The UA string freezes the version to the major number, so ask the client
// hints for the real build. Resolves once per page load.
async function readBrowserVersion(): Promise<string | null> {
  if (exactVersion !== undefined) return exactVersion
  const uaData = (navigator as Navigator & {
    userAgentData?: { getHighEntropyValues(keys: string[]): Promise<{ fullVersionList?: UaBrand[] }> }
  }).userAgentData
  exactVersion = null
  if (uaData) {
    try {
      const values = await uaData.getHighEntropyValues(['fullVersionList'])
      const brands = values.fullVersionList ?? []
      const brand = brands.find((item) => !/not.?a.?brand/i.test(item.brand)) ?? brands[0]
      exactVersion = brand ? `${brand.brand} ${brand.version}` : null
    } catch {
      exactVersion = null
    }
  }
  return exactVersion
}

function describeElement(element: Element | null): string {
  if (!element) return ''
  const text = (element.getAttribute('aria-label') || element.textContent || '')
    .replace(/\s+/g, ' ')
    .trim()
  const tag = element.tagName.toLowerCase()
  const label = text ? ` "${text.slice(0, 80)}"` : ''
  return `<${tag}>${label}`
}

async function sendPage(): Promise<void> {
  const [user, browserVersion] = await Promise.all([fetchUser(), readBrowserVersion()])
  const stats = user?.id ? await fetchStats(user.id) : null
  void browser.runtime
    .sendMessage({ type: 'qa:page', payload: readPage(user, stats, browserVersion) })
    .catch(() => undefined)
}

async function refreshPage(): Promise<PageInfo> {
  cachedUser = null
  cachedAt = 0
  cachedStats = null
  statsCachedAt = 0
  const [user, browserVersion] = await Promise.all([fetchUser(), readBrowserVersion()])
  const stats = user?.id ? await fetchStats(user.id) : null
  return readPage(user, stats, browserVersion)
}

function sendStep(step: StepEvent): void {
  void browser.runtime.sendMessage({ type: 'qa:step', payload: step }).catch(() => undefined)
}

function sendConsole(entry: ConsoleEntry): void {
  void browser.runtime.sendMessage({ type: 'qa:console', payload: entry }).catch(() => undefined)
}

const AUTO_DELAY_MS = 300

// /api/file stores uploads per storage type; 3 is the site's ProductDetail,
// used for product images and the event logo. 4 is ProductDigital.
const PRODUCT_IMAGE_STORAGE = 3
const DIGITAL_FILE_STORAGE = 4
const COURSE_INSTRUCTOR_STORAGE = 11
const COURSE_LOGO_STORAGE = 15

// The API writes the filename to storage, so use the same extensions the site
// uses rather than raw MIME subtypes such as "svg+xml" or "vnd.microsoft.icon".
const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
  'image/tiff': 'tiff',
  'image/vnd.microsoft.icon': 'ico',
  'image/x-icon': 'ico',
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

// The panel hands a picked file over as a data URL; the product API only
// accepts files already in the site's storage, so upload it here first.
async function uploadFile(
  dataUrl: string,
  fileName: string,
  storageType: number,
): Promise<string> {
  const blob = await (await fetch(dataUrl)).blob()
  const form = new FormData()
  form.append('is_chunk', '0')
  form.append('storage_type', String(storageType))
  // Keep the extension for picked files that only carry a name; the site uses
  // it when writing the upload to its bucket.
  const mime = /^data:([^;,]+)/.exec(dataUrl)?.[1] ?? ''
  const ext = EXTENSIONS[mime] ?? mime.split('/')[1]?.replace(/\+.*$/, '') ?? ''
  const renamed = fileName.includes('.') || !ext ? fileName : `${fileName}.${ext}`
  // The site prefixes a random id so uploads with the same name do not collide.
  form.append('file', blob, `${Math.random().toString(36).slice(2, 12)}_${renamed}`)
  const response = await fetch('/api/file', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Request-From': 'user' },
    body: form,
  })
  const json = (await response.json().catch(() => null)) as {
    status?: number
    message?: string
    data?: unknown
  } | null
  const url = typeof json?.data === 'string' ? json.data : ''
  if (!response.ok || (typeof json?.status === 'number' && json.status >= 300) || !url) {
    throw new Error(json?.message || `Upload failed (status ${json?.status ?? response.status})`)
  }
  return url
}

async function uploadDigitalFile(config: AutoConfig): Promise<string> {
  if (config.digitalSource !== 'upload' || !config.digitalLink.startsWith('data:')) {
    return config.digitalLink
  }
  return uploadFile(config.digitalLink, config.digitalFileName || 'file', DIGITAL_FILE_STORAGE)
}

// Product images (including the event logo, group chat photo, and donation
// cover) must live in the site's storage. The create API rejects the picked
// data URL with 400, so upload it first and send the returned URL. Courses
// upload their image inside prepareCourse.
async function prepareImage(config: AutoConfig): Promise<AutoConfig> {
  if (config.type === 'course') return config
  if (!config.imageUrl.startsWith('data:image/')) return config
  const imageUrl = await uploadFile(config.imageUrl, 'product-image', PRODUCT_IMAGE_STORAGE)
  return { ...config, imageUrl }
}

// A course needs its instructor and certificate logo in the site's storage
// before the product itself can be created.
async function prepareCourse(config: AutoConfig): Promise<AutoConfig> {
  const photo = config.instructorPhoto.startsWith('data:')
    ? await uploadFile(config.instructorPhoto, 'instructor', COURSE_INSTRUCTOR_STORAGE)
    : config.instructorPhoto
  const logo = config.imageUrl.startsWith('data:')
    ? await uploadFile(config.imageUrl, 'certificate-logo', COURSE_LOGO_STORAGE)
    : config.imageUrl
  const response = await fetch('/api/course/instructor', {
    method: 'POST',
    credentials: 'include',
    // The site's endpoint only reads form-encoded bodies; JSON creates an
    // instructor the product page cannot resolve.
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Request-From': 'user',
    },
    body: new URLSearchParams({
      name: config.instructorName.trim(),
      biography: config.instructorBio.trim(),
      photo,
    }),
  })
  const json = (await response.json().catch(() => null)) as {
    status?: number
    message?: string
    data?: unknown
  } | null
  const instructorId = Number(recordOf(json?.data)?.instructor_id)
  if (
    !response.ok ||
    (typeof json?.status === 'number' && json.status >= 300) ||
    !Number.isFinite(instructorId) ||
    instructorId <= 0
  ) {
    throw new Error(json?.message || `Instructor failed (status ${json?.status ?? response.status})`)
  }
  return { ...config, imageUrl: logo, instructorId }
}

async function createProduct(
  userId: string,
  name: string,
  config: AutoConfig,
  index: number,
): Promise<AutoItem> {
  try {
    const response = await fetch('/api/product-catalog/data', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', 'Request-From': 'user' },
      body: JSON.stringify(productPayload(userId, name, config)),
    })
    const json = (await response.json().catch(() => null)) as {
      status?: number
      message?: string
      data?: { type?: string; product?: { id?: number } }
    } | null
    const id = json?.data?.product?.id
    if (!response.ok || json?.status !== 200 || typeof id !== 'number') {
      const failure = json?.message || 'Request failed'
      return {
        index,
        name,
        ok: false,
        error: `${failure} (status ${json?.status ?? response.status})`,
      }
    }
    const createdType = json?.data?.type
    if (createdType && createdType !== config.type) {
      return {
        index,
        name,
        ok: false,
        error: `Created as "${createdType}" instead of "${config.type}". Reload the page and try again.`,
      }
    }
    return { index, name, ok: true, id }
  } catch (error) {
    return { index, name, ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}

// The register API only reads form-encoded bodies, like the site's own signup.
// Staging only: this fetch is same-origin, so a production page would create a
// real production account.
async function registerAccount(payload: RegisterPayload): Promise<RegisterResponse> {
  if (envOf(location.href) !== 'staging') {
    return { ok: false, error: 'Account creation is staging only.' }
  }
  try {
    const response = await fetch('/api/register', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Request-From': 'user',
      },
      body: new URLSearchParams({
        name: payload.name.trim(),
        email: payload.email.trim(),
        password: payload.password,
        phone: payload.phone.trim(),
      }),
      signal: AbortSignal.timeout(REGISTER_TIMEOUT_MS),
    })
    const json = (await response.json().catch(() => null)) as {
      status?: number
      message?: string
      data?: unknown
    } | null
    const data = recordOf(json?.data)
    const userId = Number(data?.user_id)
    if (
      !response.ok ||
      (typeof json?.status === 'number' && json.status >= 300) ||
      !Number.isFinite(userId) ||
      userId <= 0
    ) {
      return {
        ok: false,
        error: json?.message || `Register failed (status ${json?.status ?? response.status})`,
      }
    }
    return {
      ok: true,
      userId,
      email: typeof data?.email === 'string' ? data.email : payload.email.trim(),
    }
  } catch (error) {
    if (error instanceof Error && error.name === 'TimeoutError') {
      return {
        ok: false,
        error: 'The register API did not answer in 15 seconds. Try again.',
      }
    }
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}

async function runAutoCreate(configs: AutoConfig[]): Promise<void> {
  autoStop = false
  const user = await fetchUser()
  const userId = user?.id ?? ''
  let error: string | undefined
  let running = 1

  if (!userId) {
    error = 'Not signed in to Linkreator.'
  } else {
    const status = recordOf(await getJson('/api/user/dashboard/status'))
    running = numberOf(status, 'total_product') + 1
  }

  for (const config of configs) {
    if (error || autoStop) break
    let prepared = config
    try {
      prepared = { ...config, digitalLink: await uploadDigitalFile(config) }
      prepared = await prepareImage(prepared)
      if (prepared.type === 'course') prepared = await prepareCourse(prepared)
    } catch (uploadError) {
      const name = autoName(config.prefix, running)
      running += config.count
      await browser.runtime.sendMessage({
        type: 'qa:auto-progress',
        payload: {
          index: 1,
          name,
          ok: false,
          error: uploadError instanceof Error ? uploadError.message : String(uploadError),
        },
      })
      continue
    }

    for (let index = 1; index <= prepared.count; index++) {
      if (autoStop) break
      const name = autoName(prepared.prefix, running++)
      const item = await createProduct(userId, name, prepared, index)
      await browser.runtime.sendMessage({ type: 'qa:auto-progress', payload: item })
      if (!item.ok) break
      if (index < prepared.count) await sleep(AUTO_DELAY_MS)
    }
    if (configs.length > 1) await sleep(AUTO_DELAY_MS)
  }

  statsCachedAt = 0
  await browser.runtime.sendMessage({ type: 'qa:auto-finished', payload: { error } })
  void sendPage()
}

function insertQaValue(value: string): boolean {
  const field = qaField
  if (!field?.isConnected) return false
  field.focus()

  if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
    if (field.disabled || field.readOnly) return false
    const text =
      field instanceof HTMLInputElement && field.type === 'number'
        ? value.replace(/[^\d.-]/g, '')
        : value
    const next = appendQaValue(field.value, text)
    // Native setter so React/Vue controlled inputs see the change.
    const proto =
      field instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype
    Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(field, next)
  } else if (field.isContentEditable) {
    field.textContent = appendQaValue(field.textContent ?? '', value)
  } else {
    return false
  }

  field.dispatchEvent(new Event('input', { bubbles: true }))
  field.dispatchEvent(new Event('change', { bubbles: true }))
  return true
}

export default defineContentScript({
  matches: MATCHES,
  runAt: 'document_idle',

  main() {
    void sendPage()
    void browser.runtime.sendMessage({ type: 'qa:auto-ready' }).catch(() => undefined)

    browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      const type = (message as { type?: string } | null)?.type
      if (type === 'qa:auto-ping') {
        sendResponse({ ok: true, protocol: AUTO_PROTOCOL })
        return
      }
      if (type === 'qa:auto-run') {
        const configs = (message as { payload?: { configs?: AutoConfig[] } }).payload?.configs
        void runAutoCreate(Array.isArray(configs) ? configs : [])
        sendResponse({ ok: true })
        return
      }
      if (type === 'qa:auto-stop') {
        autoStop = true
        sendResponse({ ok: true })
        return
      }
      if (type === 'qa:insert-value') {
        const value = (message as { payload?: { value?: unknown } }).payload?.value
        sendResponse({ ok: typeof value === 'string' && insertQaValue(value) })
        return
      }
      if (type === 'qa:register') {
        const payload = (message as { payload?: RegisterPayload }).payload
        if (!payload) {
          sendResponse({ ok: false, error: 'Account details are missing.' })
          return
        }
        void registerAccount(payload).then(sendResponse)
        return true
      }
      if (type !== 'qa:refresh') return
      void refreshPage().then(sendResponse)
      return true
    })

    // Device mode and window resizes change the tested viewport, not the panel.
    let resizeTimer = 0
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer)
      resizeTimer = window.setTimeout(() => void sendPage(), 300)
    })

    document.addEventListener(
      'contextmenu',
      (event) => {
        const target = event.target instanceof Element ? event.target : null
        qaField =
          target?.closest<HTMLElement>(
            'input, textarea, [contenteditable]:not([contenteditable="false"])',
          ) ?? null
      },
      true,
    )

    document.addEventListener(
      'click',
      (event) => {
        const target = event.target instanceof Element ? event.target : null
        const clickable = target?.closest('a, button, [role="button"], input[type="submit"], label')
        if (!clickable) return
        sendStep({ at: Date.now(), kind: 'click', label: `Click ${describeElement(clickable)}` })
      },
      true,
    )

    document.addEventListener(
      'change',
      (event) => {
        const target = event.target
        if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement)) return
        const isSecret = target instanceof HTMLInputElement && target.type === 'password'
        const name = target.getAttribute('name') || target.getAttribute('placeholder') || target.tagName.toLowerCase()
        const value = isSecret ? '***' : target.value.slice(0, 80)
        sendStep({ at: Date.now(), kind: 'input', label: `Fill ${name} = ${value || '(empty)'}` })
      },
      true,
    )

    window.addEventListener('message', (event) => {
      if (event.source !== window || !event.data || event.data.source !== SOURCE) return
      const { type, payload } = event.data as { type?: string; payload?: unknown }
      if (!payload || typeof payload !== 'object') return

      if (type === 'console') {
        const entry = payload as ConsoleEntry
        if (typeof entry.message !== 'string') return
        sendConsole({
          at: typeof entry.at === 'number' ? entry.at : Date.now(),
          level:
            entry.level === 'warn' || entry.level === 'info' || entry.level === 'log'
              ? entry.level
              : 'error',
          message: entry.message.slice(0, 1000),
        })
      }

      if (type === 'route') {
        void sendPage()
        sendStep({ at: Date.now(), kind: 'route', label: `Open ${location.pathname}` })
      }

      if (type === 'http') {
        const entry = payload as NetworkEntry
        if (typeof entry.url !== 'string' || typeof entry.method !== 'string') return
        const headers = (value: unknown): [string, string][] =>
          Array.isArray(value)
            ? value
                .filter(
                  (item): item is [string, string] =>
                    Array.isArray(item) &&
                    typeof item[0] === 'string' &&
                    typeof item[1] === 'string',
                )
                .slice(0, 60)
            : []
        void browser.runtime.sendMessage({
          type: 'qa:http',
          payload: {
            at: typeof entry.at === 'number' ? entry.at : Date.now(),
            method: entry.method.slice(0, 10),
            url: entry.url.slice(0, 2000),
            status: typeof entry.status === 'number' ? entry.status : 0,
            durationMs: typeof entry.durationMs === 'number' ? entry.durationMs : 0,
            type: entry.type === 'xhr' ? 'xhr' : entry.type === 'fetch' ? 'fetch' : undefined,
            error: typeof entry.error === 'string' ? entry.error.slice(0, 500) : undefined,
            requestBody: typeof entry.requestBody === 'string' ? entry.requestBody.slice(0, 20000) : undefined,
            responseBody:
              typeof entry.responseBody === 'string' ? entry.responseBody.slice(0, 20000) : undefined,
            requestHeaders: headers(entry.requestHeaders),
            responseHeaders: headers(entry.responseHeaders),
          } satisfies NetworkEntry,
        }).catch(() => undefined)
      }
    })
  },
})
