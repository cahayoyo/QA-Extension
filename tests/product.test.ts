import assert from 'node:assert/strict'
import { autoName, digitalPayload, groupChatPayload, productPayload } from '../utils/product.ts'
import type { AutoConfig } from '../utils/types.ts'

const config: AutoConfig = {
  type: 'digital',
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

const groupConfig: AutoConfig = { ...config, type: 'group_chat' }
const group = groupChatPayload('141259', 'Group Chat 1', groupConfig) as {
  type: string
  user_id: number
  group_chat: Record<string, unknown>
}
assert.equal(group.type, 'group_chat')
assert.equal(group.user_id, 141259)
assert.equal(group.group_chat.name, 'Group Chat 1')
assert.equal(group.group_chat.price, 50000)
assert.equal(group.group_chat.product_category, 99)
assert.equal(group.group_chat.post_by_seller_only, 1)
assert.deepEqual(group.group_chat.file_detail_product, [])
assert.deepEqual(JSON.parse(String(group.group_chat.form_participant)), [
  { label: 'Email', type: 'short_answer', required: true },
  { label: 'Nomor WhatsApp', type: 'short_answer', required: true },
])

assert.equal((productPayload('1', 'A', config) as { type: string }).type, 'digital')
assert.equal((productPayload('1', 'A', groupConfig) as { type: string }).type, 'group_chat')

console.log('product.test: ok')
