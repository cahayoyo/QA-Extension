import type { SingapayRequest } from './singapay'

export type Environment = 'production' | 'staging' | 'unknown'

export type PageUser = {
  id: string
  name: string
  email: string
  emailVerified: boolean
  phone: string
  phoneVerified: boolean
  accountVerified: boolean
  twoFaEnabled: boolean | null
  physicalProductBanned: boolean | null
  hasPhysicalProduct: boolean | null
  package: string
  packageRemainingDays: number | null
  packageExpiredAt: string
  packageWithdrawalLimit: number | null
  kyc: string
}

export type PageStats = {
  totalProduct: number
  totalSubdomain: number
  totalLandingPage: number
  totalCreatorLink: number
  totalOwnedGroupChat: number
  totalPaidGroupChat: number
  totalPaidCourse: number
  totalAffiliateTransaction: number
  totalSellerPaidTransaction: number
  totalSellerPendingTransaction: number
  totalSellerExpiredTransaction: number
  totalAffiliatePaidTransaction: number
  totalAffiliatePendingTransaction: number
  totalAffiliateExpiredTransaction: number
  totalDirectPaymentPaidTransaction: number
  totalDirectPaymentPendingTransaction: number
  totalDirectPaymentExpiredTransaction: number
  tokenCsAiPro: number
  tokenDigital: number
  tokenEvent: number
  tokenAppointment: number
  tokenGroupChat: number
  tokenOnlineCourse: number
  balance: number
  pendingBalance: number
  remainingWithdrawalLimit: number
  autoWithdrawalEnabled: boolean | null
  autoWithdrawalMode: string
  autoWithdrawalHours: number[] | null
  autoWithdrawalMinAmount: number | null
}

export type PageInfo = {
  url: string
  env: Environment
  viewport: { width: number; height: number }
  userAgent: string
  browserVersion: string | null
  user: PageUser | null
  stats: PageStats | null
}

export type JarvisTaskItem = {
  key: string
  title: string
  statusCode: string
  statusName: string
  statusOrder: number
  priority: string
  assignedToMe: boolean
  assigneeName: string
  taskType: string
  epic: string | null
  platform: string | null
  workCategory: string | null
  parentKey: string | null
  parentTitle: string | null
  url: string
}

export type JarvisMyTasks = {
  user: { id: number; name: string; jobRole: string }
  sprint: { name: string; endDate: string; taskCount: number }
  tasks: JarvisTaskItem[]
  fetchedAt: number
}

export type StepEvent = {
  at: number
  kind: 'click' | 'input' | 'route'
  label: string
}

export type ConsoleEntry = {
  at: number
  level: 'log' | 'info' | 'warn' | 'error'
  message: string
}

export type NetworkEntry = {
  at: number
  method: string
  url: string
  status: number
  durationMs: number
  type?: 'xhr' | 'fetch'
  error?: string
  requestHeaders?: [string, string][]
  responseHeaders?: [string, string][]
  requestBody?: string
  responseBody?: string
}

export type CaptureData = {
  page: PageInfo | null
  steps: StepEvent[]
  console: ConsoleEntry[]
  recording: boolean
  logs: boolean
}

// id/rev come from the IndexedDB log so a live update can replace the stored
// row instead of duplicating it in an open console.
export type NetworkLogEntry = NetworkEntry & { id: number; rev: number }

// Fractions of the viewport, so a crop survives the recorder downscaling the
// captured tab to fit its encoder.
export type CaptureCrop = { x: number; y: number; width: number; height: number }

export type VideoState = {
  tabId: number
  startedAt: number
  filename: string
  // A picked screen/window records in its own tab, so the clip survives the
  // side panel closing.
  recorderTabId?: number
}

export type VideoClip = {
  url: string
  filename: string
  durationMs: number
  bytes: number
  recorderTabId?: number
}

export type ProductType =
  | 'digital'
  | 'group_chat'
  | 'event'
  | 'physical'
  | 'appointment'
  | 'course'
  | 'donation'
