import type { AutoConfig, ProductType } from './types'

// Bump when the content script's product generation contract changes, so the
// panel refuses to run on a stale content script from an older build.
export const AUTO_PROTOCOL = 18

// One-click preset: one product of every type, in this creation order.
export const PRESET_TYPES: ProductType[] = [
  'digital',
  'group_chat',
  'event',
  'physical',
  'appointment',
  'course',
  'donation',
]

export const PRODUCT_TYPE_NAMES: Record<ProductType, string> = {
  digital: 'Produk Digital',
  group_chat: 'Group Chat',
  event: 'Event',
  physical: 'Produk Fisik',
  appointment: 'Appointment',
  course: 'Kelas Online',
  donation: 'Donasi',
}

// Names must stay unique per account, so callers keep numbering across types.
export function presetConfigs(
  base: AutoConfig,
  images: Partial<Record<ProductType, string>> = {},
): AutoConfig[] {
  return PRESET_TYPES.map((type) => {
    const imageUrl = images[type] ?? base.imageUrl
    const config: AutoConfig = {
      ...base,
      type,
      count: 1,
      prefix: PRODUCT_TYPE_NAMES[type],
      imageUrl,
      instructorPhoto: imageUrl,
    }
    if (type === 'digital' && digitalError(config)) {
      config.digitalSource = 'gdrive'
      config.digitalLink = 'https://drive.google.com'
    }
    if (type === 'appointment' && config.appointmentMode === 'automatic') {
      // The site's automatic calendar link is not implemented yet.
      config.appointmentMode = 'static-online'
    }
    if (type === 'donation') {
      if (config.donationKind === 'tip' && config.tipItems.length === 0) {
        config.donationKind = 'donation'
        config.donationCustomAmount = false
      }
      // Donation has no price field; the preset price becomes its one nominal.
      if (config.donationKind === 'donation' && config.price > 0) {
        config.donationOptions = [config.price]
      }
      if (
        config.donationKind === 'donation' &&
        config.donationOptions.length === 0 &&
        !config.donationCustomAmount
      ) {
        config.donationOptions = [5000]
      }
    }
    return config
  })
}

const FORM = '[{"label":"Email","required":true}]'
const FORM_STUDENT =
  '[{"label":"Email Peserta","type":"short_answer","required":true},{"label":"Nomor WhatsApp","type":"short_answer","required":true}]'
const FORM_PHYSICAL =
  '[{"label":"Email","required":true},{"label":"Nomor WhatsApp","required":true},{"label":"Nama Pembeli","required":true}]'
const FORM_PARTICIPANT =
  '[{"label":"Email","type":"short_answer","required":true},{"label":"Nomor WhatsApp","type":"short_answer","required":true}]'
const FORM_PARTICIPANT_EVENT = '[{"label":"Nama Peserta","required":true,"type":"short_answer"}]'
const FORM_PARTICIPANT_ADDRESS =
  '[{"label":"Nama Peserta","required":true,"type":"short_answer"},{"label":"Alamat Peserta","required":true,"type":"short_answer"}]'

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

export function appointmentError(
  config: Pick<
    AutoConfig,
    | 'appointmentMode'
    | 'appointmentDay'
    | 'appointmentStart'
    | 'appointmentEnd'
    | 'appointmentPoint'
    | 'appointmentOnline'
    | 'appointmentOnsite'
    | 'appointmentSeller'
  >,
): string | null {
  if (config.appointmentMode === 'automatic') return 'Automatic Link is coming soon.'
  if (!config.appointmentDay.trim()) return 'Appointment day is required.'
  if (!config.appointmentStart) return 'Appointment start time is required.'
  if (!config.appointmentEnd) return 'Appointment end time is required.'
  if (config.appointmentEnd <= config.appointmentStart) {
    return 'Appointment end time must be after start time.'
  }
  if (config.appointmentMode === 'static-online' && !config.appointmentPoint.trim()) {
    return `${{ google_meet: 'Google Meet link', zoom: 'Zoom link', other: 'Link' }[config.appointmentOnline]} is required.`
  }
  if (
    config.appointmentMode === 'static-onsite' &&
    config.appointmentOnsite === 'seller' &&
    !config.appointmentSeller.trim()
  ) {
    return 'Seller address is required.'
  }
  return null
}

// Names must be unique per account; the caller starts the index after the
// account's existing products so repeat runs do not collide.
export function autoName(prefix: string, index: number): string {
  return `${prefix.trim()} ${index}`
}

