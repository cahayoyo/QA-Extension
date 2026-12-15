import assert from 'node:assert/strict'
import {
  BUG_CONTEXT_MAX_BODY,
  BUG_CONTEXT_MAX_ERRORS,
  BUG_CONTEXT_MAX_REQUESTS,
  BUG_CONTEXT_MAX_STEPS,
  buildBugContext,
  redactSecrets,
} from '../utils/bug-context.ts'
import type { ConsoleEntry, NetworkEntry, PageInfo, StepEvent } from '../utils/types.ts'

const redacted = redactSecrets(
  [
    'Authorization: Bearer sk-secret-123',
    'Cookie: session=abc; csrftoken=def',
    'X-Api-Key: key-123',
    '{"access_token":"tok_123","name":"QA"}',
    'https://x.test/cb?token=url-secret&ok=1',
  ].join('\n'),
)
assert.ok(!redacted.includes('sk-secret-123'))
assert.ok(!redacted.includes('session=abc'))
assert.ok(!redacted.includes('key-123'))
assert.ok(!redacted.includes('tok_123'))
assert.ok(!redacted.includes('url-secret'))
assert.ok(redacted.includes('"name":"QA"'))
assert.ok(redacted.includes('ok=1'))
assert.ok(redacted.includes('[REDACTED]'))

const page: PageInfo = {
  url: 'https://staging.linkreator.id/dashboard?access_token=url-token',
  env: 'staging',
  viewport: { width: 390, height: 844 },
  userAgent: 'Mozilla/5.0 Chrome/157',
  browserVersion: 'Google Chrome 157',
  user: {
    id: '42',
    name: 'QA One',
    email: 'qa@example.com',
    emailVerified: true,
    phone: '0812',
    phoneVerified: true,
    accountVerified: true,
    twoFaEnabled: true,
    physicalProductBanned: false,
    hasPhysicalProduct: true,
    package: 'Pro',
    packageRemainingDays: 10,
    packageExpiredAt: '2027-01-01T00:00:00+07:00',
    packageWithdrawalLimit: 5,
    kyc: 'Verified',
  },
  stats: null,
}

const steps: StepEvent[] = Array.from({ length: 12 }, (_, index) => ({
  at: index + 1,
  kind: 'click',
  label: `Step ${index + 1}`,
}))
const consoleEntries: ConsoleEntry[] = [
  ...Array.from({ length: 12 }, (_, index) => ({
    at: index + 1,
    level: 'error' as const,
    message: `Error ${index + 1} Authorization: Bearer error-secret-${index + 1}`,
  })),
  { at: 99, level: 'warn', message: 'Warning should be omitted' },
]
const network: NetworkEntry[] = [
  ...Array.from({ length: 12 }, (_, index): NetworkEntry => ({
    at: index + 1,
    method: 'POST',
    url: `https://api.test/fail/${index + 1}?token=url-secret-${index + 1}`,
    status: index % 2 === 0 ? 500 : 422,
    durationMs: 10 + index,
    requestHeaders: [
      ['Authorization', 'Bearer header-secret'],
      ['Cookie', 'session=cookie-secret; csrftoken=csrf-secret'],
    ],
    requestBody: `{"access_token":"body-secret","n":${index + 1}}`,
    responseBody: 'x'.repeat(BUG_CONTEXT_MAX_BODY + 50),
  })),
  {
    at: 100,
    method: 'GET',
    url: 'https://api.test/ok',
    status: 200,
    durationMs: 1,
  },
  {
    at: 101,
    method: 'GET',
    url: 'https://api.test/offline',
    status: 0,
    durationMs: 0,
    error: 'net::ERR_FAILED',
  },
]
const shots = [1, 2, 3, 4].map((index) => ({
  filename: `shot-${index}.png`,
  dataUrl: `data:image/png;base64,QUFB${index}`,
}))

const context = buildBugContext({ page, steps, console: consoleEntries, network, shots })
assert.match(context.text, /^\*\*Halaman & Environment\*\*$/m)
assert.ok(!context.text.includes('url-token'), 'URL tokens must be redacted')
assert.match(context.text, /- Environment: Staging$/m)
assert.match(context.text, /- User: QA One \(qa@example\.com\)$/m)
assert.ok(!context.text.includes('Step 1\n') && !context.text.includes('1. [click] Step 1\n'))
assert.match(context.text, new RegExp(`Langkah Terakhir \\(${BUG_CONTEXT_MAX_STEPS}/12\\)`))
assert.match(context.text, /\[click\] Step 12/)
assert.ok(!context.text.includes('Warning should be omitted'))
assert.ok(!context.text.includes('error-secret'))
assert.match(context.text, new RegExp(`Console Error Terbaru \\(${BUG_CONTEXT_MAX_ERRORS}/12\\)`))
assert.ok(!context.text.includes('Error 1 '))
assert.match(context.text, /Error 12 Authorization: Bearer \[REDACTED\]/)
assert.ok(!context.text.includes('/fail/1?') && !context.text.includes('/fail/2?'))
assert.match(
  context.text,
  new RegExp(`Request Gagal / 4xx-5xx Terbaru \\(${BUG_CONTEXT_MAX_REQUESTS}/13\\)`),
)
assert.ok(!context.text.includes('https://api.test/ok'))
assert.match(context.text, /GET https:\/\/api\.test\/offline -> network error/)
assert.ok(!context.text.includes('header-secret'))
assert.ok(!context.text.includes('cookie-secret'))
assert.ok(!context.text.includes('csrf-secret'))
assert.ok(!context.text.includes('body-secret'))
assert.ok(!context.text.includes('url-secret'))
assert.ok(context.text.includes('Request headers: Authorization: [REDACTED] Cookie: [REDACTED]'))
assert.ok(context.text.includes(`+${50} chars`), 'long bodies are truncated with a count')
assert.match(context.text, /- shot-1\.png$/m)
assert.match(context.text, /- shot-2\.png \(terlampir\)$/m)
assert.deepEqual(
  context.attachments.map((item) => item.name),
  ['shot-2.png', 'shot-3.png', 'shot-4.png'],
)
assert.ok(context.attachments.every((item) => item.image && item.data.startsWith('data:image/png')))

const oversized = buildBugContext({
  page,
  steps: [],
  console: [],
  network: [],
  shots: [
    { filename: 'big.png', dataUrl: `data:image/png;base64,${'A'.repeat(1_400_000)}` },
    { filename: 'ok.png', dataUrl: 'data:image/png;base64,QUFB' },
  ],
})
assert.deepEqual(oversized.attachments.map((item) => item.name), ['ok.png'])
assert.match(oversized.text, /Tidak dilampirkan: big\.png \(>1 MB\)/)
assert.match(oversized.text, /- \(tidak ada langkah terekam\)/)
assert.match(oversized.text, /- \(tidak ada console error\)/)
assert.match(oversized.text, /- \(tidak ada request gagal\)/)

const empty = buildBugContext({ page: null, steps: [], console: [], network: [], shots: [] })
assert.match(empty.text, /- URL: -$/m)
assert.match(empty.text, /- \(tidak ada screenshot\)/)
assert.equal(empty.attachments.length, 0)

console.log('bug-context.test: ok')
