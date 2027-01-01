import { browser } from 'wxt/browser'
import {
  AI_DEFAULT_MODEL,
  AI_MAX_ATTACHMENTS,
  AI_MAX_ATTACHMENT_BYTES,
  AI_MAX_CHATS,
  AI_MAX_IMAGES,
  AI_MAX_MESSAGES,
  AI_OPENROUTER_BASE,
  AI_PROVIDERS,
  AI_STORE_KEY,
  aiChatUrl,
  aiChatsFrom,
  aiChatTotals,
  aiBlocks,
  aiCostText,
  aiDefaultModel,
  aiGoUsageFrom,
  aiGroqUsageFrom,
  aiImageBody,
  aiImageModelsUrl,
  aiImageResult,
  aiImageTargetsFrom,
  aiImageTargetsFromStored,
  aiImageUrlAllowed,
  aiInlineParts,
  aiMessagesCost,
  aiMessagesFrom,
  aiModelsUrl,
  aiModelNavIndex,
  aiModelPriceLabel,
  aiModelPricesFrom,
  aiOpenRouterUsageFrom,
  aiProviderFrom,
  aiReasoningFrom,
  aiRequestMessages,
  aiSortModels,
  aiUsageUrl,
  chatModelIds,
  newAiSession,
  parseSseChunk,
  parseSseEvent,
} from '../../utils/ai-chat'
import type {
  AiAttachment,
  AiChat,
  AiGoUsage,
  AiGroqUsage,
  AiImageTarget,
  AiMessage,
  AiModelPrice,
  AiModelReasoning,
  AiModelSort,
  AiOpenRouterUsage,
  AiProvider,
} from '../../utils/ai-chat'
import { clipboardHtml, clipboardText } from '../../utils/clipboard'
import { envLabel } from '../../utils/env'
import { buildBugContext } from '../../utils/bug-context'
import { SHOT_EDIT_KEY, type ShotEditPayload } from '../../utils/shot-edit'
import { DIFF_HANDOFF_KEY, type DiffHandoff } from '../../utils/visual-diff'
import { buildMarkdown, type ReportForm } from '../../utils/report'
import { BOOKMARK_GROUPS } from './bookmarks'
import {
  CLOCK_RING_CIRCUMFERENCE,
  addLap,
  clampTimerField,
  clockChipInfo,
  clockSnapshot,
  createStopwatch,
  createTimer,
  durationToMs,
  formatCountdown,
  formatHms,
  formatHumanDuration,
  formatLocalDateTime,
  formatRelativeTime,
  formatStopwatch,
  formatTimezoneOffset,
  formatUtcDateTime,
  parseClockSnapshot,
  parseEpoch,
  pauseStopwatch,
  pauseTimer,
  ringDashOffset,
  setTimerDuration,
  startStopwatch,
  startTimer,
  stopwatchElapsed,
  stopwatchSweep,
  syncTimer,
  timerMsFromFields,
  timerProgress,
  timerRemaining,
} from './clock'
import type { ClockSnapshot, DurationUnit, EpochUnit, Lap, TimerStatus } from './clock'
import {
  cacheEntryMethods,
  filterCaches,
  filterStorageEntries,
  formatBytes as formatByteSize,
  isRestrictedPageUrl,
  jsonStorageExpandable,
  jsonStorageView,
  needsExpansion,
  originOfUrl,
  pluralize,
  previewValue,
  storageEntriesFromPage,
  storageEntriesFromRecord,
  summarizeCaches,
  summarizeEntries,
} from './cache-tools'
import type { JsonStorageView, PageStorageScan, StorageEntry, StorageValueFilter } from './cache-tools'
import { generateRandomString, textStats } from './it-tools'
import { createPerformanceView, type PerformanceViewController } from './performance-view'
import { wireGlassMotion } from './glass-motion'
import { initUpdateNotice } from './update-notice'
import { formatIdr, parseIdr, rupiahFormatter } from '../../utils/idr'
import { JARVIS_BASE, jarvisDeployCopy, jarvisTaskCopy } from '../../utils/jarvis'
import { tiksmartPackageLabel, tiksmartRemainingDays } from '../../utils/tiksmart'
import { cleanLogin, findCodes, inboxUrl, loginFromName, loginValid } from '../../utils/yopmail'
import { accountFromAddress } from '../../utils/mail'
import {
  appointmentError,
  courseError,
  digitalError,
  donationError,
  eventError,
  groupChatError,
  physicalError,
  presetConfigs,
} from '../../utils/product'
import {
  APPOINTMENT_NAMES,
  COURSE_NAMES,
  DONATION_NAMES,
  EVENT_NAMES,
  GROUP_CHAT_NAMES,
  PHYSICAL_NAMES,
  PRODUCT_NAMES,
} from '../../utils/product-names'
import type {
  AppointmentMode,
  AppointmentOnline,
  DevicePreviewMessage,
  AutoConfig,
  AutoJob,
  AutoResponse,
  AutoUpdatedMessage,
  CaptureData,
  CaptureResponse,
  DigitalSource,
  DonationKind,
  EventPlatform,
  GroupMembership,
  JarvisMyTasks,
  JarvisTaskItem,
  JarvisTasksResponse,
  MetaResponse,
  NetworkEntry,
  NetworkListResponse,
  PageInfo,
  PageStats,
  PageUpdatedMessage,
  ProductType,
  RecordResponse,
  RegisterResponse,
  ScreenshotResponse,
  TicketOrientation,
  TiksmartData,
  TiksmartProfileResponse,
  TipItem,
  VideoClip,
  VideoEndedMessage,
  VideoResponse,
  VideoState,
  YopmailMail,
  YopmailMailBody,
  YopmailReadResponse,
} from '../../utils/types'

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id)
  if (!node) throw new Error(`Element #${id} not found`)
  return node as T
}

// Generator labels carry a leading icon; replace only their text.
function setLabelText(node: HTMLElement, text: string): void {
  const icon = node.querySelector('svg')
  if (icon) node.replaceChildren(icon, text)
  else node.textContent = text
}

const ui = {
  meta: el<HTMLDetailsElement>('user-meta'),
  url: el<HTMLDivElement>('page-url'),
  envRow: el<HTMLSpanElement>('env-row'),
  viewport: el<HTMLSpanElement>('viewport'),
  userAgent: el<HTMLSpanElement>('user-agent'),
  browserVersion: el<HTMLSpanElement>('browser-version'),
  userId: el<HTMLSpanElement>('user-id'),
  fullName: el<HTMLSpanElement>('full-name'),
  email: el<HTMLSpanElement>('email'),
  accountName: el<HTMLSpanElement>('account-name'),
  accountEmail: el<HTMLSpanElement>('account-email'),
  copyEmail: el<HTMLButtonElement>('copy-email'),
  emailStatus: el<HTMLSpanElement>('email-status'),
  phone: el<HTMLSpanElement>('phone'),
  phoneStatus: el<HTMLSpanElement>('phone-status'),
  twoFa: el<HTMLSpanElement>('two-fa-status'),
  packageName: el<HTMLSpanElement>('package'),
  packageRemainingDays: el<HTMLSpanElement>('package-remaining-days'),
  packageExpiredAt: el<HTMLSpanElement>('package-expired-at'),
  kyc: el<HTMLSpanElement>('kyc'),
  affiliateStatus: el<HTMLSpanElement>('affiliate-status'),
  physicalProductStatus: el<HTMLSpanElement>('physical-product-status'),
  hasPhysicalProduct: el<HTMLSpanElement>('has-physical-product'),
  tokenCsAiPro: el<HTMLSpanElement>('token-cs-ai-pro'),
  tokenDigital: el<HTMLSpanElement>('token-digital'),
  tokenEvent: el<HTMLSpanElement>('token-event'),
  tokenAppointment: el<HTMLSpanElement>('token-appointment'),
  tokenGroupChat: el<HTMLSpanElement>('token-group-chat'),
  tokenOnlineCourse: el<HTMLSpanElement>('token-online-course'),
  totalProduct: el<HTMLSpanElement>('total-product'),
  totalSubdomain: el<HTMLSpanElement>('total-subdomain'),
  totalLandingPage: el<HTMLSpanElement>('total-landing-page'),
  totalCreatorLink: el<HTMLSpanElement>('total-creator-link'),
  totalOwnedGroupChat: el<HTMLSpanElement>('total-owned-group-chat'),
  totalPaidGroupChat: el<HTMLSpanElement>('total-paid-group-chat'),
  totalPaidCourse: el<HTMLSpanElement>('total-paid-course'),
  totalAffiliateTransaction: el<HTMLSpanElement>('total-affiliate-transaction'),
  totalSellerTransaction: el<HTMLSpanElement>('total-seller-transaction'),
  totalSellerPaidTransaction: el<HTMLSpanElement>('total-seller-paid-transaction'),
  totalSellerPendingTransaction: el<HTMLSpanElement>('total-seller-pending-transaction'),
  totalSellerExpiredTransaction: el<HTMLSpanElement>('total-seller-expired-transaction'),
  totalAffiliatePaidTransaction: el<HTMLSpanElement>('total-affiliate-paid-transaction'),
  totalAffiliatePendingTransaction: el<HTMLSpanElement>('total-affiliate-pending-transaction'),
  totalAffiliateExpiredTransaction: el<HTMLSpanElement>('total-affiliate-expired-transaction'),
  totalDirectPaymentPaidTransaction: el<HTMLSpanElement>('total-direct-payment-paid'),
  totalDirectPaymentPendingTransaction: el<HTMLSpanElement>('total-direct-payment-pending'),
  totalDirectPaymentExpiredTransaction: el<HTMLSpanElement>('total-direct-payment-expired'),
  balance: el<HTMLSpanElement>('balance'),
  pendingBalance: el<HTMLSpanElement>('pending-balance'),
  remainingWithdrawalLimit: el<HTMLSpanElement>('remaining-withdrawal-limit'),
  packageWithdrawalLimit: el<HTMLSpanElement>('package-withdrawal-limit'),
  autoWithdrawal: el<HTMLSpanElement>('auto-withdrawal'),
  autoWithdrawalMode: el<HTMLSpanElement>('auto-withdrawal-mode'),
  autoWithdrawalHours: el<HTMLSpanElement>('auto-withdrawal-hours'),
  autoWithdrawalMinAmount: el<HTMLSpanElement>('auto-withdrawal-min-amount'),
  capture: el<HTMLButtonElement>('capture'),
  userNotice: el<HTMLElement>('user-notice'),
  userLogin: el<HTMLDivElement>('user-login'),
  openStaging: el<HTMLButtonElement>('open-staging'),
  openProduction: el<HTMLButtonElement>('open-production'),
  tiksmartMeta: el<HTMLDetailsElement>('tiksmart-meta'),
  tiksmartCapture: el<HTMLButtonElement>('tiksmart-capture'),
  tiksmartNotice: el<HTMLElement>('tiksmart-notice'),
  tiksmartLogin: el<HTMLDivElement>('tiksmart-login'),
  tiksmartOpenStaging: el<HTMLButtonElement>('tiksmart-open-staging'),
  tiksmartOpenProduction: el<HTMLButtonElement>('tiksmart-open-production'),
  tiksmartName: el<HTMLSpanElement>('tiksmart-name'),
  tiksmartEmail: el<HTMLSpanElement>('tiksmart-email'),
  tiksmartUserId: el<HTMLSpanElement>('tiksmart-user-id'),
  tiksmartFullName: el<HTMLSpanElement>('tiksmart-full-name'),
  tiksmartAccountEmail: el<HTMLSpanElement>('tiksmart-account-email'),
  tiksmartPhone: el<HTMLSpanElement>('tiksmart-phone'),
  tiksmartFreeTrial: el<HTMLSpanElement>('tiksmart-free-trial'),
  tiksmartEmailStatus: el<HTMLSpanElement>('tiksmart-email-status'),
  tiksmartPhoneStatus: el<HTMLSpanElement>('tiksmart-phone-status'),
  tiksmartPackage: el<HTMLSpanElement>('tiksmart-package'),
  tiksmartAllowedDashboard: el<HTMLSpanElement>('tiksmart-allowed-dashboard'),
  tiksmartLimitBinding: el<HTMLSpanElement>('tiksmart-limit-binding'),
  tiksmartRemainingDays: el<HTMLSpanElement>('tiksmart-remaining-days'),
  tiksmartShopeeSection: el<HTMLElement>('tiksmart-shopee-section'),
  tiksmartShopeeExpiredAt: el<HTMLSpanElement>('tiksmart-shopee-expired-at'),
  tiksmartShopeeStatus: el<HTMLSpanElement>('tiksmart-shopee-status'),
  tiksmartShopeeRemainingDays: el<HTMLSpanElement>('tiksmart-shopee-remaining-days'),
  tiksmartPageUrl: el<HTMLSpanElement>('tiksmart-page-url'),
  tiksmartEnv: el<HTMLSpanElement>('tiksmart-env'),
  tiksmartViewport: el<HTMLSpanElement>('tiksmart-viewport'),
  tiksmartUserAgent: el<HTMLSpanElement>('tiksmart-user-agent'),
  tiksmartBrowserVersion: el<HTMLSpanElement>('tiksmart-browser-version'),
  shot: el<HTMLButtonElement>('shot'),
  openEditor: el<HTMLButtonElement>('open-editor'),
  openHtmlViewer: el<HTMLButtonElement>('open-html-viewer'),
  openVisualCompare: el<HTMLButtonElement>('open-visual-compare'),
  shotCard: el<HTMLElement>('shot-card'),
  shotMeta: el<HTMLSpanElement>('shot-meta'),
  shotList: el<HTMLDivElement>('shot-list'),
  compareShots: el<HTMLButtonElement>('compare-shots'),
  askAiBug: el<HTMLButtonElement>('ask-ai-bug'),
  record: el<HTMLButtonElement>('record'),
  viewMobile: el<HTMLButtonElement>('view-mobile'),
  openDoku: el<HTMLButtonElement>('open-doku'),
  dokuPage: el<HTMLElement>('doku-page'),
  dokuFrame: el<HTMLIFrameElement>('doku-frame'),
  dokuBack: el<HTMLButtonElement>('doku-back'),
  openConsole: el<HTMLButtonElement>('open-console'),
  consolePage: el<HTMLElement>('console-page'),
  consoleFrame: el<HTMLIFrameElement>('console-frame'),
  consoleBack: el<HTMLButtonElement>('console-back'),
  openBookmarks: el<HTMLButtonElement>('open-bookmarks'),
  bookmarksPage: el<HTMLElement>('bookmarks-page'),
  bookmarksBack: el<HTMLButtonElement>('bookmarks-back'),
  bookmarksCount: el<HTMLSpanElement>('bookmarks-count'),
  bookmarksGrid: el<HTMLDivElement>('bookmarks-grid'),
  openItTools: el<HTMLButtonElement>('open-it-tools'),
  itToolsPage: el<HTMLElement>('it-tools-page'),
  itToolsBack: el<HTMLButtonElement>('it-tools-back'),
  openPerformance: el<HTMLButtonElement>('open-performance'),
  performancePage: el<HTMLElement>('performance-page'),
  performanceBack: el<HTMLButtonElement>('performance-back'),
  openCache: el<HTMLButtonElement>('open-cache'),
  cachePage: el<HTMLElement>('cache-page'),
  cacheBack: el<HTMLButtonElement>('cache-back'),
  itCounterInput: el<HTMLTextAreaElement>('it-counter-input'),
  itStatChars: el<HTMLSpanElement>('it-stat-chars'),
  itStatCharsNoSpaces: el<HTMLSpanElement>('it-stat-chars-no-spaces'),
  itStatWords: el<HTMLSpanElement>('it-stat-words'),
  itStatLines: el<HTMLSpanElement>('it-stat-lines'),
  itRandomLength: el<HTMLInputElement>('it-random-length'),
  itRandomLowercase: el<HTMLInputElement>('it-random-lowercase'),
  itRandomUppercase: el<HTMLInputElement>('it-random-uppercase'),
  itRandomNumbers: el<HTMLInputElement>('it-random-numbers'),
  itRandomSymbols: el<HTMLInputElement>('it-random-symbols'),
  itRandomGenerate: el<HTMLButtonElement>('it-random-generate'),
  itRandomOutput: el<HTMLInputElement>('it-random-output'),
  itRandomCopy: el<HTMLButtonElement>('it-random-copy'),
  itRandomCopyLabel: el<HTMLSpanElement>('it-random-copy-label'),
  itJsonOpenPage: el<HTMLButtonElement>('it-json-open-page'),
  clockCard: el<HTMLElement>('clock-card'),
  clockTabs: el<HTMLDivElement>('clock-tabs'),
  clockTabStopwatch: el<HTMLButtonElement>('clock-tab-stopwatch'),
  clockTabTimer: el<HTMLButtonElement>('clock-tab-timer'),
  clockTabTimerDot: el<HTMLSpanElement>('clock-tab-timer-dot'),
  clockTabFormat: el<HTMLButtonElement>('clock-tab-format'),
  clockPanelStopwatch: el<HTMLDivElement>('clock-panel-stopwatch'),
  clockPanelTimer: el<HTMLDivElement>('clock-panel-timer'),
  clockPanelFormat: el<HTMLDivElement>('clock-panel-format'),
  clockSwDial: el<HTMLDivElement>('clock-sw-dial'),
  clockSwDisplay: el<HTMLSpanElement>('clock-sw-display'),
  clockSwState: el<HTMLSpanElement>('clock-sw-state'),
  clockSwToggle: el<HTMLButtonElement>('clock-sw-toggle'),
  clockSwToggleLabel: el<HTMLSpanElement>('clock-sw-toggle-label'),
  clockSwLap: el<HTMLButtonElement>('clock-sw-lap'),
  clockSwReset: el<HTMLButtonElement>('clock-sw-reset'),
  clockLapsHead: el<HTMLDivElement>('clock-laps-head'),
  clockLaps: el<HTMLOListElement>('clock-laps'),
  clockLapsEmpty: el<HTMLParagraphElement>('clock-laps-empty'),
  clockTimerDial: el<HTMLDivElement>('clock-timer-dial'),
  clockTimerPercent: el<HTMLSpanElement>('clock-timer-percent'),
  clockTimerDisplay: el<HTMLSpanElement>('clock-timer-display'),
  clockTimerState: el<HTMLSpanElement>('clock-timer-state'),
  clockTimerDone: el<HTMLDivElement>('clock-timer-done'),
  clockPresets: el<HTMLDivElement>('clock-presets'),
  clockTimerHours: el<HTMLInputElement>('clock-timer-hours'),
  clockTimerMinutes: el<HTMLInputElement>('clock-timer-minutes'),
  clockTimerSeconds: el<HTMLInputElement>('clock-timer-seconds'),
  clockTimerToggle: el<HTMLButtonElement>('clock-timer-toggle'),
  clockTimerToggleLabel: el<HTMLSpanElement>('clock-timer-toggle-label'),
  clockTimerReset: el<HTMLButtonElement>('clock-timer-reset'),
  clockTimerSound: el<HTMLInputElement>('clock-timer-sound'),
  clockDurationInput: el<HTMLInputElement>('clock-duration-input'),
  clockDurationUnit: el<HTMLSelectElement>('clock-duration-unit'),
  clockDurationHms: el<HTMLSpanElement>('clock-duration-hms'),
  clockDurationFull: el<HTMLSpanElement>('clock-duration-full'),
  clockDurationHuman: el<HTMLSpanElement>('clock-duration-human'),
  clockDurationCopy: el<HTMLButtonElement>('clock-duration-copy'),
  clockDurationFullCopy: el<HTMLButtonElement>('clock-duration-full-copy'),
  clockDurationError: el<HTMLParagraphElement>('clock-duration-error'),
  clockEpochInput: el<HTMLInputElement>('clock-epoch-input'),
  clockEpochUnit: el<HTMLSelectElement>('clock-epoch-unit'),
  clockEpochNow: el<HTMLButtonElement>('clock-epoch-now'),
  clockEpochLocal: el<HTMLSpanElement>('clock-epoch-local'),
  clockEpochUtc: el<HTMLSpanElement>('clock-epoch-utc'),
  clockEpochIso: el<HTMLSpanElement>('clock-epoch-iso'),
  clockEpochRelative: el<HTMLSpanElement>('clock-epoch-relative'),
  clockEpochCopyLocal: el<HTMLButtonElement>('clock-epoch-copy-local'),
  clockEpochCopyUtc: el<HTMLButtonElement>('clock-epoch-copy-utc'),
  clockEpochCopyIso: el<HTMLButtonElement>('clock-epoch-copy-iso'),
  clockEpochZone: el<HTMLSpanElement>('clock-epoch-zone'),
  clockEpochError: el<HTMLParagraphElement>('clock-epoch-error'),
  clockCopyStatus: el<HTMLParagraphElement>('clock-copy-status'),
  clockChip: el<HTMLButtonElement>('clock-chip'),
  clockChipLabel: el<HTMLSpanElement>('clock-chip-label'),
  cacheCard: el<HTMLElement>('cache-card'),
  cacheRefresh: el<HTMLButtonElement>('cache-refresh'),
  cacheRefreshLabel: el<HTMLSpanElement>('cache-refresh-label'),
  cacheTargetDot: el<HTMLSpanElement>('cache-target-dot'),
  cacheTargetOrigin: el<HTMLSpanElement>('cache-target-origin'),
  cacheTargetUrl: el<HTMLSpanElement>('cache-target-url'),
  cacheTabs: el<HTMLDivElement>('cache-tabs'),
  cachePanel: el<HTMLDivElement>('cache-panel'),
  cacheScopeChip: el<HTMLSpanElement>('cache-scope-chip'),
  cacheScopeSize: el<HTMLSpanElement>('cache-scope-size'),
  cacheSearch: el<HTMLInputElement>('cache-search'),
  cacheTypeFilter: el<HTMLSelectElement>('cache-type-filter'),
  cacheResultCount: el<HTMLSpanElement>('cache-result-count'),
  cacheStage: el<HTMLDivElement>('cache-stage'),
  cacheStatus: el<HTMLParagraphElement>('cache-status'),
  autoType: el<HTMLDivElement>('auto-type'),
  autoPreset: el<HTMLDivElement>('auto-preset'),
  genPresetInfo: el<HTMLElement>('gen-preset-info'),
  genTypeSection: el<HTMLElement>('gen-type-section'),
  genCountSection: el<HTMLElement>('gen-count-section'),
  genNameSection: el<HTMLElement>('gen-name-section'),
  autoCount: el<HTMLDivElement>('auto-count'),
  autoMode: el<HTMLDivElement>('auto-mode'),
  autoRefresh: el<HTMLButtonElement>('auto-refresh'),
  autoCopy: el<HTMLButtonElement>('auto-copy'),
  autoPrefix: el<HTMLInputElement>('auto-prefix'),
  autoPrice: el<HTMLInputElement>('auto-price'),
  autoPriceMode: el<HTMLDivElement>('auto-price-mode'),
  autoPriceSection: el<HTMLElement>('gen-price-section'),
  autoImageSection: el<HTMLElement>('gen-image-section'),
  autoImagePick: el<HTMLButtonElement>('auto-image-pick'),
  autoImageRemove: el<HTMLButtonElement>('auto-image-remove'),
  autoImageName: el<HTMLSpanElement>('auto-image-name'),
  autoImageThumb: el<HTMLImageElement>('auto-image-thumb'),
  autoImageFile: el<HTMLInputElement>('auto-image-file'),
  autoImageLabel: el<HTMLSpanElement>('gen-image-label'),
  autoDigitalSection: el<HTMLElement>('gen-digital-section'),
  autoDigitalSource: el<HTMLDivElement>('auto-digital-source'),
  autoDigitalLinkField: el<HTMLElement>('gen-digital-link-field'),
  autoDigitalLinkLabel: el<HTMLElement>('gen-digital-link-label'),
  autoDigitalLink: el<HTMLInputElement>('auto-digital-link'),
  autoDigitalNotesField: el<HTMLElement>('gen-digital-notes-field'),
  autoDigitalNotes: el<HTMLTextAreaElement>('auto-digital-notes'),
  autoDigitalFileField: el<HTMLElement>('gen-digital-file-field'),
  autoDigitalFilePick: el<HTMLButtonElement>('auto-digital-file-pick'),
  autoDigitalFileRemove: el<HTMLButtonElement>('auto-digital-file-remove'),
  autoDigitalFileName: el<HTMLSpanElement>('auto-digital-file-name'),
  autoDigitalFile: el<HTMLInputElement>('auto-digital-file'),
  autoGroupSection: el<HTMLElement>('gen-group-section'),
  autoMembership: el<HTMLDivElement>('auto-membership'),
  autoGroupDurationField: el<HTMLElement>('gen-group-duration-field'),
  autoGroupDuration: el<HTMLInputElement>('auto-group-duration'),
  autoDonationSection: el<HTMLElement>('gen-donation-section'),
  autoDonationKind: el<HTMLDivElement>('auto-donation-kind'),
  autoDonationOptionsField: el<HTMLElement>('gen-donation-options-field'),
  autoDonationFixed: el<HTMLInputElement>('auto-donation-fixed'),
  autoDonationOptions: el<HTMLDivElement>('auto-donation-options'),
  autoDonationAdd: el<HTMLButtonElement>('auto-donation-add'),
  autoDonationCustom: el<HTMLInputElement>('auto-donation-custom'),
  autoTipItemsField: el<HTMLElement>('gen-tip-items-field'),
  autoTipItems: el<HTMLDivElement>('auto-tip-items'),
  autoTipAdd: el<HTMLButtonElement>('auto-tip-add'),
  autoPhysicalSection: el<HTMLElement>('gen-physical-section'),
  autoStock: el<HTMLInputElement>('auto-stock'),
  autoWeight: el<HTMLInputElement>('auto-weight'),
  autoLength: el<HTMLInputElement>('auto-length'),
  autoWidth: el<HTMLInputElement>('auto-width'),
  autoHeight: el<HTMLInputElement>('auto-height'),
  autoCourseSection: el<HTMLElement>('gen-course-section'),
  autoCourseInstructor: el<HTMLInputElement>('auto-course-instructor'),
  autoCourseBio: el<HTMLTextAreaElement>('auto-course-bio'),
  autoCoursePhotoPick: el<HTMLButtonElement>('auto-course-photo-pick'),
  autoCoursePhotoRemove: el<HTMLButtonElement>('auto-course-photo-remove'),
  autoCoursePhotoName: el<HTMLSpanElement>('auto-course-photo-name'),
  autoCoursePhotoFile: el<HTMLInputElement>('auto-course-photo-file'),
  autoCoursePhotoThumb: el<HTMLImageElement>('auto-course-photo-thumb'),
  autoCourseLogoPick: el<HTMLButtonElement>('auto-course-logo-pick'),
  autoCourseLogoRemove: el<HTMLButtonElement>('auto-course-logo-remove'),
  autoCourseLogoName: el<HTMLSpanElement>('auto-course-logo-name'),
  autoCourseLogoFile: el<HTMLInputElement>('auto-course-logo-file'),
  autoCourseLogoThumb: el<HTMLImageElement>('auto-course-logo-thumb'),
  autoCourseRole: el<HTMLInputElement>('auto-course-role'),
  autoCourseCertificate: el<HTMLInputElement>('auto-course-certificate'),
  autoCourseOrganizer: el<HTMLInputElement>('auto-course-organizer'),
  autoCourseChapter: el<HTMLInputElement>('auto-course-chapter'),
  autoCourseLesson: el<HTMLInputElement>('auto-course-lesson'),
  autoAppointmentSection: el<HTMLElement>('gen-appointment-section'),
  autoAppointmentMode: el<HTMLDivElement>('auto-appointment-mode'),
  autoAppointmentComing: el<HTMLElement>('gen-appointment-coming'),
  autoAppointmentDayField: el<HTMLElement>('gen-appointment-day-field'),
  autoAppointmentTimeField: el<HTMLElement>('gen-appointment-time-field'),
  autoAppointmentPlatformField: el<HTMLElement>('gen-appointment-platform-field'),
  autoAppointmentPlatform: el<HTMLSelectElement>('auto-appointment-platform'),
  autoAppointmentPointField: el<HTMLElement>('gen-appointment-point-field'),
  autoAppointmentPointLabel: el<HTMLElement>('gen-appointment-point-label'),
  autoAppointmentPoint: el<HTMLInputElement>('auto-appointment-point'),
  autoAppointmentOnsiteField: el<HTMLElement>('gen-appointment-onsite-field'),
  autoAppointmentOnsite: el<HTMLSelectElement>('auto-appointment-onsite'),
  autoAppointmentSellerField: el<HTMLElement>('gen-appointment-seller-field'),
  autoAppointmentSeller: el<HTMLInputElement>('auto-appointment-seller'),
  autoAppointmentDay: el<HTMLSelectElement>('auto-appointment-day'),
  autoAppointmentStart: el<HTMLInputElement>('auto-appointment-start'),
  autoAppointmentEnd: el<HTMLInputElement>('auto-appointment-end'),
  autoEventSection: el<HTMLElement>('gen-event-section'),
  autoPlatform: el<HTMLDivElement>('auto-platform'),
  autoTicketOrientation: el<HTMLDivElement>('auto-ticket-orientation'),
  autoLocationField: el<HTMLElement>('gen-location-field'),
  autoLinkField: el<HTMLElement>('gen-link-field'),
  autoLocation: el<HTMLInputElement>('auto-location'),
  autoLinkEvent: el<HTMLInputElement>('auto-link-event'),
  autoStartDate: el<HTMLInputElement>('auto-start-date'),
  autoStartTime: el<HTMLInputElement>('auto-start-time'),
  autoStart: el<HTMLButtonElement>('auto-start'),
  autoStop: el<HTMLButtonElement>('auto-stop'),
  genOpen: el<HTMLButtonElement>('gen-open'),
  genBack: el<HTMLButtonElement>('gen-back'),
  genPage: el<HTMLElement>('gen-page'),
  autoStatus: el<HTMLParagraphElement>('auto-status'),
  autoStatusText: el<HTMLSpanElement>('auto-status-text'),
  autoClear: el<HTMLButtonElement>('auto-clear'),
  autoResults: el<HTMLOListElement>('auto-results'),
  recordLabel: el<HTMLSpanElement>('record-label'),
  recordTime: el<HTMLSpanElement>('record-time'),
  recordStatus: el<HTMLDivElement>('record-status'),
  recordCard: el<HTMLElement>('record-card'),
  recordMeta: el<HTMLSpanElement>('record-meta'),
  recordPreview: el<HTMLVideoElement>('record-preview'),
  playVideo: el<HTMLButtonElement>('play-video'),
  seekVideo: el<HTMLInputElement>('seek-video'),
  timeVideo: el<HTMLSpanElement>('time-video'),
  expandVideo: el<HTMLButtonElement>('expand-video'),
  fullscreenVideo: el<HTMLButtonElement>('fullscreen-video'),
  downloadVideo: el<HTMLButtonElement>('download-video'),
  removeVideo: el<HTMLButtonElement>('remove-video'),
  title: el<HTMLInputElement>('title'),
  summary: el<HTMLTextAreaElement>('summary'),
  device: el<HTMLSelectElement>('device'),
  expected: el<HTMLTextAreaElement>('expected'),
  actual: el<HTMLTextAreaElement>('actual'),
  notes: el<HTMLTextAreaElement>('notes'),
  quickNotes: el<HTMLTextAreaElement>('quick-notes'),
  openNotes: el<HTMLButtonElement>('open-notes'),
  copy: el<HTMLButtonElement>('copy'),
  copyLabel: el<HTMLSpanElement>('copy-label'),
  clearForm: el<HTMLButtonElement>('clear-form'),
  start: el<HTMLButtonElement>('start'),
  stop: el<HTMLButtonElement>('stop'),
  preview: el<HTMLPreElement>('preview'),
  stepCount: el<HTMLSpanElement>('step-count'),
  stepsClear: el<HTMLButtonElement>('steps-clear'),
  steps: el<HTMLOListElement>('steps'),
  jarvisCount: el<HTMLSpanElement>('jarvis-count'),
  jarvisCountLabel: el<HTMLSpanElement>('jarvis-count-label'),
  jarvisTicket: el<HTMLDetailsElement>('jarvis-ticket'),
  jarvisRefresh: el<HTMLButtonElement>('jarvis-refresh'),
  jarvisUser: el<HTMLDivElement>('jarvis-user'),
  jarvisUserName: el<HTMLSpanElement>('jarvis-user-name'),
  jarvisRole: el<HTMLSpanElement>('jarvis-role'),
  jarvisProgress: el<HTMLDivElement>('jarvis-progress'),
  jarvisProgressLabel: el<HTMLSpanElement>('jarvis-progress-label'),
  jarvisProgressTrack: el<HTMLDivElement>('jarvis-progress-track'),
  jarvisProgressBar: el<HTMLDivElement>('jarvis-progress-bar'),
  jarvisUserTag: el<HTMLSpanElement>('jarvis-user-tag'),
  jarvisUserTagLabel: el<HTMLSpanElement>('jarvis-user-tag-label'),
  jarvisStats: el<HTMLDivElement>('jarvis-stats'),
  jarvisSubfilters: el<HTMLDivElement>('jarvis-subfilters'),
  jarvisSearchWrap: el<HTMLLabelElement>('jarvis-search-wrap'),
  jarvisSearch: el<HTMLInputElement>('jarvis-search'),
  jarvisEmpty: el<HTMLDivElement>('jarvis-empty'),
  jarvisEmptyText: el<HTMLSpanElement>('jarvis-empty-text'),
  jarvisStatus: el<HTMLElement>('jarvis-status'),
  jarvisList: el<HTMLDivElement>('jarvis-list'),
  jarvisLoadAll: el<HTMLButtonElement>('jarvis-load-all'),
  jarvisOpen: el<HTMLButtonElement>('jarvis-open'),
  regPanel: el<HTMLDetailsElement>('reg-panel'),
  regName: el<HTMLInputElement>('reg-name'),
  regEmail: el<HTMLInputElement>('reg-email'),
  regPassword: el<HTMLInputElement>('reg-password'),
  regPasswordToggle: el<HTMLButtonElement>('reg-password-toggle'),
  regPhone: el<HTMLInputElement>('reg-phone'),
  regPhoneRefresh: el<HTMLButtonElement>('reg-phone-refresh'),
  regCreate: el<HTMLButtonElement>('reg-create'),
  regCreateLabel: el<HTMLSpanElement>('reg-create-label'),
  regLaunch: el<HTMLElement>('reg-launch'),
  regStatus: el<HTMLDivElement>('reg-status'),
  regStatusDismiss: el<HTMLButtonElement>('reg-status-dismiss'),
  mailPanel: el<HTMLDetailsElement>('mail-panel'),
  mailLogin: el<HTMLInputElement>('mail-login'),
  mailFetch: el<HTMLButtonElement>('mail-fetch'),
  mailFetchLabel: el<HTMLSpanElement>('mail-fetch-label'),
  mailStatus: el<HTMLParagraphElement>('mail-status'),
  mailOpenRow: el<HTMLDivElement>('mail-open-row'),
  mailOpen: el<HTMLButtonElement>('mail-open'),
  mailList: el<HTMLDivElement>('mail-list'),
  mailDetail: el<HTMLElement>('mail-detail'),
  mailSubject: el<HTMLSpanElement>('mail-subject'),
  mailFrom: el<HTMLSpanElement>('mail-from'),
  mailCodes: el<HTMLDivElement>('mail-codes'),
  mailBody: el<HTMLPreElement>('mail-body'),
  mailClear: el<HTMLButtonElement>('mail-clear'),
  mailClient: el<HTMLButtonElement>('mail-client'),
  appVersion: el<HTMLSpanElement>('app-version'),
  tokenCount: el<HTMLSpanElement>('token-count'),
  transactionCount: el<HTMLSpanElement>('transaction-count'),
  withdrawalCount: el<HTMLSpanElement>('withdrawal-count'),
  brandTabLinkreator: el<HTMLButtonElement>('brand-tab-linkreator'),
  brandTabTiksmart: el<HTMLButtonElement>('brand-tab-tiksmart'),
  brandTabJarvis: el<HTMLButtonElement>('brand-tab-jarvis'),
  openAi: el<HTMLButtonElement>('open-ai'),
  brandLinkreator: el<HTMLElement>('brand-linkreator'),
  brandTiksmart: el<HTMLElement>('brand-tiksmart'),
  brandJarvis: el<HTMLElement>('brand-jarvis'),
  aiPage: el<HTMLElement>('ai-page'),
  aiBack: el<HTMLButtonElement>('ai-back'),
  aiSettings: el<HTMLDetailsElement>('ai-settings'),
  aiSettingsStatus: el<HTMLDivElement>('ai-settings-status'),
  aiPlan: el<HTMLSelectElement>('ai-plan'),
  aiBadge: el<HTMLSpanElement>('ai-badge'),
  aiKey: el<HTMLInputElement>('ai-key'),
  aiModelToggle: el<HTMLButtonElement>('ai-model-toggle'),
  aiModelValue: el<HTMLSpanElement>('ai-model-value'),
  aiModelMenu: el<HTMLDivElement>('ai-model-menu'),
  aiModelFilters: el<HTMLDivElement>('ai-model-filters'),
  aiModelImages: el<HTMLButtonElement>('ai-model-images'),
  aiModelSort: el<HTMLSelectElement>('ai-model-sort'),
  aiModelList: el<HTMLDivElement>('ai-model-list'),
  aiModelSearch: el<HTMLInputElement>('ai-model-search'),
  aiEffort: el<HTMLSelectElement>('ai-effort'),
  aiSave: el<HTMLButtonElement>('ai-save'),
  aiModelsRefresh: el<HTMLButtonElement>('ai-refresh-models'),
  aiUsage: el<HTMLDivElement>('ai-usage'),
  aiUsageItems: el<HTMLSpanElement>('ai-usage-items'),
  aiUsageRefresh: el<HTMLButtonElement>('ai-usage-refresh'),
  aiMessages: el<HTMLDivElement>('ai-messages'),
  aiForm: el<HTMLFormElement>('ai-form'),
  aiInput: el<HTMLTextAreaElement>('ai-input'),
  aiAttach: el<HTMLButtonElement>('ai-attach'),
  aiAttachList: el<HTMLDivElement>('ai-attach-list'),
  aiFile: el<HTMLInputElement>('ai-file'),
  aiSend: el<HTMLButtonElement>('ai-send'),
  aiStatus: el<HTMLSpanElement>('ai-status'),
  aiContextTokens: el<HTMLSpanElement>('ai-context-tokens'),
  aiModelLabel: el<HTMLSpanElement>('ai-model-label'),
  aiNew: el<HTMLButtonElement>('ai-new'),
  aiHistory: el<HTMLButtonElement>('ai-history'),
  aiHistoryList: el<HTMLDivElement>('ai-history-list'),
}