export type DigitalSource = 'gdrive' | 'others' | 'upload' | 'notes'
export type GroupMembership = 'lifetime' | 'monthly'
export type EventPlatform = 'onsite' | 'online'
export type TicketOrientation = 'landscape' | 'portrait'
export type AppointmentMode = 'automatic' | 'static-online' | 'static-onsite'
export type AppointmentOnsite = 'seller' | 'buyer'
export type AppointmentOnline = 'google_meet' | 'zoom' | 'other'
export type DonationKind = 'donation' | 'tip'
export type TipItem = { name: string; amount: number }

export type AutoConfig = {
  type: ProductType
  count: number
  prefix: string
  price: number
  stock: number
  weight: number
  length: number
  width: number
  height: number
  imageUrl: string
  digitalSource: DigitalSource
  digitalLink: string
  digitalFileName: string
  groupMembership: GroupMembership
  groupDuration: number
  platform: EventPlatform
  ticketOrientation: TicketOrientation
  location: string
  linkEvent: string
  startEvent: string
  appointmentMode: AppointmentMode
  appointmentDay: string
  appointmentStart: string
  appointmentEnd: string
  appointmentPoint: string
  appointmentOnline: AppointmentOnline
  appointmentOnsite: AppointmentOnsite
  appointmentSeller: string
  instructorName: string
  instructorBio: string
  instructorPhoto: string
  instructorRole: string
  certificateTitle: string
  organizerName: string
  chapterTitle: string
  lessonTitle: string
  donationKind: DonationKind
  donationOptions: number[]
  donationCustomAmount: boolean
  tipItems: TipItem[]
  // Filled by the content script after creating the instructor.
  instructorId: number
}

export type AutoItem = {
  index: number
  name: string
  ok: boolean
  id?: number
  error?: string
}

export type AutoJob = {
  tabId: number
  running: boolean
  done: number
  total: number
  items: AutoItem[]
  error?: string
}

export type RuntimeMessage =
  | { type: 'qa:page'; payload: PageInfo }
  | { type: 'qa:tiksmart-profile' }
  | { type: 'qa:step'; payload: StepEvent }
  | { type: 'qa:console'; payload: ConsoleEntry }
  | { type: 'qa:http'; payload: NetworkEntry }
  | { type: 'qa:step-remove'; payload: { index: number } }
  | { type: 'qa:steps-clear' }
  | { type: 'qa:network-clear'; payload: { tabId: number } }
  | { type: 'qa:console-clear'; payload: { tabId: number } }
  | { type: 'qa:record'; payload: { active: boolean; tabId?: number } }
  | { type: 'qa:logs'; payload: { active: boolean; tabId?: number } }
  | { type: 'qa:meta' }
  | { type: 'qa:capture'; payload?: { tabId: number } }
  | { type: 'qa:network-list'; payload: { tabId: number } }
  | { type: 'qa:network-update'; payload: { tabId: number; entry: NetworkLogEntry } }
  | { type: 'qa:network-cleared'; payload: { tabId: number } }
  | { type: 'qa:network-clear-all' }
  | { type: 'qa:network-reset' }
  | { type: 'qa:clear' }
  | { type: 'qa:screenshot' }
  | { type: 'qa:shot-edit'; payload: { dataUrl: string; filename: string } }
  | { type: 'qa:video-start'; payload?: { crop?: CaptureCrop; label?: string; pick?: boolean } }
  | { type: 'qa:recorder-ready' }
  | { type: 'qa:recorder-failed'; payload: { cancelled: boolean; error: string } }
  | { type: 'qa:video-stop' }
  | { type: 'qa:video-state' }
  | { type: 'qa:video-download' }
  | { type: 'qa:video-discard' }
  | { type: 'qa:video-finished'; payload: VideoClip }
  | { type: 'qa:tab-capture'; payload: { tabId: number } }
  | { type: 'qa:auto-start'; payload: { configs: AutoConfig[] } }
  | { type: 'qa:auto-stop' }
  | { type: 'qa:auto-clear' }
  | { type: 'qa:auto-state' }
  | { type: 'qa:auto-ready' }
  | { type: 'qa:auto-progress'; payload: AutoItem }
  | { type: 'qa:auto-finished'; payload: { error?: string } }
  | { type: 'qa:jarvis-tasks'; payload?: { force?: boolean } }
  | { type: 'qa:yopmail'; payload: { login: string; mailId?: string; requestId: string } }
  | { type: 'qa:yopmail-cancel'; payload: { requestId: string } }
  | { type: 'qa:mail-inbox'; payload: MailReadRequest }
  | { type: 'qa:mail-cancel'; payload: { requestId: string } }
  | { type: 'qa:mail-create'; payload: MailCreateRequest }
  | { type: 'qa:mail-forget'; payload: { accountId: string } }
  | { type: 'qa:doku'; payload: DokuRequest }
  | { type: 'qa:singapay'; payload: SingapayRequest }
  | { type: 'qa:insert-value'; payload: { value: string } }
  | { type: 'qa:register'; payload: RegisterPayload }

