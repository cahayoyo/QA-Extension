import type { AutoConfig } from './types'

// Bump when the content script's product generation contract changes, so the
// panel refuses to run on a stale content script from an older build.
export const AUTO_PROTOCOL = 5

const FORM = '[{"label":"Email","required":true}]'
const FORM_PHYSICAL =
  '[{"label":"Email","required":true},{"label":"Nomor WhatsApp","required":true},{"label":"Nama Pembeli","required":true}]'
const FORM_PARTICIPANT =
  '[{"label":"Email","type":"short_answer","required":true},{"label":"Nomor WhatsApp","type":"short_answer","required":true}]'
const FORM_PARTICIPANT_EVENT = '[{"label":"Nama Peserta","required":true,"type":"short_answer"}]'

function termsCondition(): Record<string, unknown> {
  return {
    is_active: 0,
    terms_type: 'text',
    content: '',
    file_url: '',
    file_name: '',
    file_size: 0,
  }
}

// API wants "YYYY-MM-DD HH:mm:ss"; datetime-local gives "YYYY-MM-DDTHH:mm".
export function eventDate(value: string): string {
  const trimmed = value.trim()
  if (!trimmed) return ''
  const [date, time = '00:00'] = trimmed.split('T')
  return `${date} ${time.length === 5 ? `${time}:00` : time}`
}

// The API rejects events without an end, so default to a 2 hour event.
export function eventEnd(start: string): string {
  const value = start.trim()
  if (!value) return ''
  const date = new Date(`${value}:00Z`)
  if (Number.isNaN(date.getTime())) return ''
  date.setUTCHours(date.getUTCHours() + 2)
  return `${date.toISOString().slice(0, 19).replace('T', ' ')}`
}

export function eventError(
  config: Pick<AutoConfig, 'imageUrl' | 'location' | 'linkEvent' | 'platform' | 'startEvent'>,
): string | null {
  if (!config.imageUrl.trim()) return 'Event logo is required.'
  if (config.platform === 'online') {
    if (!config.linkEvent.trim()) return 'Event link is required.'
  } else if (!config.location.trim()) {
    return 'Event location is required.'
  }
  if (!config.startEvent.trim()) return 'Event start date and time is required.'
  return null
}

function imageFile(imageUrl: string): Record<string, unknown>[] {
  const url = imageUrl.trim()
  return url ? [{ link: url, file_type: 'image', position: 1, source_link: 'upload' }] : []
}

export function physicalError(
  config: Pick<AutoConfig, 'imageUrl' | 'stock' | 'weight' | 'length' | 'width' | 'height'>,
): string | null {
  if (!config.imageUrl.trim()) return 'Product image is required.'
  if (!(config.stock >= 1)) return 'Stock must be 1 or more.'
  if (!(config.weight > 0)) return 'Package weight must be more than 0.'
  if (!(config.length > 0)) return 'Package length must be more than 0.'
  if (!(config.width > 0)) return 'Package width must be more than 0.'
  if (!(config.height > 0)) return 'Package height must be more than 0.'
  return null
}

// Names must be unique per account; the caller starts the index after the
// account's existing products so repeat runs do not collide.
export function autoName(prefix: string, index: number): string {
  return `${prefix.trim()} ${index}`
}

export function digitalPayload(
  userId: string,
  name: string,
  config: AutoConfig,
): Record<string, unknown> {
  return {
    type: 'digital',
    user_id: Number(userId),
    digital_product: {
      name,
      product_category: 1,
      status: 1,
      tracker: 1,
      source_link: 'others',
      link: 'Ini Notes',
      price: config.price,
      minimum_price: 0,
      recommended_price: 0,
      discount_price: 0,
      always_ready: 1,
      toggle_max_order: false,
      addon_digitals: [],
      checkout_type: 'cart',
      cta_text_button: 'Beli Sekarang',
      form: FORM,
      file_detail_product: imageFile(config.imageUrl),
      deleted_file: [],
      use_wa_notification: 1,
      allow_review: 0,
      review_default_visibility: 'hide',
      show_sold_count: 0,
      combine_actual_sold_count: 0,
      affiliate_status: 0,
      affiliate_commission_price: 0,
      customer_affiliate_status: 0,
      customer_affiliate_commission_price: 0,
      public_affiliate_status: 0,
      public_affiliate_commission_price: 0,
      affiliate_referral_code_status: 0,
      terms_condition: termsCondition(),
    },
  }
}