ui.appVersion.textContent = `v${browser.runtime.getManifest().version}`

// Brand switch: one data group visible at a time, QA tooling stays below both.
function setBrand(next: 'linkreator' | 'tiksmart' | 'jarvis'): void {
  const isLinkreator = next === 'linkreator'
  const isTiksmart = next === 'tiksmart'
  const isJarvis = next === 'jarvis'
  ui.brandTabLinkreator.classList.toggle('is-active', isLinkreator)
  ui.brandTabTiksmart.classList.toggle('is-active', isTiksmart)
  ui.brandTabJarvis.classList.toggle('is-active', isJarvis)
  ui.brandTabLinkreator.setAttribute('aria-pressed', String(isLinkreator))
  ui.brandTabTiksmart.setAttribute('aria-pressed', String(isTiksmart))
  ui.brandTabJarvis.setAttribute('aria-pressed', String(isJarvis))
  ui.brandLinkreator.hidden = !isLinkreator
  ui.brandTiksmart.hidden = !isTiksmart
  ui.brandJarvis.hidden = !isJarvis
  // Create Account and Test Email are Linkreator-only tools.
  ui.regPanel.hidden = !isLinkreator
  ui.mailPanel.hidden = !isLinkreator
}

const PAGE_OVERLAYS = (): HTMLElement[] => [
  ui.aiPage,
  ui.genPage,
  ui.bookmarksPage,
  ui.itToolsPage,
  ui.performancePage,
  ui.cachePage,
  ui.consolePage,
  ui.dokuPage,
]

// A page overlay covers the dashboard. Inert keeps Tab and clicks out of every
// control behind it; the header back button stays reachable.
function syncPageInert(): void {
  const active = PAGE_OVERLAYS().find((page) => !page.hidden) ?? null
  for (const child of document.body.children) {
    if (!(child instanceof HTMLElement)) continue
    if (child === active || child.tagName === 'HEADER' || child.tagName === 'SCRIPT') continue
    child.inert = active != null
  }
}

// The header height changes with panel width; an open fixed page must follow it.
function syncPageTop(): void {
  const header = document.querySelector('header')
  if (!header) return
  const top = `${header.getBoundingClientRect().bottom}px`
  for (const page of PAGE_OVERLAYS()) {
    if (!page.hidden) page.style.top = top
  }
}

// Escape closes the topmost layer and returns focus to the control that opened it.
function closeTopLayer(): boolean {
  if (!ui.aiPage.hidden && !ui.aiModelMenu.hidden) {
    showAiModelMenu(false)
    ui.aiModelToggle.focus()
    return true
  }
  if (!ui.aiPage.hidden && !ui.aiHistoryList.hidden) {
    ui.aiHistoryList.hidden = true
    ui.aiHistory.setAttribute('aria-expanded', 'false')
    ui.aiHistory.focus()
    return true
  }
  if (!ui.aiPage.hidden) {
    showAi(false)
    return true
  }
  if (!ui.genPage.hidden) {
    showGenerator(false)
    return true
  }
  if (!ui.consolePage.hidden) {
    showConsole(false)
    return true
  }
  if (!ui.dokuPage.hidden) {
    showDoku(false)
    return true
  }
  if (!ui.bookmarksPage.hidden) {
    showBookmarks(false)
    return true
  }
  if (!ui.itToolsPage.hidden) {
    showItTools(false)
    return true
  }
  if (!ui.cachePage.hidden) {
    if (cacheState.confirm) {
      const back = cacheState.confirmReturn
      cacheState.confirm = null
      cacheState.confirmReturn = null
      renderCacheTools(back)
      return true
    }
    showCache(false)
    return true
  }
  if (!ui.performancePage.hidden) {
    showPerformance(false)
    return true
  }
  return false
}

let aiProvider: AiProvider = 'go'
let aiKey = ''
// Keys and model choice are remembered per provider so switching never loses them.
let aiKeys: Partial<Record<AiProvider, string>> = {}
let aiModelsByProvider: Partial<Record<AiProvider, string>> = {}
// Model id -> image endpoint, rebuilt whenever the model list loads.
let aiImageTargets: Record<string, AiImageTarget> = {}
let aiModel = AI_DEFAULT_MODEL
let aiModelQuery = ''
let aiModelImagesOnly = false
let aiModelSort: AiModelSort = ''
let aiMessages: AiMessage[] = []
let aiChats: AiChat[] = []
let aiAttachments: AiAttachment[] = []
let aiSession = newAiSession()
let aiModels: string[] = []
let aiModelPrices: Record<string, AiModelPrice> = {}
// Model id -> reasoning effort options, read from OpenRouter's model list.
let aiReasoning: Record<string, AiModelReasoning> = {}
// "provider:model" -> chosen effort, so switching models keeps each choice.
let aiEfforts: Record<string, string> = {}
let aiModelsLoaded = false
let aiTokens = 0
let aiOpen = false
let aiStreaming = false
let aiAbort: AbortController | null = null
let aiRun = 0
let aiUsageRun = 0
// Groq reports quota in response headers only, so the last reply carries it.
let aiGroqUsage: AiGroqUsage | null = null

function aiErrorText(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  if (/failed to fetch|networkerror|load failed/i.test(message)) {
    return navigator.onLine
      ? 'Network request failed. Check your connection, then try again.'
      : 'You are offline. Reconnect, then try again.'
  }
  return message
}

function setAiStatus(text: string, error = false): void {
  ui.aiStatus.textContent = text
  ui.aiStatus.classList.toggle('error', error)
}

function setAiSettingsStatus(text: string, error = false): void {
  ui.aiSettingsStatus.hidden = !text
  ui.aiSettingsStatus.replaceChildren()
  if (text) ui.aiSettingsStatus.append(aiMetaItem(error ? 'i-alert' : 'i-info', text))
  ui.aiSettingsStatus.classList.toggle('error', error)
}

function syncAiSend(): void {
  ui.aiSend.disabled = !aiStreaming && !ui.aiInput.value.trim() && !aiAttachments.length
}

function renderAiAttachments(): void {
  ui.aiAttachList.replaceChildren()
  ui.aiAttachList.hidden = !aiAttachments.length
  aiAttachments.forEach((attachment, index) => {
    const chip = document.createElement('span')
    chip.className = 'ai-attach'
    const name = document.createElement('span')
    name.className = 'ai-attach-name'
    name.textContent = attachment.name
    const remove = document.createElement('button')
    remove.type = 'button'
    remove.className = 'ai-attach-remove'
    remove.setAttribute('aria-label', `Remove ${attachment.name}`)
    remove.textContent = '×'
    remove.addEventListener('click', () => {
      aiAttachments.splice(index, 1)
      renderAiAttachments()
      syncAiSend()
    })
    chip.append(name, remove)
    ui.aiAttachList.append(chip)
  })
}

function readFileData(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) return file.text()
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(reader.error ?? new Error(`Could not read ${file.name}.`))
    reader.readAsDataURL(file)
  })
}

async function addAiFiles(files: FileList | File[] | null): Promise<void> {
  if (!files) return
  for (const file of Array.from(files)) {
    if (aiAttachments.length >= AI_MAX_ATTACHMENTS) {
      setAiStatus(`Up to ${AI_MAX_ATTACHMENTS} files per message.`, true)
      break
    }
    if (file.size > AI_MAX_ATTACHMENT_BYTES) {
      setAiStatus(`${file.name} is over the 1 MB limit.`, true)
      continue
    }
    try {
      aiAttachments.push({
        name: file.name,
        image: file.type.startsWith('image/'),
        data: await readFileData(file),
      })
    } catch (error) {
      setAiStatus(aiErrorText(error), true)
    }
  }
  ui.aiFile.value = ''
  renderAiAttachments()
  syncAiSend()
}

function setAiStreaming(streaming: boolean): void {
  aiStreaming = streaming
  ui.aiSend.classList.toggle('primary', !streaming)
  ui.aiSend.classList.toggle('danger', streaming)
  ui.aiSend.setAttribute('aria-label', streaming ? 'Stop' : 'Send')
  ui.aiSend.innerHTML = streaming
    ? '<svg aria-hidden="true"><use href="#i-stop" /></svg>Stop'
    : '<svg aria-hidden="true"><use href="#i-send" /></svg>Send'
  syncAiSend()
}

function aiTime(at: number): string {
  return new Date(at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
}

function aiDuration(ms: number): string {
  if (ms < 1000) return '<1s'
  if (ms < 60_000) return `${(ms / 1000).toFixed(ms < 10_000 ? 1 : 0)}s`
  return `${Math.floor(ms / 60_000)}m ${Math.round((ms % 60_000) / 1000)}s`
}

async function copyAiMessage(button: HTMLButtonElement, text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text)
    button.classList.add('copied')
    button.innerHTML = '<svg aria-hidden="true"><use href="#i-check" /></svg>'
    window.setTimeout(() => {
      button.classList.remove('copied')
      button.innerHTML = '<svg aria-hidden="true"><use href="#i-copy" /></svg>'
    }, 1200)
  } catch {
    // Clipboard access can be denied; leave the icon unchanged.
  }
}

function aiMetaItem(icon: string, text: string, title?: string): HTMLSpanElement {
  const item = document.createElement('span')
  item.innerHTML = `<svg aria-hidden="true"><use href="#${icon}" /></svg>`
  const label = document.createElement('span')
  label.textContent = text
  item.append(label)
  if (title) item.title = title
  return item
}

function aiMessageMeta(message: AiMessage): HTMLDivElement {
  const wrap = document.createElement('div')
  const meta = document.createElement('div')
  meta.className = 'ai-msg-meta'
  if (message.at) meta.append(aiMetaItem('i-clock', aiTime(message.at), 'Sent at'))
  if (typeof message.tokens === 'number' && message.tokens > 0) {
    meta.append(
      aiMetaItem('i-cpu', `${message.tokens.toLocaleString('en-US')} tok`, 'Tokens for this reply'),
    )
  }
  const spent = message.cost ?? message.listCost
  if (typeof spent === 'number' && spent > 0) {
    const item = aiMetaItem(
      'i-wallet',
      // Plan-covered replies bill 0, so mark the list price as an estimate.
      (message.cost ? '' : '≈') + aiCostText(spent),
      message.cost ? 'Cost of this reply (USD)' : 'List price — included in your plan',
    )
    item.className = 'ai-msg-cost'
    meta.append(item)
  }
  if (message.role === 'assistant' && typeof message.ms === 'number') {
    meta.append(aiMetaItem('i-timer', aiDuration(message.ms), 'Response time'))
  }
  const copy = document.createElement('button')
  copy.type = 'button'
  copy.className = 'ai-msg-copy'
  copy.title = 'Copy'
  copy.setAttribute('aria-label', 'Copy message')
  copy.innerHTML = '<svg aria-hidden="true"><use href="#i-copy" /></svg>'
  copy.addEventListener('click', () => void copyAiMessage(copy, message.content))
  wrap.append(meta)
  // The model gets its own line, with copy at its end, so the numbers above
  // stay one glance wide.
  if (message.model) {
    const row = document.createElement('div')
    row.className = 'ai-msg-meta ai-msg-model'
    row.append(aiMetaItem('i-sparkles', message.model, 'Model that answered'), copy)
    wrap.append(row)
  } else {
    meta.append(copy)
  }
  return wrap
}

function aiInlineNode(text: string): DocumentFragment {
  const fragment = document.createDocumentFragment()
  for (const part of aiInlineParts(text)) {
    if (part.kind === 'text') {
      fragment.append(document.createTextNode(part.text))
      continue
    }
    const node = document.createElement(
      part.kind === 'bold' ? 'strong' : part.kind === 'italic' ? 'em' : 'code',
    )
    node.textContent = part.text
    fragment.append(node)
  }
  return fragment
}

function renderAiText(target: HTMLElement, text: string): void {
  target.replaceChildren()
  for (const block of aiBlocks(text)) {
    if (block.kind === 'code') {
      const pre = document.createElement('pre')
      const code = document.createElement('code')
      if (block.lang) code.dataset.lang = block.lang
      code.textContent = block.text
      pre.append(code)
      target.append(pre)
      continue
    }
    if (block.kind === 'heading') {
      const heading = document.createElement(`h${Math.min(block.level + 1, 6)}`)
      heading.append(aiInlineNode(block.text))
      target.append(heading)
      continue
    }
    if (block.kind === 'list') {
      const list = document.createElement(block.ordered ? 'ol' : 'ul')
      for (const item of block.items) {
        const li = document.createElement('li')
        li.append(aiInlineNode(item))
        list.append(li)
      }
      target.append(list)
      continue
    }
    const paragraph = document.createElement('p')
    paragraph.append(aiInlineNode(block.text))
    target.append(paragraph)
  }
}

function createAiBubble(
  role: AiMessage['role'],
  content: string,
): { bubble: HTMLDivElement; text: HTMLDivElement } {
  const bubble = document.createElement('div')
  bubble.className = `ai-msg ${role}`
  const text = document.createElement('div')
  text.className = 'ai-msg-text'
  renderAiText(text, content)
  bubble.append(text)
  ui.aiMessages.append(bubble)
  ui.aiMessages.scrollTop = ui.aiMessages.scrollHeight
  return { bubble, text }
}

function aiImageSource(src: string): Promise<string> {
  // OpenRouter can hand back a signed URL that expires in 24 hours; inline it.
  // Only inline images and https provider hosts may load; anything else is dropped.
  if (/^data:image\//i.test(src)) return Promise.resolve(src)
  if (!aiImageUrlAllowed(src)) return Promise.reject(new Error('Blocked image source.'))
  return fetch(src)
    .then((response) => response.blob())
    .then(
      (blob) =>
        new Promise<string>((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => resolve(String(reader.result))
          reader.onerror = () => reject(reader.error)
          reader.readAsDataURL(blob)
        }),
    )
    .catch(() => src)
}

async function downloadAiImage(src: string): Promise<void> {
  try {
    const data = await aiImageSource(src)
    const blob = await (await fetch(data)).blob()
    const url = URL.createObjectURL(blob)
    const ext = blob.type.includes('jpeg') ? 'jpg' : blob.type.includes('webp') ? 'webp' : 'png'
    try {
      await browser.downloads.download({
        url,
        filename: `ai-image-${Date.now()}.${ext}`,
        saveAs: false,
      })
    } catch {
      const link = document.createElement('a')
      link.href = url
      link.download = `ai-image.${ext}`
      link.click()
    } finally {
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
    }
  } catch {
    setAiStatus('Could not download the image.', true)
  }
}

function copyAiImage(src: string, button: HTMLButtonElement): void {
  // Chrome rejects clipboard writes when the side panel document lost focus.
  window.focus()
  button.focus()
  // Start the clipboard write inside the click gesture; Chrome accepts a promise
  // for the PNG and reading it after the async encoding keeps the gesture alive.
  const png = (async (): Promise<Blob> => {
    const data = await aiImageSource(src)
    const blob = await (await fetch(data)).blob()
    const bitmap = await createImageBitmap(blob)
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas unavailable')
    ctx.drawImage(bitmap, 0, 0)
    bitmap.close()
    const encoded = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    if (!encoded) throw new Error('Encode failed')
    return encoded
  })()
  void png.catch(() => {})
  navigator.clipboard
    .write([new ClipboardItem({ 'image/png': png })])
    .then(() => {
      button.classList.add('copied')
      button.replaceChildren(icon('i-check', ''))
      window.setTimeout(() => {
        button.classList.remove('copied')
        button.replaceChildren(icon('i-copy', ''))
      }, 1200)
    })
    .catch((error) => {
      console.error('Copy image failed:', error)
      setAiStatus('Could not copy the image.', true)
    })
}

function appendAiImages(bubble: HTMLDivElement, images: string[]): void {
  if (!images.length) return
  const wrap = document.createElement('div')
  wrap.className = 'ai-msg-images'
  for (const src of images.slice(0, AI_MAX_IMAGES)) {
    const figure = document.createElement('figure')
    figure.className = 'ai-msg-image'
    const img = document.createElement('img')
    img.src = src
    img.alt = 'Generated image'
    img.loading = 'lazy'
    const actions = document.createElement('div')
    actions.className = 'ai-image-actions'
    const copy = document.createElement('button')
    copy.type = 'button'
    copy.className = 'ai-image-action'
    copy.title = 'Copy image'
    copy.setAttribute('aria-label', 'Copy image')
    copy.append(icon('i-copy', ''))
    copy.addEventListener('click', () => void copyAiImage(src, copy))
    const save = document.createElement('button')
    save.type = 'button'
    save.className = 'ai-image-action'
    save.title = 'Download image'
    save.setAttribute('aria-label', 'Download image')
    save.append(icon('i-download', ''))
    save.addEventListener('click', () => void downloadAiImage(src))
    actions.append(copy, save)
    figure.append(img, actions)
    wrap.append(figure)
  }
  bubble.append(wrap)
  ui.aiMessages.scrollTop = ui.aiMessages.scrollHeight
}

function renderAiMessages(): void {
  ui.aiMessages.replaceChildren()
  if (!aiMessages.length) {
    const empty = document.createElement('div')
    empty.className = 'ai-empty'
    empty.innerHTML = `
      <svg class="ai-empty-art" viewBox="0 0 220 168" aria-hidden="true">
        <defs>
          <linearGradient id="aiEmptyBot" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#d6ccff" />
            <stop offset="1" stop-color="#9a86f8" />
          </linearGradient>
          <linearGradient id="aiEmptyBubble" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#a78bfa" />
            <stop offset="1" stop-color="#7c5cf5" />
          </linearGradient>
          <radialGradient id="aiEmptyGlow">
            <stop offset="0" stop-color="#7c5cf5" stop-opacity=".55" />
            <stop offset="1" stop-color="#7c5cf5" stop-opacity="0" />
          </radialGradient>
        </defs>
        <ellipse cx="110" cy="140" rx="88" ry="24" fill="url(#aiEmptyGlow)" />
        <path d="M66 166c2-22 20-32 44-32s42 10 44 32z" fill="url(#aiEmptyBot)" />
        <rect x="97" y="102" width="26" height="38" rx="9" fill="#8f7bf2" />
        <path d="M84 166c1-13 9-23 21-27" stroke="#ede7ff" stroke-width="3" stroke-linecap="round" fill="none" opacity=".55" />
        <rect x="62" y="70" width="9" height="20" rx="4.5" fill="#b7a6fb" />
        <rect x="149" y="70" width="9" height="20" rx="4.5" fill="#b7a6fb" />
        <path d="M110 52V36" stroke="#c9bbff" stroke-width="4" stroke-linecap="round" />
        <circle cx="110" cy="30" r="5" fill="#c4b5fd" />
        <rect x="70" y="50" width="80" height="60" rx="18" fill="url(#aiEmptyBot)" />
        <rect x="80" y="60" width="60" height="38" rx="11" fill="#251b50" />
        <path d="M94 78c2-4 7-4 9 0M117 78c2-4 7-4 9 0" stroke="#f4efff" stroke-width="3.4" stroke-linecap="round" fill="none" />
        <path d="M102 88c4 5 12 5 16 0" stroke="#f4efff" stroke-width="3.4" stroke-linecap="round" fill="none" />
        <path d="M158 52l-1 11 13-10z" fill="#7c5cf5" />
        <rect x="150" y="22" width="46" height="32" rx="11" fill="url(#aiEmptyBubble)" />
        <circle cx="161" cy="38" r="2.6" fill="#fff" opacity=".9" />
        <circle cx="173" cy="38" r="2.6" fill="#fff" opacity=".9" />
        <circle cx="185" cy="38" r="2.6" fill="#fff" opacity=".9" />
        <path d="M52 52l2.4 6.6L61 61l-6.6 2.4L52 70l-2.4-6.6L43 61l6.6-2.4z" fill="#c4b5fd" />
        <path d="M38 82l1.6 4.4L44 88l-4.4 1.6L38 94l-1.6-4.4L32 88l4.4-1.6z" fill="#a78bfa" opacity=".8" />
        <circle cx="66" cy="86" r="2" fill="#a78bfa" opacity=".7" />
      </svg>
      <h3>Hello! <span aria-hidden="true">👋</span></h3>
      <p>I'm your MEA Toolkit AI assistant.<br />How can I help you today?</p>
    `
    ui.aiMessages.append(empty)
    return
  }
  for (const message of aiMessages) {
    const { bubble } = createAiBubble(message.role, message.content)
    if (message.attachments?.length) {
      const files = document.createElement('div')
      files.className = 'ai-msg-files'
      files.textContent = message.attachments.map((file) => file.name).join('\n')
      bubble.append(files)
    }
    if (message.images?.length) appendAiImages(bubble, message.images)
    bubble.append(aiMessageMeta(message))
  }
  ui.aiMessages.scrollTop = ui.aiMessages.scrollHeight
}

function renderAiContext(): void {
  const spent = aiMessagesCost(aiMessages)
  const tokens = `${aiTokens.toLocaleString('en-US')} tokens`
  // A plan-only chat shows list prices, so mark the sum as an estimate.
  const estimate = spent > 0 && !aiMessages.some((message) => message.cost) ? '≈' : ''
  ui.aiContextTokens.textContent =
    spent > 0 ? `${tokens} · ${estimate}${aiCostText(spent)}` : tokens
}

function aiChatTitle(chat: AiChat): string {
  return chat.title?.trim() || chat.messages.find((message) => message.role === 'user')?.content || 'Chat'
}

function renderAiHistory(): void {
  ui.aiHistoryList.replaceChildren()
  if (!aiChats.length) {
    const empty = document.createElement('div')
    empty.className = 'ai-history-empty'
    empty.textContent = 'No previous chats yet.'
    ui.aiHistoryList.append(empty)
    return
  }
  for (const chat of aiChats) {
    const item = document.createElement('div')
    item.className = 'ai-history-item'
    const open = document.createElement('button')
    open.type = 'button'
    open.className = 'ai-history-open'
    const title = document.createElement('span')
    title.className = 'ai-history-title'
    title.textContent = aiChatTitle(chat)
    const meta = document.createElement('span')
    meta.className = 'ai-history-meta'
    const date = chat.updatedAt
      ? new Date(chat.updatedAt).toLocaleString('id-ID', {
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        })
      : ''
    if (date) {
      // id-ID gives Indonesian month names, so mark that run for screen readers.
      const dateEl = document.createElement('span')
      dateEl.lang = 'id'
      dateEl.textContent = date
      meta.append(dateEl)
    }
    const totals = aiChatTotals(chat)
    const cost = totals.cost > 0 ? `${totals.billed ? '' : '≈'}${aiCostText(totals.cost)}` : ''
    const rest = [`${totals.tokens.toLocaleString('en-US')} tokens`, cost].filter(Boolean).join(' · ')
    if (rest) meta.append(date ? ` · ${rest}` : rest)
    open.append(title, meta)
    open.addEventListener('click', () => loadAiChat(chat.session))

    const actions = document.createElement('div')
    actions.className = 'ai-history-actions'
    const rename = document.createElement('button')
    rename.type = 'button'
    rename.className = 'ai-history-act'
    rename.title = 'Rename'
    rename.setAttribute('aria-label', `Rename ${aiChatTitle(chat)}`)
    rename.innerHTML = '<svg aria-hidden="true"><use href="#i-pencil" /></svg>'
    rename.addEventListener('click', () => {
      const input = document.createElement('input')
      input.className = 'ai-history-input'
      input.value = aiChatTitle(chat)
      input.maxLength = 80
      const commit = (): void => {
        const next = input.value.trim()
        if (next && next !== aiChatTitle(chat)) {
          chat.title = next
          void saveAi()
        }
        renderAiHistory()
      }
      input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault()
          input.blur()
        }
        if (event.key === 'Escape') {
          event.preventDefault()
          input.value = aiChatTitle(chat)
          input.blur()
        }
      })
      input.addEventListener('blur', commit)
      open.replaceWith(input)
      input.focus()
      input.select()
    })
    const remove = document.createElement('button')
    remove.type = 'button'
    remove.className = 'ai-history-act'
    remove.title = 'Delete'
    remove.setAttribute('aria-label', `Delete ${aiChatTitle(chat)}`)
    remove.innerHTML = '<svg aria-hidden="true"><use href="#i-trash" /></svg>'
    remove.addEventListener('click', () => {
      if (!confirm(`Delete "${aiChatTitle(chat)}"?`)) return
      aiChats = aiChats.filter((entry) => entry.session !== chat.session)
      renderAiHistory()
      void saveAi()
    })
    actions.append(rename, remove)

    item.append(open, actions)
    ui.aiHistoryList.append(item)
  }
}

function stashAiChat(): void {
  if (!aiMessages.length) return
  aiChats = [
    {
      session: aiSession,
      messages: aiMessages.slice(-AI_MAX_MESSAGES),
      tokens: aiTokens,
      updatedAt: Date.now(),
    },
    ...aiChats.filter((chat) => chat.session !== aiSession),
  ].slice(0, AI_MAX_CHATS)
}

function loadAiChat(session: string): void {
  const chat = aiChats.find((entry) => entry.session === session)
  if (!chat) return
  stashAiChat()
  aiChats = aiChats.filter((entry) => entry.session !== session)
  aiRun++
  aiAbort?.abort()
  aiAbort = null
  aiSession = chat.session
  aiMessages = chat.messages.slice(-AI_MAX_MESSAGES)
  aiTokens = chat.tokens
  aiAttachments = []
  setAiStreaming(false)
  renderAiMessages()
  renderAiContext()
  renderAiHistory()
  renderAiAttachments()
  setAiStatus('')
  ui.aiHistoryList.hidden = true
  ui.aiHistory.setAttribute('aria-expanded', 'false')
  void saveAi()
  ui.aiInput.focus()
}

function aiProviderLabel(): string {
  if (aiProvider === 'openrouter') return 'OpenRouter'
  if (aiProvider === 'commandcode') return 'Command Code'
  if (aiProvider === 'gemini') return 'Gemini'
  if (aiProvider === 'groq') return 'Groq'
  return 'OpenCode'
}

function renderAiProvider(): void {
  ui.aiBadge.textContent = aiProviderLabel()
  ui.aiBadge.dataset.provider = aiProvider
  ui.aiKey.placeholder =
    aiProvider === 'openrouter'
      ? 'sk-or-v1-...'
      : aiProvider === 'commandcode'
        ? 'cmd_...'
        : aiProvider === 'gemini'
          ? 'AIza...'
          : aiProvider === 'groq'
            ? 'gsk_...'
            : 'oc_sk_...'
}

function showAiModelMenu(open: boolean): void {
  ui.aiModelMenu.hidden = !open
  ui.aiModelToggle.setAttribute('aria-expanded', String(open))
  if (!open) return
  // Search, IMG and sort stay as the user left them; only re-sync the actions.
  ui.aiModelSort.value = aiModelSort
  ui.aiModelImages.setAttribute('aria-pressed', String(aiModelImagesOnly))
  // OpenRouter and Gemini report which models can generate images.
  ui.aiModelFilters.hidden = aiProvider !== 'openrouter' && aiProvider !== 'gemini'
  // Only OpenRouter prices come with the model list.
  ui.aiModelSort.hidden = aiProvider !== 'openrouter'
  renderAiModels()
  // Prices refresh only on an explicit Refresh models click or a provider switch.
  ui.aiModelSearch.focus()
}

function selectAiModel(id: string): void {
  aiModel = id
  aiModelQuery = ''
  ui.aiModelSearch.value = ''
  showAiModelMenu(false)
  renderAiModels()
  void saveAi()
  ui.aiModelToggle.focus()
}

function renderAiModels(): void {
  const all = aiModels.length ? aiModels : [aiModel]
  const pool = aiModelImagesOnly ? all.filter((id) => aiImageTargets[id]) : all
  const query = aiModelQuery.trim().toLowerCase()
  const ids = aiSortModels(query ? pool.filter((id) => id.toLowerCase().includes(query)) : pool, aiModelPrices, aiModelSort)
  // One tab stop for the listbox; arrows move the roving focus from there.
  const tabStop = ids.includes(aiModel) ? aiModel : ids[0]
  ui.aiModelValue.textContent = aiModel
  ui.aiModelLabel.textContent = aiModel
  ui.aiModelLabel.title = aiModel
  ui.aiModelList.replaceChildren()
  if (!ids.length) {
    const empty = document.createElement('div')
    empty.className = 'ai-model-empty'
    empty.textContent = aiModelImagesOnly ? 'No image models loaded.' : 'No models match.'
    ui.aiModelList.append(empty)
  }
  for (const id of ids) {
    const option = document.createElement('button')
    option.type = 'button'
    option.className = 'ai-model-option'
    const head = document.createElement('span')
    head.className = 'ai-model-head'
    const name = document.createElement('span')
    name.className = 'ai-model-name'
    name.textContent = id
    head.append(name)
    if (aiImageTargets[id]) {
      const badge = document.createElement('span')
      badge.className = 'ai-model-badge'
      badge.textContent = 'IMG'
      head.append(badge)
    }
    option.append(head)
    const price = aiModelPrices[id]
    if (price) {
      const meta = document.createElement('span')
      meta.className = 'ai-model-price'
      meta.textContent = aiModelPriceLabel(price)
      option.append(meta)
    }
    option.setAttribute('role', 'option')
    option.setAttribute('aria-selected', String(id === aiModel))
    option.tabIndex = id === tabStop ? 0 : -1
    option.addEventListener('click', () => selectAiModel(id))
    ui.aiModelList.append(option)
  }
  renderAiContext()
  renderAiEffort()
}

// Roving focus keeps the listbox to one tab stop while arrows reach every option.
function focusAiModelOption(option: HTMLElement | null | undefined): void {
  if (!option) return
  for (const item of ui.aiModelList.querySelectorAll<HTMLElement>('[role="option"]')) {
    item.tabIndex = item === option ? 0 : -1
  }
  option.focus()
}

function aiEffortKey(): string {
  return `${aiProvider}:${aiModel}`
}

const AI_EFFORT_LABELS: Record<string, string> = {
  none: 'Off',
  minimal: 'Min',
  low: 'Low',
  medium: 'Med',
  high: 'High',
  xhigh: 'XHi',
  max: 'Max',
}

// The effort picker only exists for models whose list entry declares options.
function renderAiEffort(): void {
  const info = aiReasoning[aiModel]
  ui.aiEffort.hidden = !info
  if (!info) return
  const saved = aiEfforts[aiEffortKey()]
  const value = saved && info.efforts.includes(saved) ? saved : info.defaultEffort
  ui.aiEffort.replaceChildren(
    ...info.efforts.map((effort) => {
      const option = document.createElement('option')
      option.value = effort
      // Short labels keep the composer bar narrow on a side panel.
      option.textContent = AI_EFFORT_LABELS[effort] ?? effort
      option.selected = effort === value
      return option
    }),
  )
}

async function saveAi(): Promise<boolean> {
  aiKeys[aiProvider] = aiKey
  aiModelsByProvider[aiProvider] = aiModel
  // shortcut: generated images stay as base64 in storage.local and are written
  // twice (messages + chats); move them to IndexedDB once chats hold many.
  try {
    await browser.storage.local.set({
      [AI_STORE_KEY]: {
        provider: aiProvider,
        keys: aiKeys,
        models: aiModelsByProvider,
        efforts: aiEfforts,
        images: aiImageTargets,
        messages: aiMessages.slice(-AI_MAX_MESSAGES),
        session: aiSession,
        tokens: aiTokens,
        chats: aiChats,
      },
    })
    return true
  } catch {
    setAiSettingsStatus('Could not save settings.', true)
    return false
  }
}

async function loadAi(): Promise<void> {
  try {
    const stored = (await browser.storage.local.get(AI_STORE_KEY))[AI_STORE_KEY] as unknown
    const data = stored && typeof stored === 'object' ? (stored as Record<string, unknown>) : {}
    const keys =
      data.keys && typeof data.keys === 'object' ? (data.keys as Record<string, unknown>) : {}
    const models =
      data.models && typeof data.models === 'object'
        ? (data.models as Record<string, unknown>)
        : {}
    for (const provider of AI_PROVIDERS) {
      const key = keys[provider]
      if (typeof key === 'string' && key) aiKeys[provider] = key
      const model = models[provider]
      if (typeof model === 'string' && model) aiModelsByProvider[provider] = model
    }
    if (data.efforts && typeof data.efforts === 'object') {
      for (const [key, value] of Object.entries(data.efforts as Record<string, unknown>)) {
        if (typeof value === 'string' && value) aiEfforts[key] = value
      }
    }
    // Older profiles stored a single plan/key/model.
    const legacy = aiProviderFrom(data.plan)
    if (typeof data.key === 'string' && data.key) aiKeys[legacy] ??= data.key
    if (typeof data.model === 'string' && data.model) aiModelsByProvider[legacy] ??= data.model
    aiProvider = aiProviderFrom(data.provider ?? data.plan)
    aiKey = aiKeys[aiProvider] ?? ''
    aiModel = aiModelsByProvider[aiProvider] ?? aiDefaultModel(aiProvider)
    aiImageTargets = aiImageTargetsFromStored(data.images)
    aiMessages = aiMessagesFrom(data.messages)
    aiChats = aiChatsFrom(data.chats)
    if (typeof data.session === 'string' && data.session) aiSession = data.session
    if (typeof data.tokens === 'number') aiTokens = data.tokens
  } catch {
    // A fresh profile can have no storage yet; defaults are fine.
  }
  ui.aiPlan.value = aiProvider
  ui.aiKey.value = aiKey
  renderAiProvider()
  renderAiModels()
  renderAiMessages()
  syncAiSend()
}

async function loadAiModels(): Promise<void> {
  const provider = aiProvider
  try {
    const url = aiModelsUrl(provider)
    const headers: Record<string, string> = {}
    if (provider === 'go' || provider === 'payg') headers['x-opencode-session'] = aiSession
    // Gemini and Groq need the key for /models; the other lists are public.
    if (aiKey && (provider === 'gemini' || provider === 'groq'))
      headers.Authorization = `Bearer ${aiKey}`
    const cache = provider === 'openrouter' ? 'no-store' : 'default'
    let response = await fetch(url, { headers, cache })
    if (!response.ok && aiKey && (response.status === 401 || response.status === 403)) {
      response = await fetch(url, { headers: { ...headers, Authorization: `Bearer ${aiKey}` }, cache })
    }
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const payload = await response.json()
    const chatIds = chatModelIds(payload, provider)
    const targets = aiImageTargetsFrom(payload, provider)
    const imagePrices: Record<string, AiModelPrice> = {}
    const imageListUrl = aiImageModelsUrl(provider)
    if (imageListUrl) {
      // A missing image list must not break chat, so this fetch is best effort.
      try {
        const imageResponse = await fetch(imageListUrl, { headers, cache })
        if (imageResponse.ok) {
          const imagePayload = await imageResponse.json()
          Object.assign(targets, aiImageTargetsFrom(imagePayload, provider))
          Object.assign(imagePrices, aiModelPricesFrom(imagePayload))
        }
      } catch {
        // Chat still works with whatever target list we already have.
      }
    }
    const ids = [...chatIds, ...Object.keys(targets).filter((id) => !chatIds.includes(id))]
    if (!ids.length) throw new Error('No models returned.')
    // A slow reply for the previous provider must not replace the current list.
    if (provider !== aiProvider) return
    aiModels = ids
    aiImageTargets = targets
    aiModelPrices =
      provider === 'openrouter' ? { ...imagePrices, ...aiModelPricesFrom(payload) } : {}
    aiModelsLoaded = true
    aiReasoning = aiReasoningFrom(payload)
    if (!ids.includes(aiModel)) {
      const fallback = aiDefaultModel(provider)
      aiModel = ids.includes(fallback) ? fallback : (ids[0] ?? fallback)
    }
    renderAiModels()
    const imageCount = Object.keys(targets).length
    setAiSettingsStatus(
      imageCount
        ? `${ids.length} models loaded (${imageCount} can generate images).`
        : `${ids.length} chat models loaded.`,
    )
  } catch (error) {
    if (provider !== aiProvider) return
    aiModelsLoaded = false
    aiModels = []
    aiImageTargets = {}
    aiModelPrices = {}
    aiReasoning = {}
    renderAiModels()
    setAiSettingsStatus(`Could not load models: ${aiErrorText(error)}`, true)
  }
}

function aiUsageResetText(resetsAt: string | null): string {
  if (!resetsAt) return ''
  const date = new Date(resetsAt)
  if (Number.isNaN(date.getTime())) return ''
  return `Resets ${date.toLocaleString()}`
}

function aiUsageChip(text: string, percent?: number, title = ''): HTMLSpanElement {
  const chip = document.createElement('span')
  chip.className = 'ai-usage-chip'
  chip.textContent = text
  if (percent !== undefined) {
    chip.dataset.level = percent >= 90 ? 'high' : percent >= 70 ? 'mid' : 'low'
  }
  if (title) chip.title = title
  return chip
}

function aiUsageNote(text: string): HTMLSpanElement {
  const note = document.createElement('span')
  note.className = 'ai-usage-note'
  note.textContent = text
  return note
}

function hideAiUsage(): void {
  ui.aiUsage.hidden = true
  ui.aiUsage.classList.remove('error')
  ui.aiUsageItems.replaceChildren()
}

function aiUsageUnavailable(): void {
  ui.aiUsage.hidden = false
  ui.aiUsage.classList.add('error')
  ui.aiUsageItems.replaceChildren(aiUsageNote('Usage unavailable'))
}

function renderAiGoUsage(usage: AiGoUsage): void {
  ui.aiUsage.hidden = false
  ui.aiUsageItems.replaceChildren(
    aiUsageChip(
      `5h ${Math.round(usage.rolling.percent)}%`,
      usage.rolling.percent,
      aiUsageResetText(usage.rolling.resetsAt),
    ),
    aiUsageChip(
      `7d ${Math.round(usage.weekly.percent)}%`,
      usage.weekly.percent,
      aiUsageResetText(usage.weekly.resetsAt),
    ),
    aiUsageChip(
      `30d ${Math.round(usage.monthly.percent)}%`,
      usage.monthly.percent,
      aiUsageResetText(usage.monthly.resetsAt),
    ),
  )
}

