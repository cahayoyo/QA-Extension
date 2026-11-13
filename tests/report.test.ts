import assert from 'node:assert/strict'
import { buildMarkdown } from '../utils/report.ts'
import type { CaptureData } from '../utils/types.ts'

const base: CaptureData = {
  page: {
    url: 'https://linkreator.id/dashboard',
    title: 'Dashboard',
    buildId: 'abc123',
    env: 'production',
    user: {
      id: '1',
      name: 'QA One',
      email: 'qa@example.com',
      emailVerified: true,
      phone: '08123456789',
      phoneVerified: false,
      accountVerified: true,
      role: 'seller',
      package: 'Pro',
      kyc: 'Verified',
    },
    stats: {
      totalProduct: 3,
      totalSubdomain: 1,
      totalLandingPage: 2,
      totalCreatorLink: 1,
      balance: 100000,
      pendingBalance: 0,
      remainingWithdrawalLimit: 5000000,
    },
    capturedAt: 0,
  },
  steps: [],
  console: [],
  network: [],
}

const form = {
  title: 'Pay button is not clickable',
  module: 'Checkout',
  severity: 'High',
  expected: 'Payment opens',
  actual: 'Nothing happens',
}

const empty = buildMarkdown(base, form)
assert.match(empty, /## Pay button is not clickable/)
assert.match(empty, /Environment: Production/)
assert.match(empty, /Build: abc123/)
assert.match(empty, /QA One \(seller\)/)
assert.match(empty, /1\. \(no steps recorded yet\)/)

const failed = buildMarkdown(
  {
    ...base,
    steps: [
      { at: 1, kind: 'click', label: 'Click <button> "Pay"' },
      { at: 2, kind: 'route', label: 'Open /checkout' },
    ],
    console: [{ at: 3, level: 'error', message: 'TypeError: x is undefined' }],
    network: [
      { at: 4, method: 'POST', url: 'https://api-sebari.linkreator.id/order', status: 500, durationMs: 120 },
      { at: 5, method: 'GET', url: 'https://api-sebari.linkreator.id/user', status: 200, durationMs: 80 },
    ],
  },
  form,
)
assert.match(failed, /1\. Click <button> "Pay"/)
assert.match(failed, /2\. Open \/checkout/)
assert.match(failed, /Failed requests: 1/)
assert.match(failed, /TypeError: x is undefined/)
assert.match(failed, /POST .*order -> 500/)
assert.ok(!failed.includes('GET https://api-sebari.linkreator.id/user'), 'successful requests must not appear in the failed list')

console.log('report.test: ok')