export function digitalError(
  config: Pick<AutoConfig, 'digitalSource' | 'digitalLink'>,
): string | null {
  if (config.digitalLink.trim()) return null
  if (config.digitalSource === 'gdrive') return 'Google Drive link is required.'
  if (config.digitalSource === 'upload') return 'Product file is required.'
  if (config.digitalSource === 'notes') return 'Notes are required.'
  return 'Product link is required.'
}

export function groupChatError(
  config: Pick<AutoConfig, 'groupMembership' | 'groupDuration'>,
): string | null {
  if (config.groupMembership !== 'monthly') return null
  if (!Number.isInteger(config.groupDuration) || config.groupDuration < 1) {
    return 'Membership duration must be 1 month or more.'
  }
  return null
}

export function donationError(
  config: Pick<
    AutoConfig,
    'donationKind' | 'donationOptions' | 'donationCustomAmount' | 'tipItems'
  >,
): string | null {
  if (config.donationKind === 'tip') {
    if (config.tipItems.length === 0) return 'At least one tip option is required.'
    if (config.tipItems.some((item) => !item.name.trim())) return 'Tip name is required.'
    if (config.tipItems.some((item) => !(item.amount > 0))) {
      return 'Tip amount must be more than 0.'
    }
    return null
  }
  if (config.donationOptions.length === 0 && !config.donationCustomAmount) {
    return 'Set a donation amount option or let the donor decide the amount.'
  }
  if (config.donationOptions.some((amount) => !(amount > 0))) {
    return 'Donation amount must be more than 0.'
  }
  return null
}