function renderAiOpenRouterUsage(usage: AiOpenRouterUsage): void {
  const chips: HTMLSpanElement[] = []
  if (usage.balance !== null) chips.push(aiUsageChip(`Balance ${aiCostText(usage.balance)}`))
  else if (usage.keyRemaining !== null) chips.push(aiUsageChip(`Key left ${aiCostText(usage.keyRemaining)}`))
  if (!chips.length) {
    aiUsageUnavailable()
    return
  }
  ui.aiUsage.hidden = false
  ui.aiUsageItems.replaceChildren(...chips)
}

function renderAiGroqUsage(usage: AiGroqUsage): void {
  const chips: HTMLSpanElement[] = []
  // Chips colour by share used, while the text shows what is left.
  const used = (left: number | null, limit: number | null): number | undefined =>
    left === null || !limit ? undefined : Math.min(100, Math.max(0, 100 - (left / limit) * 100))
  if (usage.requests !== null)
    chips.push(
      aiUsageChip(
        usage.requestsLimit
          ? `RPD ${usage.requests}/${usage.requestsLimit}`
          : `RPD ${usage.requests}`,
        used(usage.requests, usage.requestsLimit),
        usage.requestsReset ? `Resets in ${usage.requestsReset}` : '',
      ),
    )
  if (usage.tokens !== null)
    chips.push(
      aiUsageChip(
        usage.tokensLimit ? `TPM ${usage.tokens}/${usage.tokensLimit}` : `TPM ${usage.tokens}`,
        used(usage.tokens, usage.tokensLimit),
        usage.tokensReset ? `Resets in ${usage.tokensReset}` : '',
      ),
    )
  if (!chips.length) {
    aiUsageUnavailable()
    return
  }
  ui.aiUsage.hidden = false
  ui.aiUsageItems.replaceChildren(...chips)
}

async function loadAiUsage(): Promise<void> {
  const provider = aiProvider
  const key = aiKey
  const run = ++aiUsageRun
  ui.aiUsageRefresh.disabled = true
  // Groq has no usage endpoint; the chips come from the last reply's headers.
  if (provider === 'groq') {
    ui.aiUsageRefresh.disabled = false
    if (aiGroqUsage) renderAiGroqUsage(aiGroqUsage)
    else hideAiUsage()
    return
  }
  if (!key || (provider !== 'go' && provider !== 'openrouter')) {
    hideAiUsage()
    ui.aiUsageRefresh.disabled = false
    return
  }
  ui.aiUsage.hidden = false
  ui.aiUsage.classList.remove('error')
  ui.aiUsageItems.replaceChildren(aiUsageNote('Loading...'))
  try {
    if (provider === 'go') {
      const url = aiUsageUrl(provider)
      if (!url) throw new Error('No usage endpoint')
      const response = await fetch(url, { headers: { Authorization: `Bearer ${key}` } })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const usage = aiGoUsageFrom(await response.json())
      if (run !== aiUsageRun || provider !== aiProvider) return
      if (!usage) throw new Error('No usage data returned')
      renderAiGoUsage(usage)
    } else {
      // /credits needs a management key; /key still gives spend and key limits.
      const read = (path: string): Promise<unknown> =>
        fetch(`${AI_OPENROUTER_BASE}${path}`, { headers: { Authorization: `Bearer ${key}` } })
          .then((response) => (response.ok ? response.json() : null))
          .catch(() => null)
      const [keyPayload, creditsPayload] = await Promise.all([read('/key'), read('/credits')])
      if (run !== aiUsageRun || provider !== aiProvider) return
      const usage = aiOpenRouterUsageFrom(keyPayload, creditsPayload)
      if (!usage) throw new Error('No usage data returned')
      renderAiOpenRouterUsage(usage)
    }
  } catch (error) {
    if (run !== aiUsageRun || provider !== aiProvider) return
    console.error('Load usage failed:', error)
    aiUsageUnavailable()
  } finally {
    if (run === aiUsageRun) ui.aiUsageRefresh.disabled = false
  }
}

async function saveAiSettings(): Promise<void> {
  aiProvider = aiProviderFrom(ui.aiPlan.value)
  aiKey = ui.aiKey.value.trim()
  ui.aiModelLabel.textContent = aiModel
  renderAiProvider()
  if (await saveAi()) {
    ui.aiSettings.open = false
    setAiSettingsStatus('Saved.')
    void loadAiUsage()
  }
  if (!aiModelsLoaded) void loadAiModels()
  if (aiKey) ui.aiInput.focus()
}

function newAiChat(): void {
  aiRun++
  aiAbort?.abort()
  aiAbort = null
  stashAiChat()
  aiMessages = []
  aiSession = newAiSession()
  aiTokens = 0
  aiAttachments = []
  setAiStreaming(false)
  renderAiMessages()
  renderAiContext()
  renderAiHistory()
  renderAiAttachments()
  setAiStatus('')
  ui.aiHistoryList.hidden = true
  ui.aiHistory.setAttribute('aria-expanded', 'false')
  void saveAi()
  ui.aiInput.focus()
}

function showAi(open: boolean): void {
  if (open === aiOpen) return
  aiOpen = open
  if (open) {
    const header = document.querySelector('header')
    if (header) ui.aiPage.style.top = `${header.getBoundingClientRect().bottom}px`
    if (!aiModelsLoaded) void loadAiModels()
    void loadAiUsage()
    if (!aiKey) {
      ui.aiSettings.open = true
      setAiSettingsStatus(`Paste your ${aiProviderLabel()} API key to start.`)
    }
    // A live stream keeps its bubble while the panel is closed.
    if (!aiStreaming) renderAiMessages()
    requestAnimationFrame(() => (aiKey ? ui.aiInput : ui.aiKey).focus())
  }
  ui.aiPage.hidden = !open
  ui.aiBack.hidden = !open
  ui.openAi.classList.toggle('is-active', open)
  ui.openAi.setAttribute('aria-pressed', String(open))
  document.body.classList.toggle('ai-open', open)
  syncPageInert()
  if (!open) ui.openAi.focus({ preventScroll: true })
}

async function aiHttpError(response: Response): Promise<string> {
  let detail = ''
  try {
    // Read text first: a proxy or gateway can answer with HTML, and json() would
    // swallow the only clue about which model or path was rejected.
    const raw = await response.text()
    try {
      const body = JSON.parse(raw) as { error?: { message?: string } }
      if (typeof body?.error?.message === 'string') detail = body.error.message
    } catch {
      detail = raw
        .replace(/<[^>]*>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 200)
    }
  } catch {
    // Some errors have no body at all.
  }
  const openrouter = aiProvider === 'openrouter'
  if (response.status === 401)
    return `API key rejected (401). Check your ${aiProviderLabel()} key.`
  if (response.status === 402) return detail || 'Insufficient credits (402).'
  if (response.status === 403) {
    if (detail) return detail
    if (aiProvider === 'commandcode')
      return 'No API access (403). Check your Command Code plan or credits.'
    if (openrouter)
      return 'This key or model is blocked (403). Check OpenRouter privacy settings and credits.'
    if (aiProvider === 'gemini')
      return 'This key cannot use that model (403). Check the Gemini API is enabled for its project.'
    if (aiProvider === 'groq')
      return 'This key cannot use that model (403). Check the model is on your Groq plan.'
    return 'This key cannot use that model (403). Go or credits required.'
  }
  if (response.status === 404)
    return `${detail || 'Not found (404).'} Model "${aiModel}" on ${aiProviderLabel()}.`
  if (response.status === 413) return 'Request too large (413). Remove some image attachments.'
  if (response.status === 429) {
    if (aiProvider === 'commandcode') return 'Rate limit reached (429). Retry shortly.'
    if (openrouter)
      return 'Rate limit reached (429). Check OpenRouter credits or free-model limits.'
    if (aiProvider === 'gemini')
      return 'Gemini quota reached (429). Wait, or use a model with a free-tier allowance.'
    if (aiProvider === 'groq') {
      const retry = response.headers.get('retry-after')
      return `Groq rate limit reached (429).${retry ? ` Retry in ${retry}s.` : ''} The free tier caps tokens per minute; shorten the chat.`
    }
    return 'Usage limit reached (429). Check Console usage.'
  }
  return detail || `Request failed (${response.status}).`
}

