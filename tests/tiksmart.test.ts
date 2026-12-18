import assert from 'node:assert/strict'
import { envOf } from '../utils/env.ts'
import {
  parseTiksmartPackage,
  parseTiksmartProfile,
  parseTiksmartShopeeStatus,
  tiksmartPackageLabel,
  tiksmartRemainingDays,
} from '../utils/tiksmart.ts'

const profileEnvelope = {
  status: 'success',
  data: {
    user_id: 141259,
    name: 'QA MEA - Cahaya Satu',
    email: 'cahayoyo@gmail.com',
    email_verified: 1,
    phone: '6281284605363',
    phone_verified: 1,
    free_trial_expired_at: { Time: '0001-01-01T00:00:00Z', Valid: false },
  },
}

assert.deepEqual(parseTiksmartProfile(profileEnvelope), {
  userId: '141259',
  name: 'QA MEA - Cahaya Satu',
  email: 'cahayoyo@gmail.com',
  emailVerified: true,
  phone: '6281284605363',
  phoneVerified: true,
  freeTrialExpiredAt: '0001-01-01T00:00:00Z',
  freeTrialValid: false,
})

assert.deepEqual(
  parseTiksmartProfile({
    data: {
      user_id: '77',
      name: 'Trial User',
      email: 'trial@example.com',
      email_verified: '1',
      phone: 6281200000,
      phone_verified: true,
      free_trial_expired_at: { Time: '2026-12-31T23:59:59Z', Valid: true },
    },
  }),
  {
    userId: '77',
    name: 'Trial User',
    email: 'trial@example.com',
    emailVerified: true,
    phone: '6281200000',
    phoneVerified: true,
    freeTrialExpiredAt: '2026-12-31T23:59:59Z',
    freeTrialValid: true,
  },
)

assert.equal(
  parseTiksmartProfile({
    data: {
      user_id: 5,
      email_verified: 0,
      phone_verified: '0',
      free_trial_expired_at: { Time: '0001-01-01T00:00:00Z', Valid: false },
    },
  })?.emailVerified,
  false,
)
assert.equal(
  parseTiksmartProfile({ data: { user_id: 5, email_verified: 'true' } })?.emailVerified,
  true,
)

assert.equal(parseTiksmartProfile(null), null)
assert.equal(parseTiksmartProfile({}), null)
assert.equal(parseTiksmartProfile({ data: null }), null)
assert.equal(parseTiksmartProfile({ data: {} }), null)
assert.equal(parseTiksmartProfile({ status: 401, data: profileEnvelope.data }), null)
assert.equal(parseTiksmartProfile({ status: 300, data: profileEnvelope.data }), null)

assert.deepEqual(
  parseTiksmartPackage({
    status: 'success',
    data: {
      name: 'Pro',
      price_monthly: 550000,
      price_yearly: 5500000,
      allowed_dashboard_number: '1,2,3',
      limit_account_binding: 3,
      is_bundle: 1,
      remaining_days: 24,
    },
  }),
  {
    name: 'Pro',
    isBundle: true,
    priceMonthly: 550000,
    priceYearly: 5500000,
    allowedDashboardNumber: '1,2,3',
    limitAccountBinding: 3,
    remainingDays: 24,
  },
)

assert.deepEqual(
  parseTiksmartPackage({
    data: {
      name: 'Free',
      is_bundle: 0,
      price_monthly: 'not-a-number',
      price_yearly: null,
      allowed_dashboard_number: [1, 2, 3],
      limit_account_binding: undefined,
      remaining_days: '',
    },
  }),
  {
    name: 'Free',
    isBundle: false,
    priceMonthly: null,
    priceYearly: null,
    allowedDashboardNumber: '1,2,3',
    limitAccountBinding: null,
    remainingDays: null,
  },
)

assert.equal(parseTiksmartPackage(null), null)
assert.equal(parseTiksmartPackage({ data: null }), null)
assert.equal(parseTiksmartPackage({ status: 403, data: { name: 'Pro' } }), null)

