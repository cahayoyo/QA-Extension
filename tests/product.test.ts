import assert from 'node:assert/strict'
import {
  autoName,
  digitalPayload,
  eventDate,
  eventEnd,
  eventError,
  eventPayload,
  groupChatPayload,
  physicalError,
  physicalPayload,
  productPayload,
} from '../utils/product.ts'
import type { AutoConfig } from '../utils/types.ts'

const config: AutoConfig = {
  type: 'digital',
  count: 2,
  prefix: ' QA Digital ',
  price: 50000,
  stock: 100,
  weight: 500,
  length: 10,
  width: 10,
  height: 5,
  imageUrl: '',
  platform: 'onsite',
  location: '',
  linkEvent: '',
  startEvent: '',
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
const groupWithImage = groupChatPayload('1', 'G', { ...groupConfig, imageUrl: 'https://x/y.webp' }) as {
  group_chat: Record<string, unknown>
}
assert.deepEqual(groupWithImage.group_chat.file_detail_product, [
  { link: 'https://x/y.webp', file_type: 'image', position: 1, source_link: 'upload' },
])
assert.deepEqual(JSON.parse(String(group.group_chat.form_participant)), [
  { label: 'Email', type: 'short_answer', required: true },
  { label: 'Nomor WhatsApp', type: 'short_answer', required: true },
])

assert.equal((productPayload('1', 'A', config) as { type: string }).type, 'digital')
assert.equal((productPayload('1', 'A', groupConfig) as { type: string }).type, 'group_chat')

const eventConfig: AutoConfig = {
  ...config,
  type: 'event',
  imageUrl: 'https://x/logo.webp',
  platform: 'onsite',
  location: ' Lokasi Event Onsite ',
  linkEvent: '',
  startEvent: '2027-12-31T12:00',
}
const event = eventPayload('141259', 'Event 1', eventConfig) as {
  type: string
  user_id: number
  event: Record<string, unknown>
}
assert.equal(event.type, 'event')
assert.equal(event.user_id, 141259)
assert.equal(event.event.logo, 'https://x/logo.webp')
assert.equal(event.event.platform_type, 'onsite')
assert.equal(event.event.link_event, '')
assert.equal(event.event.location, 'Lokasi Event Onsite')
assert.equal(event.event.start_event, '2027-12-31 12:00:00')
assert.equal(event.event.end_event, '2027-12-31 14:00:00')
assert.equal(eventEnd('2027-12-31T23:30'), '2028-01-01 01:30:00')
assert.equal(eventEnd(''), '')
assert.equal(eventDate('2027-12-31T12:00'), '2027-12-31 12:00:00')
assert.equal(eventDate('2027-12-31T12:00:30'), '2027-12-31 12:00:30')
assert.equal(eventDate(''), '')
assert.deepEqual(Object.keys(event.event), [
  'name',
  'product_category',
  'status',
  'tracker',
  'logo',
  'platform_type',
  'link_event',
  'event_note',
  'location',
  'ticket_orientation',
  'form_participant',
  'active_feature_attendance',
  'checkout_type',
  'always_ready',
  'toggle_max_order',
  'start_event',
  'end_event',
  'time_zone',
  'price',
  'minimum_price',
  'discount_price',
  'cta_text_button',
  'addon_digitals',
  'form',
  'file_detail_product',
  'deleted_file',
  'ticket_name',
  'use_product_name_on_ticket',
  'certificate_mode',
  'use_wa_notification',
  'allow_review',
  'review_default_visibility',
  'show_sold_count',
  'combine_actual_sold_count',
  'affiliate_status',
  'affiliate_commission_price',
  'customer_affiliate_status',
  'customer_affiliate_commission_price',
  'public_affiliate_status',
  'public_affiliate_commission_price',
  'affiliate_referral_code_status',
  'use_addon_group_chat',
  'terms_condition',
])
assert.equal((productPayload('1', 'A', eventConfig) as { type: string }).type, 'event')

const onlineConfig: AutoConfig = {
  ...eventConfig,
  platform: 'online',
  location: '',
  linkEvent: ' meet.google.com ',
}
const online = eventPayload('141259', 'Event 1', onlineConfig) as {
  event: Record<string, unknown>
}
assert.equal(online.event.platform_type, 'online')
assert.equal(online.event.link_event, 'meet.google.com')
assert.equal(online.event.location, '')
assert.equal('end_event' in online.event, false)

assert.equal(eventError(eventConfig), null)
assert.equal(eventError(onlineConfig), null)
assert.equal(
  eventError({ ...eventConfig, imageUrl: '  ' }),
  'Event logo is required.',
)
assert.equal(eventError({ ...eventConfig, location: '' }), 'Event location is required.')
assert.equal(eventError({ ...onlineConfig, linkEvent: '  ' }), 'Event link is required.')
assert.equal(eventError({ ...eventConfig, startEvent: '' }), 'Event start date and time is required.')

const physicalConfig: AutoConfig = {
  ...config,
  type: 'physical',
  imageUrl: 'https://x/product.webp',
  price: 5000,
}
const physical = physicalPayload('141259', 'Produk Fisik 1', physicalConfig) as {
  type: string
  user_id: number
  physical_product: Record<string, unknown>
}
assert.equal(physical.type, 'physical')
assert.equal(physical.user_id, 141259)
assert.equal(physical.physical_product.name, 'Produk Fisik 1')
assert.equal(physical.physical_product.product_category, 98)
assert.equal(physical.physical_product.price, 5000)
assert.equal(physical.physical_product.stock, 100)
assert.equal(physical.physical_product.package_weight, 500)
assert.equal(physical.physical_product.package_length, 10)
assert.equal(physical.physical_product.package_width, 10)
assert.equal(physical.physical_product.package_height, 5)
assert.deepEqual(physical.physical_product.file_detail_product, [
  { link: 'https://x/product.webp', file_type: 'image', position: 1, source_link: 'upload' },
])
assert.deepEqual(physical.physical_product.physical_product_sellable_unit, [
  {
    price: 5000,
    stock: 100,
    discount_price: 0,
    weight: 500,
    length: 10,
    width: 10,
    height: 5,
  },
])
assert.deepEqual(JSON.parse(String(physical.physical_product.form)), [
  { label: 'Email', required: true },
  { label: 'Nomor WhatsApp', required: true },
  { label: 'Nama Pembeli', required: true },
])
assert.equal((productPayload('1', 'A', physicalConfig) as { type: string }).type, 'physical')
assert.equal(physicalError(physicalConfig), null)
assert.equal(physicalError({ ...physicalConfig, imageUrl: '  ' }), 'Product image is required.')
assert.equal(physicalError({ ...physicalConfig, stock: 0 }), 'Stock must be 1 or more.')
assert.equal(physicalError({ ...physicalConfig, weight: 0 }), 'Package weight must be more than 0.')
assert.equal(physicalError({ ...physicalConfig, length: 0 }), 'Package length must be more than 0.')
assert.equal(physicalError({ ...physicalConfig, width: 0 }), 'Package width must be more than 0.')
assert.equal(physicalError({ ...physicalConfig, height: 0 }), 'Package height must be more than 0.')

console.log('product.test: ok')