async function sendAi(): Promise<void> {
  const text = ui.aiInput.value.trim()
  if ((!text && !aiAttachments.length) || aiStreaming) return
  if (!aiKey) {
    ui.aiSettings.open = true
    setAiSettingsStatus('API key is required.', true)
    ui.aiKey.focus()
    return
  }
  if (!aiModel) {
    ui.aiSettings.open = true
    setAiSettingsStatus('Pick a model first.', true)
    return
  }
  const imageTarget = aiImageTargets[aiModel]
  const attachedImages = aiAttachments.filter((file) => file.image).map((file) => file.data)
  if (imageTarget && aiAttachments.some((file) => !file.image)) {
    setAiStatus('Image models take images, not text files.', true)
    return
  }
  // Gemini's OpenAI-compatible image endpoint has no image input.
  if (imageTarget?.style === 'gemini' && attachedImages.length) {
    setAiStatus('This image model cannot edit a picture. Pick an OpenRouter edit model.', true)
    return
  }

  const run = ++aiRun
  const startedAt = Date.now()
  const files = aiAttachments
  ui.aiInput.value = ''
  aiAttachments = []
  renderAiAttachments()
  syncAiSend()
  ui.aiSettings.open = false
  ui.aiHistoryList.hidden = true
  ui.aiHistory.setAttribute('aria-expanded', 'false')
  aiMessages.push({
    role: 'user',
    content: text,
    attachments: files.length ? files : undefined,
    at: startedAt,
  })
  renderAiMessages()
  setAiStatus('')
  setAiStreaming(true)

  const controller = new AbortController()
  aiAbort = controller
  // Read now: the picker may change aiModel while this reply streams.
  const replyModel = aiModel
  const replyEffort = aiReasoning[aiModel]
    ? (aiEfforts[aiEffortKey()] ?? aiReasoning[aiModel]!.defaultEffort)
    : ''
  let answer = ''
  let cost = 0
  let listCost = 0
  let replyTokens = 0
  let bubble: HTMLDivElement | null = null
  let bubbleText: HTMLDivElement | null = null
  let frame = 0
  // One render per frame: streaming re-parses the whole answer, so per-token
  // rendering is quadratic and janks long replies.
  const flushAiRender = (): void => {
    if (frame) cancelAnimationFrame(frame)
    frame = 0
    if (!bubbleText) return
    renderAiText(bubbleText, answer)
    ui.aiMessages.scrollTop = ui.aiMessages.scrollHeight
  }
  const queueAiRender = (): void => {
    if (!frame) frame = requestAnimationFrame(flushAiRender)
  }
  const finishReply = (images?: string[]): void => {
    flushAiRender()
    const reply: AiMessage = {
      role: 'assistant',
      content: answer,
      at: Date.now(),
      ms: Date.now() - startedAt,
    }
    if (images?.length) reply.images = images
    if (replyModel) reply.model = replyModel
    if (cost > 0) reply.cost = cost
    else if (listCost > 0) reply.listCost = listCost
    if (replyTokens > 0) reply.tokens = replyTokens
    aiMessages.push(reply)
    bubble?.append(aiMessageMeta(reply))
    renderAiContext()
  }

  try {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${aiKey}`,
      'Content-Type': 'application/json',
    }
    if (aiProvider === 'go' || aiProvider === 'payg') headers['x-opencode-session'] = aiSession
    if (imageTarget) {
      const created = createAiBubble('assistant', 'Generating image...')
      bubble = created.bubble
      bubbleText = created.text
      const response = await fetch(imageTarget.url, {
        method: 'POST',
        headers,
        body: JSON.stringify(aiImageBody(imageTarget, aiModel, text, attachedImages)),
        signal: controller.signal,
      })
      if (!response.ok) throw new Error(await aiHttpError(response))
      const result = aiImageResult(await response.json(), imageTarget.style)
      if (!result.images.length) throw new Error(result.text || 'The model returned no image.')
      if (result.cost) cost = result.cost
      if (result.tokens) replyTokens = result.tokens
      const images = (
        await Promise.all(result.images.map((src) => aiImageSource(src).catch(() => '')))
      ).filter(Boolean)
      answer = result.text
      if (bubbleText) {
        renderAiText(bubbleText, answer)
        bubbleText.hidden = !answer
      }
      if (bubble) {
        appendAiImages(bubble, images)
        finishReply(images)
      }
      setAiStatus('')
      return
    }
    const response = await fetch(aiChatUrl(aiProvider), {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: aiModel,
        stream: true,
        stream_options: { include_usage: true },
        messages: aiRequestMessages(aiMessages),
        // Only OpenRouter normalises this across providers.
        ...(aiProvider === 'openrouter' && replyEffort ? { reasoning: { effort: replyEffort } } : {}),
      }),
      signal: controller.signal,
    })
    if (!response.ok) throw new Error(await aiHttpError(response))
    if (aiProvider === 'groq') aiGroqUsage = aiGroqUsageFrom(response.headers)
    if (!response.body) throw new Error('The response had no body.')

    const created = createAiBubble('assistant', '')
    bubble = created.bubble
    bubbleText = created.text
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    const consume = (events: string[]): boolean => {
      for (const data of events) {
        const event = parseSseEvent(data)
        if (!event) continue
        if (event.type === 'done') return true
        if (event.type === 'usage') {
          aiTokens = event.tokens
          replyTokens = event.replyTokens ?? event.tokens
          if (typeof event.cost === 'number' && event.cost > 0) cost += event.cost
          else if (typeof event.listCost === 'number' && event.listCost > 0)
            listCost += event.listCost
          renderAiContext()
          continue
        }
        if (event.type === 'error') throw new Error(event.message)
        answer += event.text
        queueAiRender()
      }
      return false
    }

    while (true) {
      const read = await reader.read()
      if (read.done) break
      const parsed = parseSseChunk(buffer, decoder.decode(read.value, { stream: true }))
      buffer = parsed.rest
      if (consume(parsed.events)) break
    }

    const tail = decoder.decode()
    if (tail) {
      const parsed = parseSseChunk(buffer, tail)
      consume(parsed.events)
    }

    if (!answer.trim()) throw new Error('The model returned an empty response.')
    finishReply()
    setAiStatus('')
  } catch (error) {
    if (run !== aiRun) return
    if (controller.signal.aborted) {
      if (answer.trim()) {
        finishReply()
      } else {
        bubble?.remove()
      }
    } else {
      if (answer.trim()) {
        finishReply()
      } else {
        bubble?.remove()
        aiMessages.pop()
        ui.aiInput.value = text
        aiAttachments = files
        renderAiAttachments()
        syncAiSend()
        renderAiMessages()
      }
      setAiStatus(aiErrorText(error), true)
    }
  } finally {
    if (run === aiRun) {
      aiAbort = null
      setAiStreaming(false)
      await saveAi()
      void loadAiUsage()
      ui.aiInput.focus()
    }
  }
}

async function askAiAboutBug(): Promise<void> {
  ui.askAiBug.disabled = true
  try {
    await refresh()
    let network: NetworkEntry[] = []
    if (captureTabId != null) {
      try {
        const response = (await browser.runtime.sendMessage({
          type: 'qa:network-list',
          payload: { tabId: captureTabId },
        })) as NetworkListResponse
        if (response?.ok && Array.isArray(response.data)) network = response.data
      } catch {
        // the context still works without the network log
      }
    }
    const context = buildBugContext({
      page: current?.page ?? null,
      steps: current?.steps ?? [],
      console: current?.console ?? [],
      network,
      shots: shots.map(({ filename, dataUrl }) => ({ filename, dataUrl })),
    })
    newAiChat()
    ui.aiInput.value = context.text
    aiAttachments = context.attachments
    renderAiAttachments()
    syncAiSend()
    showAi(true)
    setAiStatus(
      context.attachments.length
        ? `Konteks bug siap dengan ${context.attachments.length} lampiran screenshot. Periksa lalu tekan Send.`
        : 'Konteks bug siap. Periksa lalu tekan Send.',
    )
  } finally {
    ui.askAiBug.disabled = false
  }
}

let current: CaptureData | null = null
let captureTabId: number | null = null
type Shot = {
  id: string
  dataUrl: string
  filename: string
  width: number
  height: number
  type: 'PNG' | 'JPEG'
  at: number
}
const MAX_SHOTS = 10
let shots: Shot[] = []
let video: VideoState | null = null
let clip: VideoClip | null = null
let autoJob: AutoJob | null = null
let productType: ProductType = 'digital'
let presetMode = false
let presetImages: Partial<Record<ProductType, string>> = {}
let eventPlatform: EventPlatform = 'onsite'
let ticketOrientation: TicketOrientation = 'landscape'
let appointmentMode: AppointmentMode = 'static-online'
let autoCount = 1
let namingMode: 'fixed' | 'random' = 'fixed'
let fixedName = ui.autoPrefix.value
let priceMode: 'fixed' | 'free' = 'fixed'
let fixedPrice = ui.autoPrice.value
let pickedImage = ''
let pickedCourseLogo = ''
let pickedInstructorPhoto = ''
let digitalSource: DigitalSource = 'gdrive'
let groupMembership: GroupMembership = 'lifetime'
let donationKind: DonationKind = 'donation'
let pickedDigitalFile = ''
let pickedDigitalName = ''
let recordTab: number | null = null
let videoTimer: number | null = null
let jarvis: JarvisMyTasks | null = null
let jarvisLoading = false
// Only an explicit Get Data click may surface an Error badge; the quiet auto-load stays neutral.
let jarvisRequested = false
let jarvisError: { message: string; reason?: 'no-tab' | 'unauthorized' | 'network' } | null = null
// Jarvis Task cards double as the status filter.
const JARVIS_FILTERS: Record<string, string[]> = {
  total: [],
  deploy: ['waiting_for_acceptance', 'waiting_for_deployment'],
  ongoing: ['in_progress', 'qa_testing'],
  done: ['waiting_for_acceptance', 'waiting_for_deployment', 'done', 'closed'],
  waiting: ['to_do', 'code_review', 'ready_qa'],
}
let jarvisFilter = 'total'
// Total Tasks starts as a 5-task preview; Load All Tasks expands it.
let jarvisShowAll = false
// Manual regression checklist for the deploy filter, keyed by task key.
const JARVIS_REGRESSED_KEY = 'qa:jarvis-regressed'
let jarvisRegressed: Record<string, boolean> = {}
// Second-level filter that only applies while the Waiting card is active.
let jarvisSubFilter = ''
let jarvisQuery = ''
let mailMails: YopmailMail[] = []
let mailSelected = ''
let mailBusy = false
let mailCancelling = false
let mailRequestSeq = 0
let mailRequestId = ''
let mailStartedAt = 0

const APPOINTMENT_ONLINE_LINKS: Record<
  AppointmentOnline,
  { label: string; placeholder: string; value: string }
> = {
  google_meet: { label: 'Google Meet Link', placeholder: 'meet.google.com', value: 'meet.google.com' },
  zoom: { label: 'Zoom Link', placeholder: 'zoom.us', value: 'zoom.us' },
  other: { label: 'Other Link', placeholder: 'https://...', value: 'linkreator.id' },
}

// UI copy for the Fixed Name default; the created product name is this text.
const TYPE_DEFAULT_NAME: Record<ProductType, string> = {
  digital: 'Digital Product',
  group_chat: 'Group Chat Product',
  event: 'Event Product',
  physical: 'Physical Product',
  appointment: 'Appointment Product',
  course: 'Course Product',
  donation: 'Donation Product',
}

const DIGITAL_LINKS: Record<
  'gdrive' | 'others',
  { label: string; placeholder: string; value: string }
> = {
  gdrive: {
    label: 'Google Drive Link',
    placeholder: 'Enter Google Drive link',
    value: 'https://drive.google.com',
  },
  others: { label: 'Other Link', placeholder: 'Enter link', value: 'https://example.com' },
}

// Screen/window recordings run in their own tab (see background.ts), so the
// panel only mirrors the service worker's video state.

function readForm(): ReportForm {
  return {
    title: ui.title.value,
    summary: ui.summary.value,
    device: ui.device.value as ReportForm['device'],
    expected: ui.expected.value,
    actual: ui.actual.value,
    notes: ui.notes.value,
  }
}

function updatePreview(): void {
  if (!current) {
    ui.preview.textContent = 'Open a Linkreator page, then click "Capture page data".'
    return
  }
  ui.preview.textContent = buildMarkdown(
    current,
    readForm(),
    shots.map((shot) => shot.filename),
  )
}

function statusLabel(verified: boolean): string {
  return verified ? 'Verified' : 'Unverified'
}

function statusWord(value: boolean | null | undefined, on: string, off: string): string {
  return value == null ? '' : value ? on : off
}

const STATUS_TONES: Record<string, string> = {
  Verified: 'status-verified',
  Unverified: 'status-unverified',
  'In Process': 'status-in-process',
  Rejected: 'status-rejected',
  Active: 'status-verified',
  Allowed: 'status-allowed',
  Yes: 'status-yes',
  Inactive: 'status-unverified',
  Expired: 'status-rejected',
  Banned: 'status-rejected',
  No: 'status-unverified',
}

function setStatus(node: HTMLSpanElement, value: string): void {
  node.textContent = value || '-'
  node.className = STATUS_TONES[value] ?? ''
}

function rupiah(value: number): string {
  return `Rp ${rupiahFormatter.format(value)}`
}

const MONTHS = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
]

// Format the API's own offset date, so the shown clock never shifts with the machine timezone.
function formatExpiry(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso)
  if (!match) return '-'
  const [, year, month, day, hour, minute] = match
  const name = MONTHS[Number(month) - 1]
  if (!year || !day || !hour || !minute || !name) return '-'
  return `${Number(day)} ${name} ${year}, ${hour}:${minute}`
}

function formatJarvisDate(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  if (!match) return value || '-'
  const [, year, month, day] = match
  const name = MONTHS[Number(month) - 1]
  return name ? `${Number(day)} ${name} ${year}` : value
}

const JARVIS_STATUS_ICON: Record<string, string> = {
  to_do: 'i-circle',
  in_progress: 'i-play',
  code_review: 'i-code',
  ready_qa: 'i-flask',
  qa_testing: 'i-search',
  waiting_for_acceptance: 'i-clock',
  waiting_for_deployment: 'i-upload',
  done: 'i-check',
  closed: 'i-check',
}

function icon(id: string, className: string): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  if (className) svg.setAttribute('class', className)
  svg.setAttribute('aria-hidden', 'true')
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use')
  use.setAttribute('href', `#${id}`)
  svg.append(use)
  return svg
}

function jarvisSprintTag(name: string): string {
  const match = /sprint\s+([\w-]+)/i.exec(name)
  return match ? `Sprint ${match[1]}` : name
}

// Jarvis job_role codes; anything unmapped falls back to the raw code.
const JARVIS_ROLES: Record<string, string> = {
  te: 'QA',
  be: 'BE',
  fe: 'FE',
  infra: 'DO',
  cto: 'CTO',
  pm: 'PM',
  ui: 'UI',
  uiux: 'UI',
  ui_ux: 'UI',
  qa: 'QA',
}

function jarvisRole(code: string): string {
  return JARVIS_ROLES[code] ?? code.toUpperCase()
}

function jarvisChip(value: string | null): HTMLSpanElement | null {
  if (!value) return null
  const chip = document.createElement('span')
  chip.className = 'jarvis-chip'
  chip.textContent = value
  chip.title = value
  return chip
}

// Jarvis types a task as task/bug/defect; subtasks say so up front.
const JARVIS_TYPES: Record<string, string> = {
  task: 'Task',
  bug: 'Bug',
  defect: 'Defect',
}

const JARVIS_TYPE_ICON: Record<string, string> = {
  task: 'i-check-square',
  bug: 'i-bug',
  defect: 'i-alert',
}

// Long Jarvis status names crowd the card rail, so the pill shortens them.
const JARVIS_STATUS_LABEL: Record<string, string> = {
  waiting_for_acceptance: 'WFA',
  waiting_for_deployment: 'WFD',
}

function jarvisTypeChip(task: JarvisTaskItem): HTMLSpanElement | null {
  const code = task.taskType.toLowerCase()
  if (!code) return null
  const label = JARVIS_TYPES[code]
  if (!label) return jarvisChip(task.taskType)
  const chip = document.createElement('span')
  chip.className = 'jarvis-type'
  chip.dataset.type = code
  chip.append(icon(JARVIS_TYPE_ICON[code] ?? 'i-tag', 'jarvis-type-ico'), task.parentKey ? `Sub ${label}` : label)
  return chip
}

function jarvisAssigneeChip(task: JarvisTaskItem): HTMLSpanElement {
  const name = task.assigneeName || 'Unassigned'
  const chip = jarvisChip(`Assignee: ${name}`) as HTMLSpanElement
  chip.classList.add('is-assignee')
  chip.title = `Created by you, assigned to ${name}`
  return chip
}

function jarvisRegressedBox(task: JarvisTaskItem, card: HTMLDivElement): HTMLLabelElement {
  const label = document.createElement('label')
  label.className = 'jarvis-check'
  label.title = 'Mark as regressed'
  const input = document.createElement('input')
  input.type = 'checkbox'
  input.checked = jarvisRegressed[task.key] === true
  input.setAttribute('aria-label', `Mark ${task.key} regressed`)
  input.addEventListener('change', () => {
    if (input.checked) jarvisRegressed[task.key] = true
    else delete jarvisRegressed[task.key]
    card.classList.toggle('is-regressed', input.checked)
    void browser.storage.local.set({ [JARVIS_REGRESSED_KEY]: jarvisRegressed })
  })
  label.append(input)
  return label
}

function jarvisCopyButton(task: JarvisTaskItem): HTMLButtonElement {
  const deploy = jarvisFilter === 'deploy'
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'jarvis-copy'
  button.title = deploy ? 'Copy key, role, and title' : 'Copy key, title, and link'
  button.setAttribute('aria-label', `Copy ${task.key}`)
  button.append(icon('i-copy', 'jarvis-copy-ico'))
  button.addEventListener('click', () => {
    void (async () => {
      try {
        await navigator.clipboard.writeText(deploy ? jarvisDeployCopy(task) : jarvisTaskCopy(task))
      } catch {
        return // clipboard may be unavailable
      }
      const swap = (name: string, className: string) =>
        button.querySelector('.jarvis-copy-ico')?.replaceWith(icon(name, className))
      swap('i-check', 'jarvis-copy-ico is-done')
      window.clearTimeout(copyTimers.get(button))
      copyTimers.set(button, window.setTimeout(() => swap('i-copy', 'jarvis-copy-ico'), 1200))
    })()
  })
  return button
}

function jarvisRow(task: JarvisTaskItem, index = 0): HTMLDivElement {
  const card = document.createElement('div')
  card.className = 'jarvis-task'
  card.dataset.status = task.statusCode
  card.style.setProperty('--i', String(Math.min(index, 9)))
  if (jarvisFilter === 'deploy' && jarvisRegressed[task.key] === true) {
    card.classList.add('is-regressed')
  }

  // Empty overlay link: the card stays one clickable link while the copy
  // button is a real sibling button, not a button inside an anchor.
  const link = document.createElement('a')
  link.className = 'jarvis-task-link'
  link.href = task.url
  link.target = '_blank'
  link.rel = 'noreferrer'
  link.setAttribute('aria-label', `${task.key} ${task.title}`)

  const accent = document.createElement('span')
  accent.className = 'jarvis-accent'
  accent.setAttribute('aria-hidden', 'true')

  const body = document.createElement('div')
  body.className = 'jarvis-body'

  const top = document.createElement('div')
  top.className = 'jarvis-task-top'

  if (jarvisFilter === 'deploy') top.append(jarvisRegressedBox(task, card))

  const key = document.createElement('span')
  key.className = 'jarvis-key'
  key.textContent = task.key
  top.append(key)

  if (task.priority) {
    const priority = document.createElement('span')
    priority.className = 'jarvis-prio'
    priority.dataset.priority = task.priority
    priority.textContent = task.priority
    top.append(priority)
  }

  for (const chip of [jarvisTypeChip(task), jarvisChip(task.workCategory)]) {
    if (chip) top.append(chip)
  }
  top.append(jarvisCopyButton(task))
  // Tasks you created for someone else still show up; label the handoff.
  if (!task.assignedToMe) top.append(jarvisAssigneeChip(task))

  const title = document.createElement('div')
  title.className = 'jarvis-title'
  title.textContent = task.title

  body.append(top, title)

  const bits = [task.platform, task.epic, task.parentKey ? `↳ ${task.parentKey}` : '']
  const metaText = bits.filter((bit): bit is string => Boolean(bit)).join(' · ')
  if (metaText) {
    const meta = document.createElement('div')
    meta.className = 'jarvis-meta'
    const label = document.createElement('span')
    label.textContent = metaText
    meta.append(icon('i-layers', 'jarvis-meta-ico'), label)
    if (task.parentKey && task.parentTitle) link.title = `Parent: ${task.parentKey} ${task.parentTitle}`
    body.append(meta)
  }

  const rail = document.createElement('div')
  rail.className = 'jarvis-rail'
  if (task.statusName) {
    const status = document.createElement('span')
    status.className = 'pill jarvis-pill'
    status.dataset.status = task.statusCode
    const label = JARVIS_STATUS_LABEL[task.statusCode] ?? task.statusName
    status.title = label === task.statusName ? '' : task.statusName
    status.append(icon(JARVIS_STATUS_ICON[task.statusCode] ?? 'i-circle', 'jarvis-pico'), label)
    rail.append(status)
  }
  const arrow = document.createElement('span')
  arrow.className = 'jarvis-chev'
  arrow.setAttribute('aria-hidden', 'true')
  const arrowSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  arrowSvg.setAttribute('viewBox', '0 0 24 24')
  arrowSvg.setAttribute('focusable', 'false')
  const arrowPath = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  arrowPath.setAttribute('d', 'm9 18 6-6-6-6')
  arrowSvg.append(arrowPath)
  arrow.append(arrowSvg)

  card.append(link, accent, body, rail, arrow)
  return card
}

const jarvisMotion = wireGlassMotion({
  root: ui.jarvisTicket,
  cardSelector: '.jarvis-stat, .jarvis-task',
  pulseSelector: '.jarvis-stat, .jarvis-task, #jarvis-refresh, #jarvis-load-all, #jarvis-open, .jarvis-copy, .jarvis-pill',
  dealMs: 1400,
})
let jarvisDealt = false

function renderJarvis(): void {
  // Re-rendering the exact same rows (filter/search/load all) must be instant:
  // drop any running deal-in so freshly created cards never restart at opacity 0.
  jarvisMotion.cancel()
  ui.jarvisRefresh.disabled = jarvisLoading
  ui.jarvisRefresh.classList.toggle('loading', jarvisLoading)
  ui.jarvisOpen.hidden =
    jarvisError?.reason !== 'no-tab' && jarvisError?.reason !== 'unauthorized'

  const all = jarvis?.tasks ?? []
  const query = jarvisQuery.trim().toLowerCase()
  // All / Ongoing / Done each own a sub-filter row; Waiting doubles as All.
  const groupCodes = JARVIS_FILTERS[jarvisFilter] ?? []
  const subFilter = groupCodes.includes(jarvisSubFilter) ? jarvisSubFilter : ''
  const matches = (task: JarvisTaskItem, filter: string): boolean => {
    const codes = JARVIS_FILTERS[filter] ?? []
    return codes.length === 0 || codes.includes(task.statusCode)
  }
  const inSubFilter = (task: JarvisTaskItem): boolean =>
    !subFilter || task.statusCode === subFilter
  const matchesQuery = (task: JarvisTaskItem): boolean =>
    !query || task.key.toLowerCase().includes(query) || task.title.toLowerCase().includes(query)
  const countOf = (filter: string): number => all.filter((task) => matches(task, filter)).length
  for (const node of ui.jarvisStats.querySelectorAll<HTMLElement>('[data-stat]')) {
    node.textContent = String(countOf(node.dataset.stat ?? 'total'))
  }
  for (const button of ui.jarvisStats.querySelectorAll<HTMLButtonElement>('.jarvis-stat[data-filter]')) {
    const active = button.dataset.filter === jarvisFilter
    button.classList.toggle('active', active)
    button.setAttribute('aria-pressed', String(active))
  }
  ui.jarvisSubfilters.hidden = !jarvis || groupCodes.length === 0
  ui.jarvisSubfilters.dataset.group = jarvisFilter
  for (const button of ui.jarvisSubfilters.querySelectorAll<HTMLButtonElement>('[data-status]')) {
    const code = button.dataset.status ?? ''
    const inGroup = groupCodes.includes(code)
    const active = inGroup && code === subFilter
    button.hidden = !inGroup
    button.classList.toggle('active', active)
    button.setAttribute('aria-pressed', String(active))
  }

  const visible = all.filter((task) => matches(task, jarvisFilter) && inSubFilter(task) && matchesQuery(task))
  const capped = jarvisFilter === 'total' && !jarvisShowAll && visible.length > 5
  const shown = capped ? visible.slice(0, 5) : visible
  const empty = jarvis != null && all.length > 0 && visible.length === 0

  const failed = !jarvisLoading && jarvisError != null
  // No Jarvis tab is just the user's next step, not a failure.
  const waiting = jarvisError?.reason === 'no-tab'
  let count = ''
  if (waiting) count = 'Waiting'
  else if (jarvis) count = `${visible.length} Task${visible.length === 1 ? '' : 's'}`
  else if (failed) count = jarvisRequested ? 'Error' : 'No data'
  ui.jarvisCountLabel.textContent = count
  ui.jarvisCount.classList.toggle('error', failed && !jarvis && !waiting && jarvisRequested)
  ui.jarvisCount.classList.toggle('waiting', waiting)
  ui.jarvisCount.title = jarvis
    ? `${visible.length} Task${visible.length === 1 ? '' : 's'}`
    : failed
      ? (jarvisError?.message ?? '')
      : ''
  // A failed first load must not look like an empty panel.
  if (waiting || (failed && !jarvis)) ui.jarvisTicket.open = true
  // No Jarvis tab: hide stale content so only the warning and button remain.
  ui.jarvisTicket.classList.toggle('is-empty', waiting)

  ui.jarvisUser.hidden = !jarvis
  ui.jarvisStats.hidden = !jarvis
  ui.jarvisSearchWrap.hidden = !jarvis
  ui.jarvisLoadAll.hidden = !capped
  ui.jarvisEmpty.hidden = !empty
  if (empty) ui.jarvisEmptyText.textContent = query ? 'No tasks match your search.' : 'No tasks with this status.'
  ui.jarvisProgress.hidden = !jarvis
  const percent = all.length === 0 ? 0 : Math.round((countOf('done') / all.length) * 100)
  ui.jarvisProgressLabel.textContent = `${percent}%`
  ui.jarvisProgressTrack.setAttribute('aria-valuenow', String(percent))
  ui.jarvisProgressBar.style.width = `${percent}%`
  if (jarvis) {
    ui.jarvisUserName.textContent = jarvis.user.name
    ui.jarvisRole.textContent = jarvisRole(jarvis.user.jobRole)
    ui.jarvisUserTagLabel.textContent = jarvisSprintTag(jarvis.sprint.name) || 'Sprint'
    ui.jarvisUserTag.hidden = false
    const end = jarvis.sprint.endDate ? ` · until ${formatJarvisDate(jarvis.sprint.endDate)}` : ''
    ui.jarvisUser.title = `${jarvis.sprint.name} · ${jarvis.sprint.taskCount} task${end}`
  }

  let message = ''
  if (jarvisLoading && !jarvis) message = 'Loading tasks from Jarvis...'
  else if (jarvisError) message = jarvisError.message
  else if (jarvis && all.length === 0) message = 'No tasks for you in this sprint.'
  ui.jarvisStatus.replaceChildren()
  ui.jarvisStatus.hidden = !message
  ui.jarvisStatus.classList.toggle('notice', jarvisError != null)
  if (jarvisError) {
    const text = document.createElement('span')
    text.className = 'notice-body'
    const line = document.createElement('strong')
    const signedOut = jarvisError.reason === 'unauthorized'
    line.textContent = signedOut ? 'Not signed in to Jarvis.' : message
    text.append(line)
    if (signedOut) {
      const hint = document.createElement('span')
      hint.textContent = 'Log in, then click Get Data again.'
      text.append(hint)
    }
    ui.jarvisStatus.append(icon('i-info', 'notice-ico'), text)
  } else if (message) {
    ui.jarvisStatus.textContent = message
  }

  ui.jarvisList.replaceChildren()
  shown.forEach((task, index) => ui.jarvisList.append(jarvisRow(task, index)))
  if (jarvis && !jarvisDealt) {
    jarvisDealt = true
    jarvisMotion.playDealIn()
  }
}

async function loadJarvisTasks(force = false): Promise<void> {
  if (jarvisLoading) return
  jarvisLoading = true
  jarvisError = null
  renderJarvis()
  try {
    const response = (await browser.runtime.sendMessage({
      type: 'qa:jarvis-tasks',
      payload: { force },
    })) as JarvisTasksResponse | undefined
    if (!response?.ok) {
      // A failed load wipes the previous tasks, same as Linkreator does when Get Data runs signed out.
      jarvis = null
      jarvisError = {
        message: response?.error ?? 'Failed to fetch Jarvis tasks.',
        reason: response?.reason,
      }
    } else {
      jarvis = response.data
    }
  } catch (error) {
    jarvis = null
    jarvisError = { message: `Failed to fetch Jarvis tasks: ${String(error)}` }
  } finally {
    jarvisLoading = false
    renderJarvis()
  }
}

function setMailStatus(message: string, show = true): void {
  ui.mailStatus.hidden = !show
  ui.mailStatus.textContent = message
}

function mailMeta(mail: YopmailMail): string {
  return [mail.from || '(no sender)', mail.time, mail.date]
    .filter(Boolean)
    .join(' · ')
}

function renderMailList(): void {
  ui.mailClear.hidden = mailMails.length === 0
  ui.mailList.hidden = mailMails.length === 0
  ui.mailList.replaceChildren(
    ...mailMails.map((mail) => {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'mail-item'
      button.dataset.id = mail.id
      button.classList.toggle('active', mail.id === mailSelected)
      const subject = document.createElement('span')
      subject.className = 'mail-item-subject'
      subject.textContent = mail.subject || '(no subject)'
      const meta = document.createElement('span')
      meta.className = 'mail-item-meta'
      meta.textContent = mailMeta(mail)
      const body = document.createElement('span')
      body.className = 'mail-item-text'
      body.append(subject, meta)
      const badge = document.createElement('span')
      badge.className = 'mail-item-ico'
      badge.append(icon('i-mail', 'mail-item-ico-svg'))
      button.append(badge, body)
      return button
    }),
  )
}

function renderMailDetail(mail: YopmailMailBody | null): void {
  ui.mailDetail.hidden = !mail
  if (!mail) return
  const item = mailMails.find((entry) => entry.id === mail.id)
  ui.mailSubject.textContent = item?.subject || '(no subject)'
  ui.mailFrom.textContent = item ? mailMeta(item) : ''
  const codes = findCodes(mail.text)
  ui.mailCodes.hidden = codes.length === 0
  ui.mailCodes.replaceChildren(
    ...codes.map((code) => {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'mail-code'
      button.title = 'Copy'
      button.setAttribute('aria-label', `Copy ${code}`)
      const label = document.createElement('span')
      label.textContent = code
      button.append(label, icon('i-copy', 'mail-code-ico'))
      return button
    }),
  )
  ui.mailBody.textContent = mail.text.slice(0, 8000)
}

const copyTimers = new WeakMap<HTMLButtonElement, number>()

async function copyCode(button: HTMLButtonElement): Promise<void> {
  try {
    await navigator.clipboard.writeText(button.textContent ?? '')
    const swap = (name: string, className = 'mail-code-ico') =>
      button.querySelector('.mail-code-ico')?.replaceWith(icon(name, className))
    swap('i-check', 'mail-code-ico copied')
    window.clearTimeout(copyTimers.get(button))
    copyTimers.set(button, window.setTimeout(() => swap('i-copy'), 1200))
  } catch {
    // clipboard may be unavailable
  }
}

// One phone number per account: 081 + random digits, 10 to 12 characters.
function randomPhone(): string {
  const length = 10 + Math.floor(Math.random() * 3)
  let phone = '081'
  while (phone.length < length) phone += Math.floor(Math.random() * 10)
  return phone
}

function freshAccountFields(): void {
  ui.regName.value = ''
  ui.regEmail.value = '@yopmail.com'
  ui.regPhone.value = randomPhone()
}

// The Yopmail address always mirrors the name: name@yopmail.com. Names are not
// valid local parts as typed (spaces, accents), so derive one the inbox accepts.
function syncAccountEmail(): void {
  const login = loginFromName(ui.regName.value)
  ui.regEmail.value = login ? `${login}@yopmail.com` : '@yopmail.com'
}

function accountStatus(tone: 'ok' | 'error' | 'busy' | 'idle', title = '', detail = ''): void {
  const idle = tone === 'idle'
  ui.regStatus.hidden = idle
  ui.regStatus.dataset.tone = tone
  ui.regLaunch.classList.toggle('is-loading', tone === 'busy')
  ui.regLaunch.classList.toggle('is-success', tone === 'ok')
  ui.regLaunch.classList.toggle('is-error', tone === 'error')
  if (idle) {
    ui.regStatus.replaceChildren()
    return
  }
  const dot = document.createElement('i')
  dot.setAttribute('aria-hidden', 'true')
  const text = document.createElement('span')
  text.textContent = detail ? `${title} · ${detail}` : title
  text.title = text.textContent
  ui.regStatus.replaceChildren(dot, text, ui.regStatusDismiss)
}

async function createAccount(): Promise<void> {
  if (current?.page?.env !== 'staging') {
    accountStatus('error', 'Account not created', 'Account creation is staging only.')
    return
  }
  const name = ui.regName.value.trim()
  const typedEmail = ui.regEmail.value.trim()
  const email =
    !typedEmail || typedEmail === '@yopmail.com' ? `${name}@yopmail.com` : typedEmail
  const password = ui.regPassword.value
  const phone = ui.regPhone.value.trim()
  if (!name || !email || !password || !phone) {
    accountStatus('error', 'Account not created', 'Fill name, email, password, and phone.')
    return
  }
  if (!loginValid(cleanLogin(email))) {
    accountStatus(
      'error',
      'Account not created',
      'Use letters or numbers in the name so the Yopmail address is valid.',
    )
    return
  }
  if (!/^\d{10,12}$/.test(phone)) {
    accountStatus('error', 'Account not created', 'Phone must be 10–12 digits.')
    return
  }
  ui.regCreate.disabled = true
  ui.regCreateLabel.textContent = 'Creating…'
  accountStatus('busy', 'Creating account…', email)
  try {
    const response = (await browser.runtime.sendMessage({
      type: 'qa:register',
      payload: { name, email, password, phone },
    })) as RegisterResponse | undefined
    if (!response?.ok) {
      accountStatus('error', 'Account not created', response?.error ?? 'The request failed.')
      return
    }
    accountStatus('ok', 'Account created', `${response.email} · user ${response.userId}`)
    ui.mailLogin.value = response.email
    void browser.storage.local.set({ 'qa:mail-login': response.email })
    freshAccountFields()
  } catch (error) {
    accountStatus('error', 'Account not created', String(error))
  } finally {
    ui.regCreate.disabled = false
    ui.regCreateLabel.textContent = 'Create Account'
  }
}

freshAccountFields()
ui.regName.addEventListener('input', syncAccountEmail)
ui.regPhoneRefresh.addEventListener('click', () => {
  ui.regPhone.value = randomPhone()
})
ui.regPasswordToggle.addEventListener('click', () => {
  const show = ui.regPassword.type === 'password'
  ui.regPassword.type = show ? 'text' : 'password'
  ui.regPasswordToggle.classList.toggle('is-on', show)
  const label = show ? 'Hide password' : 'Show password'
  ui.regPasswordToggle.title = label
  ui.regPasswordToggle.setAttribute('aria-label', label)
  ui.regPasswordToggle.setAttribute('aria-pressed', String(show))
})
ui.regCreate.addEventListener('click', () => void createAccount())
ui.regStatusDismiss.addEventListener('click', () => accountStatus('idle'))

function renderMailBusy(): void {
  ui.mailFetch.classList.toggle('loading', mailBusy)
  ui.mailFetch.classList.toggle('danger', mailBusy)
  ui.mailFetch.classList.toggle('primary', !mailBusy)
  ui.mailFetch.disabled = mailCancelling
  ui.mailFetchLabel.textContent = mailBusy ? (mailCancelling ? 'Stopping…' : 'Stop') : 'Fetch'
  ui.mailFetch.title = mailBusy ? 'Stop fetching from Yopmail' : 'Fetch Yopmail'
}

// The loading Fetch button turns into Stop. Cancelling closes the background
// tab, so the pending read settles right away instead of waiting for its
// 15-second inbox timeout.
async function cancelMail(): Promise<void> {
  if (!mailBusy || mailCancelling || !mailRequestId) return
  // A quick double-click on Fetch must not immediately cancel the new read.
  if (Date.now() - mailStartedAt < 500) return
  mailCancelling = true
  renderMailBusy()
  setMailStatus('Stopping fetch…')
  try {
    await browser.runtime.sendMessage({
      type: 'qa:yopmail-cancel',
      payload: { requestId: mailRequestId },
    })
  } catch {
    // the read may have finished between the click and the cancel message
  }
}

async function loadMail(mailId?: string): Promise<void> {
  if (mailBusy) return
  const login = cleanLogin(ui.mailLogin.value)
  if (!login) {
    setMailStatus('Enter a Yopmail address first. Example: testing@yopmail.com')
    ui.mailLogin.focus()
    return
  }
  if (!loginValid(login)) {
    setMailStatus('Invalid address. Example: testing@yopmail.com')
    return
  }

  mailBusy = true
  mailCancelling = false
  mailRequestId = `mail-${++mailRequestSeq}`
  mailStartedAt = Date.now()
  renderMailBusy()
  ui.mailOpenRow.hidden = true
  setMailStatus(mailId ? 'Opening email…' : 'Fetching inbox…')
  try {
    const response = (await browser.runtime.sendMessage({
      type: 'qa:yopmail',
      payload: { login, mailId, requestId: mailRequestId },
    })) as YopmailReadResponse | undefined
    if (!response?.ok) {
      if (response?.reason === 'cancelled') {
        setMailStatus('Fetch cancelled.')
        return
      }
      setMailStatus(response?.error ?? 'Failed to fetch email.')
      ui.mailOpenRow.hidden = false
      return
    }
    mailMails = response.mails
    mailSelected = response.mail?.id ?? mailId ?? mailMails[0]?.id ?? ''
    renderMailList()
    renderMailDetail(response.mail)
    if (mailMails.length === 0) setMailStatus('Inbox is empty.')
    else if (!response.mail) {
      setMailStatus('Email could not be opened. Click an email to try again.')
    } else setMailStatus('', false)
    void browser.storage.local.set({ 'qa:mail-login': ui.mailLogin.value.trim() })
  } catch (error) {
    if (mailCancelling) setMailStatus('Fetch cancelled.')
    else {
      setMailStatus(`Failed to fetch email: ${String(error)}`)
      ui.mailOpenRow.hidden = false
    }
  } finally {
    mailBusy = false
    mailCancelling = false
    mailRequestId = ''
    renderMailBusy()
  }
}

function autoModeLabel(stats: PageStats | null): string {
  if (stats?.autoWithdrawalEnabled !== true) return '-'
  if (stats.autoWithdrawalMode === 'daily') return 'Daily'
  if (stats.autoWithdrawalMode === 'amount') return 'By Amount'
  return stats.autoWithdrawalMode || '-'
}

function autoHoursLabel(stats: PageStats | null): string {
  if (stats?.autoWithdrawalEnabled !== true || stats.autoWithdrawalMode !== 'daily') return '-'
  const hours = stats.autoWithdrawalHours
  if (!hours || hours.length === 0) return '-'
  return hours.map((hour) => `${String(hour).padStart(2, '0')}:00`).join(', ')
}

function autoNominalLabel(stats: PageStats | null): string {
  if (stats?.autoWithdrawalEnabled !== true || stats.autoWithdrawalMode !== 'amount') return '-'
  return stats.autoWithdrawalMinAmount == null ? '-' : rupiah(stats.autoWithdrawalMinAmount)
}

function renderMeta(page: PageInfo | null): void {
  const user = page?.user ?? null
  const stats = page?.stats ?? null

  // Row-count badges only mean something once Get Data has filled the rows in.
  const loaded = stats != null
  for (const badge of [ui.tokenCount, ui.transactionCount, ui.withdrawalCount]) {
    badge.textContent = loaded ? `${badge.dataset.count} items` : 'No data'
    badge.classList.toggle('is-empty', !loaded)
  }

  // No user means the tab is not a logged-in Linkreator page, so point them at one.
  ui.userNotice.hidden = user != null
  ui.userLogin.hidden = user != null
  // First run: nothing has been captured yet, so don't show rows full of dashes.
  ui.meta.classList.toggle('is-empty', user == null)
  // Only auto-open when there is no user data yet; a successful load stays collapsed.
  if (user == null) ui.meta.open = true

  ui.url.textContent = page?.url ?? '-'
  ui.url.title = page?.url ?? ''
  ui.envRow.textContent = page ? envLabel(page.env) : '-'
  ui.viewport.textContent = page ? `${page.viewport.width} × ${page.viewport.height}` : '-'
  ui.userAgent.textContent = page?.userAgent || '-'
  ui.browserVersion.textContent = page?.browserVersion || '-'
  ui.userId.textContent = user?.id || '-'
  ui.fullName.textContent = user?.name || '-'
  ui.fullName.title = user?.name || ''
  ui.email.textContent = user?.email || '-'
  ui.email.title = user?.email || ''
  ui.accountName.textContent = user?.name || '-'
  ui.accountEmail.textContent = user?.email || '-'
  setStatus(ui.emailStatus, user ? statusLabel(user.emailVerified) : '')
  ui.phone.textContent = user?.phone || '-'
  setStatus(ui.phoneStatus, user ? statusLabel(user.phoneVerified) : '')
  setStatus(ui.twoFa, statusWord(user?.twoFaEnabled, 'Active', 'Inactive'))
  ui.packageName.textContent = user?.package || '-'
  ui.packageName.title = user?.package || ''
  const freePackage = (user?.package ?? '').toLowerCase() === 'free'
  ui.packageRemainingDays.textContent = freePackage || user?.packageRemainingDays == null
    ? '-'
    : String(user.packageRemainingDays)
  ui.packageExpiredAt.textContent = freePackage ? '-' : formatExpiry(user?.packageExpiredAt ?? '')
  ui.totalProduct.textContent = stats ? String(stats.totalProduct) : '-'
  ui.totalSubdomain.textContent = stats ? String(stats.totalSubdomain) : '-'
  ui.totalLandingPage.textContent = stats ? String(stats.totalLandingPage) : '-'
  ui.totalCreatorLink.textContent = stats ? String(stats.totalCreatorLink) : '-'
  ui.totalOwnedGroupChat.textContent = stats ? String(stats.totalOwnedGroupChat) : '-'
  ui.totalPaidGroupChat.textContent = stats ? String(stats.totalPaidGroupChat) : '-'
  ui.totalPaidCourse.textContent = stats ? String(stats.totalPaidCourse) : '-'
  ui.totalAffiliateTransaction.textContent = stats ? String(stats.totalAffiliateTransaction) : '-'
  ui.totalSellerTransaction.textContent = stats
    ? String(
        stats.totalSellerPaidTransaction +
          stats.totalSellerPendingTransaction +
          stats.totalSellerExpiredTransaction,
      )
    : '-'
  ui.totalSellerPaidTransaction.textContent = stats ? String(stats.totalSellerPaidTransaction) : '-'
  ui.totalSellerPendingTransaction.textContent = stats ? String(stats.totalSellerPendingTransaction) : '-'
  ui.totalSellerExpiredTransaction.textContent = stats ? String(stats.totalSellerExpiredTransaction) : '-'
  ui.totalAffiliatePaidTransaction.textContent = stats ? String(stats.totalAffiliatePaidTransaction) : '-'
  ui.totalAffiliatePendingTransaction.textContent = stats ? String(stats.totalAffiliatePendingTransaction) : '-'
  ui.totalAffiliateExpiredTransaction.textContent = stats ? String(stats.totalAffiliateExpiredTransaction) : '-'
  ui.totalDirectPaymentPaidTransaction.textContent = stats ? String(stats.totalDirectPaymentPaidTransaction) : '-'
  ui.totalDirectPaymentPendingTransaction.textContent = stats ? String(stats.totalDirectPaymentPendingTransaction) : '-'
  ui.totalDirectPaymentExpiredTransaction.textContent = stats ? String(stats.totalDirectPaymentExpiredTransaction) : '-'
  ui.balance.textContent = stats ? rupiah(stats.balance) : '-'
  ui.pendingBalance.textContent = stats ? rupiah(stats.pendingBalance) : '-'
  ui.remainingWithdrawalLimit.textContent = stats ? String(stats.remainingWithdrawalLimit) : '-'
  ui.packageWithdrawalLimit.textContent = user?.packageWithdrawalLimit == null ? '-' : String(user.packageWithdrawalLimit)
  setStatus(ui.autoWithdrawal, statusWord(stats?.autoWithdrawalEnabled, 'Active', 'Inactive'))
  ui.autoWithdrawalMode.textContent = autoModeLabel(stats)
  ui.autoWithdrawalHours.textContent = autoHoursLabel(stats)
  ui.autoWithdrawalMinAmount.textContent = autoNominalLabel(stats)

  setStatus(ui.kyc, user?.kyc || '')
  setStatus(ui.affiliateStatus, user ? statusLabel(user.accountVerified) : '')
  setStatus(ui.physicalProductStatus, statusWord(user?.physicalProductBanned, 'Banned', 'Allowed'))
  setStatus(ui.hasPhysicalProduct, statusWord(user?.hasPhysicalProduct, 'Yes', 'No'))
  ui.tokenCsAiPro.textContent = stats ? String(stats.tokenCsAiPro) : '-'
  ui.tokenDigital.textContent = stats ? String(stats.tokenDigital) : '-'
  ui.tokenEvent.textContent = stats ? String(stats.tokenEvent) : '-'
  ui.tokenAppointment.textContent = stats ? String(stats.tokenAppointment) : '-'
  ui.tokenGroupChat.textContent = stats ? String(stats.tokenGroupChat) : '-'
  ui.tokenOnlineCourse.textContent = stats ? String(stats.tokenOnlineCourse) : '-'
}

function renderTiksmart(data: TiksmartData | null): void {
  const profile = data?.profile ?? null
  const pkg = data?.package ?? null
  const page = data?.page ?? null

  ui.tiksmartNotice.hidden = profile != null
  ui.tiksmartLogin.hidden = profile != null
  ui.tiksmartMeta.classList.toggle('is-empty', profile == null)
  if (profile == null) ui.tiksmartMeta.open = true

  ui.tiksmartName.textContent = profile?.name || '-'
  ui.tiksmartName.title = profile?.name || ''
  ui.tiksmartEmail.textContent = profile?.email || '-'
  ui.tiksmartEmail.title = profile?.email || ''
  ui.tiksmartUserId.textContent = profile?.userId || '-'
  ui.tiksmartFullName.textContent = profile?.name || '-'
  ui.tiksmartAccountEmail.textContent = profile?.email || '-'
  ui.tiksmartPhone.textContent = profile?.phone || '-'
  ui.tiksmartFreeTrial.textContent = profile
    ? profile.freeTrialExpiredAt && !profile.freeTrialExpiredAt.startsWith('0001-')
      ? formatExpiry(profile.freeTrialExpiredAt)
      : 'No free trial'
    : '-'
  setStatus(ui.tiksmartEmailStatus, profile ? statusLabel(profile.emailVerified) : '')
  setStatus(ui.tiksmartPhoneStatus, profile ? statusLabel(profile.phoneVerified) : '')
  ui.tiksmartPackage.textContent = pkg ? tiksmartPackageLabel(pkg) : '-'
  ui.tiksmartAllowedDashboard.textContent = pkg?.allowedDashboardNumber || '-'
  ui.tiksmartLimitBinding.textContent =
    pkg?.limitAccountBinding != null ? String(pkg.limitAccountBinding) : '-'
  ui.tiksmartRemainingDays.textContent = pkg?.remainingDays != null ? String(pkg.remainingDays) : '-'

  const shopee = data?.shopee ?? null
  ui.tiksmartShopeeSection.hidden = shopee == null
  ui.tiksmartShopeeExpiredAt.textContent = shopee?.expiredValid
    ? formatExpiry(shopee.expiredAt)
    : '-'
  setStatus(ui.tiksmartShopeeStatus, shopee ? (shopee.isExpired ? 'Expired' : 'Active') : '')
  const shopeeDays = shopee
    ? tiksmartRemainingDays(shopee.expiredAt, shopee.isExpired)
    : null
  ui.tiksmartShopeeRemainingDays.textContent = shopeeDays != null ? String(shopeeDays) : '-'

  ui.tiksmartPageUrl.textContent = page?.url || '-'
  ui.tiksmartPageUrl.title = page?.url || ''
  ui.tiksmartEnv.textContent = page ? envLabel(page.env) : '-'
  ui.tiksmartViewport.textContent = page
    ? `${page.viewport.width} × ${page.viewport.height}`
    : '-'
  ui.tiksmartUserAgent.textContent = page?.userAgent || '-'
  ui.tiksmartBrowserVersion.textContent = page?.browserVersion || '-'
}

let tiksmartPending = false

async function loadTiksmart(): Promise<void> {
  if (tiksmartPending) return
  tiksmartPending = true
  ui.tiksmartCapture.disabled = true
  ui.tiksmartCapture.classList.add('loading')
  try {
    const response = (await browser.runtime.sendMessage({
      type: 'qa:tiksmart-profile',
    })) as TiksmartProfileResponse | undefined
    // Keep the previous card on a failed request, same as Linkreator Get Data.
    if (response?.ok) renderTiksmart(response.data)
  } catch {
    // keep the previous card
  } finally {
    tiksmartPending = false
    ui.tiksmartCapture.disabled = false
    ui.tiksmartCapture.classList.remove('loading')
  }
}

function renderRecording(): void {
  const active = current?.recording ?? false
  ui.start.disabled = active
  ui.stop.disabled = !active
}

function autoError(message: string): void {
  ui.autoStatus.hidden = false
  ui.autoStatus.classList.add('error')
  ui.autoStatusText.textContent = message
}

let genScrollY = 0

function showGenerator(open: boolean): void {
  if (open) {
    genScrollY = window.scrollY
    window.scrollTo(0, 0)
    const header = document.querySelector('header')
    if (header) ui.genPage.style.top = `${header.getBoundingClientRect().bottom}px`
  }
  ui.genPage.hidden = !open
  ui.genBack.hidden = !open
  document.body.classList.toggle('gen-open', open)
  syncPageInert()
  if (open) ui.genPage.scrollTop = 0
  const target = open ? ui.genBack : ui.genOpen
  target.focus({ preventScroll: true })
  if (!open) window.scrollTo(0, genScrollY)
}

function renderProductType(): void {
  for (const button of ui.autoType.querySelectorAll<HTMLButtonElement>('[data-type]')) {
    const active = button.dataset.type === productType
    button.classList.toggle('active', active)
    button.setAttribute('aria-pressed', String(active))
  }
  ui.autoImageLabel.textContent =
    productType === 'event'
      ? 'Event Logo (required)'
      : productType === 'physical'
        ? 'Product Image (required)'
        : 'Image (optional)'
  ui.autoImageSection.hidden =
    presetMode || productType === 'course' || productType === 'donation'
  ui.autoEventSection.hidden = presetMode || productType !== 'event'
  ui.autoPhysicalSection.hidden = presetMode || productType !== 'physical'
  ui.autoAppointmentSection.hidden = presetMode || productType !== 'appointment'
  ui.autoDigitalSection.hidden = presetMode || productType !== 'digital'
  ui.autoGroupSection.hidden = presetMode || productType !== 'group_chat'
  ui.autoCourseSection.hidden = presetMode || productType !== 'course'
  ui.autoDonationSection.hidden = presetMode || productType !== 'donation'
  // Donation amounts replace the product price and image.
  ui.autoPriceSection.hidden = !presetMode && productType === 'donation'
  // Physical products cannot be free.
  if (productType === 'physical' && priceMode === 'free') setPriceMode('fixed')
  renderPriceMode()
  renderDonationKind()
}

function renderPreset(): void {
  for (const button of ui.autoPreset.querySelectorAll<HTMLButtonElement>('[data-preset]')) {
    const active = (button.dataset.preset === 'all') === presetMode
    button.classList.toggle('active', active)
    button.setAttribute('aria-pressed', String(active))
  }
  ui.genPresetInfo.hidden = !presetMode
  ui.genTypeSection.hidden = presetMode
  ui.genCountSection.hidden = presetMode
  ui.genNameSection.hidden = presetMode
  renderProductType()
}

function setPreset(next: boolean): void {
  if (next === presetMode) return
  presetMode = next
  renderPreset()
}

function renderDigitalSource(): void {
  for (const button of ui.autoDigitalSource.querySelectorAll<HTMLButtonElement>('[data-source]')) {
    const active = button.dataset.source === digitalSource
    button.classList.toggle('active', active)
    button.setAttribute('aria-pressed', String(active))
  }
  const upload = digitalSource === 'upload'
  const notes = digitalSource === 'notes'
  ui.autoDigitalLinkField.hidden = upload || notes
  ui.autoDigitalFileField.hidden = !upload
  ui.autoDigitalNotesField.hidden = !notes
  if (digitalSource === 'gdrive' || digitalSource === 'others') {
    const link = DIGITAL_LINKS[digitalSource]
    setLabelText(ui.autoDigitalLinkLabel, link.label)
    ui.autoDigitalLink.placeholder = link.placeholder
  }
}

function renderGroupMembership(): void {
  for (const button of ui.autoMembership.querySelectorAll<HTMLButtonElement>('[data-membership]')) {
    const active = button.dataset.membership === groupMembership
    button.classList.toggle('active', active)
    button.setAttribute('aria-pressed', String(active))
  }
  ui.autoGroupDurationField.hidden = groupMembership !== 'monthly'
}

function renderDonationKind(): void {
  for (const button of ui.autoDonationKind.querySelectorAll<HTMLButtonElement>('[data-donation]')) {
    const active = button.dataset.donation === donationKind
    button.classList.toggle('active', active)
    button.setAttribute('aria-pressed', String(active))
  }
  ui.autoDonationOptionsField.hidden = donationKind !== 'donation'
  ui.autoTipItemsField.hidden = donationKind !== 'tip'
  ui.autoDonationOptions.hidden = !ui.autoDonationFixed.checked
  ui.autoDonationAdd.hidden = !ui.autoDonationFixed.checked
}

function moneyInput(value: string, label: string): HTMLDivElement {
  const field = document.createElement('div')
  field.className = 'money-field'
  const prefix = document.createElement('span')
  prefix.textContent = 'Rp'
  const input = document.createElement('input')
  input.type = 'text'
  input.inputMode = 'numeric'
  input.autocomplete = 'off'
  input.value = value
  input.placeholder = '50.000'
  input.setAttribute('aria-label', label)
  input.addEventListener('input', () => {
    input.value = formatIdr(input.value)
  })
  field.append(prefix, input)
  return field
}

function removeRowButton(label: string, row: HTMLElement): HTMLButtonElement {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'field-btn icon-btn danger'
  button.title = label
  button.setAttribute('aria-label', label)
  button.innerHTML = '<svg aria-hidden="true"><use href="#i-trash" /></svg>'
  button.addEventListener('click', () => row.remove())
  return button
}

function addDonationRow(amount = ''): void {
  const row = document.createElement('div')
  row.className = 'gen-row'
  row.append(
    moneyInput(amount, 'Donation amount'),
    removeRowButton('Remove donation amount', row),
  )
  ui.autoDonationOptions.append(row)
}

function addTipRow(name = 'Tip', amount = '50.000'): void {
  const row = document.createElement('div')
  row.className = 'gen-row'
  const nameInput = document.createElement('input')
  nameInput.className = 'gen-tip-name'
  nameInput.type = 'text'
  nameInput.value = name
  nameInput.placeholder = 'Tip name'
  nameInput.setAttribute('aria-label', 'Tip name')
  const amountInput = moneyInput(amount, 'Tip amount')
  amountInput.classList.add('gen-tip-amount')
  row.append(nameInput, amountInput, removeRowButton('Remove tip option', row))
  ui.autoTipItems.append(row)
}

function donationAmounts(): number[] {
  if (!ui.autoDonationFixed.checked) return []
  return [...ui.autoDonationOptions.querySelectorAll<HTMLInputElement>('input')].map((input) =>
    parseIdr(input.value),
  )
}

function tipItemValues(): TipItem[] {
  return [...ui.autoTipItems.querySelectorAll<HTMLDivElement>('.gen-row')].map((row) => ({
    name: row.querySelector<HTMLInputElement>('.gen-tip-name')?.value.trim() ?? '',
    amount: parseIdr(row.querySelector<HTMLInputElement>('.gen-tip-amount input')?.value ?? ''),
  }))
}

function setDigitalSource(next: DigitalSource): void {
  if (next === digitalSource) return
  if (digitalSource === 'gdrive' || digitalSource === 'others') {
    DIGITAL_LINKS[digitalSource].value = ui.autoDigitalLink.value
  }
  digitalSource = next
  if (next === 'gdrive' || next === 'others') ui.autoDigitalLink.value = DIGITAL_LINKS[next].value
  renderDigitalSource()
}

function eventStart(): string {
  const date = ui.autoStartDate.value
  const time = ui.autoStartTime.value
  return date && time ? `${date}T${time}` : ''
}

function digitalLink(): string {
  if (digitalSource === 'upload') return pickedDigitalFile
  if (digitalSource === 'notes') return ui.autoDigitalNotes.value
  return ui.autoDigitalLink.value
}

function renderEventPlatform(): void {
  for (const button of ui.autoPlatform.querySelectorAll<HTMLButtonElement>('[data-platform]')) {
    const active = button.dataset.platform === eventPlatform
    button.classList.toggle('active', active)
    button.setAttribute('aria-pressed', String(active))
  }
  for (const button of ui.autoTicketOrientation.querySelectorAll<HTMLButtonElement>(
    '[data-orientation]',
  )) {
    const active = button.dataset.orientation === ticketOrientation
    button.classList.toggle('active', active)
    button.setAttribute('aria-pressed', String(active))
  }
  ui.autoLocationField.hidden = eventPlatform === 'online'
  ui.autoLinkField.hidden = eventPlatform !== 'online'
}

function appointmentOnline(): AppointmentOnline {
  const value = ui.autoAppointmentPlatform.value
  return value === 'zoom' || value === 'other' ? value : 'google_meet'
}

function renderAppointmentMode(): void {
  for (const button of ui.autoAppointmentMode.querySelectorAll<HTMLButtonElement>(
    '[data-appointment]',
  )) {
    const active = button.dataset.appointment === appointmentMode
    button.classList.toggle('active', active)
    button.setAttribute('aria-pressed', String(active))
  }
  const online = appointmentMode === 'static-online'
  const automatic = appointmentMode === 'automatic'
  ui.autoAppointmentComing.hidden = !automatic
  ui.autoAppointmentDayField.hidden = automatic
  ui.autoAppointmentTimeField.hidden = automatic
  ui.autoAppointmentPlatformField.hidden = !online
  ui.autoAppointmentPointField.hidden = !online
  const link = APPOINTMENT_ONLINE_LINKS[appointmentOnline()]
  setLabelText(ui.autoAppointmentPointLabel, link.label)
  ui.autoAppointmentPoint.placeholder = link.placeholder
  const onsite = appointmentMode === 'static-onsite'
  ui.autoAppointmentOnsiteField.hidden = !onsite
  ui.autoAppointmentSellerField.hidden = !onsite || ui.autoAppointmentOnsite.value !== 'seller'
}

function setProductType(next: ProductType): void {
  if (next === productType) return
  const previousDefault = TYPE_DEFAULT_NAME[productType]
  productType = next
  if (next === 'appointment' && appointmentMode === 'automatic') {
    appointmentMode = 'static-online'
  }
  if (fixedName.trim() === previousDefault) fixedName = TYPE_DEFAULT_NAME[next]
  if (namingMode === 'random') ui.autoPrefix.value = pickRandomName()
  else if (ui.autoPrefix.value.trim() === previousDefault) ui.autoPrefix.value = fixedName
  renderProductType()
  renderAppointmentMode()
}

function renderAutoCount(): void {
  for (const button of ui.autoCount.querySelectorAll<HTMLButtonElement>('[data-count]')) {
    const active = Number(button.dataset.count) === autoCount
    button.classList.toggle('active', active)
    button.setAttribute('aria-pressed', String(active))
  }
}

function renderAutoMode(): void {
  for (const button of ui.autoMode.querySelectorAll<HTMLButtonElement>('[data-mode]')) {
    const active = button.dataset.mode === namingMode
    button.classList.toggle('active', active)
    button.setAttribute('aria-pressed', String(active))
  }
  ui.autoPrefix.readOnly = namingMode === 'random'
  ui.autoRefresh.hidden = namingMode !== 'random'
}

const RANDOM_NAMES: Record<ProductType, string[]> = {
  digital: PRODUCT_NAMES,
  group_chat: GROUP_CHAT_NAMES,
  event: EVENT_NAMES,
  physical: PHYSICAL_NAMES,
  appointment: APPOINTMENT_NAMES,
  course: COURSE_NAMES,
  donation: DONATION_NAMES,
}

function pickRandomName(exclude?: string): string {
  const names = RANDOM_NAMES[productType]
  const pool = names.filter((name) => name !== exclude)
  const index = Math.floor(Math.random() * pool.length)
  return pool[index] ?? names[0] ?? ''
}

function setNamingMode(mode: 'fixed' | 'random'): void {
  if (mode === namingMode) return
  if (mode === 'random') {
    if (ui.autoPrefix.value.trim()) fixedName = ui.autoPrefix.value
    ui.autoPrefix.value = pickRandomName()
  } else {
    ui.autoPrefix.value = fixedName
  }
  namingMode = mode
  renderAutoMode()
}

function renderPriceMode(): void {
  for (const button of ui.autoPriceMode.querySelectorAll<HTMLButtonElement>('[data-price]')) {
    const free = button.dataset.price === 'free'
    const active = button.dataset.price === priceMode
    button.hidden = free && productType === 'physical'
    button.classList.toggle('active', active)
    button.setAttribute('aria-pressed', String(active))
  }
  ui.autoPriceMode.classList.toggle('single', productType === 'physical')
  ui.autoPrice.readOnly = priceMode !== 'fixed'
}

function setPriceMode(mode: 'fixed' | 'free'): void {
  if (mode === priceMode) return
  if (priceMode === 'fixed') fixedPrice = ui.autoPrice.value
  priceMode = mode
  if (mode === 'fixed') ui.autoPrice.value = fixedPrice
  else ui.autoPrice.value = '0'
  renderPriceMode()
}

function renderAuto(): void {
  const job = autoJob
  ui.autoStart.disabled = job?.running ?? false
  ui.autoStop.hidden = !job?.running
  ui.autoStatus.hidden = !job
  ui.autoStatus.classList.toggle('error', Boolean(job?.error))
  ui.autoStatus.classList.toggle('ok', Boolean(job && !job.running && !job.error))
  ui.autoClear.hidden = !job || job.running || job.items.length === 0

  if (job) {
    if (job.running) {
      ui.autoStatusText.textContent = `Creating ${Math.min(job.done + 1, job.total)}/${job.total}...`
    } else if (job.error) {
      ui.autoStatusText.textContent = job.error
    } else {
      const created = job.items.filter((item) => item.ok).length
      ui.autoStatusText.textContent =
        job.done >= job.total
          ? `Done: ${created}/${job.total} products created.`
          : `Stopped: ${created}/${job.total} products created.`
    }
  }

  ui.autoResults.replaceChildren(
    ...(job?.items ?? []).map((item) => {
      const li = document.createElement('li')
      li.className = item.ok ? 'auto-ok' : 'auto-fail'

      const icon = document.createElement('span')
      icon.className = 'auto-ico'
      icon.textContent = item.ok ? '✓' : '×'
      icon.setAttribute('aria-hidden', 'true')

      const name = document.createElement('span')
      name.className = 'auto-name'
      name.textContent = item.name

      const badge = document.createElement('span')
      badge.className = 'auto-badge'
      badge.textContent = item.ok ? 'Created' : 'Failed'

      li.append(icon, name, badge)
      if (!item.ok && item.error) {
        const error = document.createElement('span')
        error.className = 'auto-error'
        error.textContent = item.error
        li.append(error)
      }
      return li
    }),
  )
}

const PRESET_IMAGES = {
  digital: '/preset/cover-digital.jpg',
  group_chat: '/preset/cover-groupchat.jpg',
  event: '/preset/cover-event.jpg',
  physical: '/preset/cover-fisik.jpg',
  appointment: '/preset/cover-appointment.jpg',
  course: '/preset/cover-kelasonline.jpg',
  donation: '/preset/cover-donasi.jpg',
} as const satisfies Record<ProductType, string>

// The site only accepts uploads from its own storage, so hand the bundled images
// to the content script as data URLs and let it upload them like picked files.
async function loadPresetImages(): Promise<Record<ProductType, string>> {
  await Promise.all(
    (Object.keys(PRESET_IMAGES) as ProductType[]).map(async (type) => {
      if (presetImages[type]) return
      const path = PRESET_IMAGES[type]
      const response = await fetch(browser.runtime.getURL(path))
      if (!response.ok) throw new Error(`Preset image not found: ${path}`)
      const blob = await response.blob()
      presetImages[type] = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result ?? ''))
        reader.onerror = () => reject(reader.error ?? new Error(`Could not read ${path}`))
        reader.readAsDataURL(blob)
      })
    }),
  )
  return presetImages as Record<ProductType, string>
}

