import assert from 'node:assert/strict'
import { buildMarkdown } from '../utils/report.ts'
import type { CaptureData } from '../utils/types.ts'

const base: CaptureData = {
  page: {
    url: 'https://linkreator.id/dashboard',
    title: 'Dashboard',
    buildId: 'abc123',
    env: 'production',
    user: { id: '1', name: 'QA Satu', email: 'qa@example.com', role: 'seller' },
    capturedAt: 0,
  },
  steps: [],
  console: [],
  network: [],
}

const form = {
  title: 'Tombol bayar tidak bisa diklik',
  module: 'Checkout',
  severity: 'High',
  expected: 'Pembayaran terbuka',
  actual: 'Tidak terjadi apa-apa',
}

const empty = buildMarkdown(base, form)
assert.match(empty, /## Tombol bayar tidak bisa diklik/)
assert.match(empty, /Environment: Produksi/)
assert.match(empty, /Build: abc123/)
assert.match(empty, /QA Satu \(seller\)/)
assert.match(empty, /1\. \(belum ada langkah terekam\)/)

const failed = buildMarkdown(
  {
    ...base,
    steps: [
      { at: 1, kind: 'click', label: 'Klik <button> "Bayar"' },
      { at: 2, kind: 'route', label: 'Buka /checkout' },
    ],
    console: [{ at: 3, level: 'error', message: 'TypeError: x is undefined' }],
    network: [
      { at: 4, method: 'POST', url: 'https://api-sebari.linkreator.id/order', status: 500, durationMs: 120 },
      { at: 5, method: 'GET', url: 'https://api-sebari.linkreator.id/user', status: 200, durationMs: 80 },
    ],
  },
  form,
)
assert.match(failed, /1\. Klik <button> "Bayar"/)
assert.match(failed, /2\. Buka \/checkout/)
assert.match(failed, /Request gagal: 1/)
assert.match(failed, /TypeError: x is undefined/)
assert.match(failed, /POST .*order -> 500/)
assert.ok(!failed.includes('GET https://api-sebari.linkreator.id/user'), 'request sukses tidak boleh masuk daftar gagal')

console.log('report.test: ok')
