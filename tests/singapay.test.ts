import assert from 'node:assert/strict'
import { SINGAPAY_BANKS, readSingapayResult } from '../utils/singapay.ts'

// The simulator's own <select> values; the page derives the hidden bank code.
assert.equal(SINGAPAY_BANKS.length, 12)
assert.equal(new Set(SINGAPAY_BANKS.map((bank) => bank.id)).size, 12)
assert.deepEqual(
  SINGAPAY_BANKS.map((bank) => bank.id),
  ['bca', 'bnc', 'bni', 'bri', 'bsi', 'cimb', 'danamon', 'mandiri', 'maybank', 'muamalat', 'ocbc', 'permata'],
)

// Bill page: the hidden amount input makes the result payable.
const bill = readSingapayResult({
  rows: [
    ['Status', 'UNPAID'],
    ['VA Number', '1584000000000000'],
    ['Name', 'sandbox-test'],
    ['Amount', 'Rp. 40.000,-'],
    ['', ''],
  ],
  status: 'UNPAID',
  va: '1584000000000000',
  amount: '40000.00',
})
assert.equal(bill.kind, 'bill')
if (bill.kind === 'bill') {
  assert.equal(bill.status, 'UNPAID')
  assert.equal(bill.va, '1584000000000000')
  assert.equal(bill.amount, '40000.00')
  assert.equal(bill.rows.length, 4)
}

// Pay success page: a Message row, no form.
const paid = readSingapayResult({
  rows: [
    [
      'Message',
      'Virtual account number: 1584000000000000 with the amount of Rp. 40.000,- Successfully paid.',
    ],
  ],
})
assert.equal(paid.kind, 'message')
if (paid.kind === 'message') {
  assert.equal(paid.paid, true)
  assert.match(paid.message, /Successfully paid/)
}

// A temporary VA that was already used still renders a Message row.
const used = readSingapayResult({ rows: [['Message', 'Temporary virtual account limit has been reached']] })
assert.equal(used.kind, 'message')
if (used.kind === 'message') assert.equal(used.paid, false)

// Prefix mismatch is the same message shape.
const mismatch = readSingapayResult({
  rows: [['Message', "Virtual Account Prefix doesn't match with the bank."]],
})
assert.equal(mismatch.kind, 'message')
if (mismatch.kind === 'message') assert.equal(mismatch.paid, false)

assert.equal(readSingapayResult({ rows: [] }).kind, 'unknown')