async function startAuto(): Promise<void> {
  if (current?.page?.env === 'production' && !window.confirm('This is a PRODUCTION page. Generate products anyway?')) {
    return
  }
  let imageUrl = productType === 'course' ? pickedCourseLogo : pickedImage
  // Bundled per-type cover doubles as the image when nothing was picked.
  if (!imageUrl) {
    try {
      imageUrl = (await loadPresetImages())[productType]
    } catch (error) {
      return autoError(error instanceof Error ? error.message : String(error))
    }
  }
  const instructorPhoto = pickedInstructorPhoto || imageUrl
  const stock = Number(ui.autoStock.value)
  const weight = Number(ui.autoWeight.value)
  const length = Number(ui.autoLength.value)
  const width = Number(ui.autoWidth.value)
  const height = Number(ui.autoHeight.value)
  // The preset builds every type, so the background validates each config.
  if (!presetMode && productType === 'event') {
    const error = eventError({
      imageUrl,
      platform: eventPlatform,
      location: ui.autoLocation.value,
      linkEvent: ui.autoLinkEvent.value,
      startEvent: eventStart(),
    })
    if (error) return autoError(error)
  }
  if (!presetMode && productType === 'physical') {
    const error = physicalError({ imageUrl, stock, weight, length, width, height })
    if (error) return autoError(error)
  }
  if (!presetMode && productType === 'appointment') {
    const error = appointmentError({
      appointmentMode,
      appointmentDay: ui.autoAppointmentDay.value,
      appointmentStart: ui.autoAppointmentStart.value,
      appointmentEnd: ui.autoAppointmentEnd.value,
      appointmentPoint: ui.autoAppointmentPoint.value,
      appointmentOnline: appointmentOnline(),
      appointmentOnsite: ui.autoAppointmentOnsite.value === 'buyer' ? 'buyer' : 'seller',
      appointmentSeller: ui.autoAppointmentSeller.value,
    })
    if (error) return autoError(error)
  }
  if (!presetMode && productType === 'digital') {
    const error = digitalError({ digitalSource, digitalLink: digitalLink() })
    if (error) return autoError(error)
  }
  if (!presetMode && productType === 'course') {
    const error = courseError({
      imageUrl,
      instructorName: ui.autoCourseInstructor.value,
      instructorBio: ui.autoCourseBio.value,
      instructorPhoto,
      instructorRole: ui.autoCourseRole.value,
      certificateTitle: ui.autoCourseCertificate.value,
      organizerName: ui.autoCourseOrganizer.value,
      chapterTitle: ui.autoCourseChapter.value,
      lessonTitle: ui.autoCourseLesson.value,
    })
    if (error) return autoError(error)
  }
  const groupDuration = Number(ui.autoGroupDuration.value)
  if (!presetMode && productType === 'group_chat') {
    const error = groupChatError({ groupMembership, groupDuration })
    if (error) return autoError(error)
  }
  const donationOptions = donationAmounts()
  const tipItems = tipItemValues()
  if (!presetMode && productType === 'donation') {
    const error = donationError({
      donationKind,
      donationOptions,
      donationCustomAmount: ui.autoDonationCustom.checked,
      tipItems,
    })
    if (error) return autoError(error)
  }
  const payload: AutoConfig = {
    type: productType,
    count: autoCount,
    prefix: ui.autoPrefix.value,
    price: parseIdr(ui.autoPrice.value),
    stock,
    weight,
    length,
    width,
    height,
    imageUrl,
    digitalSource,
    digitalLink: digitalLink(),
    digitalFileName: pickedDigitalName,
    groupMembership,
    groupDuration,
    platform: eventPlatform,
    ticketOrientation,
    location: ui.autoLocation.value,
    linkEvent: ui.autoLinkEvent.value,
    startEvent: eventStart(),
    appointmentMode,
    appointmentDay: ui.autoAppointmentDay.value,
    appointmentStart: ui.autoAppointmentStart.value,
    appointmentEnd: ui.autoAppointmentEnd.value,
    appointmentPoint: ui.autoAppointmentPoint.value,
    appointmentOnline: appointmentOnline(),
    appointmentOnsite: ui.autoAppointmentOnsite.value === 'buyer' ? 'buyer' : 'seller',
    appointmentSeller: ui.autoAppointmentSeller.value,
    instructorName: ui.autoCourseInstructor.value,
    instructorBio: ui.autoCourseBio.value,
    instructorPhoto,
    instructorRole: ui.autoCourseRole.value,
    certificateTitle: ui.autoCourseCertificate.value,
    organizerName: ui.autoCourseOrganizer.value,
    chapterTitle: ui.autoCourseChapter.value,
    lessonTitle: ui.autoCourseLesson.value,
    donationKind,
    donationOptions,
    donationCustomAmount: ui.autoDonationCustom.checked,
    tipItems,
    instructorId: 0,
  }
  let configs: AutoConfig[] = [payload]
  if (presetMode) {
    try {
      configs = presetConfigs(payload, await loadPresetImages())
    } catch (error) {
      return autoError(error instanceof Error ? error.message : String(error))
    }
  }
  ui.autoStart.disabled = true
  try {
    const response = (await browser.runtime.sendMessage({
      type: 'qa:auto-start',
      payload: { configs },
    })) as AutoResponse
    if (!response.ok) {
      autoError(response.error)
      return
    }
    autoJob = response.job ?? null
    renderAuto()
  } catch (error) {
    autoError(error instanceof Error ? error.message : String(error))
  } finally {
    ui.autoStart.disabled = autoJob?.running ?? false
  }
}

async function stopAuto(): Promise<void> {
  ui.autoStop.disabled = true
  try {
    const response = (await browser.runtime.sendMessage({ type: 'qa:auto-stop' })) as AutoResponse
    if (response.ok) {
      autoJob = response.job ?? autoJob
      renderAuto()
    }
  } catch {
    // the broadcast still updates the panel
  } finally {
    ui.autoStop.disabled = false
  }
}

async function clearAuto(): Promise<void> {
  autoJob = null
  renderAuto()
  try {
    await browser.runtime.sendMessage({ type: 'qa:auto-clear' })
  } catch {
    // results are already hidden locally
  }
}

async function syncAuto(): Promise<void> {
  try {
    const response = (await browser.runtime.sendMessage({ type: 'qa:auto-state' })) as AutoResponse
    if (response.ok) {
      autoJob = response.job ?? null
      renderAuto()
    }
  } catch {
    // the panel still works without saved state
  }
}

function render(): void {
  renderMeta(current?.page ?? null)

  ui.stepCount.textContent = String(current?.steps.length ?? 0)
  ui.stepsClear.hidden = !current?.steps.length
  ui.steps.replaceChildren(
    ...(current?.steps ?? []).map((step, index) => {
      const item = document.createElement('li')
      item.className = 'step'
      const remove = document.createElement('button')
      remove.type = 'button'
      remove.className = 'step-remove'
      remove.title = 'Remove step'
      remove.setAttribute('aria-label', `Remove step ${index + 1}`)
      remove.innerHTML = '<svg aria-hidden="true"><use href="#i-x" /></svg>'
      remove.addEventListener('click', () => void removeStep(index))
      item.append(step.label, remove)
      return item
    }),
  )

  updatePreview()
  renderRecording()
}

const LOADER_DELAY_MS = 150
const LOADER_MIN_MS = 300

let capturePending = 0
let loaderShownAt = 0
let loaderDelayTimer: number | null = null
let loaderMinTimer: number | null = null

function endCaptureLoading(): void {
  loaderShownAt = 0
  ui.capture.disabled = false
  ui.capture.classList.remove('loading')
}

// Spinner only appears when the request really takes longer than a blink, and
// stays long enough to be readable once it does.
function setCaptureLoading(active: boolean): void {
  if (active) {
    capturePending += 1
    ui.capture.disabled = true
    if (loaderMinTimer !== null) {
      clearTimeout(loaderMinTimer)
      loaderMinTimer = null
    }
    if (loaderDelayTimer === null && loaderShownAt === 0) {
      loaderDelayTimer = window.setTimeout(() => {
        loaderDelayTimer = null
        if (capturePending === 0) return
        loaderShownAt = Date.now()
        ui.capture.classList.add('loading')
      }, LOADER_DELAY_MS)
    }
    return
  }

  capturePending = Math.max(0, capturePending - 1)
  if (capturePending > 0) return

  if (loaderDelayTimer !== null) {
    clearTimeout(loaderDelayTimer)
    loaderDelayTimer = null
  }
  if (loaderShownAt === 0) {
    ui.capture.disabled = false
    return
  }
  const remaining = LOADER_MIN_MS - (Date.now() - loaderShownAt)
  if (remaining <= 0) {
    endCaptureLoading()
    return
  }
  loaderMinTimer = window.setTimeout(() => {
    loaderMinTimer = null
    if (capturePending > 0) return
    endCaptureLoading()
  }, remaining)
}

async function refreshMeta(): Promise<void> {
  setCaptureLoading(true)
  try {
    const response = (await browser.runtime.sendMessage({ type: 'qa:meta' })) as MetaResponse
    if (response?.ok) {
      const page = response.data
      current = current
        ? { ...current, page }
        : { page, steps: [], console: [], recording: false, logs: false }
      renderMeta(page)
      updatePreview()
    }
  } catch {
    // keep showing the previous data
  } finally {
    setCaptureLoading(false)
  }
}

async function refresh(tabId?: number | null): Promise<void> {
  setCaptureLoading(true)
  try {
    const response = (await browser.runtime.sendMessage(
      tabId != null ? { type: 'qa:capture', payload: { tabId } } : { type: 'qa:capture' },
    )) as CaptureResponse
    if (response?.ok) {
      captureTabId = response.tabId
      current = response.data
      render()
    }
  } catch {
    // keep showing the previous data
  } finally {
    setCaptureLoading(false)
  }
}

function shotTrayFull(): boolean {
  if (shots.length < MAX_SHOTS) return false
  alert(`Screenshot tray is full (${MAX_SHOTS}). Remove one before taking another.`)
  return true
}

function renderShots(): void {
  ui.shotCard.hidden = !shots.length
  ui.shotMeta.textContent = shots.length ? `${shots.length} captured` : ''
  ui.compareShots.hidden = shots.length < 2
  ui.shotList.replaceChildren(
    ...shots.map((shot) => {
      const item = document.createElement('article')
      item.className = 'shot-item'

      const thumb = document.createElement('button')
      thumb.type = 'button'
      thumb.className = 'shot-thumb'
      thumb.title = `Edit ${shot.filename}`
      thumb.setAttribute('aria-label', `Edit ${shot.filename}`)
      const image = document.createElement('img')
      image.src = shot.dataUrl
      image.alt = `Screenshot ${shot.filename}`
      thumb.append(image)
      thumb.addEventListener('click', () => void openShotEditor(shot))

      const info = document.createElement('div')
      info.className = 'shot-info'
      const name = document.createElement('span')
      name.className = 'shot-name'
      name.textContent = shot.filename
      name.title = shot.filename
      const meta = document.createElement('span')
      meta.className = 'shot-item-meta'
      const time = new Date(shot.at).toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
      meta.textContent = `${shot.width.toLocaleString('en-US')} × ${shot.height.toLocaleString('en-US')} • ${shot.type} • ${time}`

      const actions = document.createElement('div')
      actions.className = 'shot-item-actions'
      const actionButton = (
        label: string,
        iconId: string,
        onClick: (button: HTMLButtonElement) => void,
        tone: 'edit' | 'copy' | 'download' | 'remove',
      ): HTMLButtonElement => {
        const button = document.createElement('button')
        button.type = 'button'
        button.className = `shot-act-${tone}`
        button.setAttribute('aria-label', `${label} ${shot.filename}`)
        button.title = `${label} ${shot.filename}`
        if (iconId) button.append(icon(iconId, ''), label)
        else button.textContent = label
        button.addEventListener('click', () => onClick(button))
        return button
      }
      const copy = actionButton('Copy', '', (button) => void copyShot(shot, button), 'copy')
      copy.replaceChildren(icon('i-copy', 'ico-copy'), icon('i-check', 'ico-check'), 'Copy')
      actions.append(
        actionButton('Edit', 'i-pencil', () => void openShotEditor(shot), 'edit'),
        copy,
        actionButton('Download', 'i-download', () => void downloadShot(shot), 'download'),
        actionButton('Remove', 'i-trash', () => removeShot(shot.id), 'remove'),
      )
      info.append(name, meta, actions)
      item.append(thumb, info)
      return item
    }),
  )
}

async function takeShot(): Promise<void> {
  if (shotTrayFull()) return
  ui.shot.disabled = true
  try {
    const response = (await browser.runtime.sendMessage({ type: 'qa:screenshot' })) as ScreenshotResponse
    if (!response?.ok) {
      alert(response?.error ?? 'The screenshot could not be taken')
      return
    }
    await loadShot(response.dataUrl)
  } catch (error) {
    alert(error instanceof Error ? error.message : String(error))
  } finally {
    ui.shot.disabled = false
  }
}

function shotFilename(taken: Shot[]): string {
  const pad = (value: number): string => String(value).padStart(2, '0')
  const now = new Date()
  const date = `${pad(now.getDate())}${pad(now.getMonth() + 1)}${now.getFullYear()}`
  const time = `${pad(now.getHours())}${pad(now.getMinutes())}`
  let host = 'linkreator'
  try {
    host = new URL(current?.page?.url ?? '').hostname || host
  } catch {
    // a missing page URL still gets a usable file name
  }
  const base = `screenshot-evidence-${host}-${date}-${time}`
  const names = new Set(taken.map((shot) => shot.filename))
  let filename = `${base}.png`
  for (let index = 2; names.has(filename); index++) filename = `${base}-${index}.png`
  return filename
}

async function loadShot(dataUrl: string): Promise<void> {
  if (shotTrayFull()) return
  const image = new Image()
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve()
    image.onerror = () => reject(new Error('The screenshot could not be loaded'))
    image.src = dataUrl
  })
  shots.push({
    id: crypto.randomUUID(),
    dataUrl,
    filename: shotFilename(shots),
    width: image.naturalWidth,
    height: image.naturalHeight,
    type: dataUrl.startsWith('data:image/jpeg') ? 'JPEG' : 'PNG',
    at: Date.now(),
  })
  renderShots()
  updatePreview()
}

async function openShotEditor(shot: Shot): Promise<void> {
  try {
    const payload: ShotEditPayload = {
      dataUrl: shot.dataUrl,
      filename: shot.filename,
    }
    await browser.storage.local.set({ [SHOT_EDIT_KEY]: payload })
    await browser.tabs.create({ url: browser.runtime.getURL('/editor.html') })
  } catch (error) {
    alert(error instanceof Error ? error.message : String(error))
  }
}

async function openStandaloneEditor(): Promise<void> {
  try {
    await browser.tabs.create({ url: browser.runtime.getURL('/editor.html?standalone=1') })
  } catch (error) {
    alert(error instanceof Error ? error.message : String(error))
  }
}

async function openNotesPage(): Promise<void> {
  try {
    await browser.tabs.create({ url: browser.runtime.getURL('/notes.html') })
  } catch (error) {
    alert(error instanceof Error ? error.message : String(error))
  }
}

async function openHtmlViewerPage(): Promise<void> {
  try {
    await browser.tabs.create({ url: browser.runtime.getURL('/html-viewer.html') })
  } catch (error) {
    alert(error instanceof Error ? error.message : String(error))
  }
}

async function openVisualComparePage(): Promise<void> {
  try {
    await browser.tabs.create({ url: browser.runtime.getURL('/visual-compare.html') })
  } catch (error) {
    alert(error instanceof Error ? error.message : String(error))
  }
}

async function openJsonFormatterPage(): Promise<void> {
  try {
    await browser.tabs.create({ url: browser.runtime.getURL('/json.html') })
  } catch (error) {
    alert(error instanceof Error ? error.message : String(error))
  }
}

async function compareRecentShots(): Promise<void> {
  if (shots.length < 2) return
  const older = shots[shots.length - 2]!
  const newest = shots[shots.length - 1]!
  const payload: DiffHandoff = {
    a: {
      dataUrl: older.dataUrl,
      filename: older.filename,
      width: older.width,
      height: older.height,
      at: older.at,
    },
    b: {
      dataUrl: newest.dataUrl,
      filename: newest.filename,
      width: newest.width,
      height: newest.height,
      at: newest.at,
    },
    pageUrl: current?.page?.url ?? '',
  }
  try {
    await browser.storage.local.set({ [DIFF_HANDOFF_KEY]: payload })
    await browser.tabs.create({ url: browser.runtime.getURL('/visual-compare.html') })
  } catch (error) {
    alert(error instanceof Error ? error.message : String(error))
  }
}

async function openMailClient(): Promise<void> {
  const account = accountFromAddress(ui.mailLogin.value.trim())
  if (account) await browser.storage.local.set({ 'qa:mail-login': account.address })
  try {
    const base = browser.runtime.getURL('/mail.html')
    const url = account ? `${base}?address=${encodeURIComponent(account.address)}` : base
    await browser.tabs.create({ url })
  } catch (error) {
    alert(error instanceof Error ? error.message : String(error))
  }
}

async function downloadShot(shot: Shot): Promise<void> {
  const blob = await (await fetch(shot.dataUrl)).blob()
  const url = URL.createObjectURL(blob)
  try {
    await browser.downloads.download({ url, filename: shot.filename, saveAs: false })
  } catch {
    const link = document.createElement('a')
    link.href = url
    link.download = shot.filename
    link.click()
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }
}

// The overlay lives in the page itself so the frame is same-origin and keeps
// the login session. The content script toggles it on a second press.
const PREVIEW_SCRIPT = 'content-scripts/device-preview.js'

async function previewOpen(tabId: number): Promise<boolean> {
  try {
    const [result] = await browser.scripting.executeScript({
      target: { tabId },
      func: () => document.getElementById('mea-device-preview') !== null,
    })
    return result?.result === true
  } catch {
    return false
  }
}

// A page that loaded before the last extension reload keeps an old copy, or none
// at all. Re-running the current file avoids refreshing the page.
async function injectPreview(tabId: number): Promise<void> {
  try {
    await browser.scripting.executeScript({
      target: { tabId },
      // WXT types force a leading slash, Chrome expects it relative to the extension root.
      files: [PREVIEW_SCRIPT] as never,
    })
  } catch {
    // chrome:// pages and the Web Store refuse injection
  }
}

async function togglePreview(tabId: number): Promise<void> {
  const response = (await browser.tabs.sendMessage(tabId, {
    type: 'qa:device-preview',
  } satisfies DevicePreviewMessage)) as { ok?: boolean; error?: string } | undefined
  if (!response?.ok) alert(response?.error ?? 'The device frame could not open on this page.')
}

async function openDevicePreview(): Promise<void> {
  // The active tab may differ from the last capture tab, so resolve it fresh.
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true })
  const tabId = tab?.id
  if (tabId == null) {
    alert('Open a page first.')
    return
  }
  try {
    if (!(await previewOpen(tabId))) await injectPreview(tabId)
    await togglePreview(tabId)
  } catch {
    try {
      // An extension reload can leave an overlay whose listener is gone; the
      // fresh script clears it before opening.
      await injectPreview(tabId)
      await togglePreview(tabId)
    } catch {
      alert('Mobile View cannot run on this page. Reload the page, then try again.')
    }
  }
}

let consoleScrollY = 0

function showConsole(open: boolean): void {
  if (open) {
    consoleScrollY = window.scrollY
    window.scrollTo(0, 0)
    const header = document.querySelector('header')
    if (header) ui.consolePage.style.top = `${header.getBoundingClientRect().bottom}px`
    const tab = captureTabId == null ? '' : `&tab=${captureTabId}`
    ui.consoleFrame.src = browser.runtime.getURL(`/console.html?embed=1${tab}`)
  } else {
    // Unload the frame so its polling and the capture view stop while hidden.
    ui.consoleFrame.src = 'about:blank'
  }
  ui.consolePage.hidden = !open
  ui.consoleBack.hidden = !open
  document.body.classList.toggle('console-open', open)
  syncPageInert()
  if (open) ui.consoleFrame.focus()
  else {
    window.scrollTo(0, consoleScrollY)
    ui.openConsole.focus({ preventScroll: true })
  }
}

let dokuScrollY = 0

function showDoku(open: boolean): void {
  if (open) {
    dokuScrollY = window.scrollY
    window.scrollTo(0, 0)
    const header = document.querySelector('header')
    if (header) ui.dokuPage.style.top = `${header.getBoundingClientRect().bottom}px`
    ui.dokuFrame.src = browser.runtime.getURL('/doku.html?embed=1')
  } else {
    // Unload the frame so a half-typed VA does not linger behind the panel.
    ui.dokuFrame.src = 'about:blank'
  }
  ui.dokuPage.hidden = !open
  ui.dokuBack.hidden = !open
  document.body.classList.toggle('console-open', open)
  syncPageInert()
  if (open) ui.dokuFrame.focus()
  else {
    window.scrollTo(0, dokuScrollY)
    ui.openDoku.focus({ preventScroll: true })
  }
}

let bookmarksScrollY = 0
let bookmarksDealTimer = 0

type BookmarkMotif = 'terminal' | 'tablet' | 'badge' | 'phone' | 'qr' | 'pos' | 'parcel' | 'camera' | 'gauge'
type BookmarkFlavor = { motif: BookmarkMotif; a: string; b: string }

// Per-bookmark neon accent + skeuomorphic motif. Unknown names fall back to their group's motif/accent.
const BM_FLAVORS: Record<string, BookmarkFlavor> = {
  'Jarvis': { motif: 'terminal', a: '#8b5cf6', b: '#22d3ee' },
  'Github Komunitas MEA': { motif: 'terminal', a: '#a78bfa', b: '#f472b6' },
  'Unleash MEA': { motif: 'terminal', a: '#c084fc', b: '#38bdf8' },
  'Figma Linkreator': { motif: 'tablet', a: '#fb7185', b: '#f472b6' },
  'Figma Tiksmart': { motif: 'tablet', a: '#f472b6', b: '#fbbf24' },
  'HRIS MEA': { motif: 'badge', a: '#38bdf8', b: '#818cf8' },
  'VA Sandbox Doku': { motif: 'phone', a: '#22d3ee', b: '#818cf8' },
  'QRIS Sandbox Doku': { motif: 'qr', a: '#2dd4bf', b: '#22d3ee' },
  'SingaPay Sandbox': { motif: 'pos', a: '#34d399', b: '#22d3ee' },
  'DurianPay Sandbox': { motif: 'pos', a: '#a3e635', b: '#fbbf24' },
  'Midtrans Sandbox': { motif: 'phone', a: '#60a5fa', b: '#22d3ee' },
  'Sandbox KiriminAja': { motif: 'parcel', a: '#fb923c', b: '#f43f5e' },
  'Daily Standup': { motif: 'camera', a: '#34d399', b: '#a3e635' },
  'Sprint Planning': { motif: 'gauge', a: '#22d3ee', b: '#60a5fa' },
  'Sprint Grooming': { motif: 'gauge', a: '#f472b6', b: '#a78bfa' },
  'Tech Meet': { motif: 'camera', a: '#fbbf24', b: '#fb7185' },
}

const BM_GROUP_FALLBACK: BookmarkFlavor[] = [
  { motif: 'terminal', a: '#a78bfa', b: '#f472b6' },
  { motif: 'phone', a: '#22d3ee', b: '#34d399' },
  { motif: 'camera', a: '#34d399', b: '#fbbf24' },
]

function bookmarkInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter((word) => word.toLowerCase() !== 'mea')
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('')
}

// Hand-built skeuomorphic mini-illustrations (64x48 viewBox). IDs are unique per card.
function bookmarkMotifSvg(motif: BookmarkMotif, a: string, b: string, uid: string): string {
  const g = `${uid}g`
  const s = `${uid}s`
  const defs =
    `<defs>` +
    `<linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>` +
    `<linearGradient id="${s}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#1d2742"/><stop offset="1" stop-color="#080d1a"/></linearGradient>` +
    `</defs>`
  const shadow = (rx = 21) => `<ellipse cx="32" cy="43.5" rx="${rx}" ry="3" fill="#02040a" opacity=".5"/>`
  let body = ''
  switch (motif) {
    case 'terminal':
      body =
        `${shadow(23)}` +
        `<rect x="7" y="8" width="50" height="32" rx="6" fill="url(#${s})" stroke="url(#${g})" stroke-width="1.5"/>` +
        `<rect x="8" y="9" width="48" height="8" rx="5" fill="url(#${g})" opacity=".28"/>` +
        `<rect x="8" y="9" width="48" height="1.1" rx=".55" fill="#fff" opacity=".4"/>` +
        `<circle cx="13" cy="13" r="1.4" fill="${a}"/><circle cx="17.5" cy="13" r="1.4" fill="#fff" opacity=".55"/><circle cx="22" cy="13" r="1.4" fill="#fff" opacity=".3"/>` +
        `<path d="m13 23 4 3-4 3" stroke="${a}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>` +
        `<rect x="21" y="25.4" width="14" height="2.4" rx="1.2" fill="#e2e8f0" opacity=".9"/>` +
        `<rect x="13" y="33" width="22" height="2" rx="1" fill="#94a3b8" opacity=".45"/>` +
        `<rect x="37.5" y="32" width="2.6" height="4" rx="1.2" fill="${b}"/>` +
        `<rect x="42" y="22.5" width="9" height="12" rx="2" fill="url(#${g})" opacity=".55"/>` +
        `<path d="m45.3 28.5 1.9 1.9 3.1-3.8" stroke="#fff" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" opacity=".9"/>`
      break
    case 'tablet':
      body =
        `${shadow()}` +
        `<g transform="rotate(-7 32 24)">` +
        `<rect x="11" y="7" width="40" height="30" rx="5" fill="url(#${s})" stroke="url(#${g})" stroke-width="1.5"/>` +
        `<rect x="14" y="10" width="34" height="24" rx="2.5" fill="#091021" stroke="${a}" stroke-opacity=".35"/>` +
        `<path d="M19 28c4-11 9-13 15-9s8 2 11-5" stroke="url(#${g})" stroke-width="1.8" stroke-linecap="round"/>` +
        `<circle cx="19" cy="28" r="2" fill="${a}" stroke="#fff" stroke-opacity=".6"/><circle cx="45" cy="14" r="2" fill="${b}" stroke="#fff" stroke-opacity=".6"/>` +
        `<rect x="22" y="13" width="8" height="2" rx="1" fill="#fff" opacity=".35"/>` +
        `<rect x="12.2" y="8.2" width="37.6" height="1" rx=".5" fill="#fff" opacity=".4"/>` +
        `</g>` +
        `<g transform="rotate(24 48 24)">` +
        `<rect x="46" y="9" width="4.6" height="26" rx="2.3" fill="url(#${g})"/>` +
        `<path d="M46 35h4.6l-2.3 6z" fill="#e2e8f0"/>` +
        `<rect x="47.2" y="12" width="1" height="14" rx=".5" fill="#fff" opacity=".45"/>` +
        `</g>`
      break
    case 'badge':
      body =
        `${shadow(20)}` +
        `<path d="M26 2 20 11M38 2l6 9" stroke="url(#${g})" stroke-width="2.4" stroke-linecap="round"/>` +
        `<rect x="24" y="10" width="16" height="5" rx="2" fill="#cbd5e1" opacity=".85"/>` +
        `<rect x="7" y="14" width="50" height="27" rx="6" fill="url(#${s})" stroke="url(#${g})" stroke-width="1.5"/>` +
        `<rect x="7.5" y="14.5" width="49" height="1" rx=".5" fill="#fff" opacity=".35"/>` +
        `<rect x="12" y="19" width="15" height="17" rx="3" fill="url(#${g})" opacity=".85"/>` +
        `<circle cx="19.5" cy="25" r="3.2" fill="#0b1224" opacity=".85"/>` +
        `<path d="M14.5 34c.8-3 2.7-4.3 5-4.3s4.2 1.3 5 4.3" fill="#0b1224" opacity=".85"/>` +
        `<rect x="31" y="20" width="19" height="2.6" rx="1.3" fill="#e2e8f0" opacity=".85"/>` +
        `<rect x="31" y="25.2" width="13" height="2" rx="1" fill="#94a3b8" opacity=".55"/>` +
        `<rect x="31" y="29.4" width="16" height="2" rx="1" fill="#94a3b8" opacity=".4"/>` +
        `<g fill="${b}" opacity=".85"><rect x="31" y="34" width="1.6" height="4"/><rect x="34" y="34" width="1.6" height="4"/><rect x="37" y="34" width="2.6" height="4"/><rect x="41" y="34" width="1.6" height="4"/><rect x="44" y="34" width="2.6" height="4"/></g>`
      break
    case 'phone':
      body =
        `${shadow(16)}` +
        `<rect x="20" y="5" width="24" height="38" rx="6.5" fill="url(#${s})" stroke="url(#${g})" stroke-width="1.5"/>` +
        `<rect x="22.5" y="9" width="19" height="29" rx="3" fill="#0a1020" stroke="${a}" stroke-opacity=".4"/>` +
        `<rect x="23.5" y="5.8" width="17" height="1" rx=".5" fill="#fff" opacity=".4"/>` +
        `<rect x="26" y="13" width="12" height="8" rx="2" fill="url(#${g})"/>` +
        `<rect x="28" y="16" width="8" height="1.6" rx=".8" fill="#fff" opacity=".75"/>` +
        `<rect x="26" y="24.5" width="7" height="2" rx="1" fill="#cbd5e1" opacity=".6"/>` +
        `<rect x="35" y="24.5" width="3" height="2" rx="1" fill="${b}"/>` +
        `<path d="m27.5 32 2.4 2.4 4.6-5" stroke="${b}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>` +
        `<rect x="29" y="40" width="6" height="1.4" rx=".7" fill="#94a3b8" opacity=".6"/>` +
        `<rect x="44.5" y="13" width="1.6" height="6" rx=".8" fill="${a}" opacity=".7"/>`
      break
    case 'qr':
      body =
        `${shadow(19)}` +
        `<rect x="15" y="5" width="34" height="38" rx="6" fill="url(#${s})" stroke="url(#${g})" stroke-width="1.5"/>` +
        `<rect x="16" y="6" width="32" height="1" rx=".5" fill="#fff" opacity=".35"/>` +
        `<g stroke="url(#${g})" stroke-width="1.8" stroke-linecap="round"><path d="M21 15v-3h3M43 15v-3h-3M21 33v3h3M43 33v3h-3"/></g>` +
        `<g fill="#e2e8f0"><rect x="24" y="16" width="6" height="6" rx="1.2" fill="none" stroke="#e2e8f0" stroke-width="1.6"/><rect x="26.2" y="18.2" width="1.6" height="1.6"/><rect x="34" y="16" width="6" height="6" rx="1.2" fill="none" stroke="#e2e8f0" stroke-width="1.6"/><rect x="36.2" y="18.2" width="1.6" height="1.6"/><rect x="24" y="26" width="6" height="6" rx="1.2" fill="none" stroke="#e2e8f0" stroke-width="1.6"/><rect x="26.2" y="28.2" width="1.6" height="1.6"/><rect x="33.6" y="26" width="2" height="2"/><rect x="37" y="26" width="3" height="2"/><rect x="33.6" y="29.4" width="3" height="2"/><rect x="38.4" y="29.4" width="1.6" height="2.6"/></g>` +
        `<rect x="21" y="36" width="22" height="2" rx="1" fill="url(#${g})" opacity=".9"/>`
      break
    case 'pos':
      body =
        `${shadow(19)}` +
        `<rect x="14" y="7" width="32" height="36" rx="6" fill="url(#${s})" stroke="url(#${g})" stroke-width="1.5"/>` +
        `<rect x="14.5" y="7.5" width="31" height="1" rx=".5" fill="#fff" opacity=".35"/>` +
        `<rect x="18.5" y="11" width="23" height="11" rx="2.5" fill="#071120" stroke="${a}" stroke-opacity=".6"/>` +
        `<rect x="21" y="14" width="11" height="2" rx="1" fill="${a}"/>` +
        `<rect x="21" y="17.6" width="7" height="1.6" rx=".8" fill="#94a3b8" opacity=".6"/>` +
        `<g fill="#cbd5e1" opacity=".55"><circle cx="22" cy="27.5" r="1.5"/><circle cx="28" cy="27.5" r="1.5"/><circle cx="34" cy="27.5" r="1.5"/><circle cx="22" cy="33.5" r="1.5"/><circle cx="28" cy="33.5" r="1.5"/><circle cx="34" cy="33.5" r="1.5"/></g>` +
        `<g transform="rotate(-14 46 10)"><rect x="38" y="4" width="18" height="12" rx="2.5" fill="url(#${g})"/><rect x="41" y="8" width="5" height="4" rx="1" fill="#fde047" opacity=".9"/><rect x="48" y="8.6" width="5" height="1.4" rx=".7" fill="#fff" opacity=".7"/></g>`
      break
    case 'parcel':
      body =
        `${shadow()}` +
        `<path d="M3 20h7M2 26h6M4 32h5" stroke="${b}" stroke-width="1.8" stroke-linecap="round" opacity=".7"/>` +
        `<rect x="15" y="17" width="34" height="25" rx="3" fill="url(#${s})" stroke="url(#${g})" stroke-width="1.4"/>` +
        `<path d="M15 17 19 10h34l-4 7z" fill="url(#${g})" opacity=".85"/>` +
        `<path d="M49 17l4-7v21l-4 11z" fill="#050912" opacity=".55"/>` +
        `<rect x="30" y="17" width="5.5" height="25" fill="url(#${g})" opacity=".9"/>` +
        `<rect x="30" y="10" width="5.5" height="7" fill="url(#${g})"/>` +
        `<rect x="19" y="26" width="9" height="8" rx="1.5" fill="#e2e8f0" opacity=".8"/>` +
        `<rect x="21" y="28.5" width="5" height="1.2" rx=".6" fill="#0f172a" opacity=".7"/><rect x="21" y="31" width="3.5" height="1" rx=".5" fill="#0f172a" opacity=".5"/>`
      break
    case 'camera':
      body =
        `${shadow(23)}` +
        `<rect x="7" y="14" width="33" height="23" rx="6" fill="url(#${s})" stroke="url(#${g})" stroke-width="1.5"/>` +
        `<rect x="7.5" y="14.5" width="32" height="1" rx=".5" fill="#fff" opacity=".35"/>` +
        `<rect x="14" y="10" width="14" height="5" rx="2.5" fill="url(#${g})" opacity=".8"/>` +
        `<circle cx="21" cy="26" r="8" fill="#050a14" stroke="url(#${g})" stroke-width="2.2"/>` +
        `<circle cx="21" cy="26" r="3.6" fill="${a}" opacity=".8"/>` +
        `<circle cx="19.6" cy="24.6" r="1.2" fill="#fff" opacity=".7"/>` +
        `<path d="M40 21.5 56 13v25L40 29.5z" fill="url(#${g})" stroke="#fff" stroke-opacity=".25"/>` +
        `<circle cx="34.5" cy="18.5" r="1.8" fill="#fb7185"/>` +
        `<rect x="45" y="21" width="2" height="9" rx="1" fill="#fff" opacity=".25"/>`
      break
    case 'gauge':
      body =
        `${shadow(19)}` +
        `<circle cx="32" cy="25" r="18" fill="url(#${s})" stroke="url(#${g})" stroke-width="2"/>` +
        `<path d="M17.5 34a17 17 0 1 1 29 0" stroke="url(#${g})" stroke-width="1.2" opacity=".55"/>` +
        `<g stroke="#cbd5e1" stroke-width="1.4" stroke-linecap="round" opacity=".65"><path d="M32 11v3M20 15l1.8 2.4M44 15l-1.8 2.4M15 25h3M46 25h3"/></g>` +
        `<path d="M20 33a13.5 13.5 0 0 1 24 0" stroke="${b}" stroke-width="2.6" stroke-linecap="round" opacity=".9"/>` +
        `<path d="M32 26 41 17" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>` +
        `<circle cx="32" cy="26" r="3.6" fill="url(#${g})" stroke="#fff" stroke-opacity=".5"/>` +
        `<rect x="24" y="39" width="16" height="3.6" rx="1.8" fill="url(#${g})" opacity=".8"/>`
      break
  }
  return `<svg viewBox="0 0 64 48" fill="none" aria-hidden="true" focusable="false">${defs}${body}</svg>`
}

function renderBookmarks(): void {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)')
  const total = BOOKMARK_GROUPS.reduce((sum, group) => sum + group.items.length, 0)
  ui.bookmarksCount.textContent = String(total)
  ui.bookmarksGrid.replaceChildren()
  let cardIndex = 0

  BOOKMARK_GROUPS.forEach((group, groupIndex) => {
    const fallback = BM_GROUP_FALLBACK[groupIndex % BM_GROUP_FALLBACK.length] ?? BM_GROUP_FALLBACK[0]!
    const title = document.createElement('h2')
    title.className = 'bm-group'
    title.style.setProperty('--bm-a', fallback.a)
    title.style.setProperty('--bm-b', fallback.b)

    const mark = document.createElement('span')
    mark.className = 'bm-group-ico'
    mark.setAttribute('aria-hidden', 'true')
    mark.innerHTML = `<svg viewBox="0 0 24 24" focusable="false"><use href="#${group.icon}" /></svg>`
    const label = document.createElement('span')
    label.className = 'bm-group-name'
    label.textContent = group.title
    const count = document.createElement('span')
    count.className = 'bm-group-count'
    count.textContent = String(group.items.length)
    const rule = document.createElement('span')
    rule.className = 'bm-group-rule'
    rule.setAttribute('aria-hidden', 'true')
    title.append(mark, label, count, rule)
    ui.bookmarksGrid.append(title)

    for (const bookmark of group.items) {
      const idx = cardIndex++
      const flavor = BM_FLAVORS[bookmark.name] ?? fallback
      const url = /^https?:\/\//i.test(bookmark.url) ? bookmark.url : ''
      let card: HTMLElement
      if (url) {
        const link = document.createElement('a')
        link.className = 'bm-tile'
        link.href = url
        link.target = '_blank'
        link.rel = 'noopener noreferrer'
        card = link
      } else {
        card = document.createElement('div')
        card.className = 'bm-tile is-empty'
        card.title = 'Bookmark URL is not set'
      }
      card.style.setProperty('--bm-a', flavor.a)
      card.style.setProperty('--bm-b', flavor.b)
      card.style.setProperty('--i', String(idx))
      card.dataset.motif = flavor.motif

      const ill = document.createElement('span')
      ill.className = 'bm-ill'
      ill.setAttribute('aria-hidden', 'true')
      ill.innerHTML = bookmarkMotifSvg(flavor.motif, flavor.a, flavor.b, `bm-s${idx}`)

      const art = document.createElement('span')
      art.className = 'bm-art'
      art.setAttribute('aria-hidden', 'true')
      const mono = document.createElement('span')
      mono.className = 'bm-mono'
      mono.textContent = bookmarkInitials(bookmark.name)
      if (bookmark.icon) {
        const img = document.createElement('img')
        img.src = bookmark.icon
        img.alt = ''
        img.loading = 'lazy'
        img.draggable = false
        img.addEventListener('error', () => art.replaceChildren(mono), { once: true })
        art.append(img)
      } else {
        art.append(mono)
      }

      const name = document.createElement('span')
      name.className = 'bm-name'
      name.textContent = bookmark.name

      const dot = document.createElement('span')
      dot.className = 'bm-dot'
      dot.setAttribute('aria-hidden', 'true')

      const ring = document.createElement('span')
      ring.className = 'bm-ring'
      ring.setAttribute('aria-hidden', 'true')

      card.append(ill, art, name, dot, ring)
      ui.bookmarksGrid.append(card)

      // Cursor spotlight + 3D tilt (disabled for touch / reduced motion).
      const resetTilt = (): void => {
        card.classList.remove('is-tilting')
        card.style.setProperty('--rx', '0deg')
        card.style.setProperty('--ry', '0deg')
      }
      card.addEventListener('pointermove', (event) => {
        if (event.pointerType === 'touch') return
        const rect = card.getBoundingClientRect()
        const x = event.clientX - rect.left
        const y = event.clientY - rect.top
        card.style.setProperty('--mx', `${x.toFixed(1)}px`)
        card.style.setProperty('--my', `${y.toFixed(1)}px`)
        if (!finePointer.matches || reduceMotion.matches) return
        const px = Math.max(-0.5, Math.min(0.5, x / rect.width - 0.5))
        const py = Math.max(-0.5, Math.min(0.5, y / rect.height - 0.5))
        card.style.setProperty('--ry', `${(px * 8).toFixed(2)}deg`)
        card.style.setProperty('--rx', `${(-py * 7).toFixed(2)}deg`)
        card.classList.add('is-tilting')
      })
      card.addEventListener('pointerleave', resetTilt)
      card.addEventListener('pointercancel', resetTilt)
      card.addEventListener('blur', resetTilt)

      if (!url) continue
      let pulseTimer = 0
      card.addEventListener('click', () => {
        card.classList.remove('is-pulsing')
        void card.offsetWidth
        card.classList.add('is-pulsing')
        window.clearTimeout(pulseTimer)
        pulseTimer = window.setTimeout(() => card.classList.remove('is-pulsing'), 700)
      })
    }
  })
}

