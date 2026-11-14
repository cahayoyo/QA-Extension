import assert from 'node:assert/strict'
import { PRODUCT_NAMES } from '../utils/product-names.ts'

assert.equal(PRODUCT_NAMES.length, 50)
assert.equal(new Set(PRODUCT_NAMES).size, PRODUCT_NAMES.length)

for (const name of PRODUCT_NAMES) {
  assert.equal(name, name.trim(), `untrimmed name: ${name}`)
  assert.ok(name.length >= 15 && name.length <= 50, `bad length: ${name}`)
}

console.log('product-names.test: ok')