const arrayPackage = parseTiksmartPackage({
  status: 200,
  data: [
    {
      name: 'Pro',
      allowed_dashboard_number: '1,2,3',
      limit_account_binding: 3,
      is_bundle: 1,
      remaining_days: 24,
    },
  ],
})
assert.equal(arrayPackage?.name, 'Pro')
assert.equal(arrayPackage?.allowedDashboardNumber, '1,2,3')
assert.equal(arrayPackage?.remainingDays, 24)
assert.equal(arrayPackage?.isBundle, true)

const nestedPackage = parseTiksmartPackage({
  data: {
    limit_account_binding: 1,
    remaining_days: 24,
    package: {
      name: 'Pro',
      allowed_dashboard_number: '1,2,3',
      limit_account_binding: 3,
      is_bundle: 1,
      price_monthly: 550000,
      price_yearly: 5500000,
    },
  },
})
assert.equal(nestedPackage?.name, 'Pro')
assert.equal(nestedPackage?.allowedDashboardNumber, '1,2,3')
assert.equal(nestedPackage?.limitAccountBinding, 3)
assert.equal(nestedPackage?.remainingDays, 24)
assert.equal(nestedPackage?.isBundle, true)
assert.equal(nestedPackage?.priceMonthly, 550000)
assert.equal(nestedPackage?.priceYearly, 5500000)

assert.equal(
  parseTiksmartProfile({
    data: {
      user_id: 8,
      free_trial_expired_at: { time: '2027-03-01T10:00:00+07:00', valid: true },
    },
  })?.freeTrialValid,
  true,
)

const bundle = parseTiksmartPackage({
  data: { name: 'Pro', is_bundle: 1 },
})!
assert.equal(tiksmartPackageLabel(bundle), 'Pro + Shopeasytools')
assert.equal(tiksmartPackageLabel({ ...bundle, isBundle: false }), 'Pro')
assert.equal(tiksmartPackageLabel({ ...bundle, name: '' }), '')

const shopeeSample = {
  product_id: 1,
  expired_at: { Time: '2027-01-25T16:51:33+07:00', Valid: true },
  is_expired: false,
}

assert.deepEqual(parseTiksmartShopeeStatus({ status: 'success', data: shopeeSample }), {
  productId: '1',
  expiredAt: '2027-01-25T16:51:33+07:00',
  expiredValid: true,
  isExpired: false,
})
assert.deepEqual(parseTiksmartShopeeStatus(shopeeSample), {
  productId: '1',
  expiredAt: '2027-01-25T16:51:33+07:00',
  expiredValid: true,
  isExpired: false,
})
assert.deepEqual(
  parseTiksmartShopeeStatus({
    data: {
      product_id: '9',
      expired_at: { Time: '2027-02-01T00:00:00Z', Valid: true },
      is_expired: 1,
    },
  }),
  {
    productId: '9',
    expiredAt: '2027-02-01T00:00:00Z',
    expiredValid: true,
    isExpired: true,
  },
)
assert.equal(parseTiksmartShopeeStatus(null), null)
assert.equal(parseTiksmartShopeeStatus({ data: null }), null)
assert.equal(parseTiksmartShopeeStatus({ data: {} }), null)
assert.equal(parseTiksmartShopeeStatus({ status: 300, data: shopeeSample }), null)
assert.equal(parseTiksmartShopeeStatus({ status: 401, data: shopeeSample }), null)

const shopeeNow = Date.parse('2027-01-20T16:51:33+07:00')
assert.equal(tiksmartRemainingDays('2027-01-25T16:51:33+07:00', false, shopeeNow), 5)
assert.equal(tiksmartRemainingDays('2027-01-25T16:51:33+07:00', true, shopeeNow), 0)
assert.equal(tiksmartRemainingDays('2027-01-19T16:51:33+07:00', false, shopeeNow), 0)
assert.equal(tiksmartRemainingDays('not-a-date', false, shopeeNow), null)
assert.equal(tiksmartRemainingDays('', false, shopeeNow), null)

assert.equal(envOf('https://staging.tiksmart.ai/dashboard'), 'staging')
assert.equal(envOf('https://tiksmart.ai/dashboard'), 'production')
assert.equal(envOf('https://staging.linkreator.id/app'), 'staging')
assert.equal(envOf('https://linkreator.id/app'), 'production')
assert.equal(envOf('https://example.com'), 'unknown')

console.log('tiksmart.test: ok')