function showBookmarks(open: boolean): void {
  if (open) {
    bookmarksScrollY = window.scrollY
    window.scrollTo(0, 0)
    const header = document.querySelector('header')
    if (header) ui.bookmarksPage.style.top = `${header.getBoundingClientRect().bottom}px`
  }
  ui.bookmarksPage.hidden = !open
  ui.bookmarksBack.hidden = !open
  document.body.classList.toggle('bookmarks-open', open)
  syncPageInert()
  if (open) {
    ui.bookmarksPage.scrollTop = 0
    ui.bookmarksGrid.classList.remove('is-dealing')
    void ui.bookmarksGrid.offsetWidth
    ui.bookmarksGrid.classList.add('is-dealing')
    window.clearTimeout(bookmarksDealTimer)
    bookmarksDealTimer = window.setTimeout(() => ui.bookmarksGrid.classList.remove('is-dealing'), 1250)
  }
  const target = open ? ui.bookmarksBack : ui.openBookmarks
  target.focus({ preventScroll: true })
  if (!open) window.scrollTo(0, bookmarksScrollY)
}

let itToolsScrollY = 0

function renderItCount(): void {
  const stats = textStats(ui.itCounterInput.value)
  ui.itStatChars.textContent = String(stats.characters)
  ui.itStatCharsNoSpaces.textContent = String(stats.charactersNoSpaces)
  ui.itStatWords.textContent = String(stats.words)
  ui.itStatLines.textContent = String(stats.lines)
}

// IT Tools tactile motion: white spotlight (--mx/--my), gentle 3D tilt on cards
// (2.4deg) and stat tiles (5deg), button press pulse, and staggered deal-in.
// Tilt pauses over form controls and while an input inside the card has focus.
function wireItToolsMotion(root: HTMLElement): { playDealIn: () => void; cancel: () => void } {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)')
  const pulseTimers = new WeakMap<HTMLElement, number>()
  let activeTilt: HTMLElement | null = null
  let dealTimer = 0

  const resetTilt = (node: HTMLElement | null): void => {
    if (!node) return
    node.classList.remove('is-tilting')
    node.style.setProperty('--rx', '0deg')
    node.style.setProperty('--ry', '0deg')
  }

  const setSpotlight = (node: HTMLElement, event: PointerEvent): void => {
    const rect = node.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    const x = Math.min(rect.width, Math.max(0, event.clientX - rect.left))
    const y = Math.min(rect.height, Math.max(0, event.clientY - rect.top))
    node.style.setProperty('--mx', `${x.toFixed(1)}px`)
    node.style.setProperty('--my', `${y.toFixed(1)}px`)
  }

  const onPointerMove = (event: PointerEvent): void => {
    if (event.pointerType === 'touch') return
    const target = event.target instanceof Element ? event.target : null
    const card = target?.closest<HTMLElement>('.it-card') ?? null
    if (!target || !card || !root.contains(card)) {
      resetTilt(activeTilt)
      activeTilt = null
      return
    }
    setSpotlight(card, event)
    const stat = target.closest<HTMLElement>('.it-stat')
    const tiltTarget = stat && card.contains(stat) ? stat : card
    if (tiltTarget === stat) setSpotlight(stat, event)
    if (activeTilt && activeTilt !== tiltTarget) resetTilt(activeTilt)
    activeTilt = tiltTarget
    const overField = target.closest('input, textarea, select, option, button, label') != null
    const editing = card.querySelector('input:focus, textarea:focus, select:focus') != null
    if (!finePointer.matches || reduceMotion.matches || overField || editing) {
      resetTilt(tiltTarget)
      return
    }
    const rect = tiltTarget.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) {
      resetTilt(tiltTarget)
      return
    }
    const x = Math.min(rect.width, Math.max(0, event.clientX - rect.left))
    const y = Math.min(rect.height, Math.max(0, event.clientY - rect.top))
    const px = Math.max(-0.5, Math.min(0.5, x / rect.width - 0.5))
    const py = Math.max(-0.5, Math.min(0.5, y / rect.height - 0.5))
    // Half-range rotation: 2.4deg on cards, 5deg on stat tiles.
    const limit = tiltTarget === stat ? 10 : 4.8
    tiltTarget.style.setProperty('--ry', `${(px * limit).toFixed(2)}deg`)
    tiltTarget.style.setProperty('--rx', `${(-py * limit).toFixed(2)}deg`)
    tiltTarget.classList.add('is-tilting')
  }

  const onPointerLeave = (): void => {
    resetTilt(activeTilt)
    activeTilt = null
  }

  const onClick = (event: MouseEvent): void => {
    if (reduceMotion.matches) return
    const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('button') : null
    if (!button || !root.contains(button) || button.disabled) return
    button.classList.remove('is-launched')
    void button.offsetWidth
    button.classList.add('is-launched')
    const previous = pulseTimers.get(button)
    if (previous) window.clearTimeout(previous)
    pulseTimers.set(
      button,
      window.setTimeout(() => button.classList.remove('is-launched'), 720),
    )
  }

  const onFocusIn = (event: FocusEvent): void => {
    if (!(event.target instanceof Element)) return
    if (!event.target.matches('input, textarea, select')) return
    resetTilt(activeTilt)
    activeTilt = null
  }

  root.addEventListener('pointermove', onPointerMove)
  root.addEventListener('pointerleave', onPointerLeave)
  root.addEventListener('pointercancel', onPointerLeave)
  root.addEventListener('click', onClick)
  root.addEventListener('focusin', onFocusIn)

  const cancelDealIn = (): void => {
    if (dealTimer) {
      window.clearTimeout(dealTimer)
      dealTimer = 0
    }
    root.classList.remove('is-dealing')
  }

  const playDealIn = (): void => {
    cancelDealIn()
    if (reduceMotion.matches) return
    void root.offsetWidth
    root.classList.add('is-dealing')
    dealTimer = window.setTimeout(() => {
      root.classList.remove('is-dealing')
      dealTimer = 0
    }, 1500)
  }

  return {
    playDealIn,
    cancel() {
      cancelDealIn()
      resetTilt(activeTilt)
      activeTilt = null
    },
  }
}

const itToolsMotion = wireItToolsMotion(ui.itToolsPage)

function showItTools(open: boolean): void {
  if (open) {
    itToolsScrollY = window.scrollY
    window.scrollTo(0, 0)
    const header = document.querySelector('header')
    if (header) ui.itToolsPage.style.top = `${header.getBoundingClientRect().bottom}px`
  }
  ui.itToolsPage.hidden = !open
  ui.itToolsBack.hidden = !open
  document.body.classList.toggle('it-tools-open', open)
  syncPageInert()
  if (open) {
    ui.itToolsPage.scrollTop = 0
    itToolsMotion.playDealIn()
  } else {
    itToolsMotion.cancel()
  }
  const target = open ? ui.itToolsBack : ui.openItTools
  target.focus({ preventScroll: true })
  if (!open) window.scrollTo(0, itToolsScrollY)
}

let cacheScrollY = 0
const cacheMotion = wireGlassMotion({
  root: ui.cachePage,
  cardSelector: '.cache-tile',
  tiltSelector: '.cache-tile:not(.cache-tile--panel)',
  pulseSelector: 'button',
  dealMs: 1500,
})

function showCache(open: boolean, restoreFocus = true): void {
  if (open) {
    cacheScrollY = window.scrollY
    window.scrollTo(0, 0)
    const header = document.querySelector('header')
    if (header) ui.cachePage.style.top = `${header.getBoundingClientRect().bottom}px`
  }
  ui.cachePage.hidden = !open
  ui.cacheBack.hidden = !open
  document.body.classList.toggle('cache-open', open)
  syncPageInert()
  if (open) {
    ui.cachePage.scrollTop = 0
    cacheMotion.playDealIn()
    // Always rescan: the active tab may have changed since Cache & Storage was last open.
    void refreshCacheTools()
  } else {
    cacheMotion.cancel()
  }
  if (open || restoreFocus) {
    const target = open ? ui.cacheBack : ui.openCache
    target.focus({ preventScroll: true })
  }
  if (!open) window.scrollTo(0, cacheScrollY)
}

let performanceScrollY = 0
let performanceView: PerformanceViewController | null = null

function showPerformance(open: boolean, restoreFocus = true): void {
  if (open) {
    performanceScrollY = window.scrollY
    window.scrollTo(0, 0)
    const header = document.querySelector('header')
    if (header) ui.performancePage.style.top = `${header.getBoundingClientRect().bottom}px`
  }
  ui.performancePage.hidden = !open
  ui.performanceBack.hidden = !open
  document.body.classList.toggle('performance-open', open)
  syncPageInert()
  if (open) performanceView?.onOpen()
  else performanceView?.onClose()
  if (open || restoreFocus) {
    const target = open ? ui.performanceBack : ui.openPerformance
    target.focus({ preventScroll: true })
  }
  if (!open) window.scrollTo(0, performanceScrollY)
}

performanceView = createPerformanceView({
  page: ui.performancePage,
  copyRichText,
  getFallbackTabId: () => captureTabId,
  onOpenConsole: (tabId) => {
    showPerformance(false, false)
    void refresh(tabId).finally(() => showConsole(true))
  },
})

function generateItString(): void {
  ui.itRandomOutput.value = generateRandomString({
    length: Number(ui.itRandomLength.value),
    lowercase: ui.itRandomLowercase.checked,
    uppercase: ui.itRandomUppercase.checked,
    numbers: ui.itRandomNumbers.checked,
    symbols: ui.itRandomSymbols.checked,
  })
  ui.itRandomCopy.classList.remove('done')
  ui.itRandomCopyLabel.textContent = 'Copy'
}

async function copyItText(
  text: string,
  button: HTMLButtonElement,
  label: HTMLSpanElement,
): Promise<void> {
  if (!text) return
  try {
    await navigator.clipboard.writeText(text)
    button.classList.add('done')
    label.textContent = 'Copied'
    window.setTimeout(() => {
      button.classList.remove('done')
      label.textContent = 'Copy'
    }, 1500)
  } catch {
    // clipboard may be unavailable
  }
}

function copyItString(): Promise<void> {
  return copyItText(ui.itRandomOutput.value, ui.itRandomCopy, ui.itRandomCopyLabel)
}

// Clock: one shared ticker runs only while the stopwatch or timer is running.
// Elapsed/remaining values come from timestamps, so throttled ticks never cause drift.
type ClockTab = 'stopwatch' | 'timer' | 'format'

// Wall-clock timestamps so a saved stopwatch/timer still lines up after the panel reloads.
const clockNow = (): number => Date.now()
const CLOCK_STORAGE_KEY = 'qa:clock'
const CLOCK_SW_TICK_MS = 31
const CLOCK_TIMER_TICK_MS = 200

const clockTabItems: { tab: ClockTab; button: HTMLButtonElement; panel: HTMLElement }[] = [
  { tab: 'stopwatch', button: ui.clockTabStopwatch, panel: ui.clockPanelStopwatch },
  { tab: 'timer', button: ui.clockTabTimer, panel: ui.clockPanelTimer },
  { tab: 'format', button: ui.clockTabFormat, panel: ui.clockPanelFormat },
]

function clockRing(container: HTMLElement): SVGCircleElement {
  const ring = container.querySelector<SVGCircleElement>('.clock-ring-fill')
  if (!ring) throw new Error('Clock ring not found')
  ring.style.strokeDasharray = String(CLOCK_RING_CIRCUMFERENCE)
  return ring
}

const clockSwRing = clockRing(ui.clockSwDial)
const clockTimerRing = clockRing(ui.clockTimerDial)

let stopwatch = createStopwatch()
let stopwatchLaps: Lap[] = []
let clockTimer = createTimer(
  timerMsFromFields(ui.clockTimerHours.value, ui.clockTimerMinutes.value, ui.clockTimerSeconds.value),
)
let clockTicker: number | null = null
let clockTickerMs = 0
let clockAudio: AudioContext | null = null
let clockTouched = false

function setClockText(node: Node, text: string): void {
  if (node.textContent !== text) node.textContent = text
}

function setClockState(node: HTMLElement, state: TimerStatus, label: string): void {
  if (node.dataset.state !== state) node.dataset.state = state
  setClockText(node, label)
}

function setClockButton(button: HTMLButtonElement, label: HTMLElement, iconId: string, text: string): void {
  setClockText(label, text)
  const use = button.querySelector('use')
  if (use && use.getAttribute('href') !== iconId) use.setAttribute('href', iconId)
}

function setClockRing(ring: SVGCircleElement, progress: number): void {
  const offset = String(ringDashOffset(progress))
  if (ring.style.strokeDashoffset !== offset) ring.style.strokeDashoffset = offset
}

function renderStopwatch(): void {
  const elapsed = stopwatchElapsed(stopwatch, clockNow())
  const state: TimerStatus = stopwatch.running ? 'running' : elapsed > 0 ? 'paused' : 'idle'
  setClockText(ui.clockSwDisplay, formatStopwatch(elapsed))
  ui.clockSwDial.dataset.state = state
  setClockState(ui.clockSwState, state, state === 'running' ? 'Running' : state === 'paused' ? 'Paused' : 'Ready')
  setClockButton(
    ui.clockSwToggle,
    ui.clockSwToggleLabel,
    stopwatch.running ? '#i-pause' : '#i-play',
    stopwatch.running ? 'Pause' : elapsed > 0 ? 'Resume' : 'Start',
  )
  ui.clockSwLap.disabled = !stopwatch.running
  ui.clockSwReset.disabled = elapsed === 0 && stopwatchLaps.length === 0
  setClockRing(clockSwRing, stopwatchSweep(elapsed))
  renderClockChip()
}

function renderLaps(): void {
  const rows = stopwatchLaps.map((lap) => {
    const split = formatStopwatch(lap.splitMs)
    const total = formatStopwatch(lap.totalMs)
    const row = document.createElement('li')
    row.className = 'clock-lap'
    row.setAttribute('aria-label', `Lap ${lap.index}: split ${split}, total ${total}`)
    const no = document.createElement('span')
    no.className = 'clock-lap-no'
    no.textContent = `#${lap.index}`
    const splitCell = document.createElement('span')
    splitCell.className = 'clock-lap-split'
    splitCell.textContent = split
    const totalCell = document.createElement('span')
    totalCell.className = 'clock-lap-total'
    totalCell.textContent = total
    row.append(no, splitCell, totalCell)
    return row
  })
  ui.clockLaps.replaceChildren(...rows)
  ui.clockLapsHead.hidden = rows.length === 0
  ui.clockLapsEmpty.hidden = rows.length > 0
}

function renderTimer(): void {
  const now = clockNow()
  const remaining = timerRemaining(clockTimer, now)
  const remainingFraction = 1 - timerProgress(clockTimer, now)
  const done = clockTimer.status === 'done'
  setClockText(ui.clockTimerDisplay, formatCountdown(remaining))
  setClockText(ui.clockTimerPercent, `${Math.ceil(remainingFraction * 100)}%`)
  ui.clockTimerDial.dataset.state = clockTimer.status
  setClockState(
    ui.clockTimerState,
    clockTimer.status,
    clockTimer.status === 'running'
      ? 'Running'
      : clockTimer.status === 'paused'
        ? 'Paused'
        : done
          ? "Time's up"
          : 'Ready',
  )
  ui.clockCard.classList.toggle('is-done', done)
  ui.clockTimerDone.hidden = !done
  ui.clockTimerReset.disabled = clockTimer.status === 'idle'
  setClockButton(
    ui.clockTimerToggle,
    ui.clockTimerToggleLabel,
    clockTimer.status === 'running' ? '#i-pause' : '#i-play',
    clockTimer.status === 'running' ? 'Pause' : clockTimer.status === 'paused' ? 'Resume' : done ? 'Restart' : 'Start',
  )
  ui.clockTimerToggle.disabled = clockTimer.status !== 'running' && clockTimer.durationMs <= 0
  // Duration inputs stay locked while counting so a stray edit cannot drop a running timer.
  const locked = clockTimer.status === 'running'
  ui.clockTimerHours.disabled = locked
  ui.clockTimerMinutes.disabled = locked
  ui.clockTimerSeconds.disabled = locked
  for (const button of ui.clockPresets.querySelectorAll('button')) button.disabled = locked
  setClockRing(clockTimerRing, remainingFraction)
  ui.clockTabTimerDot.hidden = !locked && !done
  if (locked || done) ui.clockTabTimerDot.dataset.state = done ? 'done' : 'running'
  const tabLabel = done ? 'Timer, time is up' : locked ? 'Timer, running' : 'Timer'
  if (ui.clockTabTimer.getAttribute('aria-label') !== tabLabel) ui.clockTabTimer.setAttribute('aria-label', tabLabel)
  renderClockChip()
}

function renderClockChip(): void {
  const info = clockChipInfo(stopwatch, clockTimer, clockNow())
  ui.clockChip.hidden = info === null
  if (!info) return
  ui.clockChip.dataset.kind = info.kind
  ui.clockChip.dataset.state = info.state
  ui.clockChip.setAttribute('aria-label', info.label)
  ui.clockChip.title = info.label
  const use = ui.clockChip.querySelector('use')
  const icon = info.kind === 'timer' ? '#i-timer' : '#i-clock'
  if (use && use.getAttribute('href') !== icon) use.setAttribute('href', icon)
  setClockText(ui.clockChipLabel, info.text)
}

// shortcut: one side panel owns the clock; multiple open panels do not live-sync via storage.onChanged.
function persistClockState(): void {
  clockTouched = true
  try {
    const area = browser.storage.session
    if (!area) return
    void area
      .set({ [CLOCK_STORAGE_KEY]: clockSnapshot(stopwatch, stopwatchLaps, clockTimer, ui.clockTimerSound.checked) })
      .catch(() => undefined)
  } catch {
    // Session storage can be unavailable; the clock still runs in memory.
  }
}

function setTimerFieldsFromDuration(durationMs: number): void {
  const totalSeconds = Math.floor(Math.max(0, durationMs) / 1000)
  ui.clockTimerHours.value = String(Math.floor(totalSeconds / 3600))
  ui.clockTimerMinutes.value = String(Math.floor((totalSeconds % 3600) / 60))
  ui.clockTimerSeconds.value = String(totalSeconds % 60)
}

function applyClockSnapshot(state: ClockSnapshot): void {
  stopwatch = state.stopwatch
  stopwatchLaps = state.laps
  clockTimer = syncTimer(state.timer, clockNow())
  ui.clockTimerSound.checked = state.sound
  setTimerFieldsFromDuration(clockTimer.durationMs)
  renderLaps()
  renderStopwatch()
  renderTimer()
  syncClockTicker()
}

async function restoreClockState(): Promise<void> {
  try {
    const area = browser.storage.session
    if (!area) return
    const stored = await area.get(CLOCK_STORAGE_KEY)
    const parsed = parseClockSnapshot(stored?.[CLOCK_STORAGE_KEY])
    if (parsed && !clockTouched) applyClockSnapshot(parsed)
  } catch {
    // Keep in-memory defaults when session storage is unavailable.
  }
}

function unlockClockAudio(): void {
  try {
    if (!clockAudio) clockAudio = new AudioContext()
    if (clockAudio.state === 'suspended') void clockAudio.resume()
  } catch {
    clockAudio = null
  }
}

function playClockBeep(): void {
  const ctx = clockAudio
  if (!ctx || ctx.state === 'closed') return
  try {
    const start = ctx.currentTime + 0.02
    for (const [offset, frequency] of [[0, 880], [0.24, 1174.66]] as const) {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(frequency, start + offset)
      gain.gain.setValueAtTime(0.0001, start + offset)
      gain.gain.exponentialRampToValueAtTime(0.22, start + offset + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.2)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(start + offset)
      osc.stop(start + offset + 0.22)
    }
  } catch {
    // Audio is best-effort; the visual completion state still applies.
  }
}

function tickClock(): void {
  if (stopwatch.running) renderStopwatch()
  if (clockTimer.status !== 'running') return
  const next = syncTimer(clockTimer, clockNow())
  if (next !== clockTimer) {
    clockTimer = next
    persistClockState()
    if (clockTimer.status === 'done' && ui.clockTimerSound.checked) playClockBeep()
  }
  renderTimer()
  if (clockTimer.status !== 'running') syncClockTicker()
}

function syncClockTicker(): void {
  const active = stopwatch.running || clockTimer.status === 'running'
  if (!active) {
    if (clockTicker !== null) {
      window.clearInterval(clockTicker)
      clockTicker = null
      clockTickerMs = 0
    }
    return
  }
  const delay = stopwatch.running ? CLOCK_SW_TICK_MS : CLOCK_TIMER_TICK_MS
  if (clockTicker !== null && clockTickerMs === delay) return
  if (clockTicker !== null) window.clearInterval(clockTicker)
  clockTickerMs = delay
  clockTicker = window.setInterval(tickClock, delay)
}

function toggleStopwatch(): void {
  stopwatch = stopwatch.running ? pauseStopwatch(stopwatch, clockNow()) : startStopwatch(stopwatch, clockNow())
  persistClockState()
  renderStopwatch()
  syncClockTicker()
}

function lapStopwatch(): void {
  if (!stopwatch.running) return
  stopwatchLaps = addLap(stopwatchLaps, stopwatchElapsed(stopwatch, clockNow()))
  persistClockState()
  renderLaps()
  renderStopwatch()
}

function resetStopwatch(): void {
  stopwatch = createStopwatch()
  stopwatchLaps = []
  persistClockState()
  renderLaps()
  renderStopwatch()
  syncClockTicker()
}

function applyTimerFields(): void {
  if (clockTimer.status === 'running') return
  const durationMs = timerMsFromFields(ui.clockTimerHours.value, ui.clockTimerMinutes.value, ui.clockTimerSeconds.value)
  if (durationMs === clockTimer.durationMs && clockTimer.status === 'idle') return
  clockTimer = setTimerDuration(clockTimer, durationMs)
  persistClockState()
  renderTimer()
  syncClockTicker()
}

function normalizeTimerFields(): void {
  ui.clockTimerHours.value = String(clampTimerField(ui.clockTimerHours.value, 99))
  ui.clockTimerMinutes.value = String(clampTimerField(ui.clockTimerMinutes.value, 59))
  ui.clockTimerSeconds.value = String(clampTimerField(ui.clockTimerSeconds.value, 59))
}

function setTimerPreset(minutes: number): void {
  if (clockTimer.status === 'running') return
  ui.clockTimerHours.value = String(Math.floor(minutes / 60))
  ui.clockTimerMinutes.value = String(minutes % 60)
  ui.clockTimerSeconds.value = '0'
  applyTimerFields()
}

function toggleTimer(): void {
  const now = clockNow()
  if (clockTimer.status === 'running') {
    clockTimer = pauseTimer(clockTimer, now)
    if (clockTimer.status === 'done' && ui.clockTimerSound.checked) playClockBeep()
  } else {
    if (clockTimer.durationMs <= 0) return
    if (ui.clockTimerSound.checked) unlockClockAudio()
    clockTimer = startTimer(clockTimer, now)
  }
  persistClockState()
  renderTimer()
  syncClockTicker()
}

function resetTimer(): void {
  clockTimer = createTimer(clockTimer.durationMs)
  persistClockState()
  renderTimer()
  syncClockTicker()
}

function renderDurationFormat(): void {
  const raw = ui.clockDurationInput.value.trim()
  const ms = durationToMs(raw, ui.clockDurationUnit.value as DurationUnit)
  const showError = raw !== '' && ms === null
  ui.clockDurationError.hidden = !showError
  ui.clockDurationInput.setAttribute('aria-invalid', String(showError))
  setClockText(ui.clockDurationHms, ms === null ? '—' : formatHms(ms))
  setClockText(ui.clockDurationFull, ms === null ? '—' : formatStopwatch(ms))
  setClockText(ui.clockDurationHuman, ms === null ? '—' : formatHumanDuration(ms))
  ui.clockDurationCopy.disabled = ms === null
  ui.clockDurationFullCopy.disabled = ms === null
}

function renderEpoch(): void {
  const raw = ui.clockEpochInput.value.trim()
  const result = parseEpoch(raw, ui.clockEpochUnit.value as EpochUnit)
  const showError = raw !== '' && result === null
  ui.clockEpochError.hidden = !showError
  ui.clockEpochInput.setAttribute('aria-invalid', String(showError))
  setClockText(ui.clockEpochLocal, result ? formatLocalDateTime(result.date) : '—')
  setClockText(ui.clockEpochUtc, result ? formatUtcDateTime(result.date) : '—')
  setClockText(ui.clockEpochIso, result ? result.date.toISOString() : '—')
  setClockText(ui.clockEpochRelative, result ? formatRelativeTime(result.ms, Date.now()) : '—')
  ui.clockEpochCopyLocal.disabled = !result
  ui.clockEpochCopyUtc.disabled = !result
  ui.clockEpochCopyIso.disabled = !result
  setClockText(ui.clockEpochZone, formatTimezoneOffset(new Date()) || 'UTC')
}

function fillEpochNow(): void {
  const now = Date.now()
  ui.clockEpochInput.value = ui.clockEpochUnit.value === 's' ? String(Math.floor(now / 1000)) : String(now)
  renderEpoch()
}

async function copyClockText(text: string, button: HTMLButtonElement, what: string): Promise<void> {
  if (!text || text === '—') return
  try {
    await navigator.clipboard.writeText(text)
    button.classList.add('done')
    ui.clockCopyStatus.textContent = `${what} copied`
    window.setTimeout(() => {
      button.classList.remove('done')
      if (ui.clockCopyStatus.textContent === `${what} copied`) ui.clockCopyStatus.textContent = ''
    }, 1500)
  } catch {
    // clipboard may be unavailable
  }
}

function setClockTab(tab: ClockTab, focus = false): void {
  for (const item of clockTabItems) {
    const active = item.tab === tab
    item.button.setAttribute('aria-selected', String(active))
    item.button.tabIndex = active ? 0 : -1
    item.panel.hidden = !active
    if (active && focus) item.button.focus()
  }
  if (tab === 'format') {
    // Refresh relative time and local zone each time the formatter is shown.
    renderDurationFormat()
    renderEpoch()
  }
}

renderStopwatch()
renderLaps()
renderTimer()
setClockTab('stopwatch')
void restoreClockState()

// Cache & Storage: scans the active tab's Cache API + Web Storage through scripting,
// plus MEA Toolkit's own extension storage. Pure sizing/format helpers live in cache-tools.ts.

type CacheScopeTab = 'cache' | 'local' | 'session' | 'extension'
type ExtAreaName = 'local' | 'session'
type CacheEntryScope = ExtAreaName | 'ext-local' | 'ext-session'
type ExtAreaState = { available: boolean; entries: StorageEntry[]; totalBytes: number; error: string }
type CacheConfirm =
  | { kind: 'cache-all' }
  | { kind: 'cache'; key: string }
  | { kind: 'page-clear'; scope: ExtAreaName }
  | { kind: 'page-item'; scope: ExtAreaName; key: string }
  | { kind: 'ext-clear'; scope: ExtAreaName }
  | { kind: 'ext-item'; scope: ExtAreaName; key: string }

type ExtensionStorageArea = {
  get: (keys: null) => Promise<Record<string, unknown>>
  remove: (keys: string | string[]) => Promise<void>
  clear: () => Promise<void>
}

// Self-contained page functions passed to browser.scripting.executeScript({ func }).
// Type annotations are erased at build time; do not reference imports or outer variables.
async function scanPageStorage(): Promise<PageStorageScan> {
  const MAX_CACHE_ENTRIES = 200
  const MAX_VALUE_CHARS = 500_000
  const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error))
  const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

  const result: PageStorageScan = {
    url: location.href,
    origin: location.origin,
    secure: window.isSecureContext,
    caches: { supported: false, error: '', caches: [] },
    local: { supported: false, error: '', entries: [] },
    session: { supported: false, error: '', entries: [] },
  }

  if (typeof caches === 'undefined') {
    result.caches.error = window.isSecureContext
      ? 'Cache Storage is not available in this page.'
      : 'Cache Storage needs a secure context (HTTPS or localhost).'
  } else {
    result.caches.supported = true
    try {
      const names = (await caches.keys()).slice().sort(compare)
      for (const name of names) {
        const cache = await caches.open(name)
        const requests = await cache.keys()
        const entries: PageStorageScan['caches']['caches'][number]['entries'] = []
        for (const request of requests.slice(0, MAX_CACHE_ENTRIES)) {
          let size = 0
          try {
            const response = await cache.match(request)
            const declared = response?.headers.get('content-length')
            const bytes = declared ? Number(declared) : 0
            if (Number.isFinite(bytes) && bytes > 0) size = bytes
          } catch {
            // Content-Length is optional; keep the entry without a size.
          }
          entries.push({ method: request.method || 'GET', url: request.url, size })
        }
        result.caches.caches.push({
          name,
          count: requests.length,
          entries,
          truncated: requests.length > MAX_CACHE_ENTRIES,
        })
      }
    } catch (error) {
      result.caches.error = errorText(error)
    }
  }

  const scanArea = (area: 'local' | 'session'): PageStorageScan['local'] => {
    const scanned: PageStorageScan['local'] = { supported: false, error: '', entries: [] }
    try {
      const store = area === 'local' ? window.localStorage : window.sessionStorage
      scanned.supported = true
      const keys: string[] = []
      for (let index = 0; index < store.length; index++) {
        const key = store.key(index)
        if (key !== null) keys.push(key)
      }
      keys.sort(compare)
      for (const key of keys) {
        const raw = store.getItem(key) ?? ''
        scanned.entries.push({
          key,
          value: raw.slice(0, MAX_VALUE_CHARS),
          truncated: raw.length > MAX_VALUE_CHARS,
        })
      }
    } catch (error) {
      scanned.error = errorText(error)
    }
    return scanned
  }
  result.local = scanArea('local')
  result.session = scanArea('session')
  return result
}

async function deletePageCache(name: string): Promise<{ ok: boolean; deleted?: boolean; error?: string }> {
  try {
    if (typeof caches === 'undefined') return { ok: false, error: 'Cache Storage is unavailable on this page.' }
    const deleted = await caches.delete(name)
    return { ok: true, deleted }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}

async function clearPageCaches(): Promise<{ ok: boolean; deleted?: number; error?: string }> {
  try {
    if (typeof caches === 'undefined') return { ok: false, error: 'Cache Storage is unavailable on this page.' }
    const names = await caches.keys()
    const deleted = await Promise.all(names.map((name) => caches.delete(name)))
    return { ok: true, deleted: deleted.filter(Boolean).length }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}

async function deletePageStorageItem(scope: 'local' | 'session', key: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const store = scope === 'local' ? window.localStorage : window.sessionStorage
    store.removeItem(key)
    return { ok: true }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}

async function clearPageStorage(scope: 'local' | 'session'): Promise<{ ok: boolean; error?: string }> {
  try {
    const store = scope === 'local' ? window.localStorage : window.sessionStorage
    store.clear()
    return { ok: true }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}

const cacheTabItems: { tab: CacheScopeTab; button: HTMLButtonElement; count: HTMLSpanElement }[] = (
  ['cache', 'local', 'session', 'extension'] as const
).map((tab) => ({
  tab,
  button: el<HTMLButtonElement>(`cache-tab-${tab}`),
  count: el<HTMLSpanElement>(`cache-tab-count-${tab}`),
}))

const cacheState = {
  tab: 'cache' as CacheScopeTab,
  loading: false,
  scanned: false,
  tabId: null as number | null,
  pageUrl: '',
  page: null as PageStorageScan | null,
  pageError: '',
  actionError: '',
  confirm: null as CacheConfirm | null,
  confirmReturn: null as string | null,
  query: '',
  typeFilter: 'all',
  expanded: new Set<string>(),
  scanSeq: 0,
  ext: {
    local: { available: true, entries: [], totalBytes: 0, error: '' } as ExtAreaState,
    session: { available: false, entries: [], totalBytes: 0, error: '' } as ExtAreaState,
  },
}

function cacheErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function cachePageError(error: unknown): string {
  const message = cacheErrorMessage(error)
  if (/Cannot access|chrome:\/\/|cannot be scripted|extensions gallery|Web Store|Missing host permission|Permission/i.test(message)) {
    return 'This page blocks script injection (browser-internal page, Web Store, PDF viewer, or missing host permission). Open a regular http(s) tab, then press Refresh.'
  }
  if (/No tab with id|tab.*closed|No active tab/i.test(message)) {
    return 'The active tab is no longer available. Switch to a tab, then press Refresh.'
  }
  return `Could not read the active tab: ${message.slice(0, 180)}`
}

function cacheMutationError(error: unknown): string {
  const message = cacheErrorMessage(error)
  if (/Cannot access|chrome:\/\/|cannot be scripted|extensions gallery|Web Store|Missing host permission|Permission/i.test(message)) {
    return 'This page blocks script injection or is no longer available. Reload the tab or switch to a regular http(s) page, then try again.'
  }
  if (/No tab with id|tab.*closed|No active tab/i.test(message)) {
    return 'The active tab is no longer available. Press Refresh to rescan.'
  }
  return message.slice(0, 180)
}

function extensionStorageArea(name: ExtAreaName): ExtensionStorageArea | null {
  if (name === 'local') return browser.storage.local as unknown as ExtensionStorageArea
  const storage = browser.storage as unknown as { session?: ExtensionStorageArea }
  return storage.session ?? null
}

async function loadExtensionArea(name: ExtAreaName): Promise<ExtAreaState> {
  const area = extensionStorageArea(name)
  if (!area) return { available: false, entries: [], totalBytes: 0, error: '' }
  try {
    const record = await area.get(null)
    const entries = storageEntriesFromRecord(record ?? {})
    return { available: true, entries, totalBytes: summarizeEntries(entries).totalBytes, error: '' }
  } catch (error) {
    return { available: true, entries: [], totalBytes: 0, error: cacheErrorMessage(error) }
  }
}

function makeEl<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text) node.textContent = text
  return node
}

function cacheIcon(name: string, size = 13): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('width', String(size))
  svg.setAttribute('height', String(size))
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('fill', 'none')
  svg.setAttribute('stroke', 'currentColor')
  svg.setAttribute('stroke-width', '2')
  svg.setAttribute('stroke-linecap', 'round')
  svg.setAttribute('stroke-linejoin', 'round')
  svg.setAttribute('aria-hidden', 'true')
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use')
  use.setAttribute('href', `#${name}`)
  svg.append(use)
  return svg
}

function setCacheText(node: Node, text: string): void {
  if (node.textContent !== text) node.textContent = text
}

// Re-renders rebuild the stage, so the clicked control is remembered by its data attributes
// and focused again once the new DOM exists.
function cacheActionSelector(action: string, scope?: string, key?: string): string {
  let selector = `button[data-cache-action="${action}"]`
  if (scope !== undefined) selector += `[data-scope="${scope}"]`
  if (key !== undefined) selector += `[data-key="${CSS.escape(key)}"]`
  return selector
}

function activeCacheActionSelector(): string | null {
  const active = document.activeElement
  if (!(active instanceof HTMLElement) || !ui.cacheStage.contains(active)) return null
  const action = active.dataset.cacheAction
  return action ? cacheActionSelector(action, active.dataset.scope, active.dataset.key) : null
}

function cacheEntryId(scope: CacheEntryScope, key: string): string {
  return `${scope}\u0000${key}`
}

function scopeTitle(scope: CacheEntryScope): string {
  if (scope === 'local') return 'localStorage'
  if (scope === 'session') return 'sessionStorage'
  return scope === 'ext-local' ? 'storage.local' : 'storage.session'
}

function parseEntryScope(value: string | undefined): CacheEntryScope | null {
  return value === 'local' || value === 'session' || value === 'ext-local' || value === 'ext-session' ? value : null
}

function extAreaName(scope: string | undefined): ExtAreaName | null {
  if (scope === 'local' || scope === 'ext-local') return 'local'
  if (scope === 'session' || scope === 'ext-session') return 'session'
  return null
}

function sameConfirm(current: CacheConfirm | null, wanted: CacheConfirm): boolean {
  if (!current || current.kind !== wanted.kind) return false
  if ('scope' in wanted && (!('scope' in current) || current.scope !== wanted.scope)) return false
  if ('key' in wanted && (!('key' in current) || current.key !== wanted.key)) return false
  return true
}

function cacheBanner(kind: 'error' | 'warn' | 'info', text: string): HTMLElement {
  const box = makeEl('div', `cache-banner is-${kind}`)
  box.append(cacheIcon(kind === 'info' ? 'i-info' : 'i-alert', 13), makeEl('span', '', text))
  return box
}

function cacheLoadingRow(): HTMLElement {
  const row = makeEl('div', 'cache-loading')
  const spinner = makeEl('span', 'cache-spinner')
  spinner.setAttribute('aria-hidden', 'true')
  row.append(spinner, makeEl('span', '', 'Scanning active tab and extension storage…'))
  return row
}

function cacheNoMatches(what: string): HTMLElement {
  const box = makeEl('div', 'cache-empty')
  box.append(makeEl('span', '', `No ${what} match your filters.`))
  const clear = makeEl('button', 'cache-mini-btn', 'Clear filters')
  clear.type = 'button'
  clear.dataset.cacheAction = 'clear-filters'
  box.append(clear)
  return box
}

function confirmRow(message: string, confirmLabel: string): HTMLElement {
  const row = makeEl('div', 'cache-confirm')
  row.append(makeEl('span', 'cache-confirm-text', message))
  const actions = makeEl('div', 'cache-confirm-actions')
  const confirm = makeEl('button', 'cache-btn is-danger-solid', confirmLabel)
  confirm.type = 'button'
  confirm.dataset.cacheAction = 'confirm'
  const cancel = makeEl('button', 'cache-btn', 'Cancel')
  cancel.type = 'button'
  cancel.dataset.cacheAction = 'cancel'
  actions.append(confirm, cancel)
  row.append(actions)
  return row
}