export type YopmailMail = {
  id: string
  from: string
  subject: string
  time: string
  date: string
}

export type MailImage = {
  url: string
  alt?: string
}

export type YopmailMailBody = {
  id: string
  text: string
  images?: MailImage[]
  html?: string
}

export type YopmailReadMessage = {
  type: 'yopmail:read'
  payload: { login: string; mailId?: string; requestId?: string; limit?: number }
}

export type YopmailCancelMessage = {
  type: 'yopmail:cancel'
  payload: { requestId: string }
}

export type YopmailReadResponse =
  | { ok: true; mails: YopmailMail[]; mail: YopmailMailBody | null }
  | { ok: false; error: string; reason?: 'captcha' | 'timeout' | 'cancelled' | 'busy' }

// Provider-neutral contracts for the Mail Client page. Add a provider id here
// before wiring its browser adapter and background handler.
export type MailProviderId = 'yopmail' | 'mailtm' | 'guerrilla' | 'maildrop' | 'dropmail'

export type MailSummary = YopmailMail
export type MailBody = YopmailMailBody

export type MailAccount = {
  id: string
  provider: MailProviderId
  address: string
}

export type MailCreateRequest = {
  provider: MailProviderId
  // Optional desired address for providers that let the user choose one.
  address?: string
}

export type MailCreateResponse =
  | { ok: true; provider: MailProviderId; address: string }
  | { ok: false; error: string; reason?: 'unsupported' | 'busy' | 'cancelled' }

// Background-only credentials. Stored in extension storage keyed by MailAccount.id.
export type MailTmSecret = {
  provider: 'mailtm'
  password: string
  token?: string
  tokenAt?: number
}

export type DropMailSecret = {
  provider: 'dropmail'
  token: string
  tokenAt?: number
  sessionId: string
  address: string
}

export type MailSecret = MailTmSecret | DropMailSecret

export type MailReadRequest = {
  provider: MailProviderId
  address: string
  mailId?: string
  requestId: string
}

export type MailReadResponse =
  | {
      ok: true
      provider: MailProviderId
      address: string
      mails: MailSummary[]
      mail: MailBody | null
    }
  | {
      ok: false
      error: string
      reason?: 'captcha' | 'timeout' | 'cancelled' | 'unsupported' | 'busy'
    }

export type MailCancelResponse = { ok: true } | { ok: false; error: string }

export type YopmailLoginMessage = {
  type: 'yopmail:login'
}

export type YopmailLoginResponse = {
  login: string
}

export type DokuChannel =
  | 'bca'
  | 'bri'
  | 'mandiriSyariah'
  | 'mandiri'
  | 'permata'
  | 'cimb'
  | 'doku-va'
  | 'bca-snap'
  | 'bri-snap'
  | 'bni-snap'
  | 'bsi-snap'
  | 'permata-snap'
  | 'mandiri-snap'
  | 'cimb-snap'
  | 'danamon-snap'
  | 'maybank-snap'
  | 'bjb-snap'
  | 'btn'
  | 'bnc'
  | 'bss-snap'
  | 'sinarmas-snap'

