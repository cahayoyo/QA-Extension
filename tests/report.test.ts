import assert from 'node:assert/strict'
import { buildMarkdown } from '../utils/report.ts'
import type { CaptureData } from '../utils/types.ts'

const base: CaptureData = {
  page: {
    url: 'https://linkreator.id/dashboard',
    env: 'production',
    viewport: { width: 1280, height: 800 },
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/157.0.0.0 Safari/537.36',
    browserVersion: 'Google Chrome 157.0.7623.0',
    user: {
      id: '1',
      name: 'QA One',
      email: 'qa@example.com',
      emailVerified: true,
      phone: '08123456789',
      phoneVerified: false,
      accountVerified: true,
      twoFaEnabled: true,
      physicalProductBanned: false,
      hasPhysicalProduct: true,
      package: 'Pro',
      packageRemainingDays: 88,
      packageExpiredAt: '2027-02-10T14:58:29+07:00',
      packageWithdrawalLimit: 10,
      kyc: 'Verified',
    },
    stats: {
      totalProduct: 3,
      totalSubdomain: 1,
      totalLandingPage: 2,
      totalCreatorLink: 1,
      totalOwnedGroupChat: 0,
      totalPaidGroupChat: 0,
      totalPaidCourse: 0,
      totalAffiliateTransaction: 0,
      totalSellerPaidTransaction: 0,
      totalSellerPendingTransaction: 0,
      totalSellerExpiredTransaction: 0,
      totalAffiliatePaidTransaction: 0,
      totalAffiliatePendingTransaction: 0,
      totalAffiliateExpiredTransaction: 0,
      totalDirectPaymentPaidTransaction: 0,
      totalDirectPaymentPendingTransaction: 0,
      totalDirectPaymentExpiredTransaction: 0,
      tokenCsAiPro: 0,
      tokenDigital: 0,
      tokenEvent: 0,
      tokenAppointment: 0,
      tokenGroupChat: 0,
      tokenOnlineCourse: 0,
      balance: 100000,
      pendingBalance: 0,
      remainingWithdrawalLimit: 5000000,
      autoWithdrawalEnabled: true,
      autoWithdrawalMode: 'daily',
      autoWithdrawalHours: [0, 6, 19],
      autoWithdrawalMinAmount: 50000,
    },
  },
  steps: [],
  console: [],
  recording: false,
  logs: false,
}

const form = {
  title: 'Pay button is not clickable',
  summary: 'Pay button does nothing',
  device: 'Desktop' as const,
  expected: 'Payment opens',
  actual: 'Nothing happens',
  notes: 'Only on Brave',
}

const empty = buildMarkdown(base, form)
assert.match(empty, /^\*\*Pay button is not clickable\*\*$/m)
assert.match(empty, /^\*\*Summary\*\*$/m)
assert.match(empty, /^Pay button does nothing$/m)
assert.match(empty, /1\. \(No Steps Recorded Yet\)/)
assert.match(empty, /^\*\*Expected Result\*\*$/m)
assert.match(empty, /^Payment opens$/m)
assert.match(empty, /^\*\*Environment\*\*$/m)
assert.match(empty, /^- Production$/m)
assert.match(empty, /^- Desktop$/m)
assert.match(empty, /^- User ID->1$/m)
assert.match(empty, /^\*\*Additional Notes\*\*$/m)
assert.match(empty, /^Only on Brave$/m)

assert.match(buildMarkdown(base, { ...form, title: ' ' }), /^\*\*Bug Not Set Yet\*\*$/m)
assert.match(buildMarkdown(base, { ...form, device: 'Both' }), /^- Desktop, Mobile$/m)
assert.match(buildMarkdown(base, { ...form, summary: ' ' }), /^\*\*Summary\*\*\n-$/m)

const failed = buildMarkdown(
  {
    ...base,
    steps: [
      { at: 1, kind: 'click', label: 'Click <button> "Pay"' },
      { at: 2, kind: 'route', label: 'Open /checkout' },
    ],
    console: [{ at: 3, level: 'error', message: 'TypeError: x is undefined' }],
  },
  form,
)
assert.match(failed, /^1\. Click <button> "Pay"$/m)
assert.match(failed, /^2\. Open \/checkout$/m)
assert.ok(!failed.includes('(No Steps Recorded Yet)'), 'recorded steps must replace the placeholder')

// Every captured screenshot filename is listed as evidence, and none adds an empty section.
assert.ok(!empty.includes('Screenshot Evidence'))
const withShots = buildMarkdown(base, form, ['shot-a.png', 'shot-b.png'])
assert.match(withShots, /^\*\*Screenshot Evidence\*\*$/m)
assert.match(withShots, /^- shot-a\.png$/m)
assert.match(withShots, /^- shot-b\.png$/m)
assert.ok(!buildMarkdown(base, form, []).includes('Screenshot Evidence'))

console.log('report.test: ok')