export function groupChatPayload(
  userId: string,
  name: string,
  config: AutoConfig,
): Record<string, unknown> {
  return {
    type: 'group_chat',
    user_id: Number(userId),
    group_chat: {
      name,
      product_category: 99,
      status: 1,
      tracker: 1,
      post_by_seller_only: 1,
      price: config.price,
      minimum_price: 0,
      discount_price: 0,
      always_ready: 1,
      toggle_max_order: false,
      checkout_type: 'cart',
      cta_text_button: 'Beli Sekarang',
      form: FORM,
      form_participant: FORM_PARTICIPANT,
      addon_digitals: [],
      file_detail_product: imageFile(config.imageUrl),
      group_status: 1,
      membership_status: 0,
      show_history: 1,
      deleted_file: [],
      use_wa_notification: 1,
      affiliate_status: 0,
      affiliate_commission_price: 0,
      customer_affiliate_status: 0,
      customer_affiliate_commission_price: 0,
      public_affiliate_status: 0,
      public_affiliate_commission_price: 0,
      affiliate_referral_code_status: 0,
      allow_review: 0,
      review_default_visibility: 'hide',
      show_sold_count: 0,
      combine_actual_sold_count: 0,
      terms_condition: termsCondition(),
    },
  }
}

export function eventPayload(
  userId: string,
  name: string,
  config: AutoConfig,
): Record<string, unknown> {
  return {
    type: 'event',
    user_id: Number(userId),
    event: {
      name,
      product_category: 2,
      status: 1,
      tracker: 1,
      logo: config.imageUrl.trim(),
      platform_type: config.platform,
      link_event: config.platform === 'online' ? config.linkEvent.trim() : '',
      event_note: '',
      location: config.platform === 'onsite' ? config.location.trim() : '',
      ticket_orientation: 'landscape',
      form_participant: FORM_PARTICIPANT_EVENT,
      active_feature_attendance: 1,
      checkout_type: 'cart',
      always_ready: 1,
      toggle_max_order: false,
      start_event: eventDate(config.startEvent),
      ...(config.platform === 'onsite' ? { end_event: eventEnd(config.startEvent) } : {}),
      time_zone: 7,
      price: config.price,
      minimum_price: 0,
      discount_price: 0,
      cta_text_button: 'Beli Sekarang',
      addon_digitals: [],
      form: FORM,
      file_detail_product: [],
      deleted_file: [],
      ticket_name: name,
      use_product_name_on_ticket: 1,
      certificate_mode: 'OFF',
      use_wa_notification: 1,
      allow_review: 0,
      review_default_visibility: 'hide',
      show_sold_count: 0,
      combine_actual_sold_count: 0,
      affiliate_status: 0,
      affiliate_commission_price: 0,
      customer_affiliate_status: 0,
      customer_affiliate_commission_price: 0,
      public_affiliate_status: 0,
      public_affiliate_commission_price: 0,
      affiliate_referral_code_status: 0,
      use_addon_group_chat: 0,
      terms_condition: termsCondition(),
    },
  }
}

export function physicalPayload(
  userId: string,
  name: string,
  config: AutoConfig,
): Record<string, unknown> {
  return {
    type: 'physical',
    user_id: Number(userId),
    physical_product: {
      name,
      product_category: 98,
      status: 1,
      tracker: 1,
      has_variant: 0,
      always_ready: 0,
      cta_text_button: 'Beli Sekarang',
      checkout_type: 'cart',
      pricingType: 'fixed',
      use_wa_notification: 1,
      package_height: config.height,
      package_length: config.length,
      package_weight: config.weight,
      package_width: config.width,
      is_variant_same_configuration: 0,
      price: config.price,
      stock: config.stock,
      form: FORM_PHYSICAL,
      file_detail_product: imageFile(config.imageUrl),
      deleted_file: [],
      affiliate_status: 0,
      affiliate_commission_price: 0,
      customer_affiliate_status: 0,
      customer_affiliate_commission_price: 0,
      public_affiliate_status: 0,
      public_affiliate_commission_price: 0,
      affiliate_referral_code_status: 0,
      toggle_max_order: false,
      physical_product_variant: [],
      physical_product_sellable_unit: [
        {
          price: config.price,
          stock: config.stock,
          discount_price: 0,
          weight: config.weight,
          length: config.length,
          width: config.width,
          height: config.height,
        },
      ],
      physical_product_wholesale_price: [],
      deleted_physical_product_variant_ids: [],
      deleted_physical_product_variant_option_ids: [],
      deleted_physical_product_wholesale_price_ids: [],
      allow_review: 0,
      review_default_visibility: 'hide',
      show_sold_count: 0,
      combine_actual_sold_count: 0,
    },
  }
}

export function productPayload(
  userId: string,
  name: string,
  config: AutoConfig,
): Record<string, unknown> {
  if (config.type === 'event') return eventPayload(userId, name, config)
  if (config.type === 'physical') return physicalPayload(userId, name, config)
  return config.type === 'group_chat'
    ? groupChatPayload(userId, name, config)
    : digitalPayload(userId, name, config)
}