function cacheClearButton(label: string, action: string, scope?: string): HTMLButtonElement {
  const button = makeEl('button', 'cache-btn is-danger')
  button.type = 'button'
  button.dataset.cacheAction = action
  if (scope) button.dataset.scope = scope
  button.append(cacheIcon('i-trash', 12), document.createTextNode(label))
  return button
}

function cacheEntryText(scope: CacheEntryScope, key: string): string | null {
  if (scope === 'local' || scope === 'session') {
    const entry = cacheState.page?.[scope].entries.find((item) => item.key === key)
    return entry ? entry.value : null
  }
  const name: ExtAreaName = scope === 'ext-local' ? 'local' : 'session'
  const entry = cacheState.ext[name].entries.find((item) => item.key === key)
  return entry ? entry.text : null
}

function appendJsonTokens(container: HTMLElement, view: JsonStorageView): void {
  const fragment = document.createDocumentFragment()
  for (const token of view.tokens) {
    if (token.cls) {
      const span = document.createElement('span')
      span.className = token.cls
      span.textContent = token.text
      fragment.append(span)
    } else {
      fragment.append(document.createTextNode(token.text))
    }
  }
  container.append(fragment)
}

function buildValueCard(
  entry: StorageEntry,
  scope: CacheEntryScope,
  confirmSpec: CacheConfirm,
  truncated: boolean,
): HTMLElement {
  const id = cacheEntryId(scope, entry.key)
  const expanded = cacheState.expanded.has(id)
  const jsonView = jsonStorageView(entry.text)
  const canExpand = jsonView ? jsonStorageExpandable(jsonView) : needsExpansion(entry.text)
  const label = entry.key === '' ? '(empty key)' : entry.key
  const card = makeEl('div', 'cache-entry-card')
  const head = makeEl('div', 'cache-entry-head')
  const keyEl = makeEl('span', 'cache-entry-key', label)
  keyEl.title = entry.key
  const sizeEl = makeEl('span', 'cache-entry-size', formatByteSize(entry.size))
  sizeEl.title = `${entry.size} bytes`
  const del = makeEl('button', 'cache-icon-btn')
  del.type = 'button'
  del.title = `Delete ${label}`
  del.setAttribute('aria-label', `Delete ${label}`)
  del.dataset.cacheAction = 'ask-storage-delete'
  del.dataset.scope = scope
  del.dataset.key = entry.key
  del.append(cacheIcon('i-trash', 13))
  head.append(keyEl, sizeEl, del)
  card.append(head)

  if (jsonView) {
    const pre = makeEl('pre', 'cache-value-json')
    if (canExpand && !expanded) pre.classList.add('is-collapsed')
    appendJsonTokens(pre, jsonView)
    card.append(pre)
  } else if (expanded && canExpand) {
    card.append(makeEl('pre', 'cache-value-full', entry.text))
  } else {
    const preview = makeEl('div', 'cache-value-preview', previewValue(entry.text))
    if (!entry.text) preview.classList.add('is-empty')
    card.append(preview)
  }
  if (truncated) card.append(makeEl('p', 'cache-hint', 'Value was cut off while reading (over 500,000 characters).'))

  const tools = makeEl('div', 'cache-entry-tools')
  if (canExpand) {
    const toggle = makeEl('button', 'cache-mini-btn', expanded ? 'Hide full value' : 'Show full value')
    toggle.type = 'button'
    toggle.dataset.cacheAction = 'toggle-value'
    toggle.dataset.scope = scope
    toggle.dataset.key = entry.key
    tools.append(toggle)
  }
  const copy = makeEl('button', 'cache-mini-btn', 'Copy')
  copy.type = 'button'
  copy.dataset.cacheAction = 'copy-value'
  copy.dataset.scope = scope
  copy.dataset.key = entry.key
  tools.append(copy)
  card.append(tools)

  if (sameConfirm(cacheState.confirm, confirmSpec)) {
    card.append(confirmRow(`Delete ${label} from ${scopeTitle(scope)}?`, 'Delete'))
  }
  return card
}

function buildCacheBlock(cache: PageStorageScan['caches']['caches'][number], filtered = false): HTMLElement {
  const block = makeEl('div', 'cache-block')
  const head = makeEl('div', 'cache-block-head')
  const titles = makeEl('div', 'cache-block-titles')
  const label = cache.name === '' ? '(unnamed cache)' : cache.name
  const name = makeEl('span', 'cache-name', label)
  name.title = cache.name
  const declared = summarizeEntries(cache.entries).totalBytes
  const metaBits = [
    filtered ? `${cache.entries.length} of ${pluralize(cache.count, 'entry', 'entries')}` : pluralize(cache.count, 'entry', 'entries'),
  ]
  if (declared > 0) metaBits.push(`${formatByteSize(declared)} declared`)
  if (cache.truncated) metaBits.push(`first ${cache.entries.length} shown`)
  titles.append(name, makeEl('span', 'cache-meta', metaBits.join(' · ')))
  const del = makeEl('button', 'cache-icon-btn')
  del.type = 'button'
  del.title = `Delete cache ${label}`
  del.setAttribute('aria-label', `Delete cache ${label}`)
  del.dataset.cacheAction = 'ask-cache-delete'
  del.dataset.key = cache.name
  del.append(cacheIcon('i-trash', 13))
  head.append(titles, del)
  block.append(head)
  if (sameConfirm(cacheState.confirm, { kind: 'cache', key: cache.name })) {
    block.append(confirmRow(`Delete cache ${label} and all its cached requests?`, 'Delete'))
  }
  if (!cache.entries.length) {
    block.append(makeEl('p', 'cache-hint', 'No cached requests in this cache.'))
    return block
  }
  const list = makeEl('ol', 'cache-entries')
  for (const entry of cache.entries) {
    const row = makeEl('li', 'cache-entry')
    const methodText = (entry.method || 'GET').toUpperCase()
    const method = makeEl('span', 'cache-method', methodText)
    method.dataset.method = methodText
    const url = makeEl('span', 'cache-url', entry.url)
    url.title = entry.url
    row.append(method, url)
    if (entry.size > 0) row.append(makeEl('span', 'cache-entry-size', formatByteSize(entry.size)))
    list.append(row)
  }
  block.append(list)
  return block
}

function renderCacheStage(stage: HTMLElement): string {
  if (cacheState.actionError) stage.append(cacheBanner('error', cacheState.actionError))
  if (cacheState.pageError) {
    stage.append(cacheBanner('warn', cacheState.pageError))
    return ''
  }
  const page = cacheState.page
  if (!page) {
    stage.append(cacheBanner('info', 'Press Refresh to scan the active tab.'))
    return ''
  }
  const result = page.caches
  if (!result.supported) {
    stage.append(cacheBanner('warn', result.error || 'Cache Storage is unavailable on this page.'))
    return ''
  }
  if (result.error) {
    stage.append(cacheBanner('error', `Cache Storage could not be read: ${result.error}`))
    return ''
  }
  if (!result.caches.length) {
    stage.append(cacheBanner('info', 'No Cache Storage caches for this origin.'))
    return ''
  }
  if (sameConfirm(cacheState.confirm, { kind: 'cache-all' })) {
    const origin = page.origin && page.origin !== 'null' ? page.origin : originOfUrl(page.url) || 'this origin'
    stage.append(confirmRow(`Delete all ${pluralize(result.caches.length, 'cache')} for ${origin}?`, 'Clear all'))
  } else {
    const row = makeEl('div', 'cache-actions-row')
    row.append(makeEl('span', 'cache-hint', 'Cache Storage for this origin'))
    row.append(cacheClearButton('Clear all', 'ask-cache-clear'))
    stage.append(row)
  }
  const filter = filterCaches(result.caches, cacheState.query, cacheState.typeFilter)
  if (filter.active && !filter.caches.length) {
    stage.append(cacheNoMatches('cached requests'))
  } else {
    for (const cache of filter.caches) stage.append(buildCacheBlock(cache, filter.active))
  }
  return filter.active ? `${filter.matchedEntries} of ${filter.totalEntries} requests` : ''
}

function renderStorageStage(stage: HTMLElement, scope: ExtAreaName): string {
  if (cacheState.actionError) stage.append(cacheBanner('error', cacheState.actionError))
  if (cacheState.pageError) {
    stage.append(cacheBanner('warn', cacheState.pageError))
    return ''
  }
  const page = cacheState.page
  if (!page) {
    stage.append(cacheBanner('info', 'Press Refresh to scan the active tab.'))
    return ''
  }
  const area = page[scope]
  const storeName = scope === 'local' ? 'localStorage' : 'sessionStorage'
  if (!area.supported) {
    stage.append(cacheBanner('warn', area.error || `${storeName} is unavailable on this page.`))
    return ''
  }
  if (area.error) {
    stage.append(cacheBanner('error', `${storeName} could not be read: ${area.error}`))
    return ''
  }
  const entries = storageEntriesFromPage(area.entries)
  if (!entries.length) {
    stage.append(cacheBanner('info', `${storeName} is empty for this origin.`))
    return ''
  }
  if (sameConfirm(cacheState.confirm, { kind: 'page-clear', scope })) {
    stage.append(confirmRow(`Clear all ${pluralize(entries.length, 'key')} from ${storeName} for this origin?`, 'Clear all'))
  } else {
    const row = makeEl('div', 'cache-actions-row')
    row.append(makeEl('span', 'cache-hint', `${pluralize(entries.length, 'key')} in ${storeName}`))
    row.append(cacheClearButton('Clear all', 'ask-storage-clear', scope))
    stage.append(row)
  }
  const active = filtersActive()
  const filtered = filterStorageEntries(entries, cacheState.query, storageKindFilter())
  if (active && !filtered.length) {
    stage.append(cacheNoMatches('keys'))
  } else {
    const truncated = new Set(entries.filter((_, index) => area.entries[index]?.truncated === true))
    const list = makeEl('div', 'cache-list')
    for (const entry of filtered) {
      list.append(buildValueCard(entry, scope, { kind: 'page-item', scope, key: entry.key }, truncated.has(entry)))
    }
    stage.append(list)
  }
  return active ? `${filtered.length} of ${entries.length} keys` : ''
}

function renderExtensionStage(stage: HTMLElement): string {
  if (cacheState.actionError) stage.append(cacheBanner('error', cacheState.actionError))
  stage.append(
    cacheBanner(
      'warn',
      "This is MEA Toolkit's own extension storage (AI config and keys, chats, bookmarks, mail login, quick notes, capture state). Deleting it resets the toolkit, not the page.",
    ),
  )
  const active = filtersActive()
  const kind = storageKindFilter()
  let totalKeys = 0
  let matchedKeys = 0
  for (const name of ['local', 'session'] as const) {
    const area = cacheState.ext[name]
    const storeName = name === 'local' ? 'storage.local' : 'storage.session'
    const entryScope: CacheEntryScope = name === 'local' ? 'ext-local' : 'ext-session'
    const filtered = area.available ? filterStorageEntries(area.entries, cacheState.query, kind) : []
    if (area.available) {
      totalKeys += area.entries.length
      matchedKeys += filtered.length
    }
    const block = makeEl('div', 'cache-block')
    const head = makeEl('div', 'cache-block-head')
    const titles = makeEl('div', 'cache-block-titles')
    titles.append(makeEl('span', 'cache-name', storeName))
    const matchedBytes = summarizeEntries(filtered).totalBytes
    titles.append(
      makeEl(
        'span',
        'cache-meta',
        area.available
          ? active
            ? `${filtered.length} of ${pluralize(area.entries.length, 'key')} · ${formatByteSize(matchedBytes)}`
            : `${pluralize(area.entries.length, 'key')} · ${formatByteSize(area.totalBytes)}`
          : 'Unavailable',
      ),
    )
    head.append(titles)
    block.append(head)

    if (!area.available) {
      block.append(makeEl('p', 'cache-hint', `${storeName} is not available in this browser.`))
    } else if (area.error) {
      block.append(cacheBanner('error', `${storeName} could not be read: ${area.error}`))
    } else if (area.entries.length === 0) {
      block.append(makeEl('p', 'cache-hint', 'No keys stored.'))
    } else if (active && filtered.length === 0) {
      block.append(makeEl('p', 'cache-hint', 'No keys match your filters.'))
    } else {
      if (sameConfirm(cacheState.confirm, { kind: 'ext-clear', scope: name })) {
        block.append(confirmRow(`Clear all ${pluralize(area.entries.length, 'key')} from ${storeName}?`, 'Clear all'))
      } else {
        const row = makeEl('div', 'cache-actions-row')
        row.append(makeEl('span', 'cache-hint', `${pluralize(area.entries.length, 'key')} stored`))
        row.append(cacheClearButton('Clear all', 'ask-storage-clear', entryScope))
        block.append(row)
      }
      const list = makeEl('div', 'cache-list')
      for (const entry of filtered) {
        list.append(buildValueCard(entry, entryScope, { kind: 'ext-item', scope: name, key: entry.key }, false))
      }
      block.append(list)
    }
    stage.append(block)
  }
  return active ? `${matchedKeys} of ${totalKeys} keys` : ''
}

function cacheTabCount(tab: CacheScopeTab): string {
  if (!cacheState.scanned) return '—'
  if (tab === 'extension') {
    if (!cacheState.ext.local.available && !cacheState.ext.session.available) return '—'
    return String(cacheState.ext.local.entries.length + cacheState.ext.session.entries.length)
  }
  const page = cacheState.page
  if (!page) return '—'
  if (tab === 'cache') {
    return page.caches.supported && !page.caches.error ? String(page.caches.caches.length) : '—'
  }
  const area = page[tab]
  return area.supported && !area.error ? String(area.entries.length) : '—'
}

function cacheScopeSummary(tab: CacheScopeTab): { chip: string; size: string; sizeTitle: string } {
  if (!cacheState.scanned) return { chip: cacheState.loading ? 'Scanning…' : 'Not scanned', size: '', sizeTitle: '' }
  if (tab === 'extension') {
    const local = cacheState.ext.local
    const session = cacheState.ext.session
    if (!local.available && !session.available) {
      return { chip: 'Extension storage unavailable', size: '', sizeTitle: '' }
    }
    const summary = summarizeEntries([...local.entries, ...session.entries])
    return {
      chip: pluralize(summary.count, 'key'),
      size: formatByteSize(summary.totalBytes),
      sizeTitle: 'UTF-8 byte size of stored values',
    }
  }
  const page = cacheState.page
  if (!page) return { chip: 'Page unavailable', size: '', sizeTitle: '' }
  if (tab === 'cache') {
    const result = page.caches
    if (!result.supported) return { chip: 'Cache Storage unavailable', size: '', sizeTitle: '' }
    if (result.error) return { chip: 'Cache read failed', size: '', sizeTitle: '' }
    const summary = summarizeCaches(result.caches)
    return {
      chip: `${pluralize(summary.cacheCount, 'cache')} · ${pluralize(summary.entryCount, 'request')}`,
      size: summary.totalBytes > 0 ? `${formatByteSize(summary.totalBytes)} declared` : '',
      sizeTitle: 'Sum of Content-Length response headers; response bodies are not downloaded',
    }
  }
  const area = page[tab]
  const storeName = tab === 'local' ? 'localStorage' : 'sessionStorage'
  if (!area.supported || area.error) return { chip: `${storeName} unavailable`, size: '', sizeTitle: '' }
  const summary = summarizeEntries(storageEntriesFromPage(area.entries))
  return {
    chip: pluralize(summary.count, 'key'),
    size: formatByteSize(summary.totalBytes),
    sizeTitle: 'UTF-8 byte size of stored values',
  }
}

function renderCacheTarget(): void {
  const url = cacheState.pageUrl
  let origin = originOfUrl(url)
  if (!origin && cacheState.page?.origin && cacheState.page.origin !== 'null') origin = cacheState.page.origin
  if (!url) {
    const label = cacheState.loading
      ? 'Scanning…'
      : cacheState.tabId == null
        ? cacheState.scanned
          ? 'No active tab'
          : 'Not scanned'
        : 'Restricted or untitled tab'
    setCacheText(ui.cacheTargetOrigin, label)
    ui.cacheTargetOrigin.title = ''
    setCacheText(ui.cacheTargetUrl, '')
    ui.cacheTargetUrl.title = ''
  } else if (isRestrictedPageUrl(url)) {
    setCacheText(ui.cacheTargetOrigin, origin ? `Restricted · ${origin}` : 'Restricted page')
    ui.cacheTargetOrigin.title = url
    setCacheText(ui.cacheTargetUrl, url)
    ui.cacheTargetUrl.title = url
  } else {
    setCacheText(ui.cacheTargetOrigin, origin || 'Unknown origin')
    ui.cacheTargetOrigin.title = origin
    setCacheText(ui.cacheTargetUrl, url)
    ui.cacheTargetUrl.title = url
  }
  const dotState = cacheState.loading ? 'loading' : cacheState.page ? 'ok' : cacheState.pageError ? 'warn' : 'idle'
  ui.cacheTargetDot.dataset.state = dotState
}

function cacheFilterOptions(): { value: string; label: string }[] {
  if (cacheState.tab === 'cache') {
    const methods = cacheState.page?.caches.caches ? cacheEntryMethods(cacheState.page.caches.caches) : []
    return [{ value: 'all', label: 'All methods' }, ...methods.map((method) => ({ value: method, label: method }))]
  }
  return [
    { value: 'all', label: 'All types' },
    { value: 'json', label: 'JSON' },
    { value: 'text', label: 'Text' },
  ]
}

function storageKindFilter(): StorageValueFilter {
  return cacheState.typeFilter === 'json' || cacheState.typeFilter === 'text' ? cacheState.typeFilter : 'all'
}

function filtersActive(): boolean {
  return cacheState.query.trim() !== '' || cacheState.typeFilter !== 'all'
}

function renderCacheToolbar(): void {
  const options = cacheFilterOptions()
  if (!options.some((option) => option.value === cacheState.typeFilter)) cacheState.typeFilter = 'all'
  const signature = options.map((option) => `${option.value}\u0000${option.label}`).join('\u0001')
  if (ui.cacheTypeFilter.dataset.options !== signature) {
    ui.cacheTypeFilter.replaceChildren(...options.map((option) => new Option(option.label, option.value)))
    ui.cacheTypeFilter.dataset.options = signature
  }
  if (ui.cacheTypeFilter.value !== cacheState.typeFilter) ui.cacheTypeFilter.value = cacheState.typeFilter
  if (ui.cacheSearch.value !== cacheState.query) ui.cacheSearch.value = cacheState.query
  ui.cacheSearch.placeholder = cacheState.tab === 'cache' ? 'Search caches, URLs, methods…' : 'Search keys and values…'
  ui.cacheSearch.disabled = cacheState.loading
  ui.cacheTypeFilter.disabled = cacheState.loading
}

function renderCacheTools(focusSelector?: string | null): void {
  // undefined = remember whichever stage control was focused before the rebuild.
  const wantedFocus = focusSelector === undefined ? activeCacheActionSelector() : focusSelector
  renderCacheTarget()
  ui.cacheRefresh.disabled = cacheState.loading
  ui.cacheRefresh.classList.toggle('loading', cacheState.loading)
  setCacheText(ui.cacheRefreshLabel, cacheState.loading ? 'Scanning…' : 'Refresh')

  for (const item of cacheTabItems) {
    const selected = item.tab === cacheState.tab
    item.button.setAttribute('aria-selected', String(selected))
    item.button.tabIndex = selected ? 0 : -1
    setCacheText(item.count, cacheTabCount(item.tab))
  }
  ui.cachePanel.setAttribute('aria-labelledby', `cache-tab-${cacheState.tab}`)

  const summary = cacheScopeSummary(cacheState.tab)
  setCacheText(ui.cacheScopeChip, summary.chip)
  setCacheText(ui.cacheScopeSize, summary.size)
  ui.cacheScopeSize.title = summary.sizeTitle
  ui.cacheScopeSize.hidden = !summary.size
  renderCacheToolbar()

  const stage = ui.cacheStage
  if (cacheState.loading) {
    stage.replaceChildren(cacheLoadingRow())
    setCacheText(ui.cacheResultCount, '')
    ui.cacheResultCount.hidden = true
    return
  }
  stage.replaceChildren()
  let resultCount = ''
  if (cacheState.tab === 'cache') resultCount = renderCacheStage(stage)
  else if (cacheState.tab === 'local' || cacheState.tab === 'session') resultCount = renderStorageStage(stage, cacheState.tab)
  else resultCount = renderExtensionStage(stage)
  setCacheText(ui.cacheResultCount, resultCount)
  ui.cacheResultCount.hidden = !resultCount

  if (wantedFocus) {
    const target = stage.querySelector<HTMLElement>(wantedFocus)
    if (target) target.focus({ preventScroll: true })
    else if (cacheState.confirm) stage.querySelector<HTMLElement>('button[data-cache-action="cancel"]')?.focus({ preventScroll: true })
    else cacheTabItems.find((item) => item.tab === cacheState.tab)?.button.focus({ preventScroll: true })
  }
}

function setCacheTab(tab: CacheScopeTab, focus = false): void {
  cacheState.tab = tab
  cacheState.typeFilter = 'all'
  cacheState.confirm = null
  cacheState.confirmReturn = null
  cacheState.actionError = ''
  renderCacheTools()
  if (focus) cacheTabItems.find((item) => item.tab === tab)?.button.focus()
}

async function refreshCacheTools(): Promise<void> {
  const seq = ++cacheState.scanSeq
  cacheState.loading = true
  cacheState.confirm = null
  cacheState.confirmReturn = null
  cacheState.actionError = ''
  cacheState.pageError = ''
  renderCacheTools()

  let tabId: number | null = null
  let tabUrl = ''
  try {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true })
    tabId = tab?.id ?? null
    tabUrl = tab?.url ?? ''
  } catch (error) {
    if (seq !== cacheState.scanSeq) return
    cacheState.loading = false
    cacheState.scanned = true
    cacheState.tabId = null
    cacheState.pageUrl = ''
    cacheState.page = null
    cacheState.pageError = `Could not read the active tab: ${cacheErrorMessage(error)}`
    renderCacheTools()
    return
  }
  if (seq !== cacheState.scanSeq) return
  cacheState.tabId = tabId
  cacheState.pageUrl = tabUrl

  const [localExt, sessionExt] = await Promise.all([loadExtensionArea('local'), loadExtensionArea('session')])
  if (seq !== cacheState.scanSeq) return
  cacheState.ext.local = localExt
  cacheState.ext.session = sessionExt

  cacheState.page = null
  if (tabId == null) {
    cacheState.pageError = 'No active tab found in this window.'
  } else if (isRestrictedPageUrl(tabUrl)) {
    cacheState.pageError = 'This browser-internal or restricted page cannot be inspected. Switch to a regular http(s) tab, then press Refresh.'
  } else {
    try {
      const [result] = await browser.scripting.executeScript({ target: { tabId }, func: scanPageStorage })
      if (seq !== cacheState.scanSeq) return
      const value = result?.result as PageStorageScan | undefined
      if (!value || typeof value !== 'object' || !value.caches || !value.local || !value.session) {
        cacheState.pageError = 'The page did not return storage data. Press Refresh to try again.'
      } else {
        cacheState.page = value
      }
    } catch (error) {
      if (seq !== cacheState.scanSeq) return
      cacheState.pageError = cachePageError(error)
    }
  }
  if (seq !== cacheState.scanSeq) return
  cacheState.loading = false
  cacheState.scanned = true
  renderCacheTools()
}

async function confirmCacheAction(): Promise<void> {
  const pending = cacheState.confirm
  if (!pending) return
  cacheState.confirm = null
  cacheState.confirmReturn = null
  cacheState.actionError = ''

  if (pending.kind === 'cache-all' || pending.kind === 'cache') {
    const tabId = cacheState.tabId
    if (tabId == null) {
      cacheState.actionError = 'No active tab to modify.'
      renderCacheTools()
      return
    }
    try {
      if (pending.kind === 'cache') {
        const [result] = await browser.scripting.executeScript({
          target: { tabId },
          func: deletePageCache,
          args: [pending.key],
        })
        const out = result?.result as { ok?: boolean; error?: string } | undefined
        if (!out?.ok) throw new Error(out?.error || 'The cache could not be deleted.')
      } else {
        const [result] = await browser.scripting.executeScript({ target: { tabId }, func: clearPageCaches })
        const out = result?.result as { ok?: boolean; error?: string } | undefined
        if (!out?.ok) throw new Error(out?.error || 'Caches could not be cleared.')
      }
    } catch (error) {
      cacheState.actionError = `Cache change failed: ${cacheMutationError(error)}`
      renderCacheTools()
      return
    }
    await refreshCacheTools()
    ui.cacheStatus.textContent = pending.kind === 'cache' ? 'Cache deleted.' : 'All caches cleared.'
    return
  }

  if (pending.kind === 'page-clear' || pending.kind === 'page-item') {
    const tabId = cacheState.tabId
    if (tabId == null) {
      cacheState.actionError = 'No active tab to modify.'
      renderCacheTools()
      return
    }
    const storeName = pending.scope === 'local' ? 'localStorage' : 'sessionStorage'
    try {
      if (pending.kind === 'page-clear') {
        const [result] = await browser.scripting.executeScript({
          target: { tabId },
          func: clearPageStorage,
          args: [pending.scope],
        })
        const out = result?.result as { ok?: boolean; error?: string } | undefined
        if (!out?.ok) throw new Error(out?.error || `Could not clear ${storeName}.`)
      } else {
        const [result] = await browser.scripting.executeScript({
          target: { tabId },
          func: deletePageStorageItem,
          args: [pending.scope, pending.key],
        })
        const out = result?.result as { ok?: boolean; error?: string } | undefined
        if (!out?.ok) throw new Error(out?.error || `Could not delete the ${storeName} item.`)
      }
    } catch (error) {
      cacheState.actionError = `Page storage change failed: ${cacheMutationError(error)}`
      renderCacheTools()
      return
    }
    await refreshCacheTools()
    ui.cacheStatus.textContent = pending.kind === 'page-clear' ? `${storeName} cleared.` : 'Item deleted.'
    return
  }

  const area = extensionStorageArea(pending.scope)
  const storeName = pending.scope === 'local' ? 'storage.local' : 'storage.session'
  if (!area) {
    cacheState.actionError = `${storeName} is not available in this browser.`
    renderCacheTools()
    return
  }
  try {
    if (pending.kind === 'ext-clear') await area.clear()
    else await area.remove(pending.key)
  } catch (error) {
    cacheState.actionError = `Extension storage change failed: ${cacheErrorMessage(error)}`
    renderCacheTools()
    return
  }
  cacheState.ext[pending.scope] = await loadExtensionArea(pending.scope)
  renderCacheTools()
  ui.cacheStatus.textContent = pending.kind === 'ext-clear' ? `${storeName} cleared.` : 'Extension key deleted.'
}

async function copyCacheValue(button: HTMLButtonElement, scope: CacheEntryScope, key: string): Promise<void> {
  const text = cacheEntryText(scope, key)
  if (text == null) return
  try {
    await navigator.clipboard.writeText(text)
    button.classList.add('done')
    button.textContent = 'Copied'
    ui.cacheStatus.textContent = 'Value copied to clipboard.'
    window.setTimeout(() => {
      if (!button.isConnected) return
      button.classList.remove('done')
      button.textContent = 'Copy'
    }, 1200)
  } catch {
    cacheState.actionError = 'Clipboard is unavailable. Copy failed.'
    renderCacheTools()
  }
}

renderCacheTools()

function removeShot(id: string): void {
  shots = shots.filter((shot) => shot.id !== id)
  renderShots()
  if (!shots.length) void browser.storage.local.remove(SHOT_EDIT_KEY)
  updatePreview()
}

