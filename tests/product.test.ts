import assert from 'node:assert/strict'
import { autoName, digitalPayload } from '../utils/product.ts'
import type { AutoConfig } from '../utils/types.ts'

const config: AutoConfig = {
  count: 2,
  prefix: ' QA Digital ',
  price: 50000,
  imageUrl: '',
}

assert.equal(autoName(' QA Digital ', 1), 'QA Digital 1')
assert.notEqual(autoName('QA', 1), autoName('QA', 2))

const body = digitalPayload('141259', 'QA abc-1', config) as {
  type: string
  user_id: number
  digital_product: Record<string, unknown>
}
assert.equal(body.type, 'digital')
assert.equal(body.user_id, 141259)
assert.equal(body.digital_product.name, 'QA abc-1')
assert.equal(body.digital_product.price, 50000)
assert.deepEqual(body.digital_product.file_detail_product, [])
assert.equal(typeof body.digital_product.form, 'string')

const withImage = digitalPayload('1', 'QA', { ...config, imageUrl: 'https://x/y.webp' }) as {
  digital_product: Record<string, unknown>
}
assert.deepEqual(withImage.digital_product.file_detail_product, [
  { link: 'https://x/y.webp', file_type: 'image', position: 1, source_link: 'upload' },
])

console.log('product.test: ok')
