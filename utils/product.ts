import type { AutoConfig } from './types'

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
  const imageUrl = config.imageUrl.trim()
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
      form: '[{"label":"Email","required":true}]',
      file_detail_product: imageUrl
        ? [{ link: imageUrl, file_type: 'image', position: 1, source_link: 'upload' }]
        : [],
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
      terms_condition: {
        is_active: 0,
        terms_type: 'text',
        content: '',
        file_url: '',
        file_name: '',
        file_size: 0,
      },
    },
  }
}