export function courseError(
  config: Pick<
    AutoConfig,
    | 'imageUrl'
    | 'instructorName'
    | 'instructorBio'
    | 'instructorPhoto'
    | 'instructorRole'
    | 'certificateTitle'
    | 'organizerName'
    | 'chapterTitle'
    | 'lessonTitle'
  >,
): string | null {
  if (!config.imageUrl.trim()) return 'Certificate logo is required.'
  if (!config.instructorName.trim()) return 'Instructor name is required.'
  if (!config.instructorBio.trim()) return 'Instructor profile is required.'
  if (!config.instructorPhoto.trim()) return 'Instructor photo is required.'
  if (!config.instructorRole.trim()) return 'Instructor role is required.'
  if (!config.certificateTitle.trim()) return 'Certificate class name is required.'
  if (!config.organizerName.trim()) return 'Organizer name is required.'
  if (!config.chapterTitle.trim()) return 'Chapter title is required.'
  if (!config.lessonTitle.trim()) return 'Lesson title is required.'
  return null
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
      // The site saves the Notes option as source_link "others" with the note text as the link.
      source_link: config.digitalSource === 'notes' ? 'others' : config.digitalSource,
      link: config.digitalLink.trim(),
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
  const monthly = config.groupMembership === 'monthly'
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
      membership_status: monthly ? 1 : 0,
      // Lifetime access sends no period at all, matching the site.
      ...(monthly ? { membership_period: config.groupDuration } : {}),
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

export function coursePayload(
  userId: string,
  name: string,
  config: AutoConfig,
): Record<string, unknown> {
  return {
    type: 'course',
    user_id: Number(userId),
    course: {
      name,
      product_category: 99,
      status: 1,
      tracker: 1,
      file_detail_product: imageFile(config.imageUrl),
      deleted_file: [],
      price: config.price,
      minimum_price: 0,
      discount_price: 0,
      membership_status: 0,
      membership_period: 0,
      always_ready: 1,
      toggle_max_order: false,
      instructor_id: config.instructorId,
      instructor_role: config.instructorRole.trim(),
      certificate_active: 1,
      certificate_title: config.certificateTitle.trim(),
      use_product_name_on_certificate: 0,
      organizer_name: config.organizerName.trim(),
      logo: config.imageUrl.trim(),
      addon_digitals: [],
      checkout_type: 'cart',
      cta_text_button: 'Beli Sekarang',
      form: FORM,
      form_student: FORM_STUDENT,
      use_wa_notification: 1,
      affiliate_status: 0,
      affiliate_commission_price: 0,
      customer_affiliate_status: 0,
      customer_affiliate_commission_price: 0,
      public_affiliate_status: 0,
      public_affiliate_commission_price: 0,
      affiliate_referral_code_status: 0,
      chapters: [
        {
          position: 1,
          title: config.chapterTitle.trim(),
          lessons: [
            {
              position: 1,
              title: config.lessonTitle.trim(),
              certificate_required: 1,
              description: '',
              type: 0,
              article: '<h5><span style="color: rgb(46, 44, 54);">Artikel</span></h5>',
              link: '',
              thumbnail_video: '',
              backup_link: '',
            },
          ],
        },
      ],
      use_addon_group_chat: 0,
      allow_review: 0,
      review_default_visibility: 'hide',
      show_sold_count: 0,
      combine_actual_sold_count: 0,
      terms_condition: termsCondition(),
      widget_chat_id: 0,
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
      ticket_orientation: config.ticketOrientation,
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

export function donationPayload(
  userId: string,
  name: string,
  config: AutoConfig,
): Record<string, unknown> {
  const tip = config.donationKind === 'tip'
  return {
    type: 'donation',
    user_id: Number(userId),
    donation_product: {
      name,
      product_category: 99,
      status: 1,
      tracker: 1,
      description: '',
      note: '',
      seller_contact: '',
      type: tip ? 'tip' : 'donation',
      ...(tip
        ? {
            allow_custom_amount: 1,
            tip_items: config.tipItems.map((item) => ({
              id: 0,
              name: item.name.trim(),
              amount: item.amount,
            })),
          }
        : {
            donation_options: config.donationOptions.map((amount) => ({ id: 0, amount })),
            allow_custom_amount: config.donationCustomAmount ? 1 : 0,
          }),
      checkout_type: 'direct',
      cta_text_button: 'Donasi Sekarang',
      form: FORM,
      file_detail_product: imageFile(config.imageUrl),
      deleted_file: [],
      use_wa_notification: 1,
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

const APPOINTMENT_PLATFORMS = {
  automatic: 'google_calendar',
  'static-onsite': 'onsite',
} as const

export function appointmentPayload(
  userId: string,
  name: string,
  config: AutoConfig,
): Record<string, unknown> {
  const buyerAddress =
    config.appointmentMode === 'static-onsite' && config.appointmentOnsite === 'buyer'
  const platform = buyerAddress
    ? 'private'
    : config.appointmentMode === 'static-online'
      ? config.appointmentOnline
      : APPOINTMENT_PLATFORMS[config.appointmentMode]
  const meetingPoint =
    config.appointmentMode === 'static-online'
      ? config.appointmentPoint.trim()
      : config.appointmentMode === 'static-onsite' && !buyerAddress
        ? config.appointmentSeller.trim()
        : ''
  return {
    type: 'appointment',
    user_id: Number(userId),
    appointment: {
      name,
      product_category: 5,
      status: 1,
      tracker: 1,
      platform,
      meeting_type: 'group',
      meeting_point: meetingPoint,
      maximum_date_schedule: '',
      maximum_booking_period: 30,
      toggle_max_order: false,
      calendar_auth: {
        access_token: '',
        refresh_token: '',
        token_type: '',
        expiry: '',
        calendar_email: '',
      },
      checkout_type: 'cart',
      form: FORM,
      form_participant: buyerAddress ? FORM_PARTICIPANT_ADDRESS : FORM_PARTICIPANT_EVENT,
      schedule_template: [
        {
          id: 0,
          day: config.appointmentDay,
          session_name: '',
          start_date: '',
          end_date: '',
          start_time: config.appointmentStart,
          end_time: config.appointmentEnd,
          duration_minutes: 15,
          quota: 1,
          always_ready: 0,
          type: 'schedule',
          status: 1,
          use_different_template_price: 0,
        },
      ],
      deleted_schedule_template_ids: [],
      deleted_session_timeslot_ids: [],
      time_zone: 7,
      price: config.price,
      discount_price: 0,
      cta_text_button: 'Beli Sekarang',
      file_detail_product: imageFile(config.imageUrl),
      deleted_file: [],
      allow_purchase_while_session_start: false,
      use_wa_notification: 1,
      affiliate_status: 0,
      affiliate_commission_price: 0,
      customer_affiliate_status: 0,
      customer_affiliate_commission_price: 0,
      public_affiliate_status: 0,
      public_affiliate_commission_price: 0,
      affiliate_referral_code_status: 0,
      use_addon_group_chat: 0,
      deleted_timeslot_price_ids: [],
      allow_review: 0,
      review_default_visibility: 'hide',
      show_sold_count: 0,
      combine_actual_sold_count: 0,
      certificate_mode: 'OFF',
      terms_condition: termsCondition(),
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
  if (config.type === 'appointment') return appointmentPayload(userId, name, config)
  if (config.type === 'course') return coursePayload(userId, name, config)
  if (config.type === 'donation') return donationPayload(userId, name, config)
  return config.type === 'group_chat'
    ? groupChatPayload(userId, name, config)
    : digitalPayload(userId, name, config)
}

