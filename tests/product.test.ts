import assert from 'node:assert/strict'
import {
  appointmentError,
  appointmentPayload,
  autoName,
  courseError,
  coursePayload,
  digitalError,
  digitalPayload,
  donationError,
  donationPayload,
  eventDate,
  eventEnd,
  eventError,
  eventPayload,
  groupChatError,
  groupChatPayload,
  physicalError,
  physicalPayload,
  presetConfigs,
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
  digitalSource: 'gdrive',
  digitalLink: 'https://drive.google.com',
  digitalFileName: '',
  groupMembership: 'lifetime',
  groupDuration: 1,
  platform: 'onsite',
  ticketOrientation: 'landscape',
  location: '',
  linkEvent: '',
  startEvent: '',
  appointmentMode: 'automatic',
  appointmentDay: 'Monday',
  appointmentStart: '12:00',
  appointmentEnd: '13:00',
  appointmentPoint: '',
  appointmentOnline: 'google_meet',
  appointmentOnsite: 'seller',
  appointmentSeller: '',
  instructorName: '',
  instructorBio: '',
  instructorPhoto: '',
  instructorRole: '',
  certificateTitle: '',
  organizerName: '',
  chapterTitle: '',
  lessonTitle: '',
  donationKind: 'donation',
  donationOptions: [5000],
  donationCustomAmount: false,
  tipItems: [],
  instructorId: 0,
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
assert.equal(body.digital_product.source_link, 'gdrive')
assert.equal(body.digital_product.link, 'https://drive.google.com')
assert.deepEqual(body.digital_product.file_detail_product, [])
assert.equal(typeof body.digital_product.form, 'string')

const digitalSources = [
  { source: 'gdrive', link: 'https://drive.google.com', stored: 'gdrive' },
  { source: 'others', link: ' https://triciptapatriot.com ', stored: 'others' },
  { source: 'upload', link: 'https://x.test/file.pdf', stored: 'upload' },
  { source: 'notes', link: 'Ini Notes', stored: 'others' },
] as const
for (const { source, link, stored } of digitalSources) {
  const digital = digitalPayload('1', 'QA', {
    ...config,
    digitalSource: source,
    digitalLink: link,
  }) as { digital_product: Record<string, unknown> }
  assert.equal(digital.digital_product.source_link, stored)
  assert.equal(digital.digital_product.link, link.trim())
}

assert.equal(digitalError(config), null)
assert.equal(
  digitalError({ digitalSource: 'gdrive', digitalLink: ' ' }),
  'Google Drive link is required.',
)
assert.equal(digitalError({ digitalSource: 'others', digitalLink: '' }), 'Product link is required.')
assert.equal(digitalError({ digitalSource: 'upload', digitalLink: '' }), 'Product file is required.')
assert.equal(digitalError({ digitalSource: 'notes', digitalLink: ' ' }), 'Notes are required.')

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
assert.equal(group.group_chat.membership_status, 0)
assert.equal('membership_period' in group.group_chat, false)
const monthlyGroup = groupChatPayload('1', 'G', {
  ...groupConfig,
  groupMembership: 'monthly',
  groupDuration: 3,
}) as { group_chat: Record<string, unknown> }
assert.equal(monthlyGroup.group_chat.membership_status, 1)
assert.equal(monthlyGroup.group_chat.membership_period, 3)
assert.equal(
  groupChatError({ groupMembership: 'monthly', groupDuration: 0 }),
  'Membership duration must be 1 month or more.',
)
assert.equal(groupChatError({ groupMembership: 'monthly', groupDuration: 1.5 }), 'Membership duration must be 1 month or more.')
assert.equal(groupChatError({ groupMembership: 'lifetime', groupDuration: 0 }), null)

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
assert.equal(event.event.ticket_orientation, 'landscape')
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

const portraitEvent = eventPayload('141259', 'Event 1', {
  ...eventConfig,
  ticketOrientation: 'portrait',
}) as { event: Record<string, unknown> }
assert.equal(portraitEvent.event.ticket_orientation, 'portrait')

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

const appointmentConfig: AutoConfig = {
  ...config,
  type: 'appointment',
  price: 5000,
  appointmentMode: 'static-online',
  appointmentPoint: ' meet.google.com ',
}
const appointment = appointmentPayload('141259', 'Appointment 1', appointmentConfig) as {
  type: string
  user_id: number
  appointment: Record<string, unknown>
}
assert.equal(appointment.type, 'appointment')
assert.equal(appointment.user_id, 141259)
assert.equal(appointment.appointment.name, 'Appointment 1')
assert.equal(appointment.appointment.product_category, 5)
assert.equal(appointment.appointment.platform, 'google_meet')
assert.equal(appointment.appointment.meeting_type, 'group')
assert.equal(appointment.appointment.meeting_point, 'meet.google.com')
assert.equal(appointment.appointment.price, 5000)
assert.deepEqual(appointment.appointment.file_detail_product, [])
const schedule = appointment.appointment.schedule_template as Record<string, unknown>[]
assert.equal(schedule.length, 1)
const slot = schedule[0] as Record<string, unknown>
assert.equal(slot.day, 'Monday')
assert.equal(slot.start_time, '12:00')
assert.equal(slot.end_time, '13:00')
assert.equal(slot.duration_minutes, 15)
assert.equal(slot.quota, 1)
assert.equal(slot.type, 'schedule')
assert.deepEqual(JSON.parse(String(appointment.appointment.form_participant)), [
  { label: 'Nama Peserta', required: true, type: 'short_answer' },
])
assert.equal((productPayload('1', 'A', appointmentConfig) as { type: string }).type, 'appointment')

const zoomAppointment = appointmentPayload('1', 'A', {
  ...appointmentConfig,
  appointmentOnline: 'zoom',
  appointmentPoint: ' zoom.us ',
}) as { appointment: Record<string, unknown> }
assert.equal(zoomAppointment.appointment.platform, 'zoom')
assert.equal(zoomAppointment.appointment.meeting_point, 'zoom.us')

const otherAppointment = appointmentPayload('1', 'A', {
  ...appointmentConfig,
  appointmentOnline: 'other',
  appointmentPoint: ' https://x.test/room ',
}) as { appointment: Record<string, unknown> }
assert.equal(otherAppointment.appointment.platform, 'other')
assert.equal(otherAppointment.appointment.meeting_point, 'https://x.test/room')

const automaticAppointment = appointmentPayload('1', 'A', config) as {
  appointment: Record<string, unknown>
}
assert.equal(automaticAppointment.appointment.platform, 'google_calendar')
assert.equal(automaticAppointment.appointment.meeting_point, '')

const onsiteAppointment = appointmentPayload('1', 'A', {
  ...appointmentConfig,
  appointmentMode: 'static-onsite',
  appointmentOnsite: 'seller',
  appointmentPoint: 'ignored',
  appointmentSeller: ' Jalan Merdeka 1 ',
}) as { appointment: Record<string, unknown> }
assert.equal(onsiteAppointment.appointment.platform, 'onsite')
assert.equal(onsiteAppointment.appointment.meeting_point, 'Jalan Merdeka 1')
assert.deepEqual(JSON.parse(String(onsiteAppointment.appointment.form_participant)), [
  { label: 'Nama Peserta', required: true, type: 'short_answer' },
])

const buyerAppointment = appointmentPayload('1', 'A', {
  ...appointmentConfig,
  appointmentMode: 'static-onsite',
  appointmentOnsite: 'buyer',
}) as { appointment: Record<string, unknown> }
assert.equal(buyerAppointment.appointment.platform, 'private')
assert.equal(buyerAppointment.appointment.meeting_point, '')
assert.deepEqual(JSON.parse(String(buyerAppointment.appointment.form_participant)), [
  { label: 'Nama Peserta', required: true, type: 'short_answer' },
  { label: 'Alamat Peserta', required: true, type: 'short_answer' },
])

const appointmentWithImage = appointmentPayload('1', 'A', {
  ...appointmentConfig,
  imageUrl: 'https://x/appointment.webp',
}) as { appointment: Record<string, unknown> }
assert.deepEqual(appointmentWithImage.appointment.file_detail_product, [
  { link: 'https://x/appointment.webp', file_type: 'image', position: 1, source_link: 'upload' },
])

assert.equal(appointmentError(appointmentConfig), null)
assert.equal(appointmentError(config), 'Automatic Link is coming soon.')
assert.equal(
  appointmentError({ ...appointmentConfig, appointmentDay: ' ' }),
  'Appointment day is required.',
)
assert.equal(
  appointmentError({ ...appointmentConfig, appointmentStart: '' }),
  'Appointment start time is required.',
)
assert.equal(
  appointmentError({ ...appointmentConfig, appointmentEnd: '' }),
  'Appointment end time is required.',
)
assert.equal(
  appointmentError({ ...appointmentConfig, appointmentEnd: '12:00' }),
  'Appointment end time must be after start time.',
)
assert.equal(
  appointmentError({ ...appointmentConfig, appointmentPoint: '  ' }),
  'Google Meet link is required.',
)
assert.equal(
  appointmentError({ ...appointmentConfig, appointmentOnline: 'zoom', appointmentPoint: '  ' }),
  'Zoom link is required.',
)
assert.equal(
  appointmentError({ ...appointmentConfig, appointmentOnline: 'other', appointmentPoint: '  ' }),
  'Link is required.',
)
assert.equal(
  appointmentError({
    ...appointmentConfig,
    appointmentMode: 'static-onsite',
    appointmentOnsite: 'seller',
    appointmentSeller: '',
  }),
  'Seller address is required.',
)
assert.equal(
  appointmentError({
    ...appointmentConfig,
    appointmentMode: 'static-onsite',
    appointmentOnsite: 'buyer',
    appointmentSeller: '',
  }),
  null,
)

const courseConfig: AutoConfig = {
  ...config,
  type: 'course',
  imageUrl: 'https://x/certificate.webp',
  instructorName: ' Nama Instruktur ',
  instructorBio: ' Profil instruktur ',
  instructorPhoto: 'https://x/instructor.webp',
  instructorRole: ' Role Instruktur ',
  certificateTitle: ' Nama Kelas Sertifikat ',
  organizerName: ' Nama Penyelenggara ',
  chapterTitle: ' Judul Chapter ',
  lessonTitle: ' Judul Materi ',
  instructorId: 282,
}
const course = coursePayload('141259', 'Kelas Online 1', courseConfig) as {
  type: string
  user_id: number
  course: Record<string, unknown>
}
assert.equal(course.type, 'course')
assert.equal(course.user_id, 141259)
assert.equal(course.course.name, 'Kelas Online 1')
assert.equal(course.course.product_category, 99)
assert.equal(course.course.price, 50000)
assert.equal(course.course.instructor_id, 282)
assert.equal(course.course.instructor_role, 'Role Instruktur')
assert.equal(course.course.certificate_active, 1)
assert.equal(course.course.certificate_title, 'Nama Kelas Sertifikat')
assert.equal(course.course.organizer_name, 'Nama Penyelenggara')
assert.equal(course.course.logo, 'https://x/certificate.webp')
assert.deepEqual(course.course.file_detail_product, [
  { link: 'https://x/certificate.webp', file_type: 'image', position: 1, source_link: 'upload' },
])
assert.deepEqual(JSON.parse(String(course.course.form_student)), [
  { label: 'Email Peserta', type: 'short_answer', required: true },
  { label: 'Nomor WhatsApp', type: 'short_answer', required: true },
])
const chapters = course.course.chapters as Record<string, unknown>[]
assert.equal(chapters.length, 1)
assert.equal(chapters[0]?.title, 'Judul Chapter')
const lessons = chapters[0]?.lessons as Record<string, unknown>[]
assert.equal(lessons.length, 1)
assert.equal(lessons[0]?.title, 'Judul Materi')
assert.equal(lessons[0]?.certificate_required, 1)
assert.equal((productPayload('1', 'A', courseConfig) as { type: string }).type, 'course')
assert.equal(courseError(courseConfig), null)
assert.equal(
  courseError({ ...courseConfig, imageUrl: ' ' }),
  'Certificate logo is required.',
)
assert.equal(
  courseError({ ...courseConfig, instructorName: ' ' }),
  'Instructor name is required.',
)
assert.equal(
  courseError({ ...courseConfig, instructorBio: '' }),
  'Instructor profile is required.',
)
assert.equal(
  courseError({ ...courseConfig, instructorPhoto: '' }),
  'Instructor photo is required.',
)
assert.equal(
  courseError({ ...courseConfig, instructorRole: '' }),
  'Instructor role is required.',
)
assert.equal(
  courseError({ ...courseConfig, certificateTitle: '' }),
  'Certificate class name is required.',
)
assert.equal(
  courseError({ ...courseConfig, organizerName: '' }),
  'Organizer name is required.',
)
assert.equal(
  courseError({ ...courseConfig, chapterTitle: '' }),
  'Chapter title is required.',
)
assert.equal(
  courseError({ ...courseConfig, lessonTitle: '' }),
  'Lesson title is required.',
)

const donationConfig: AutoConfig = {
  ...config,
  type: 'donation',
  price: 0,
}
const donation = donationPayload('141259', 'Donasi 1', donationConfig) as {
  type: string
  user_id: number
  donation_product: Record<string, unknown>
}
assert.equal(donation.type, 'donation')
assert.equal(donation.user_id, 141259)
assert.equal(donation.donation_product.name, 'Donasi 1')
assert.equal(donation.donation_product.product_category, 99)
assert.equal(donation.donation_product.type, 'donation')
assert.deepEqual(donation.donation_product.donation_options, [{ id: 0, amount: 5000 }])
assert.equal(donation.donation_product.allow_custom_amount, 0)
assert.equal('tip_items' in donation.donation_product, false)
assert.deepEqual(donation.donation_product.file_detail_product, [])
assert.equal(donation.donation_product.checkout_type, 'direct')
assert.equal(donation.donation_product.cta_text_button, 'Donasi Sekarang')
assert.equal((productPayload('1', 'A', donationConfig) as { type: string }).type, 'donation')

const donationWithImage = donationPayload('1', 'D', {
  ...donationConfig,
  imageUrl: 'https://x/donation.webp',
}) as { donation_product: Record<string, unknown> }
assert.deepEqual(donationWithImage.donation_product.file_detail_product, [
  { link: 'https://x/donation.webp', file_type: 'image', position: 1, source_link: 'upload' },
])

const customDonation = donationPayload('1', 'D', {
  ...donationConfig,
  donationOptions: [],
  donationCustomAmount: true,
}) as { donation_product: Record<string, unknown> }
assert.deepEqual(customDonation.donation_product.donation_options, [])
assert.equal(customDonation.donation_product.allow_custom_amount, 1)

const bothDonation = donationPayload('1', 'D', {
  ...donationConfig,
  donationCustomAmount: true,
}) as { donation_product: Record<string, unknown> }
assert.deepEqual(bothDonation.donation_product.donation_options, [{ id: 0, amount: 5000 }])
assert.equal(bothDonation.donation_product.allow_custom_amount, 1)

const tipConfig: AutoConfig = {
  ...donationConfig,
  donationKind: 'tip',
  donationOptions: [],
  tipItems: [{ name: ' Tip ', amount: 5000 }],
}
const tip = donationPayload('141259', 'Donasi 1', tipConfig) as {
  donation_product: Record<string, unknown>
}
assert.equal(tip.donation_product.type, 'tip')
assert.equal(tip.donation_product.allow_custom_amount, 1)
assert.deepEqual(tip.donation_product.tip_items, [{ id: 0, name: 'Tip', amount: 5000 }])
assert.equal('donation_options' in tip.donation_product, false)

assert.equal(donationError(donationConfig), null)
assert.equal(donationError(tipConfig), null)
assert.equal(
  donationError({ ...donationConfig, donationOptions: [], donationCustomAmount: false }),
  'Set a donation amount option or let the donor decide the amount.',
)
assert.equal(
  donationError({ ...donationConfig, donationOptions: [0] }),
  'Donation amount must be more than 0.',
)
assert.equal(
  donationError({ ...tipConfig, tipItems: [] }),
  'At least one tip option is required.',
)
assert.equal(
  donationError({ ...tipConfig, tipItems: [{ name: ' ', amount: 5000 }] }),
  'Tip name is required.',
)
assert.equal(
  donationError({ ...tipConfig, tipItems: [{ name: 'Tip', amount: 0 }] }),
  'Tip amount must be more than 0.',
)

const PRESET_IMAGES = {
  digital: 'data:image/jpeg;base64,AAA',
  group_chat: 'data:image/jpeg;base64,AAA',
  event: 'data:image/jpeg;base64,AAA',
  physical: 'data:image/jpeg;base64,AAA',
  appointment: 'data:image/jpeg;base64,AAA',
  course: 'data:image/jpeg;base64,AAA',
  donation: 'data:image/jpeg;base64,AAA',
}
const preset = presetConfigs(config, PRESET_IMAGES)
assert.deepEqual(
  preset.map((item) => item.type),
  ['digital', 'group_chat', 'event', 'physical', 'appointment', 'course', 'donation'],
)
assert.deepEqual(
  preset.map((item) => item.prefix),
  ['Produk Digital', 'Group Chat', 'Event', 'Produk Fisik', 'Appointment', 'Kelas Online', 'Donasi'],
)
assert.ok(preset.every((item) => item.count === 1))
assert.ok(preset.every((item) => item.imageUrl === 'data:image/jpeg;base64,AAA'))
assert.ok(preset.every((item) => item.instructorPhoto === 'data:image/jpeg;base64,AAA'))
assert.ok(preset.every((item) => autoName(item.prefix, 1) !== autoName(item.prefix, 2)))
const perType = presetConfigs(
  { ...config, imageUrl: 'https://x/base.webp' },
  { digital: 'https://x/digital.webp' },
)
assert.equal(
  perType.find((item) => item.type === 'digital')?.imageUrl,
  'https://x/digital.webp',
)
assert.equal(perType.find((item) => item.type === 'event')?.imageUrl, 'https://x/base.webp')

const fallbackDigital = presetConfigs(
  { ...config, digitalSource: 'upload', digitalLink: '' },
  PRESET_IMAGES,
).find((item) => item.type === 'digital')
assert.equal(fallbackDigital?.digitalSource, 'gdrive')
assert.equal(fallbackDigital?.digitalLink, 'https://drive.google.com')

const autoAppointment = presetConfigs(
  { ...config, appointmentMode: 'automatic' },
  PRESET_IMAGES,
).find((item) => item.type === 'appointment')
assert.equal(autoAppointment?.appointmentMode, 'static-online')

const emptyTip = presetConfigs(
  { ...config, donationKind: 'tip', tipItems: [], donationOptions: [] },
  PRESET_IMAGES,
).find((item) => item.type === 'donation')
assert.equal(emptyTip?.donationKind, 'donation')
assert.deepEqual(emptyTip?.donationOptions, [50000])

const pricedDonation = presetConfigs(
  { ...config, price: 75000, donationOptions: [5000] },
  PRESET_IMAGES,
).find((item) => item.type === 'donation')
assert.deepEqual(pricedDonation?.donationOptions, [75000])

const customDonationPreset = presetConfigs(
  { ...config, price: 0, donationOptions: [], donationCustomAmount: true },
  PRESET_IMAGES,
).find((item) => item.type === 'donation')
assert.deepEqual(customDonationPreset?.donationOptions, [])
assert.equal(customDonationPreset?.donationCustomAmount, true)

console.log('product.test: ok')