// BNC exposes no inquiry/payment pair; it reads and pays through
// payment-notification, with the VA carried in the path for the GET.
export type DokuPath = 'inquiry' | 'payment' | 'payment-notification'

export type DokuRequest = {
  channel: DokuChannel
  path: DokuPath
  body: unknown
  method?: 'GET' | 'POST'
  suffix?: string
}

export type DokuCallResponse =
  | { ok: true; status: number; body: string }
  | { ok: false; error: string }

export type JarvisFetchMessage = { type: 'jarvis:fetch' }

export type JarvisFetchResponse =
  | { ok: true; me: unknown; sprint: unknown }
  | { ok: false; status: number; step: 'me' | 'sprint'; error: string }

export type OffscreenMessage =
  | { target: 'offscreen'; type: 'start'; streamId: string; base: string; crop?: CaptureCrop }
  | { target: 'offscreen'; type: 'stop' }
  | { target: 'offscreen'; type: 'revoke'; url: string }

export type RecorderMessage = { target: 'recorder'; type: 'stop' }

export type VideoEndedMessage = {
  type: 'qa:video-ended'
  payload: VideoClip | null
}

export type PageUpdatedMessage = {
  type: 'qa:page-updated'
  payload: PageInfo
}

export type AutoUpdatedMessage = {
  type: 'qa:auto-update'
  payload: AutoJob | null
}

export type CaptureResponse =
  | { ok: true; data: CaptureData; tabId: number | null }
  | { ok: false; error: string }

export type NetworkListResponse =
  | { ok: true; data: NetworkLogEntry[] }
  | { ok: false; error: string }

export type RecordResponse =
  | { ok: true; tabId: number | null }
  | { ok: false; error: string }

export type MetaResponse =
  | { ok: true; data: PageInfo | null }
  | { ok: false; error: string }

export type TiksmartProfile = {
  userId: string
  name: string
  email: string
  emailVerified: boolean
  phone: string
  phoneVerified: boolean
  freeTrialExpiredAt: string
  freeTrialValid: boolean
}

export type TiksmartPackage = {
  name: string
  isBundle: boolean
  priceMonthly: number | null
  priceYearly: number | null
  allowedDashboardNumber: string
  limitAccountBinding: number | null
  remainingDays: number | null
}

export type TiksmartShopeeStatus = {
  productId: string
  expiredAt: string
  expiredValid: boolean
  isExpired: boolean
}

export type TiksmartData = {
  profile: TiksmartProfile
  package: TiksmartPackage | null
  shopee: TiksmartShopeeStatus | null
  page: PageInfo
}

export type TiksmartProfileResponse =
  | { ok: true; data: TiksmartData | null }
  | { ok: false; error: string }

export type TiksmartProfileMessage = { type: 'qa:tiksmart-profile' }

export type ScreenshotResponse =
  | { ok: true; dataUrl: string }
  | { ok: false; error: string }

export type ActionResponse = { ok: true } | { ok: false; error: string }

export type AutoResponse = { ok: true; job?: AutoJob | null } | { ok: false; error: string }

export type RegisterPayload = {
  name: string
  email: string
  password: string
  phone: string
}

export type RegisterResponse =
  | { ok: true; userId: number; email: string }
  | { ok: false; error: string }

export type JarvisTasksResponse =
  | { ok: true; data: JarvisMyTasks }
  | { ok: false; error: string; reason?: 'no-tab' | 'unauthorized' | 'network' }

export type VideoResponse = {
  ok: boolean
  error?: string
  cancelled?: boolean
  reason?: 'tab-capture-unavailable'
  state?: VideoState | null
  clip?: VideoClip | null
}

// Toggles the device frame overlay injected into the Linkreator page itself.
// Framing the page from its own origin keeps the login session and passes
// X-Frame-Options: SAMEORIGIN.
export type DevicePreviewMessage = { type: 'qa:device-preview' }

export type OffscreenResponse = {
  ok: boolean
  error?: string
  clip?: VideoClip
}
