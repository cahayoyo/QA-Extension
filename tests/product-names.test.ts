import assert from 'node:assert/strict'
import {
  APPOINTMENT_NAMES,
  COURSE_NAMES,
  DONATION_NAMES,
  EVENT_NAMES,
  GROUP_CHAT_NAMES,
  PHYSICAL_NAMES,
  PRODUCT_NAMES,
} from '../utils/product-names.ts'

for (const [label, names] of [
  ['product', PRODUCT_NAMES],
  ['group chat', GROUP_CHAT_NAMES],
  ['event', EVENT_NAMES],
  ['physical', PHYSICAL_NAMES],
  ['appointment', APPOINTMENT_NAMES],
  ['course', COURSE_NAMES],
  ['donation', DONATION_NAMES],
] as const) {
  assert.equal(names.length, 50, `${label}: expected 50 names`)
  assert.equal(new Set(names).size, names.length, `${label}: duplicate name`)
  for (const name of names) {
    assert.equal(name, name.trim(), `${label} untrimmed name: ${name}`)
    assert.ok(name.length >= 15 && name.length <= 50, `${label} bad length: ${name}`)
  }
}

console.log('product-names.test: ok')