function formatDuration(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

function formatBytes(bytes: number): string {
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.round(bytes / 1024)} KB`
}

function setRecordStatus(text: string, error = false): void {
  ui.recordStatus.hidden = !text
  ui.recordStatus.textContent = text
  ui.recordStatus.classList.toggle('error', error)
}

function renderVideo(): void {
  const active = video !== null
  ui.record.classList.toggle('recording', active)
  ui.recordLabel.textContent = active ? 'Stop Recording' : 'Record Screen'
  ui.recordTime.hidden = !active
  if (video) ui.recordTime.textContent = formatDuration(Date.now() - video.startedAt)

  if (active && videoTimer === null) {
    videoTimer = window.setInterval(renderVideo, 1000)
  } else if (!active && videoTimer !== null) {
    clearInterval(videoTimer)
    videoTimer = null
  }
}

function renderClip(): void {
  const has = clip !== null
  ui.recordCard.hidden = !has
  if (clip) {
    if (ui.recordPreview.src !== clip.url) ui.recordPreview.src = clip.url
    const format = (clip.filename.split('.').pop() ?? 'webm').toUpperCase()
    ui.recordMeta.textContent = `${format} • ${formatBytes(clip.bytes)} • ${formatDuration(clip.durationMs)}`
    renderPlayer()
    return
  }
  ui.recordPreview.pause()
  ui.recordPreview.removeAttribute('src')
  ui.recordPreview.load()
  renderPlayer()
}

function playerSeconds(): number {
  const duration = ui.recordPreview.duration
  // MediaRecorder clips can report Infinity until they are played through.
  return Number.isFinite(duration) && duration > 0 ? duration : (clip?.durationMs ?? 0) / 1000
}

function renderPlayer(): void {
  const player = ui.recordPreview
  const total = playerSeconds()
  const current = Math.min(player.currentTime || 0, total)
  ui.playVideo.classList.toggle('playing', !player.paused)
  ui.playVideo.setAttribute('aria-label', player.paused ? 'Play' : 'Pause')
  ui.timeVideo.textContent = `${formatDuration(current * 1000)} / ${formatDuration(total * 1000)}`
  ui.seekVideo.value = String(total > 0 ? Math.round((current / total) * 1000) : 0)
}

function togglePlay(): void {
  if (!clip) return
  if (ui.recordPreview.paused) void ui.recordPreview.play().catch(() => undefined)
  else ui.recordPreview.pause()
}

function seekVideo(): void {
  const total = playerSeconds()
  if (!clip || total === 0) return
  ui.recordPreview.currentTime = (Number(ui.seekVideo.value) / 1000) * total
}

async function syncVideo(): Promise<void> {
  try {
    const response = (await browser.runtime.sendMessage({ type: 'qa:video-state' })) as VideoResponse
    video = response?.ok ? response.state ?? null : null
    clip = response?.ok ? response.clip ?? null : null
  } catch {
    video = null
    clip = null
  }
  renderVideo()
  renderClip()
}

async function toggleVideo(): Promise<void> {
  if (video) {
    ui.record.disabled = true
    setRecordStatus('Preparing preview…')
    try {
      const response = (await browser.runtime.sendMessage({ type: 'qa:video-stop' })) as VideoResponse
      video = null
      if (response?.ok && response.clip) {
        clip = response.clip
        setRecordStatus('')
      } else {
        setRecordStatus(response?.error ?? 'The recording could not be saved', true)
      }
    } catch {
      video = null
      setRecordStatus('The recording could not be saved', true)
    } finally {
      ui.record.disabled = false
      renderVideo()
      renderClip()
    }
    return
  }

  if (clip) {
    setRecordStatus('Remove the current video before recording again.', true)
    return
  }

  ui.record.disabled = true
  setRecordStatus('Choose the browser window to record…')
  try {
    const response = (await browser.runtime.sendMessage({
      type: 'qa:video-start',
      payload: { pick: true },
    })) as VideoResponse
    if (response?.ok && response.state) {
      video = response.state
      clip = null
      setRecordStatus('')
    } else if (response?.cancelled) {
      setRecordStatus('Screen selection cancelled')
    } else {
      setRecordStatus(response?.error ?? 'The recorder did not start', true)
    }
  } catch (error) {
    setRecordStatus(
      error instanceof Error ? `Recording failed: ${error.message}` : 'The recorder did not start',
      true,
    )
  } finally {
    ui.record.disabled = false
    renderVideo()
    renderClip()
  }
}

async function openFullscreenVideo(): Promise<void> {
  if (!clip) return
  // Side panels cannot enter the Fullscreen API, so the clip opens in a tab.
  try {
    await browser.tabs.create({ url: clip.url })
  } catch {
    setRecordStatus('The video could not be opened in a new tab', true)
  }
}

async function downloadVideo(): Promise<void> {
  if (!clip) return
  const filename = clip.filename
  ui.downloadVideo.disabled = true
  try {
    const response = (await browser.runtime.sendMessage({ type: 'qa:video-download' })) as VideoResponse
    if (response?.ok) {
      setRecordStatus(`Downloaded ${filename}`)
    } else {
      setRecordStatus(response?.error ?? 'The video could not be downloaded', true)
    }
  } catch {
    setRecordStatus('The video could not be downloaded', true)
  } finally {
    ui.downloadVideo.disabled = false
  }
}

async function removeVideo(): Promise<void> {
  ui.removeVideo.disabled = true
  clip = null
  renderClip()
  setRecordStatus('')
  try {
    await browser.runtime.sendMessage({ type: 'qa:video-discard' })
  } catch {
    // preview is already cleared
  } finally {
    ui.removeVideo.disabled = false
  }
}

async function copyRichText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.write([
      new ClipboardItem({
        'text/plain': new Blob([clipboardText(text)], { type: 'text/plain' }),
        'text/html': new Blob([clipboardHtml(text)], { type: 'text/html' }),
      }),
    ])
    return true
  } catch {
    try {
      await navigator.clipboard.writeText(clipboardText(text))
      return true
    } catch {
      return false // clipboard may be unavailable
    }
  }
}

// Native copies from a textarea omit HTML, which some editors require. Pasting
// through Windows Notes adds an HTML flavour, so do the same before the
// browser writes the selection.
function addRichCopy(area: HTMLTextAreaElement): void {
  area.addEventListener('copy', (event) => {
    const clipboard = event.clipboardData
    if (!clipboard) return
    const text = area.value.slice(area.selectionStart ?? 0, area.selectionEnd ?? 0)
    if (!text) return
    clipboard.setData('text/plain', clipboardText(text))
    clipboard.setData('text/html', clipboardHtml(text))
    // The default action would replace the data with plain text only.
    event.preventDefault()
  })
}

async function copyReport(): Promise<void> {
  if (!(await copyRichText(ui.preview.textContent ?? ''))) {
    ui.copyLabel.textContent = 'Copy failed'
    window.setTimeout(() => (ui.copyLabel.textContent = 'Copy'), 1800)
    return
  }
  ui.copy.classList.add('done')
  ui.copyLabel.textContent = 'Copied'
  window.setTimeout(() => {
    ui.copy.classList.remove('done')
    ui.copyLabel.textContent = 'Copy'
  }, 1500)
}

async function copyEmail(): Promise<void> {
  const email = ui.email.textContent ?? ''
  if (!email || email === '-') return
  try {
    await navigator.clipboard.writeText(email)
    ui.copyEmail.classList.add('done')
    window.setTimeout(() => ui.copyEmail.classList.remove('done'), 1200)
  } catch {
    // clipboard may be unavailable
  }
}

async function copyAutoName(): Promise<void> {
  const name = ui.autoPrefix.value.trim()
  if (!name) return
  try {
    await navigator.clipboard.writeText(name)
    ui.autoCopy.classList.add('done')
    window.setTimeout(() => ui.autoCopy.classList.remove('done'), 1200)
  } catch {
    // clipboard may be unavailable
  }
}

async function removeStep(index: number): Promise<void> {
  if (!current) return
  current = { ...current, steps: current.steps.filter((_, i) => i !== index) }
  render()
  try {
    await browser.runtime.sendMessage({ type: 'qa:step-remove', payload: { index } })
  } catch {
    // step is already hidden locally
  }
}

async function clearSteps(): Promise<void> {
  if (!current) return
  current = { ...current, steps: [] }
  render()
  try {
    await browser.runtime.sendMessage({ type: 'qa:steps-clear' })
  } catch {
    // steps are already hidden locally
  }
}

async function clearForm(): Promise<void> {
  ui.title.form?.reset()
  if (current) current = { ...current, steps: [], console: [] }
  render()
  try {
    await browser.runtime.sendMessage({ type: 'qa:clear' })
  } catch {
    // evidence is still cleared locally
  }
}

async function setRecording(active: boolean): Promise<void> {
  // Pin Stop to the tab that Start recorded, so switching tabs mid-run (or the
  // console tab taking focus) does not read an empty record.
  const target = active ? null : recordTab
  try {
    const response = (await browser.runtime.sendMessage({
      type: 'qa:record',
      payload: {
        active,
        ...(target != null ? { tabId: target } : {}),
      },
    })) as RecordResponse
    if (!response?.ok) {
      alert(response?.error ?? 'Recording could not be started')
      return
    }
    if (active) recordTab = response.tabId
    if (current) current = { ...current, recording: active }
  } catch (error) {
    alert(String(error))
    return
  }
  if (active) {
    renderRecording()
    return
  }
  await refresh(target)
  recordTab = null
}

async function copyShot(shot: Shot, button: HTMLButtonElement): Promise<void> {
  const blob = await (await fetch(shot.dataUrl)).blob()
  try {
    await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })])
  } catch {
    alert('Copy failed. Use Download instead.')
    return
  }
  button.classList.add('done')
  window.setTimeout(() => {
    button.classList.remove('done')
  }, 1500)
}

ui.capture.addEventListener('click', (event) => {
  // An inner button click must not toggle the summary it sits in.
  event.preventDefault()
  event.stopPropagation()
  void refreshMeta()
})
ui.copyEmail.addEventListener('click', () => void copyEmail())
ui.jarvisRefresh.addEventListener('click', (event) => {
  // Refresh sits inside the summary, so it must not toggle the section.
  event.preventDefault()
  event.stopPropagation()
  jarvisRequested = true
  void loadJarvisTasks(true)
})
ui.jarvisTicket.addEventListener('toggle', () => {
  if (ui.jarvisTicket.open) jarvisMotion.playDealIn()
})
ui.jarvisStats.addEventListener('click', (event) => {
  const target = event.target
  if (!(target instanceof Element)) return
  const button = target.closest<HTMLButtonElement>('.jarvis-stat[data-filter]')
  if (!button) return
  jarvisFilter = button.dataset.filter ?? 'total'
  // Every filter switch starts the Total Tasks preview over.
  jarvisShowAll = false
  // Tapping Waiting again (or any stat card) drops the sub-filter: Waiting doubles as All.
  jarvisSubFilter = ''
  renderJarvis()
})
ui.jarvisLoadAll.addEventListener('click', () => {
  jarvisShowAll = true
  renderJarvis()
})
ui.jarvisSubfilters.addEventListener('click', (event) => {
  const target = event.target
  if (!(target instanceof Element)) return
  const button = target.closest<HTMLButtonElement>('[data-status]')
  if (!button) return
  const status = button.dataset.status ?? ''
  // Clicking the active badge drops back to the whole Waiting group.
  jarvisSubFilter = jarvisSubFilter === status ? '' : status
  renderJarvis()
})
ui.jarvisSearch.addEventListener('input', () => {
  jarvisQuery = ui.jarvisSearch.value
  renderJarvis()
})
ui.jarvisOpen.addEventListener('click', () => {
  void browser.tabs.create({ url: JARVIS_BASE })
})
ui.mailFetch.addEventListener('click', () => {
  if (mailBusy) void cancelMail()
  else void loadMail()
})
ui.mailClear.addEventListener('click', (event) => {
  event.preventDefault()
  event.stopPropagation()
  mailMails = []
  mailSelected = ''
  ui.mailList.replaceChildren()
  renderMailList()
  renderMailDetail(null)
  setMailStatus('', false)
})
ui.mailLogin.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter') return
  event.preventDefault()
  void loadMail()
})
ui.mailList.addEventListener('click', (event) => {
  const target = event.target
  if (!(target instanceof Element)) return
  const button = target.closest<HTMLButtonElement>('.mail-item')
  const id = button?.dataset.id
  if (!id) return
  mailSelected = id
  renderMailList()
  void loadMail(id)
})
ui.mailCodes.addEventListener('click', (event) => {
  const target = event.target
  if (!(target instanceof Element)) return
  const button = target.closest<HTMLButtonElement>('.mail-code')
  if (button) void copyCode(button)
})
ui.mailOpen.addEventListener('click', () => {
  const login = cleanLogin(ui.mailLogin.value)
  void browser.tabs.create({ url: login ? inboxUrl(login) : 'https://yopmail.com/en/' })
})
ui.mailClient.addEventListener('click', () => void openMailClient())
ui.openStaging.addEventListener('click', () => {
  void browser.tabs.create({ url: 'https://staging.linkreator.id' })
})
ui.openProduction.addEventListener('click', () => {
  void browser.tabs.create({ url: 'https://linkreator.id' })
})
// Sit inside <summary>; keep clicks from toggling the card.
ui.tiksmartCapture.addEventListener('click', (event) => {
  event.preventDefault()
  event.stopPropagation()
  void loadTiksmart()
})
ui.tiksmartOpenStaging.addEventListener('click', () => {
  void browser.tabs.create({ url: 'https://staging.tiksmart.ai' })
})
ui.tiksmartOpenProduction.addEventListener('click', () => {
  void browser.tabs.create({ url: 'https://tiksmart.ai' })
})
ui.shot.addEventListener('click', () => void takeShot())
ui.openEditor.addEventListener('click', () => void openStandaloneEditor())
ui.openNotes.addEventListener('click', () => void openNotesPage())
ui.openHtmlViewer.addEventListener('click', () => void openHtmlViewerPage())
ui.openVisualCompare.addEventListener('click', () => void openVisualComparePage())
ui.compareShots.addEventListener('click', () => void compareRecentShots())
ui.record.addEventListener('click', () => void toggleVideo())
ui.brandTabLinkreator.addEventListener('click', () => setBrand('linkreator'))
ui.brandTabTiksmart.addEventListener('click', () => setBrand('tiksmart'))
ui.brandTabJarvis.addEventListener('click', () => {
  setBrand('jarvis')
  jarvisMotion.playDealIn()
})
ui.openAi.addEventListener('click', () => showAi(true))
ui.aiBack.addEventListener('click', () => showAi(false))
ui.aiNew.addEventListener('click', newAiChat)
ui.aiHistory.addEventListener('click', () => {
  const open = ui.aiHistoryList.hidden
  if (open) renderAiHistory()
  ui.aiHistoryList.hidden = !open
  ui.aiHistory.setAttribute('aria-expanded', String(open))
})
ui.aiForm.addEventListener('submit', (event) => {
  event.preventDefault()
  if (aiStreaming) {
    aiAbort?.abort()
    return
  }
  void sendAi()
})
ui.aiInput.addEventListener('input', syncAiSend)
ui.aiAttach.addEventListener('click', () => ui.aiFile.click())
ui.aiFile.addEventListener('change', () => void addAiFiles(ui.aiFile.files))
// Pasted images arrive as clipboard files; keep normal text paste untouched.
ui.aiInput.addEventListener('paste', (event) => {
  const files = Array.from(event.clipboardData?.files ?? [])
  if (!files.length) return
  event.preventDefault()
  void addAiFiles(files)
})
ui.aiInput.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return
  event.preventDefault()
  void sendAi()
})
ui.aiSave.addEventListener('click', () => void saveAiSettings())
ui.aiUsageRefresh.addEventListener('click', () => void loadAiUsage())
ui.aiModelsRefresh.addEventListener('click', () => void loadAiModels())
ui.aiPlan.addEventListener('change', () => {
  aiKeys[aiProvider] = aiKey
  aiModelsByProvider[aiProvider] = aiModel
  aiProvider = aiProviderFrom(ui.aiPlan.value)
  aiKey = aiKeys[aiProvider] ?? ''
  aiModel = aiModelsByProvider[aiProvider] ?? aiDefaultModel(aiProvider)
  aiModelPrices = {}
  aiReasoning = {}
  ui.aiKey.value = aiKey
  aiModelQuery = ''
  aiModelImagesOnly = false
  aiModelSort = ''
  ui.aiModelSearch.value = ''
  ui.aiModelSort.value = ''
  ui.aiModelImages.setAttribute('aria-pressed', 'false')
  renderAiProvider()
  aiModels = []
  aiModelsLoaded = false
  renderAiModels()
  showAiModelMenu(false)
  void loadAiUsage()
  void saveAi()
  void loadAiModels()
})
ui.aiModelSearch.addEventListener('input', () => {
  aiModelQuery = ui.aiModelSearch.value
  renderAiModels()
})
ui.aiEffort.addEventListener('change', () => {
  aiEfforts[aiEffortKey()] = ui.aiEffort.value
  void saveAi()
})
ui.aiModelImages.addEventListener('click', () => {
  aiModelImagesOnly = !aiModelImagesOnly
  ui.aiModelImages.setAttribute('aria-pressed', String(aiModelImagesOnly))
  renderAiModels()
})
ui.aiModelSort.addEventListener('change', () => {
  aiModelSort = ui.aiModelSort.value as AiModelSort
  renderAiModels()
})
ui.aiModelSearch.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    focusAiModelOption(
      ui.aiModelList.querySelector<HTMLElement>('[role="option"][tabindex="0"]') ??
        ui.aiModelList.querySelector<HTMLElement>('[role="option"]'),
    )
    return
  }
  if (event.key !== 'Escape') return
  event.preventDefault()
  showAiModelMenu(false)
  ui.aiModelToggle.focus()
})
ui.aiModelList.addEventListener('keydown', (event) => {
  const key = event.key
  if (key !== 'ArrowDown' && key !== 'ArrowUp' && key !== 'Home' && key !== 'End') return
  const options = [...ui.aiModelList.querySelectorAll<HTMLElement>('[role="option"]')]
  const current = options.indexOf(document.activeElement as HTMLElement)
  const next = aiModelNavIndex(current, options.length, key)
  if (next == null) return
  event.preventDefault()
  focusAiModelOption(options[next])
})
ui.aiModelToggle.addEventListener('click', () => showAiModelMenu(ui.aiModelMenu.hidden !== false))
document.addEventListener('click', (event) => {
  if (ui.aiModelMenu.hidden) return
  const target = event.target
  if (!(target instanceof Node)) return
  if (ui.aiModelMenu.contains(target) || ui.aiModelToggle.contains(target)) return
  showAiModelMenu(false)
})
document.addEventListener('keydown', (event) => {
  // Escape during IME composition cancels the candidate list, not the page.
  if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return
  if (!closeTopLayer()) return
  event.preventDefault()
})
ui.viewMobile.addEventListener('click', () => void openDevicePreview())
ui.openDoku.addEventListener('click', () => showDoku(true))
ui.dokuBack.addEventListener('click', () => showDoku(false))
ui.openConsole.addEventListener('click', () => {
  // Resolve the tab the user is looking at first, so the console opens on the
  // DOKU tab instead of a stale Linkreator tab id.
  void refresh().finally(() => showConsole(true))
})
ui.consoleBack.addEventListener('click', () => showConsole(false))
ui.openBookmarks.addEventListener('click', () => showBookmarks(true))
ui.bookmarksBack.addEventListener('click', () => showBookmarks(false))
ui.openItTools.addEventListener('click', () => showItTools(true))
ui.itToolsBack.addEventListener('click', () => showItTools(false))
ui.openPerformance.addEventListener('click', () => showPerformance(true))
ui.performanceBack.addEventListener('click', () => showPerformance(false))
ui.openCache.addEventListener('click', () => showCache(true))
ui.cacheBack.addEventListener('click', () => showCache(false))
// Generate Products + Payment Simulator: shared glass spotlight/pulse (no tilt on buttons).
if (ui.genOpen.parentElement) {
  wireGlassMotion({
    root: ui.genOpen.parentElement,
    cardSelector: '#gen-open, #open-doku',
    tiltSelector: '.glass-no-tilt',
    pulseSelector: '#gen-open, #open-doku',
  })
}
ui.itCounterInput.addEventListener('input', renderItCount)
ui.itRandomGenerate.addEventListener('click', generateItString)
ui.itRandomCopy.addEventListener('click', () => void copyItString())
ui.itJsonOpenPage.addEventListener('click', () => void openJsonFormatterPage())
ui.cacheRefresh.addEventListener('click', () => void refreshCacheTools())
ui.cacheSearch.addEventListener('input', () => {
  cacheState.query = ui.cacheSearch.value
  renderCacheTools(null)
})
ui.cacheTypeFilter.addEventListener('change', () => {
  cacheState.typeFilter = ui.cacheTypeFilter.value
  renderCacheTools(null)
})
for (const item of cacheTabItems) {
  item.button.addEventListener('click', () => setCacheTab(item.tab))
}
ui.cacheTabs.addEventListener('keydown', (event) => {
  const current = cacheTabItems.findIndex((item) => item.button === document.activeElement)
  if (current < 0) return
  const last = cacheTabItems.length - 1
  let next = -1
  if (event.key === 'ArrowRight') next = current === last ? 0 : current + 1
  else if (event.key === 'ArrowLeft') next = current === 0 ? last : current - 1
  else if (event.key === 'Home') next = 0
  else if (event.key === 'End') next = last
  if (next < 0) return
  event.preventDefault()
  const target = cacheTabItems[next]
  if (target) setCacheTab(target.tab, true)
})
ui.cacheStage.addEventListener('click', (event) => {
  const target = event.target
  if (!(target instanceof Element)) return
  const button = target.closest<HTMLButtonElement>('button[data-cache-action]')
  if (!button || button.disabled) return
  const action = button.dataset.cacheAction ?? ''
  const key = button.dataset.key
  const scope = parseEntryScope(button.dataset.scope)
  switch (action) {
    case 'confirm':
      void confirmCacheAction()
      break
    case 'cancel': {
      const back = cacheState.confirmReturn
      cacheState.confirm = null
      cacheState.confirmReturn = null
      renderCacheTools(back)
      break
    }
    case 'ask-cache-clear':
      cacheState.confirm = { kind: 'cache-all' }
      cacheState.confirmReturn = cacheActionSelector('ask-cache-clear')
      cacheState.actionError = ''
      renderCacheTools()
      break
    case 'ask-cache-delete':
      if (key === undefined) return
      cacheState.confirm = { kind: 'cache', key }
      cacheState.confirmReturn = cacheActionSelector('ask-cache-delete', undefined, key)
      cacheState.actionError = ''
      renderCacheTools()
      break
    case 'ask-storage-delete': {
      if (!scope || key === undefined) return
      cacheState.confirm =
        scope === 'local' || scope === 'session'
          ? { kind: 'page-item', scope, key }
          : { kind: 'ext-item', scope: scope === 'ext-local' ? 'local' : 'session', key }
      cacheState.confirmReturn = cacheActionSelector('ask-storage-delete', scope, key)
      cacheState.actionError = ''
      renderCacheTools()
      break
    }
    case 'ask-storage-clear': {
      const name = extAreaName(button.dataset.scope)
      if (!name) return
      cacheState.confirm =
        scope === 'local' || scope === 'session'
          ? { kind: 'page-clear', scope: scope }
          : { kind: 'ext-clear', scope: name }
      cacheState.confirmReturn = cacheActionSelector('ask-storage-clear', scope ?? undefined)
      cacheState.actionError = ''
      renderCacheTools()
      break
    }
    case 'toggle-value': {
      if (!scope || key === undefined) return
      const id = cacheEntryId(scope, key)
      if (cacheState.expanded.has(id)) cacheState.expanded.delete(id)
      else cacheState.expanded.add(id)
      renderCacheTools()
      break
    }
    case 'copy-value': {
      if (!scope || key === undefined) return
      void copyCacheValue(button, scope, key)
      break
    }
    case 'clear-filters':
      cacheState.query = ''
      cacheState.typeFilter = 'all'
      renderCacheTools(null)
      ui.cacheSearch.focus()
      break
  }
})
// The header chip stays reachable on every overlay, so close whatever page is open before showing IT Tools.
function closePagesForClock(): void {
  if (!ui.aiPage.hidden) showAi(false)
  if (!ui.genPage.hidden) showGenerator(false)
  if (!ui.bookmarksPage.hidden) showBookmarks(false)
  if (!ui.performancePage.hidden) showPerformance(false, false)
  if (!ui.cachePage.hidden) showCache(false, false)
  if (!ui.consolePage.hidden) showConsole(false)
  if (!ui.dokuPage.hidden) showDoku(false)
}

function openClockFromChip(): void {
  const info = clockChipInfo(stopwatch, clockTimer, clockNow())
  const target: ClockTab = info?.kind === 'timer' ? 'timer' : info?.kind === 'stopwatch' ? 'stopwatch' : 'timer'
  if (ui.itToolsPage.hidden) {
    closePagesForClock()
    showItTools(true)
  }
  setClockTab(target, true)
}
ui.clockChip.addEventListener('click', openClockFromChip)
for (const item of clockTabItems) {
  item.button.addEventListener('click', () => setClockTab(item.tab))
}
ui.clockTabs.addEventListener('keydown', (event) => {
  const current = clockTabItems.findIndex((item) => item.button === document.activeElement)
  if (current < 0) return
  const last = clockTabItems.length - 1
  let next = -1
  if (event.key === 'ArrowRight') next = current === last ? 0 : current + 1
  else if (event.key === 'ArrowLeft') next = current === 0 ? last : current - 1
  else if (event.key === 'Home') next = 0
  else if (event.key === 'End') next = last
  if (next < 0) return
  event.preventDefault()
  const target = clockTabItems[next]
  if (target) setClockTab(target.tab, true)
})
ui.clockSwToggle.addEventListener('click', toggleStopwatch)
ui.clockSwLap.addEventListener('click', lapStopwatch)
ui.clockSwReset.addEventListener('click', resetStopwatch)
ui.clockTimerToggle.addEventListener('click', toggleTimer)
ui.clockTimerReset.addEventListener('click', resetTimer)
for (const input of [ui.clockTimerHours, ui.clockTimerMinutes, ui.clockTimerSeconds]) {
  input.addEventListener('input', applyTimerFields)
  input.addEventListener('change', () => {
    normalizeTimerFields()
    applyTimerFields()
  })
}
ui.clockPresets.addEventListener('click', (event) => {
  if (!(event.target instanceof Element)) return
  const button = event.target.closest<HTMLButtonElement>('[data-clock-preset]')
  if (!button) return
  setTimerPreset(Number(button.dataset.clockPreset))
})
ui.clockTimerSound.addEventListener('change', () => {
  if (ui.clockTimerSound.checked) unlockClockAudio()
  persistClockState()
})
ui.clockDurationInput.addEventListener('input', renderDurationFormat)
ui.clockDurationUnit.addEventListener('change', renderDurationFormat)
ui.clockEpochInput.addEventListener('input', renderEpoch)
ui.clockEpochUnit.addEventListener('change', renderEpoch)
ui.clockEpochNow.addEventListener('click', fillEpochNow)
ui.clockDurationCopy.addEventListener('click', () => void copyClockText(ui.clockDurationHms.textContent ?? '', ui.clockDurationCopy, 'Duration'))
ui.clockDurationFullCopy.addEventListener('click', () => void copyClockText(ui.clockDurationFull.textContent ?? '', ui.clockDurationFullCopy, 'Stopwatch duration'))
ui.clockEpochCopyLocal.addEventListener('click', () => void copyClockText(ui.clockEpochLocal.textContent ?? '', ui.clockEpochCopyLocal, 'Local time'))
ui.clockEpochCopyUtc.addEventListener('click', () => void copyClockText(ui.clockEpochUtc.textContent ?? '', ui.clockEpochCopyUtc, 'UTC time'))
ui.clockEpochCopyIso.addEventListener('click', () => void copyClockText(ui.clockEpochIso.textContent ?? '', ui.clockEpochCopyIso, 'ISO timestamp'))
// Key events inside an embedded page stay in that document, so mirror Escape there.
for (const frame of [ui.consoleFrame, ui.dokuFrame]) {
  frame.addEventListener('load', () => {
    try {
      frame.contentDocument?.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return
        if (!closeTopLayer()) return
        event.preventDefault()
      })
    } catch {
      // Cross-origin frame; Escape in the panel still closes the page.
    }
  })
}
ui.genOpen.addEventListener('click', () => showGenerator(true))
ui.genBack.addEventListener('click', () => showGenerator(false))
ui.autoStart.addEventListener('click', () => void startAuto())
ui.autoStop.addEventListener('click', () => void stopAuto())
ui.autoClear.addEventListener('click', () => void clearAuto())
ui.autoPreset.addEventListener('click', (event) => {
  if (!(event.target instanceof Element)) return
  const button = event.target.closest<HTMLButtonElement>('[data-preset]')
  if (!button) return
  setPreset(button.dataset.preset === 'all')
})
ui.autoType.addEventListener('click', (event) => {
  if (!(event.target instanceof Element)) return
  const button = event.target.closest<HTMLButtonElement>('[data-type]')
  if (!button) return
  const type = button.dataset.type
  setProductType(
    type === 'group_chat' ||
      type === 'event' ||
      type === 'physical' ||
      type === 'appointment' ||
      type === 'course' ||
      type === 'donation'
      ? type
      : 'digital',
  )
})
ui.autoMembership.addEventListener('click', (event) => {
  if (!(event.target instanceof Element)) return
  const button = event.target.closest<HTMLButtonElement>('[data-membership]')
  if (!button) return
  groupMembership = button.dataset.membership === 'monthly' ? 'monthly' : 'lifetime'
  renderGroupMembership()
})
ui.autoDonationKind.addEventListener('click', (event) => {
  if (!(event.target instanceof Element)) return
  const button = event.target.closest<HTMLButtonElement>('[data-donation]')
  if (!button) return
  donationKind = button.dataset.donation === 'tip' ? 'tip' : 'donation'
  renderDonationKind()
})
ui.autoDonationAdd.addEventListener('click', () => addDonationRow())
ui.autoTipAdd.addEventListener('click', () => addTipRow())
ui.autoDonationFixed.addEventListener('change', renderDonationKind)
ui.autoAppointmentMode.addEventListener('click', (event) => {
  if (!(event.target instanceof Element)) return
  const button = event.target.closest<HTMLButtonElement>('[data-appointment]')
  if (!button) return
  const mode = button.dataset.appointment
  appointmentMode = mode === 'static-online' || mode === 'static-onsite' ? mode : 'automatic'
  renderAppointmentMode()
})
ui.autoAppointmentOnsite.addEventListener('change', renderAppointmentMode)
ui.autoAppointmentPlatform.addEventListener('change', () => {
  ui.autoAppointmentPoint.value = APPOINTMENT_ONLINE_LINKS[appointmentOnline()].value
  renderAppointmentMode()
})
ui.autoPlatform.addEventListener('click', (event) => {
  if (!(event.target instanceof Element)) return
  const button = event.target.closest<HTMLButtonElement>('[data-platform]')
  if (!button) return
  eventPlatform = button.dataset.platform === 'online' ? 'online' : 'onsite'
  renderEventPlatform()
})
ui.autoTicketOrientation.addEventListener('click', (event) => {
  if (!(event.target instanceof Element)) return
  const button = event.target.closest<HTMLButtonElement>('[data-orientation]')
  if (!button) return
  ticketOrientation = button.dataset.orientation === 'portrait' ? 'portrait' : 'landscape'
  renderEventPlatform()
})
ui.autoCount.addEventListener('click', (event) => {
  if (!(event.target instanceof Element)) return
  const button = event.target.closest<HTMLButtonElement>('[data-count]')
  if (!button) return
  autoCount = Number(button.dataset.count)
  renderAutoCount()
})
ui.autoMode.addEventListener('click', (event) => {
  if (!(event.target instanceof Element)) return
  const button = event.target.closest<HTMLButtonElement>('[data-mode]')
  if (!button) return
  setNamingMode(button.dataset.mode === 'random' ? 'random' : 'fixed')
})
ui.autoRefresh.addEventListener('click', () => {
  ui.autoPrefix.value = pickRandomName(ui.autoPrefix.value)
})
ui.autoCopy.addEventListener('click', () => void copyAutoName())
ui.autoPriceMode.addEventListener('click', (event) => {
  if (!(event.target instanceof Element)) return
  const button = event.target.closest<HTMLButtonElement>('[data-price]')
  if (!button) return
  const mode = button.dataset.price
  setPriceMode(mode === 'free' ? 'free' : 'fixed')
})
ui.autoPrice.addEventListener('input', () => {
  ui.autoPrice.value = formatIdr(ui.autoPrice.value)
})
function pickImage(
  input: HTMLInputElement,
  apply: (dataUrl: string, file: File) => void,
): void {
  input.addEventListener('change', () => {
    const file = input.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) {
      alert('File must be an image.')
      input.value = ''
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      alert('Image must be 2 MB or smaller.')
      input.value = ''
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result !== 'string') return
      apply(reader.result, file)
      input.value = ''
    }
    reader.onerror = () => alert('The image could not be read.')
    reader.readAsDataURL(file)
  })
}

ui.autoImagePick.addEventListener('click', () => ui.autoImageFile.click())
ui.autoImageRemove.addEventListener('click', () => {
  pickedImage = ''
  ui.autoImageThumb.src = ''
  ui.autoImageThumb.hidden = true
  ui.autoImageName.hidden = false
  ui.autoImageRemove.hidden = true
  ui.autoImageFile.value = ''
})
pickImage(ui.autoImageFile, (dataUrl) => {
  pickedImage = dataUrl
  ui.autoImageThumb.src = dataUrl
  ui.autoImageThumb.hidden = false
  ui.autoImageName.hidden = true
  ui.autoImageRemove.hidden = false
})
ui.autoCourseLogoPick.addEventListener('click', () => ui.autoCourseLogoFile.click())
ui.autoCourseLogoRemove.addEventListener('click', () => {
  pickedCourseLogo = ''
  ui.autoCourseLogoThumb.src = ''
  ui.autoCourseLogoThumb.hidden = true
  ui.autoCourseLogoName.hidden = false
  ui.autoCourseLogoRemove.hidden = true
  ui.autoCourseLogoFile.value = ''
})
pickImage(ui.autoCourseLogoFile, (dataUrl) => {
  pickedCourseLogo = dataUrl
  ui.autoCourseLogoThumb.src = dataUrl
  ui.autoCourseLogoThumb.hidden = false
  ui.autoCourseLogoName.hidden = true
  ui.autoCourseLogoRemove.hidden = false
})
ui.autoCoursePhotoPick.addEventListener('click', () => ui.autoCoursePhotoFile.click())
ui.autoCoursePhotoRemove.addEventListener('click', () => {
  pickedInstructorPhoto = ''
  ui.autoCoursePhotoThumb.src = ''
  ui.autoCoursePhotoThumb.hidden = true
  ui.autoCoursePhotoName.hidden = false
  ui.autoCoursePhotoName.textContent = 'No photo picked'
  ui.autoCoursePhotoRemove.hidden = true
  ui.autoCoursePhotoFile.value = ''
})
pickImage(ui.autoCoursePhotoFile, (dataUrl, file) => {
  pickedInstructorPhoto = dataUrl
  ui.autoCoursePhotoThumb.src = dataUrl
  ui.autoCoursePhotoThumb.hidden = false
  ui.autoCoursePhotoName.textContent = file.name
  ui.autoCoursePhotoName.hidden = true
  ui.autoCoursePhotoRemove.hidden = false
})
ui.autoDigitalSource.addEventListener('click', (event) => {
  if (!(event.target instanceof Element)) return
  const button = event.target.closest<HTMLButtonElement>('[data-source]')
  if (!button) return
  const source = button.dataset.source
  setDigitalSource(
    source === 'others' || source === 'upload' || source === 'notes' ? source : 'gdrive',
  )
})
ui.autoDigitalFilePick.addEventListener('click', () => ui.autoDigitalFile.click())
ui.autoDigitalFileRemove.addEventListener('click', () => {
  pickedDigitalFile = ''
  pickedDigitalName = ''
  ui.autoDigitalFileName.textContent = 'No file picked'
  ui.autoDigitalFileRemove.hidden = true
  ui.autoDigitalFile.value = ''
})
ui.autoDigitalFile.addEventListener('change', () => {
  const file = ui.autoDigitalFile.files?.[0]
  if (!file) return
  // The panel cannot reach the site's upload bucket, so the file travels to the
  // content script as a data URL and is uploaded to /api/file there; shortcut:
  // files above 5 MB, upload through the site instead.
  if (file.size > 5 * 1024 * 1024) {
    alert('File must be 5 MB or smaller.')
    ui.autoDigitalFile.value = ''
    return
  }
  const reader = new FileReader()
  reader.onload = () => {
    if (typeof reader.result !== 'string') return
    pickedDigitalFile = reader.result
    pickedDigitalName = file.name
    ui.autoDigitalFileName.textContent = file.name
    ui.autoDigitalFileRemove.hidden = false
    ui.autoDigitalFile.value = ''
  }
  reader.onerror = () => alert('The file could not be read.')
  reader.readAsDataURL(file)
})
ui.playVideo.addEventListener('click', togglePlay)
ui.recordPreview.addEventListener('click', togglePlay)
ui.seekVideo.addEventListener('input', seekVideo)
for (const event of ['play', 'pause', 'timeupdate', 'durationchange'] as const) {
  ui.recordPreview.addEventListener(event, renderPlayer)
}
ui.fullscreenVideo.addEventListener('click', () => void openFullscreenVideo())
ui.expandVideo.addEventListener('click', () => void openFullscreenVideo())
ui.downloadVideo.addEventListener('click', () => void downloadVideo())
ui.removeVideo.addEventListener('click', () => void removeVideo())
ui.copy.addEventListener('click', () => void copyReport())
ui.clearForm.addEventListener('click', () => void clearForm())
ui.start.addEventListener('click', () => void setRecording(true))
ui.stop.addEventListener('click', () => void setRecording(false))
ui.stepsClear.addEventListener('click', () => void clearSteps())
ui.askAiBug.addEventListener('click', () => void askAiAboutBug())

for (const input of [ui.title, ui.summary, ui.expected, ui.actual, ui.notes]) {
  input.addEventListener('input', updatePreview)
}
ui.device.addEventListener('change', updatePreview)

browser.runtime.onMessage.addListener((message) => {
  const msg = message as PageUpdatedMessage | VideoEndedMessage | AutoUpdatedMessage | null
  if (msg?.type === 'qa:page-updated') {
    current = current
      ? { ...current, page: msg.payload }
      : { page: msg.payload, steps: [], console: [], recording: false, logs: false }
    renderMeta(msg.payload)
    updatePreview()
    return
  }
  if (msg?.type === 'qa:auto-update') {
    autoJob = msg.payload
    renderAuto()
    return
  }
  if (msg?.type !== 'qa:video-ended') return
  video = null
  clip = msg.payload
  // a missing payload means the recorder tab died and took the blob with it
  if (!msg.payload) setRecordStatus('The recorder tab was closed', true)
  renderVideo()
  renderClip()
})

window.addEventListener('resize', syncPageTop)

void refresh()
void syncVideo()
void syncAuto()
renderTiksmart(null)
renderAutoCount()
renderAutoMode()
renderPriceMode()
renderAppointmentMode()
renderDigitalSource()
renderEventPlatform()
renderGroupMembership()
addDonationRow('50.000')
addTipRow()
renderDonationKind()
renderPreset()
void loadJarvisTasks()
void loadAi()
renderBookmarks()
renderItCount()
void initUpdateNotice()
void browser.storage.local.get('qa:mail-login').then((stored) => {
  const saved = stored['qa:mail-login']
  if (typeof saved === 'string' && saved) ui.mailLogin.value = saved
})
void browser.storage.local.get(JARVIS_REGRESSED_KEY).then((stored) => {
  const saved = stored[JARVIS_REGRESSED_KEY]
  if (saved && typeof saved === 'object') jarvisRegressed = saved as Record<string, boolean>
  if (jarvis) renderJarvis()
})

// Notes accordion: save on every edit so closing the side panel never loses drafts.
let quickNotesDirty = false
const quickNotesCount = document.querySelector<HTMLElement>('#quick-notes-count')
const quickNotesState = document.querySelector<HTMLElement>('#quick-notes-state')
const quickNotesStateText = document.querySelector<HTMLElement>('#quick-notes-state-text')
function renderQuickNotesMeta(saved: boolean): void {
  if (quickNotesCount) quickNotesCount.textContent = `${ui.quickNotes.value.length} chars`
  if (quickNotesState) quickNotesState.dataset.tone = saved ? 'saved' : 'dirty'
  if (quickNotesStateText) quickNotesStateText.textContent = saved ? 'Saved locally' : 'Saving…'
}
renderQuickNotesMeta(true)
for (const area of [ui.notes, ui.quickNotes]) addRichCopy(area)
ui.quickNotes.addEventListener('input', () => {
  quickNotesDirty = true
  renderQuickNotesMeta(false)
  const value = ui.quickNotes.value
  void browser.storage.local.set({ 'qa:quick-notes': value }).then(() => {
    if (ui.quickNotes.value === value) renderQuickNotesMeta(true)
  })
})
void browser.storage.local.get('qa:quick-notes').then((stored) => {
  const saved = stored['qa:quick-notes']
  if (typeof saved === 'string' && saved && !quickNotesDirty) ui.quickNotes.value = saved
  renderQuickNotesMeta(true)
})

// Quick Actions Bento Launchpad: deal-in entrance, pointer tilt/spotlight, and last-action hint.
const quickBento = document.querySelector<HTMLElement>('#quick-bento')
if (quickBento) {
  const quickHint = document.querySelector<HTMLElement>('#quick-hint')
  const quickHintText = document.querySelector<HTMLElement>('#quick-hint-text')
  const quickTiles = Array.from(quickBento.querySelectorAll<HTMLButtonElement>('.tile'))
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

  quickBento.classList.add('is-dealing')
  window.setTimeout(() => quickBento.classList.remove('is-dealing'), 1700)

  for (const tile of quickTiles) {
    tile.addEventListener('click', () => {
      tile.classList.remove('is-launched')
      void tile.offsetWidth
      tile.classList.add('is-launched')
      window.setTimeout(() => tile.classList.remove('is-launched'), 780)
      const action = tile.dataset.action
      if (action && quickHint && quickHintText) {
        quickHintText.textContent = `Last: ${action}`
        const glow = getComputedStyle(tile).getPropertyValue('--glow').trim()
        if (glow) quickHint.style.setProperty('--hint-dot', glow)
      }
    })

    tile.addEventListener('pointermove', (event) => {
      if (event.pointerType === 'touch' || reduceMotion.matches) return
      const rect = tile.getBoundingClientRect()
      const px = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width))
      const py = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height))
      tile.classList.add('is-tilting')
      tile.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`)
      tile.style.setProperty('--my', `${(py * 100).toFixed(1)}%`)
      tile.style.setProperty('--ry', `${((px - 0.5) * 7).toFixed(2)}deg`)
      tile.style.setProperty('--rx', `${((0.5 - py) * 6).toFixed(2)}deg`)
    })

    const resetTilt = (): void => {
      tile.classList.remove('is-tilting')
      tile.style.setProperty('--rx', '0deg')
      tile.style.setProperty('--ry', '0deg')
      tile.style.removeProperty('--mx')
      tile.style.removeProperty('--my')
    }
    tile.addEventListener('pointerleave', resetTilt)
    tile.addEventListener('blur', resetTilt)
  }
}

// Brand scope tiles: deal-in, pointer tilt/spotlight, and press pulse.
const brandSwitch = document.querySelector<HTMLElement>('.brand-switch')
if (brandSwitch) {
  const DEAL_MS = 1500
  const LAUNCH_MS = 720
  const brandTiles = Array.from(brandSwitch.querySelectorAll<HTMLButtonElement>('.brand-tab'))
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)')

  let dealTimer = 0
  if (!reduceMotion.matches) {
    brandSwitch.classList.add('is-dealing')
    dealTimer = window.setTimeout(() => brandSwitch.classList.remove('is-dealing'), DEAL_MS)
  }

  const resetTilt = (tile: HTMLButtonElement): void => {
    tile.classList.remove('is-tilting')
    tile.style.setProperty('--rx', '0deg')
    tile.style.setProperty('--ry', '0deg')
    tile.style.removeProperty('--mx')
    tile.style.removeProperty('--my')
  }

  const launchTimers = new WeakMap<HTMLButtonElement, number>()
  for (const tile of brandTiles) {
    tile.addEventListener('click', () => {
      if (reduceMotion.matches) return
      // A click during the deal-in must keep the tile visible after its pulse.
      if (dealTimer) {
        window.clearTimeout(dealTimer)
        dealTimer = 0
      }
      brandSwitch.classList.remove('is-dealing')
      tile.classList.remove('is-launched')
      void tile.offsetWidth
      tile.classList.add('is-launched')
      const previous = launchTimers.get(tile)
      if (previous) window.clearTimeout(previous)
      launchTimers.set(
        tile,
        window.setTimeout(() => tile.classList.remove('is-launched'), LAUNCH_MS),
      )
    })

    tile.addEventListener('pointermove', (event) => {
      if (event.pointerType === 'touch' || !finePointer.matches || reduceMotion.matches) return
      const rect = tile.getBoundingClientRect()
      const x = Math.min(rect.width, Math.max(0, event.clientX - rect.left))
      const y = Math.min(rect.height, Math.max(0, event.clientY - rect.top))
      tile.style.setProperty('--mx', `${x.toFixed(1)}px`)
      tile.style.setProperty('--my', `${y.toFixed(1)}px`)
      const px = Math.max(-0.5, Math.min(0.5, x / rect.width - 0.5))
      const py = Math.max(-0.5, Math.min(0.5, y / rect.height - 0.5))
      tile.style.setProperty('--ry', `${(px * 7).toFixed(2)}deg`)
      tile.style.setProperty('--rx', `${(-py * 6).toFixed(2)}deg`)
      tile.classList.add('is-tilting')
    })

    const reset = (): void => resetTilt(tile)
    tile.addEventListener('pointerleave', reset)
    tile.addEventListener('pointercancel', reset)
    tile.addEventListener('blur', reset)
  }

  const onMotionChange = (): void => {
    if (!reduceMotion.matches) return
    if (dealTimer) {
      window.clearTimeout(dealTimer)
      dealTimer = 0
    }
    brandSwitch.classList.remove('is-dealing')
    for (const tile of brandTiles) resetTilt(tile)
  }
  if (typeof reduceMotion.addEventListener === 'function') {
    reduceMotion.addEventListener('change', onMotionChange)
  }
}

// Linkreator Tools Bento Identity Deck: deal-in entrance, pointer tilt/spotlight, and press pulse.
const identityDeck = document.querySelector<HTMLElement>('.identity-deck')
if (identityDeck) {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)')
  const dealingBentos = Array.from(identityDeck.querySelectorAll<HTMLElement>('.id-bento.is-dealing'))
  window.setTimeout(() => {
    for (const bento of dealingBentos) bento.classList.remove('is-dealing')
  }, 1250)

  const deckTiles = Array.from(identityDeck.querySelectorAll<HTMLElement>('.id-tile'))
  for (const tile of deckTiles) {
    const resetTilt = (): void => {
      tile.classList.remove('is-tilting')
      tile.style.setProperty('--rx', '0deg')
      tile.style.setProperty('--ry', '0deg')
    }

    tile.addEventListener('pointermove', (event) => {
      if (event.pointerType === 'touch') return
      const rect = tile.getBoundingClientRect()
      const x = event.clientX - rect.left
      const y = event.clientY - rect.top
      tile.style.setProperty('--mx', `${x.toFixed(1)}px`)
      tile.style.setProperty('--my', `${y.toFixed(1)}px`)
      if (!finePointer.matches || reduceMotion.matches) return
      const active = document.activeElement
      if (active && tile.contains(active) && active.matches('input, textarea')) {
        resetTilt()
        return
      }
      const px = Math.max(-0.5, Math.min(0.5, x / rect.width - 0.5))
      const py = Math.max(-0.5, Math.min(0.5, y / rect.height - 0.5))
      tile.style.setProperty('--ry', `${(px * 6.4).toFixed(2)}deg`)
      tile.style.setProperty('--rx', `${(-py * 5.6).toFixed(2)}deg`)
      tile.classList.add('is-tilting')
    })

    tile.addEventListener('pointerleave', resetTilt)
    tile.addEventListener('focusin', (event) => {
      if (event.target instanceof Element && event.target.matches('input, textarea')) resetTilt()
    })
  }

  const pulseTimers = new WeakMap<HTMLElement, number>()
  identityDeck.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return
    const target = event.target.closest<HTMLElement>('.launch-btn, .btn, .id-field-btn, .id-tile--save')
    if (!target) return
    target.classList.remove('is-pulsing')
    void target.offsetWidth
    target.classList.add('is-pulsing')
    const previous = pulseTimers.get(target)
    if (previous) window.clearTimeout(previous)
    pulseTimers.set(
      target,
      window.setTimeout(() => target.classList.remove('is-pulsing'), 720),
    )
  })
}
