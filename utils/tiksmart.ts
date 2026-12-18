import type { TiksmartPackage, TiksmartProfile, TiksmartShopeeStatus } from './types'

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function flag(value: unknown): boolean {
  return value === true || value === 1 || value === '1' || value === 'true'
}

function finiteNumber(value: unknown): number | null {
  if (value == null || value === '') return null
  const result = Number(value)
  return Number.isFinite(result) ? result : null
}

function envelopeData(value: unknown): Record<string, unknown> | null {
  const envelope = record(value)
  if (!envelope) return null
  const status = envelope.status
  if (status != null && status !== '' && Number(status) >= 300) return null
  return record(envelope.data)
}

function pickPackageRecord(value: unknown): Record<string, unknown> | null {
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = pickPackageRecord(item)
      if (found) return found
    }
    return null
  }
  const obj = record(value)
  if (!obj) return null
  if (
    'name' in obj ||
    'package_name' in obj ||
    'price_monthly' in obj ||
    'is_bundle' in obj ||
    'allowed_dashboard_number' in obj ||
    'limit_account_binding' in obj ||
    'remaining_days' in obj
  ) {
    return obj
  }
  for (const key of ['package', 'packages', 'current_package', 'data', 'items', 'result']) {
    if (!(key in obj)) continue
    const found = pickPackageRecord(obj[key])
    if (found) return found
  }
  return null
}

function hasPackageFields(obj: Record<string, unknown>): boolean {
  return (
    'name' in obj ||
    'package_name' in obj ||
    'price_monthly' in obj ||
    'is_bundle' in obj ||
    'allowed_dashboard_number' in obj ||
    'limit_account_binding' in obj ||
    'remaining_days' in obj
  )
}

type PackageParts = { pkg: Record<string, unknown>; outer: Record<string, unknown> | null }

function findPackageParts(value: unknown): PackageParts | null {
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findPackageParts(item)
      if (found) return found
    }
    return null
  }
  const obj = record(value)
  if (!obj) return null
  // The package endpoint wraps the plan in `data.package`; check that before
  // treating the subscription object's own limit_account_binding as the plan.
  if ('package' in obj) {
    const pkg = pickPackageRecord(obj.package)
    if (pkg) return { pkg, outer: obj }
  }
  if (hasPackageFields(obj)) return { pkg: obj, outer: obj }
  for (const key of ['packages', 'current_package', 'data', 'items', 'result']) {
    if (!(key in obj)) continue
    const found = findPackageParts(obj[key])
    if (found) return found
  }
  return null
}

export function parseTiksmartProfile(value: unknown): TiksmartProfile | null {
  const data = envelopeData(value)
  if (!data) return null
  if (data.user_id == null || data.user_id === '') return null

  const trial = record(data.free_trial_expired_at)
  const trialTime =
    typeof data.free_trial_expired_at === 'string'
      ? data.free_trial_expired_at
      : text(trial?.Time ?? trial?.time)

  return {
    userId: String(data.user_id),
    name: text(data.name),
    email: text(data.email),
    emailVerified: flag(data.email_verified),
    phone: data.phone == null ? '' : String(data.phone),
    phoneVerified: flag(data.phone_verified),
    freeTrialExpiredAt: trialTime,
    freeTrialValid: flag(trial?.Valid ?? trial?.valid),
  }
}

export function parseTiksmartPackage(value: unknown): TiksmartPackage | null {
  const envelope = record(value)
  if (!envelope) return null
  const status = envelope.status
  if (status != null && status !== '' && Number(status) >= 300) return null
  const parts = findPackageParts('data' in envelope ? envelope.data : envelope)
  if (!parts) return null
  const { pkg, outer } = parts

  const dashboard = pkg.allowed_dashboard_number ?? pkg.allowed_dashboard_numbers
  const allowedDashboardNumber = Array.isArray(dashboard)
    ? dashboard.map((item) => String(item)).join(',')
    : dashboard == null
      ? ''
      : String(dashboard)

  return {
    name: text(pkg.name ?? pkg.package_name),
    isBundle: flag(pkg.is_bundle),
    priceMonthly: finiteNumber(pkg.price_monthly),
    priceYearly: finiteNumber(pkg.price_yearly),
    allowedDashboardNumber,
    limitAccountBinding: finiteNumber(pkg.limit_account_binding ?? outer?.limit_account_binding),
    remainingDays: finiteNumber(outer?.remaining_days ?? pkg.remaining_days),
  }
}

export function parseTiksmartShopeeStatus(value: unknown): TiksmartShopeeStatus | null {
  const envelope = record(value)
  if (!envelope) return null
  const status = envelope.status
  if (status != null && status !== '' && Number(status) >= 300) return null
  // Tolerate a direct product object when the response omits the data envelope.
  const data = 'data' in envelope ? record(envelope.data) : envelope
  if (!data) return null
  if (data.product_id == null || data.product_id === '') return null

  const expired = record(data.expired_at)
  const expiredAt =
    typeof data.expired_at === 'string' ? data.expired_at : text(expired?.Time ?? expired?.time)

  return {
    productId: String(data.product_id),
    expiredAt,
    expiredValid: flag(expired?.Valid ?? expired?.valid),
    isExpired: flag(data.is_expired),
  }
}

export function tiksmartRemainingDays(
  expiredAt: string,
  isExpired = false,
  now = Date.now(),
): number | null {
  const expiresAt = Date.parse(expiredAt)
  if (!Number.isFinite(expiresAt)) return null
  if (isExpired || expiresAt <= now) return 0
  return Math.ceil((expiresAt - now) / 86_400_000)
}

export function tiksmartPackageLabel(pkg: TiksmartPackage): string {
  if (!pkg.name.trim()) return ''
  return pkg.isBundle ? `${pkg.name} + Shopeasytools` : pkg.name
}
