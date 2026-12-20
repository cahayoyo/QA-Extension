import { browser } from 'wxt/browser'
import type {
  ActionResponse,
  AutoConfig,
  AutoJob,
  AutoResponse,
  CaptureData,
  CaptureCrop,
  CaptureResponse,
  ConsoleEntry,
  JarvisFetchMessage,
  JarvisFetchResponse,
  JarvisMyTasks,
  JarvisTasksResponse,
  MailCreateRequest,
  MailCreateResponse,
  MailReadRequest,
  MailReadResponse,
  MailSecret,
  MetaResponse,
  NetworkEntry,
  NetworkListResponse,
  OffscreenMessage,
  OffscreenResponse,
  PageInfo,
  RecorderMessage,
  RuntimeMessage,
  RecordResponse,
  RegisterResponse,
  ScreenshotResponse,
  StepEvent,
  TiksmartProfileMessage,
  TiksmartProfileResponse,
  VideoClip,
  VideoResponse,
  VideoState,
  DokuCallResponse,
  DokuRequest,
  YopmailReadMessage,
  YopmailReadResponse,
  YopmailLoginMessage,
  YopmailLoginResponse,
  YopmailCancelMessage,
} from '../utils/types'
import { cleanLogin, inboxUrl, loginValid } from '../utils/yopmail'
import { MAIL_SECRETS_KEY, mailProvider, normalizeMailAddress } from '../utils/mail'
import {
  parseMailSecrets,
  provisionMailbox,
  readProviderMail,
  type MailSecretStore,
} from '../utils/mail-api'
import { SHOT_EDIT_KEY } from '../utils/shot-edit'
import { DOKU_CHANNELS, DOKU_SIM_BASE } from '../utils/doku'
import {
  SINGAPAY_ORIGIN,
  SINGAPAY_VA_PATH,
  SINGAPAY_VA_URL,
  type SingapayRequest,
  type SingapayResponse,
  type SingapayResult,
} from '../utils/singapay'
import {
  AUTO_PROTOCOL,
  appointmentError,
  courseError,
  digitalError,
  donationError,
  eventError,
  groupChatError,
  physicalError,
} from '../utils/product'
import {
  appendNetwork,
  clearAllNetwork,
  clearNetwork,
  listNetwork,
} from '../utils/network-log'
import { JARVIS_BASE, pickJarvisTasks } from '../utils/jarvis'
import { QA_MENUS, qaMenuId, qaMenuLabel, qaValue, type QaMenuGroup } from '../utils/qa-data'
import { isTabCaptureUnavailable, needsScreenPicker } from '../utils/video-start'

// WXT dev mode reloads every tab matching a content script after each save.
// The device preview matches <all_urls>, so that is every tab. Keep pages
// still; reload the tab yourself when you want the new overlay.
if (import.meta.env.DEV) {
  try {
    browser.tabs.reload = async () => undefined
  } catch {
    // browser exposes the API object as read-only; auto reloads stay on.
  }
}

// Steps are small, so keep enough of them that API groups from the start of a
// long session still show the action they belong to.
const MAX_STEPS = 1000
const MAX_CONSOLE = 200
const STATE_PREFIX = 'qa:state:'
const AUTO_PREFIX = 'qa:auto:'
const VIDEO_KEY = 'qa:video'
const CLIP_KEY = 'qa:video-clip'
const JARVIS_TASKS_KEY = 'qa:jarvis-tasks'
const JARVIS_TTL_MS = 5 * 60 * 1000
// Get Data no longer needs an open tab. It opens a hidden tab, waits for the
// content script, then closes it again, the same way the Yopmail reader works.
const AUTO_TAB_ATTEMPTS = 30
const AUTO_TAB_POLL_MS = 500
// Yopmail may take a little longer than Get Data because Cloudflare's form
// round-trip runs before the inbox document is ready. The content script waits
// up to 45 s for the inbox, so the whole fetch gets a little more than that.
const YOPMAIL_WAIT_MS = 60_000
const YOPMAIL_LOAD_MS = 10_000
const YOPMAIL_RELOAD_MS = 8_000
const YOPMAIL_POLL_MS = 500
const LINKREACTOR_FETCH_TARGETS = [
  { url: 'https://staging.linkreator.id/', prefix: 'https://staging.linkreator.id/' },
  { url: 'https://linkreator.id/', prefix: 'https://linkreator.id/' },
] as const
const TIKSMART_FETCH_TARGETS = [
  { url: 'https://staging.tiksmart.ai/', prefix: 'https://staging.tiksmart.ai/' },
  { url: 'https://tiksmart.ai/', prefix: 'https://tiksmart.ai/' },
] as const
const isTiksmartUrl = (url: string): boolean => /^https:\/\/(staging\.)?tiksmart\.ai\//.test(url)
const API_FILTER = {
  urls: [
    'https://linkreator.id/api/*',
    'https://staging.linkreator.id/api/*',
    'https://api-sebari.linkreator.id/*',
    'https://api-sebari.staging.linkreator.id/*',
  ],
}
const QA_MENU_URLS = ['https://linkreator.id/*', 'https://staging.linkreator.id/*']

type TabState = {
  page: PageInfo | null
  steps: StepEvent[]
  console: ConsoleEntry[]
  recording: boolean
  logs: boolean
}

const pending = new Map<number, Map<string, number>>()
const queues = new Map<number, Promise<unknown>>()

// The side panel can cancel an in-flight Yopmail read. Only a tab this run
// opened may be closed; a tab the user already had is left alone.
type YopmailRun = {
  requestId: string
  tabId: number | null
  owned: boolean
  cancelled: boolean
}
let yopmailRun: YopmailRun | null = null

// Hidden tabs opened just to read data. They must not feed the panel as the
// current tab, and capture/record must skip them.
const hiddenFetchTabs = new Set<number>()

function stateKey(tabId: number): string {
  return `${STATE_PREFIX}${tabId}`
}

async function loadState(tabId: number): Promise<TabState> {
  const key = stateKey(tabId)
  const stored = await browser.storage.session.get(key)
  const raw = stored[key] as Partial<TabState> | undefined
  return {
    page: raw?.page ?? null,
    steps: raw?.steps ?? [],
    console: raw?.console ?? [],
    recording: raw?.recording ?? false,
    logs: raw?.logs ?? false,
  }
}

async function saveState(tabId: number, state: TabState): Promise<void> {
  await browser.storage.session.set({ [stateKey(tabId)]: state })
}

// Returning false means "nothing changed", so the write is skipped.
async function mutate(
  tabId: number,
  change: (state: TabState) => boolean | void,
): Promise<void> {
  // Every handler reads-modifies-writes the same record. Without a per-tab queue
  // overlapping saves drop entries and can reset the recording flag.
  const previous = queues.get(tabId) ?? Promise.resolve()
  const next = previous.then(async () => {
    const state = await loadState(tabId)
    if (change(state) === false) return
    await saveState(tabId, state)
  })
  queues.set(tabId, next.catch(() => undefined))
  return next
}

function push<T>(list: T[], item: T, max: number): void {
  list.push(item)
  if (list.length > max) list.splice(0, list.length - max)
}

async function loadJob(tabId: number): Promise<AutoJob | null> {
  const key = `${AUTO_PREFIX}${tabId}`
  const stored = await browser.storage.session.get(key)
  return (stored[key] as AutoJob | undefined) ?? null
}

async function saveJob(job: AutoJob): Promise<void> {
  await browser.storage.session.set({ [`${AUTO_PREFIX}${job.tabId}`]: job })
}

function broadcastJob(job: AutoJob | null): void {
  void browser.runtime
    .sendMessage({ type: 'qa:auto-update', payload: job })
    .catch(() => undefined)
}

async function runningJob(): Promise<AutoJob | null> {
  const stored = await browser.storage.session.get(null)
  for (const [key, value] of Object.entries(stored)) {
    if (!key.startsWith(AUTO_PREFIX)) continue
    const job = value as AutoJob
    if (job?.running) return job
  }
  return null
}

// The panel is the only caller, but the payload still crosses a message
// boundary, so re-check and normalize every config before it reaches the page.
function normalizeAutoConfig(raw: AutoConfig): { config: AutoConfig } | { error: string } {
  const count = Math.floor(Number(raw.count))
  if (!Number.isFinite(count) || count < 1 || count > 5) {
    return { error: 'Count must be between 1 and 5' }
  }
  const productType = raw.type
  if (
    productType !== 'digital' &&
    productType !== 'group_chat' &&
    productType !== 'event' &&
    productType !== 'physical' &&
    productType !== 'appointment' &&
    productType !== 'course' &&
    productType !== 'donation'
  ) {
    return {
      error:
        'Product type must be digital, group_chat, event, physical, appointment, course, or donation',
    }
  }
  const prefix = String(raw.prefix ?? '').trim()
  if (!prefix) return { error: 'Product name is required' }
  const price = Math.floor(Number(raw.price))
  if (!Number.isFinite(price) || price < 0) {
    return { error: 'Price must be 0 or more' }
  }
  const imageUrl = String(raw.imageUrl ?? '').trim()
  if (imageUrl && !/^(https:\/\/|data:image\/)/i.test(imageUrl)) {
    return { error: 'Image must be an https:// URL or a picked image' }
  }
  const digitalSource =
    raw.digitalSource === 'others' || raw.digitalSource === 'upload' || raw.digitalSource === 'notes'
      ? raw.digitalSource
      : 'gdrive'
  const digitalLink = String(raw.digitalLink ?? '')
  const digitalFileName = String(raw.digitalFileName ?? '').trim()
  if (productType === 'digital') {
    const error = digitalError({ digitalSource, digitalLink })
    if (error) return { error }
  }
  const groupMembership = raw.groupMembership === 'monthly' ? 'monthly' : 'lifetime'
  const groupDuration = Math.floor(Number(raw.groupDuration))
  if (productType === 'group_chat') {
    const error = groupChatError({ groupMembership, groupDuration })
    if (error) return { error }
  }
  const donationKind = raw.donationKind === 'tip' ? 'tip' : 'donation'
  const donationOptions = Array.isArray(raw.donationOptions)
    ? raw.donationOptions.map((amount) => Math.floor(Number(amount)))
    : []
  const donationCustomAmount = raw.donationCustomAmount === true
  const tipItems = Array.isArray(raw.tipItems)
    ? raw.tipItems.map((item) => ({
        name: String(item?.name ?? '').trim(),
        amount: Math.floor(Number(item?.amount)),
      }))
    : []
  if (productType === 'donation') {
    const error = donationError({ donationKind, donationOptions, donationCustomAmount, tipItems })
    if (error) return { error }
  }
  const location = String(raw.location ?? '').trim()
  const linkEvent = String(raw.linkEvent ?? '').trim()
  const platform = raw.platform === 'online' ? 'online' : 'onsite'
  const ticketOrientation = raw.ticketOrientation === 'portrait' ? 'portrait' : 'landscape'
  const startEvent = String(raw.startEvent ?? '').trim()
  const stock = Number(raw.stock)
  const weight = Number(raw.weight)
  const length = Number(raw.length)
  const width = Number(raw.width)
  const height = Number(raw.height)
  if (productType === 'event') {
    const error = eventError({ imageUrl, location, linkEvent, platform, startEvent })
    if (error) return { error }
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(startEvent)) {
      return { error: 'Event start date is invalid' }
    }
  }
  if (productType === 'physical') {
    const error = physicalError({ imageUrl, stock, weight, length, width, height })
    if (error) return { error }
  }
  const appointmentMode =
    raw.appointmentMode === 'static-online' || raw.appointmentMode === 'static-onsite'
      ? raw.appointmentMode
      : 'automatic'
  const appointmentDay = String(raw.appointmentDay ?? '').trim()
  const appointmentStart = String(raw.appointmentStart ?? '').trim()
  const appointmentEnd = String(raw.appointmentEnd ?? '').trim()
  const appointmentPoint = String(raw.appointmentPoint ?? '').trim()
  const appointmentOnline =
    raw.appointmentOnline === 'zoom' || raw.appointmentOnline === 'other'
      ? raw.appointmentOnline
      : 'google_meet'
  const appointmentOnsite = raw.appointmentOnsite === 'buyer' ? 'buyer' : 'seller'
  const appointmentSeller = String(raw.appointmentSeller ?? '').trim()
  const instructorName = String(raw.instructorName ?? '').trim()
  const instructorBio = String(raw.instructorBio ?? '').trim()
  const instructorPhoto = String(raw.instructorPhoto ?? '').trim()
  const instructorRole = String(raw.instructorRole ?? '').trim()
  const certificateTitle = String(raw.certificateTitle ?? '').trim()
  const organizerName = String(raw.organizerName ?? '').trim()
  const chapterTitle = String(raw.chapterTitle ?? '').trim()
  const lessonTitle = String(raw.lessonTitle ?? '').trim()
  if (productType === 'course') {
    const error = courseError({
      imageUrl,
      instructorName,
      instructorBio,
      instructorPhoto,
      instructorRole,
      certificateTitle,
      organizerName,
      chapterTitle,
      lessonTitle,
    })
    if (error) return { error }
    if (!/^(https:\/\/|data:image\/)/i.test(instructorPhoto)) {
      return { error: 'Instructor photo must be an https:// URL or a picked image' }
    }
  }
  if (productType === 'appointment') {
    if (
      !['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].includes(
        appointmentDay,
      )
    ) {
      return { error: 'Appointment day is invalid' }
    }
    if (!/^\d{2}:\d{2}$/.test(appointmentStart) || !/^\d{2}:\d{2}$/.test(appointmentEnd)) {
      return { error: 'Appointment schedule is invalid' }
    }
    const error = appointmentError({
      appointmentMode,
      appointmentDay,
      appointmentStart,
      appointmentEnd,
      appointmentPoint,
      appointmentOnline,
      appointmentOnsite,
      appointmentSeller,
    })
    if (error) return { error }
  }

  return {
    config: {
      type: productType,
      count,
      prefix,
      price,
      stock,
      weight,
      length,
      width,
      height,
      imageUrl,
      digitalSource,
      digitalLink,
      digitalFileName,
      groupMembership,
      groupDuration,
      platform,
      ticketOrientation,
      location,
      linkEvent,
      startEvent,
      appointmentMode,
      appointmentDay,
      appointmentStart,
      appointmentEnd,
      appointmentPoint,
      appointmentOnline,
      appointmentOnsite,
      appointmentSeller,
      instructorName,
      instructorBio,
      instructorPhoto,
      instructorRole,
      certificateTitle,
      organizerName,
      chapterTitle,
      lessonTitle,
      donationKind,
      donationOptions,
      donationCustomAmount,
      tipItems,
      instructorId: 0,
    },
  }
}

async function recordNetwork(tabId: number, entry: NetworkEntry): Promise<void> {
  const saved = await appendNetwork(tabId, entry)
  void browser.runtime
    .sendMessage({ type: 'qa:network-update', payload: { tabId, entry: saved } })
    .catch(() => undefined)
}

function pendingOf(tabId: number): Map<string, number> {
  let map = pending.get(tabId)
  if (!map) {
    map = new Map()
    pending.set(tabId, map)
  }
  return map
}

async function activeTabId(): Promise<number | null> {
  const tabs = await browser.tabs.query({ active: true, currentWindow: true })
  return tabs[0]?.id ?? null
}

// The tab may live in another window, and url patterns in tabs.query are not
// always matched without the "tabs" permission, so filter the list here.
async function linkreatorTabId(): Promise<number | null> {
  const tabs = await browser.tabs.query({})
  const links = tabs.filter(
    (tab) =>
      tab.id != null &&
      !hiddenFetchTabs.has(tab.id) &&
      /^https:\/\/(staging\.)?linkreator\.id\//.test(tab.url ?? ''),
  )
  return (links.find((tab) => tab.active) ?? links[0])?.id ?? null
}

async function linkreatorTabIdFor(prefix: string): Promise<number | null> {
  const tabs = await browser.tabs.query({})
  const links = tabs.filter(
    (tab) =>
      tab.id != null &&
      !hiddenFetchTabs.has(tab.id) &&
      (tab.url ?? '').startsWith(prefix),
  )
  return (links.find((tab) => tab.active) ?? links[0])?.id ?? null
}

// Screenshot and tabCapture only reach the page the user is on, and chrome://
// pages cannot be captured, so prefer the Linkreator tab over the focused one.
async function captureTabId(): Promise<number | null> {
  return (await linkreatorTabId()) ?? (await activeTabId())
}

async function loadVideo(): Promise<VideoState | null> {
  const stored = await browser.storage.session.get(VIDEO_KEY)
  return (stored[VIDEO_KEY] as VideoState | undefined) ?? null
}

async function loadClip(): Promise<VideoClip | null> {
  const stored = await browser.storage.session.get(CLIP_KEY)
  return (stored[CLIP_KEY] as VideoClip | undefined) ?? null
}

async function saveClip(clip: VideoClip): Promise<void> {
  await browser.storage.session.set({ [CLIP_KEY]: clip })
}

async function discardClip(): Promise<void> {
  const clip = await loadClip()
  await browser.storage.session.remove(CLIP_KEY)
  if (!clip) return
  if (clip.recorderTabId != null) {
    // the recorder tab owns the blob behind the clip URL
    await browser.tabs.remove(clip.recorderTabId).catch(() => undefined)
    return
  }
  await sendOffscreen({ target: 'offscreen', type: 'revoke', url: clip.url })
}

async function hasOffscreen(): Promise<boolean> {
  const contexts = await browser.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] })
  return contexts.length > 0
}

async function ensureOffscreen(): Promise<void> {
  if (await hasOffscreen()) return
  await browser.offscreen.createDocument({
    url: 'offscreen.html',
    reasons: ['USER_MEDIA', 'BLOBS'],
    justification: 'Record the active tab and hand the video file to the service worker',
  })
}

async function closeOffscreen(): Promise<void> {
  if (!(await hasOffscreen())) return
  try {
    await browser.offscreen.closeDocument()
  } catch {
    // already closing
  }
}

async function sendOffscreen(message: OffscreenMessage): Promise<OffscreenResponse | null> {
  try {
    return (await browser.runtime.sendMessage(message)) as OffscreenResponse
  } catch {
    return null
  }
}

async function stopRecorderTab(tabId: number): Promise<OffscreenResponse | null> {
  try {
    const message: RecorderMessage = { target: 'recorder', type: 'stop' }
    return (await browser.tabs.sendMessage(tabId, message)) as OffscreenResponse
  } catch {
    return null
  }
}

// desktopCapture stream ids only work in the frame that opened the picker, so
// a picked screen/window records in its own tab and keeps running after the
// side panel closes.
type PendingPick = {
  tabId: number
  videoTabId: number
  base: string
  previousTabId: number | null
  resolve: (response: VideoResponse) => void
}

let pendingPick: PendingPick | null = null

async function startPickedVideo(videoTabId: number, base: string): Promise<VideoResponse> {
  if (pendingPick) return { ok: false, error: 'The screen picker is already open' }
  await discardClip()
  const previousTabId = await activeTabId()
  const url = browser.runtime.getURL(`/recorder.html?base=${encodeURIComponent(base)}`)
  const tab = await browser.tabs.create({ url, active: true }).catch(() => null)
  if (tab?.id == null) return { ok: false, error: 'The recorder tab could not be opened' }
  return new Promise((resolve) => {
    pendingPick = { tabId: tab.id!, videoTabId, base, previousTabId, resolve }
  })
}

// Hands focus back to the tab the picker was opened from.
async function takePick(tabId: number): Promise<PendingPick | null> {
  const pick = pendingPick
  if (!pick || pick.tabId !== tabId) return null
  pendingPick = null
  if (pick.previousTabId != null) {
    await browser.tabs.update(pick.previousTabId, { active: true }).catch(() => undefined)
  }
  return pick
}

async function handleRecorderTabClosed(tabId: number): Promise<void> {
  const pick = pendingPick
  if (pick?.tabId === tabId) {
    pendingPick = null
    pick.resolve({ ok: false, cancelled: true, error: 'The recorder tab was closed' })
    return
  }

  if ((await loadVideo())?.recorderTabId === tabId) {
    await browser.storage.session.remove(VIDEO_KEY)
  } else if ((await loadClip())?.recorderTabId === tabId) {
    await browser.storage.session.remove(CLIP_KEY)
  } else {
    return
  }
  // the panel stops showing a recording/clip whose blob died with the tab
  void browser.runtime.sendMessage({ type: 'qa:video-ended', payload: null }).catch(() => undefined)
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

async function saveVideo(url: string, filename: string): Promise<void> {
  await browser.downloads.download({ url, filename, saveAs: false })
}

function videoFilename(page: PageInfo | null, tabId: number, label?: string): string {
  let host = ''
  try {
    host = new URL(page?.url ?? '').hostname
  } catch {
    host = ''
  }
  const now = new Date()
  const pad = (value: number): string => String(value).padStart(2, '0')
  const date = `${pad(now.getDate())}${pad(now.getMonth() + 1)}${now.getFullYear()}`
  const time = `${pad(now.getHours())}${pad(now.getMinutes())}`
  const name = label ? label.replace(/[^a-z0-9-]+/gi, '-').replace(/^-+|-+$/g, '') : ''
  return `video-evidence-${name || host || `tab-${tabId}`}-${date}-${time}`
}

// Crosses a message boundary: keep only a sane viewport-area crop.
function readCrop(value: unknown): CaptureCrop | undefined {
  const crop = value as CaptureCrop | null
  if (!crop) return undefined
  const parts = [crop.x, crop.y, crop.width, crop.height]
  if (!parts.every((part) => typeof part === 'number' && part >= 0 && part <= 1)) return undefined
  if (crop.width <= 0 || crop.height <= 0) return undefined
  // Fractions from a division can overshoot 1 by a float ulp.
  if (crop.x + crop.width > 1.000001 || crop.y + crop.height > 1.000001) return undefined
  return crop
}

async function finishVideoForClosedTab(tabId: number): Promise<void> {
  const video = await loadVideo()
  if (!video || video.recorderTabId != null || video.tabId !== tabId) return
  const stopped = await sendOffscreen({ target: 'offscreen', type: 'stop' })
  await browser.storage.session.remove(VIDEO_KEY)
  if (!stopped?.ok || !stopped.clip) return
  await saveClip(stopped.clip)
  void browser.runtime
    .sendMessage({ type: 'qa:video-ended', payload: stopped.clip })
    .catch(() => undefined)
}

async function requestPage(tabId: number): Promise<PageInfo | null> {
  try {
    return (await browser.tabs.sendMessage(tabId, { type: 'qa:refresh' })) as PageInfo
  } catch {
    return null
  }
}

async function refreshTabPage(tabId: number): Promise<PageInfo | null> {
  let page = await requestPage(tabId)
  if (!page) {
    // content script may be missing after an extension reload; inject it once
    try {
      const tab = await browser.tabs.get(tabId).catch(() => null)
      const url = tab?.url ?? ''
      const doku = /^https:\/\/sandbox\.doku\.com\//.test(url)
      const tiksmart = /^https:\/\/(staging\.)?tiksmart\.ai\//.test(url)
      const isolated = doku
        ? 'content-scripts/doku-hook.js'
        : tiksmart
          ? 'content-scripts/tiksmart-hook.js'
          : 'content-scripts/content.js'
      await browser.scripting.executeScript({
        target: { tabId },
        // WXT types force a leading slash, Chrome expects it relative to the extension root.
        files: [isolated] as never,
      })
      if (doku || tiksmart) {
        // A DOKU or Tiksmart tab opened before the extension was installed has no
        // page-world hook, so console logs and API calls stay invisible until it
        // reloads. The script's own flag keeps a live hook from wrapping twice.
        await browser.scripting.executeScript({
          target: { tabId },
          world: 'MAIN',
          files: ['content-scripts/page-hook.js'],
        } as never).catch(() => undefined)
      }
      page = await requestPage(tabId)
    } catch {
      page = null
    }
  }
  if (page) {
    await mutate(tabId, (state) => {
      state.page = page
    })
    return page
  }
  return (await loadState(tabId)).page
}

async function requestJarvis(tabId: number): Promise<JarvisFetchResponse> {
  const message: JarvisFetchMessage = { type: 'jarvis:fetch' }
  try {
    return (await browser.tabs.sendMessage(tabId, message)) as JarvisFetchResponse
  } catch {
    // the tab may have been open before the extension was installed
    await browser.scripting.executeScript({
      target: { tabId },
      // WXT types force a leading slash, Chrome expects it relative to the extension root.
      files: ['content-scripts/jarvis.js'] as never,
    })
    return (await browser.tabs.sendMessage(tabId, message)) as JarvisFetchResponse
  }
}

async function readJarvisInBackgroundTab(): Promise<JarvisFetchResponse> {
  let tabId: number | null = null
  try {
    const tab = await browser.tabs.create({ url: JARVIS_BASE, active: false })
    tabId = tab.id ?? null
    if (tabId == null) {
      return { ok: false, status: 0, step: 'me', error: 'Could not open a Jarvis tab.' }
    }
    hiddenFetchTabs.add(tabId)

    for (let attempt = 0; attempt < AUTO_TAB_ATTEMPTS; attempt++) {
      // The tab may still be on its initial document; asking then would hit the
      // wrong origin and look like a network error.
      const current = await browser.tabs.get(tabId).catch(() => null)
      if (current?.url?.startsWith(JARVIS_BASE)) {
        try {
          const fetched = await requestJarvis(tabId)
          // status 0 means the request never reached Jarvis, so keep waiting.
          if (fetched && (fetched.ok || fetched.status > 0)) return fetched
        } catch {
          // the content script is not ready yet
        }
      }
      await new Promise((resolve) => setTimeout(resolve, AUTO_TAB_POLL_MS))
    }
    return { ok: false, status: 0, step: 'me', error: 'Jarvis did not respond.' }
  } catch (error) {
    return { ok: false, status: 0, step: 'me', error: String(error) }
  } finally {
    if (tabId != null) {
      hiddenFetchTabs.delete(tabId)
      await browser.tabs.remove(tabId).catch(() => undefined)
    }
  }
}

async function readLinkreatorInBackgroundTab(
  url: string,
  prefix: string,
): Promise<PageInfo | null> {
  let tabId: number | null = null
  try {
    const tab = await browser.tabs.create({ url, active: false })
    tabId = tab.id ?? null
    if (tabId == null) return null
    hiddenFetchTabs.add(tabId)

    for (let attempt = 0; attempt < AUTO_TAB_ATTEMPTS; attempt++) {
      // Ignore a page that still belongs to a previous document while the new
      // navigation commits; only trust an answer from the requested site.
      const current = await browser.tabs.get(tabId).catch(() => null)
      if (current?.url?.startsWith(prefix)) {
        const page = await refreshTabPage(tabId)
        if (page?.url.startsWith(prefix)) return page
      }
      await new Promise((resolve) => setTimeout(resolve, AUTO_TAB_POLL_MS))
    }
    return null
  } catch {
    return null
  } finally {
    if (tabId != null) {
      hiddenFetchTabs.delete(tabId)
      await browser.tabs.remove(tabId).catch(() => undefined)
    }
  }
}

// Staging is the default QA environment, so check it before production. A tab
// that answered without a user is proof that environment is logged out, which
// saves opening a hidden tab for it later.
async function loadLinkreatorMeta(): Promise<MetaResponse> {
  const checkedOut = new Set<string>()

  for (const target of LINKREACTOR_FETCH_TARGETS) {
    const tabId = await linkreatorTabIdFor(target.prefix)
    if (tabId == null) continue
    const page = await refreshTabPage(tabId)
    if (page?.user) return { ok: true, data: page }
    if (page) checkedOut.add(target.prefix)
  }

  for (const target of LINKREACTOR_FETCH_TARGETS) {
    if (checkedOut.has(target.prefix)) continue
    const page = await readLinkreatorInBackgroundTab(target.url, target.prefix)
    if (page?.user) return { ok: true, data: page }
  }

  return { ok: true, data: null }
}

async function requestTiksmartProfile(
  tabId: number,
): Promise<TiksmartProfileResponse | null> {
  const message: TiksmartProfileMessage = { type: 'qa:tiksmart-profile' }
  try {
    const response = (await browser.tabs.sendMessage(tabId, message)) as
      | TiksmartProfileResponse
      | undefined
    return response ?? null
  } catch {
    // The tab may predate the extension reload; inject the hooks once and retry.
    const tab = await browser.tabs.get(tabId).catch(() => null)
    if (!isTiksmartUrl(tab?.url ?? '')) return null
    await browser.scripting
      .executeScript({
        target: { tabId },
        // WXT types force a leading slash, Chrome expects it relative to the extension root.
        files: ['content-scripts/tiksmart-hook.js'] as never,
      })
      .catch(() => undefined)
    await browser.scripting
      .executeScript({
        target: { tabId },
        world: 'MAIN',
        files: ['content-scripts/page-hook.js'] as never,
      })
      .catch(() => undefined)
    try {
      const response = (await browser.tabs.sendMessage(tabId, message)) as
        | TiksmartProfileResponse
        | undefined
      return response ?? null
    } catch {
      return null
    }
  }
}

async function readTiksmartInBackgroundTab(
  url: string,
  prefix: string,
): Promise<TiksmartProfileResponse | null> {
  let tabId: number | null = null
  try {
    const tab = await browser.tabs.create({ url, active: false })
    tabId = tab.id ?? null
    if (tabId == null) return null
    hiddenFetchTabs.add(tabId)

    for (let attempt = 0; attempt < AUTO_TAB_ATTEMPTS; attempt++) {
      // Ignore a page that still belongs to a previous document while the new
      // navigation commits; only trust an answer from the requested site.
      const current = await browser.tabs.get(tabId).catch(() => null)
      if (current?.url?.startsWith(prefix)) {
        const response = await requestTiksmartProfile(tabId)
        // Any answer (signed in, signed out, or a request error) is final; only
        // keep polling while the content script has not responded yet.
        if (response) return response
      }
      await new Promise((resolve) => setTimeout(resolve, AUTO_TAB_POLL_MS))
    }
    return null
  } catch {
    return null
  } finally {
    if (tabId != null) {
      hiddenFetchTabs.delete(tabId)
      await browser.tabs.remove(tabId).catch(() => undefined)
    }
  }
}

async function loadTiksmartProfile(): Promise<TiksmartProfileResponse> {
  const checkedOut = new Set<string>()
  let lastError: { ok: false; error: string } | null = null

  for (const target of TIKSMART_FETCH_TARGETS) {
    const tabId = await linkreatorTabIdFor(target.prefix)
    if (tabId == null) continue
    const response = await requestTiksmartProfile(tabId)
    if (response?.ok) {
      if (response.data) return response
      // Answered without a signed-in user: that environment is logged out.
      checkedOut.add(target.prefix)
    } else if (response) {
      lastError = response
    }
  }

  for (const target of TIKSMART_FETCH_TARGETS) {
    if (checkedOut.has(target.prefix)) continue
    const response = await readTiksmartInBackgroundTab(target.url, target.prefix)
    if (response?.ok) {
      if (response.data) return response
      checkedOut.add(target.prefix)
    } else if (response) {
      lastError = response
    }
  }

  if (lastError && checkedOut.size === 0) return lastError
  return { ok: true, data: null }
}

// Prefer a tab the user already has on Yopmail. It shares Cloudflare's
// clearance cookie, so an inbox that needed verification once keeps working
// and no extra tab is opened.
async function findYopmailTab(login: string): Promise<number | null> {
  const tabs = await browser.tabs.query({})
  const usable = tabs
    .filter(
      (tab) =>
        tab.id != null &&
        !tab.discarded &&
        yopmailRun?.tabId !== tab.id &&
        /^https:\/\/yopmail\.com\//.test(tab.url ?? ''),
    )
    .sort(
      (a, b) =>
        Number(b.active) - Number(a.active) ||
        Number(b.status === 'complete') - Number(a.status === 'complete'),
    )

  for (const tab of usable) {
    if (tab.id == null) continue
    try {
      const message: YopmailLoginMessage = { type: 'yopmail:login' }
      const state = (await browser.tabs.sendMessage(tab.id, message)) as
        | YopmailLoginResponse
        | undefined
      if (state?.login === login) return tab.id
    } catch {
      // the content script may still be loading
    }
  }

  const fallback = usable[0]
  if (fallback?.id == null) return null
  // The tab is already on Yopmail, so point it at the requested inbox instead
  // of opening another tab that Cloudflare may challenge again.
  await browser.tabs.update(fallback.id, { url: inboxUrl(login) }).catch(() => undefined)
  return fallback.id
}

// Resolves once the tab finishes its next load, so a navigation triggered here
// is not read through the previous document's content script.
function nextTabLoad(tabId: number, timeoutMs: number): Promise<void> {
  return new Promise((resolve) => {
    const done = (): void => {
      clearTimeout(timer)
      browser.tabs.onUpdated.removeListener(listener)
      resolve()
    }
    const timer = setTimeout(done, timeoutMs)
    const listener = (id: number, info: { status?: string }): void => {
      if (id === tabId && info.status === 'complete') done()
    }
    browser.tabs.onUpdated.addListener(listener)
  })
}

async function readYopmail(payload: {
  login: string
  mailId?: string
  requestId: string
  limit?: number
}): Promise<YopmailReadResponse> {
  const login = cleanLogin(payload.login)
  if (!loginValid(login)) return { ok: false, error: 'Invalid email format.' }
  if (yopmailRun) {
    return { ok: false, reason: 'busy', error: 'Another email fetch is already running.' }
  }

  const run: YopmailRun = {
    requestId: payload.requestId,
    tabId: null,
    owned: false,
    cancelled: false,
  }
  yopmailRun = run
  const cancelled = (): YopmailReadResponse => ({
    ok: false,
    reason: 'cancelled',
    error: 'Fetch cancelled.',
  })
  const startedAt = Date.now()
  const deadline = startedAt + YOPMAIL_WAIT_MS

  let tabId: number | null = null
  let keepTab = false
  try {
    if (run.cancelled) return cancelled()
    const existing = await findYopmailTab(login)
    if (run.cancelled) return cancelled()
    if (existing != null) {
      tabId = existing
      // Reload the inbox so the list is current: a tab left open from an
      // earlier fetch keeps its old, possibly empty, iframe document.
      if (!payload.mailId) {
        const loaded = nextTabLoad(tabId, YOPMAIL_LOAD_MS)
        await browser.tabs.update(tabId, { url: inboxUrl(login) }).catch(() => undefined)
        await loaded
      }
    } else {
      const tab = await browser.tabs.create({ url: inboxUrl(login), active: false })
      tabId = tab.id ?? null
      run.owned = true
    }
    run.tabId = tabId
    if (tabId == null) return { ok: false, error: 'Could not open the Yopmail tab.' }
    if (run.cancelled) return cancelled()

    const loginMessage: YopmailLoginMessage = { type: 'yopmail:login' }
    const readMessage: YopmailReadMessage = {
      type: 'yopmail:read',
      payload: { login, mailId: payload.mailId, requestId: run.requestId, limit: payload.limit },
    }

    // Wait for the content script before asking for a read. A tab opened
    // before the extension was loaded has none, so one reload gives it one.
    let ready = false
    let reloaded = false
    while (!ready && Date.now() < deadline) {
      if (run.cancelled) return cancelled()
      try {
        ready = !!(await browser.tabs.sendMessage(tabId, loginMessage))
      } catch {
        // the tab is still loading or the content script is not injected yet
      }
      if (ready) break
      if (!reloaded && payload.mailId && Date.now() - startedAt >= YOPMAIL_RELOAD_MS) {
        reloaded = true
        const loaded = nextTabLoad(tabId, YOPMAIL_LOAD_MS)
        await browser.tabs.reload(tabId).catch(() => undefined)
        await loaded
      }
      await new Promise((resolve) => setTimeout(resolve, YOPMAIL_POLL_MS))
    }
    if (run.cancelled) return cancelled()
    if (!ready) return { ok: false, error: 'Yopmail did not respond. Reload the extension, then try Fetch again.' }

    // One read at a time. The content script cancels its own previous read, so
    // polling it would make every attempt cancel the one before it.
    while (Date.now() < deadline) {
      if (run.cancelled) return cancelled()
      try {
        const response = (await browser.tabs.sendMessage(tabId, readMessage)) as
          | YopmailReadResponse
          | undefined
        if (run.cancelled) return cancelled()
        if (response) {
          if (response.ok || response.reason !== 'captcha') return response
          // A hidden tab cannot ask for verification. Show it, keep it open so
          // the next Fetch reuses the now-verified session.
          keepTab = true
          await browser.tabs.update(tabId, { active: true }).catch(() => undefined)
          const current = await browser.tabs.get(tabId).catch(() => null)
          if (current?.windowId != null) {
            await browser.windows.update(current.windowId, { focused: true }).catch(() => undefined)
          }
          return response
        }
      } catch {
        // the page navigated while reading; the fresh content script answers next
      }
      await new Promise((resolve) => setTimeout(resolve, YOPMAIL_POLL_MS))
    }
    return run.cancelled ? cancelled() : { ok: false, reason: 'timeout', error: 'The Yopmail inbox did not finish loading.' }
  } catch (error) {
    return run.cancelled ? cancelled() : { ok: false, error: String(error) }
  } finally {
    if (tabId != null && run.owned && !keepTab) {
      await browser.tabs.remove(tabId).catch(() => undefined)
    }
    if (yopmailRun === run) yopmailRun = null
  }
}

function cancelYopmail(requestId: string): { ok: true } | { ok: false; error: string } {
  if (!yopmailRun || yopmailRun.requestId !== requestId) {
    return { ok: false, error: 'Fetch already finished.' }
  }
  yopmailRun.cancelled = true
  // Closing a tab this run opened aborts its content-script wait immediately.
  // A reused user tab stays open, so tell its content script to stop instead.
  if (yopmailRun.tabId != null) {
    if (yopmailRun.owned) {
      void browser.tabs.remove(yopmailRun.tabId).catch(() => undefined)
    } else {
      const message: YopmailCancelMessage = {
        type: 'yopmail:cancel',
        payload: { requestId },
      }
      void browser.tabs.sendMessage(yopmailRun.tabId, message).catch(() => undefined)
    }
  }
  return { ok: true }
}

// Non-Yopmail provider requests are direct fetches; each request id owns one
// AbortController so qa:mail-cancel can stop it (Yopmail uses yopmailRun).
const mailRequests = new Map<string, AbortController>()
let mailSecretsQueue: Promise<unknown> = Promise.resolve()

async function loadMailSecrets(): Promise<Record<string, MailSecret>> {
  const stored = await browser.storage.local.get(MAIL_SECRETS_KEY)
  return parseMailSecrets(stored[MAIL_SECRETS_KEY])
}

const mailSecrets: MailSecretStore = {
  async get(accountId) {
    await mailSecretsQueue.catch(() => undefined)
    return (await loadMailSecrets())[accountId] ?? null
  },
  async set(accountId, secret) {
    // Serialize read-modify-write so concurrent creations keep each other's secrets.
    const next = mailSecretsQueue.then(async () => {
      const secrets = await loadMailSecrets()
      secrets[accountId] = secret
      await browser.storage.local.set({ [MAIL_SECRETS_KEY]: secrets })
    })
    mailSecretsQueue = next.catch(() => undefined)
    return next
  },
  async remove(accountId) {
    const next = mailSecretsQueue.then(async () => {
      const secrets = await loadMailSecrets()
      if (!(accountId in secrets)) return
      delete secrets[accountId]
      await browser.storage.local.set({ [MAIL_SECRETS_KEY]: secrets })
    })
    mailSecretsQueue = next.catch(() => undefined)
    return next
  },
}

async function forgetMailSecret(payload: unknown): Promise<{ ok: true }> {
  const raw = payload as { accountId?: unknown } | null | undefined
  const accountId = typeof raw?.accountId === 'string' ? raw.accountId.trim() : ''
  // Reject oversized ids instead of truncating into a different stored key.
  if (!accountId || accountId.length > 300) return { ok: true }
  await mailSecrets.remove(accountId)
  return { ok: true }
}

async function createMailAccount(request: MailCreateRequest): Promise<MailCreateResponse> {
  try {
    return await provisionMailbox(request, mailSecrets)
  } catch (error) {
    return { ok: false, error: errorText(error) }
  }
}

async function readMailClient(request: MailReadRequest): Promise<MailReadResponse> {
  if (!request || typeof request !== 'object') {
    return { ok: false, error: 'Invalid email request.' }
  }
  const provider = mailProvider(request.provider)
  if (!provider) {
    return { ok: false, reason: 'unsupported', error: 'This provider is not supported yet.' }
  }
  const address = normalizeMailAddress(provider.id, request.address)
  if (!address) return { ok: false, error: 'Invalid email address.' }

  if (provider.id === 'yopmail') {
    const result = await readYopmail({
      login: cleanLogin(address),
      mailId: request.mailId,
      requestId: request.requestId,
      limit: 50,
    })
    if (!result.ok) return result
    return {
      ok: true,
      provider: provider.id,
      address,
      mails: result.mails,
      mail: result.mail,
    }
  }

  const requestId = typeof request.requestId === 'string' ? request.requestId : ''
  const controller = new AbortController()
  if (requestId) mailRequests.set(requestId, controller)
  try {
    const result = await readProviderMail(
      provider.id,
      address,
      request.mailId,
      controller.signal,
      mailSecrets,
    )
    if (!result.ok) {
      return result.reason
        ? { ok: false, error: result.error, reason: result.reason }
        : { ok: false, error: result.error }
    }
    return {
      ok: true,
      provider: provider.id,
      address,
      mails: result.mails,
      mail: result.mail,
    }
  } catch (error) {
    return { ok: false, error: errorText(error) }
  } finally {
    if (requestId && mailRequests.get(requestId) === controller) mailRequests.delete(requestId)
  }
}

function cancelMailRequest(requestId: string): { ok: true } | { ok: false; error: string } {
  const id = typeof requestId === 'string' ? requestId : ''
  const controller = id ? mailRequests.get(id) : undefined
  let aborted = false
  if (controller) {
    mailRequests.delete(id)
    controller.abort()
    aborted = true
  }
  const yopmail = cancelYopmail(id)
  if (aborted || yopmail.ok) return { ok: true }
  return { ok: false, error: 'Fetch already finished.' }
}

// DOKU's edge WAF answers 403 to any request carrying a chrome-extension://
// origin, so a session rule strips Origin and Referer from simulator calls.
// urlFilter keeps the rule off DOKU's own checkout POSTs, which run from
// staging.doku.com to sandbox.doku.com and need Origin for CORS.
const DOKU_HEADER_RULE_ID = 9141

// Upsert every time: a session that ran an older build still holds the
// domain-wide rule, so skipping when the id exists would keep it broken.
async function ensureDokuRule(): Promise<void> {
  await browser.declarativeNetRequest.updateSessionRules({
    removeRuleIds: [DOKU_HEADER_RULE_ID],
    addRules: [
      {
        id: DOKU_HEADER_RULE_ID,
        action: {
          type: 'modifyHeaders',
          requestHeaders: [
            { header: 'origin', operation: 'remove' },
            { header: 'referer', operation: 'remove' },
          ],
        },
        condition: {
          requestDomains: ['sandbox.doku.com'],
          urlFilter: '/doku/simulator/v1/',
          requestMethods: ['post'],
          resourceTypes: ['xmlhttprequest', 'other'],
        },
      },
    ],
  })
}

// The call runs here rather than in the panel page: a service-worker fetch is
// what the declarativeNetRequest header rule applies to.
async function callDoku(payload: DokuRequest): Promise<DokuCallResponse> {
  if (!DOKU_CHANNELS.some((item) => item.id === payload.channel)) {
    return { ok: false, error: 'Unknown DOKU channel.' }
  }
  if (
    payload.path !== 'inquiry' &&
    payload.path !== 'payment' &&
    payload.path !== 'payment-notification'
  ) {
    return { ok: false, error: 'Unknown DOKU call.' }
  }
  const method = payload.method === 'GET' ? 'GET' : 'POST'
  // Only BNC's feed carries the VA in the path, and GET must have it.
  if (payload.suffix !== undefined && (method !== 'GET' || !/^\d{10,28}$/.test(payload.suffix))) {
    return { ok: false, error: 'Unknown DOKU call.' }
  }
  if (method === 'GET' && !payload.suffix) {
    return { ok: false, error: 'Unknown DOKU call.' }
  }
  await ensureDokuRule().catch(() => undefined)
  try {
    const suffix = payload.suffix ? `/${payload.suffix}` : ''
    const res = await fetch(`${DOKU_SIM_BASE}/${payload.channel}/${payload.path}${suffix}`, {
      method,
      headers: method === 'POST' ? { 'Content-Type': 'application/json' } : undefined,
      body: method === 'POST' ? JSON.stringify(payload.body) : undefined,
      signal: AbortSignal.timeout(20000),
    })
    return { ok: true, status: res.status, body: await res.text() }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return {
      ok: false,
      error: /abort|timeout/i.test(message) ? 'DOKU did not answer within 20 seconds.' : message,
    }
  }
}

// SingaPay's simulator only answers with server-rendered HTML: Inquiry and Pay
// are real form posts. The content script fills and submits that form, so the
// browser keeps the session and CSRF token; no cookie or header is read here.
const SINGAPAY_POLL_MS = 250
const SINGAPAY_TIMEOUT_MS = 20_000
const SINGAPAY_TAB_QUERY = `${SINGAPAY_ORIGIN}${SINGAPAY_VA_PATH}*`

type SingapayTabMessage =
  | { type: 'singapay:inquiry'; payload: { bank: string; va: string } }
  | { type: 'singapay:pay' }
  | { type: 'singapay:read' }

async function findSingapayTab() {
  const tabs = await browser.tabs.query({ url: SINGAPAY_TAB_QUERY }).catch(() => [])
  return tabs.find((tab) => tab.id != null && !tab.discarded) ?? null
}

function isSingapayForm(url: string): boolean {
  try {
    return new URL(url).pathname === SINGAPAY_VA_PATH
  } catch {
    return false
  }
}

async function sendSingapay(
  tabId: number,
  message: SingapayTabMessage,
): Promise<Record<string, unknown> | undefined> {
  try {
    return (await browser.tabs.sendMessage(tabId, message)) as Record<string, unknown> | undefined
  } catch {
    // The tab may predate the extension reload; inject only on the simulator.
    const tab = await browser.tabs.get(tabId).catch(() => null)
    if (!tab?.url?.startsWith(`${SINGAPAY_ORIGIN}${SINGAPAY_VA_PATH}`)) return undefined
    await browser.scripting
      .executeScript({ target: { tabId }, files: ['content-scripts/singapay-hook.js'] as never })
      .catch(() => undefined)
    return (await browser.tabs.sendMessage(tabId, message).catch(() => undefined)) as
      | Record<string, unknown>
      | undefined
  }
}

async function waitSingapay(tabId: number, test: (url: string) => boolean) {
  const deadline = Date.now() + SINGAPAY_TIMEOUT_MS
  while (Date.now() < deadline) {
    const tab = await browser.tabs.get(tabId).catch(() => null)
    // A redirect to the login page is final; do not wait out the timeout.
    if (tab?.url?.includes('/login')) return null
    if (tab?.status === 'complete' && tab.url && test(tab.url)) return tab
    await new Promise((resolve) => setTimeout(resolve, SINGAPAY_POLL_MS))
  }
  return null
}

async function openSingapay(): Promise<SingapayResponse> {
  const tab = await findSingapayTab()
  if (tab?.id != null) {
    await browser.tabs.update(tab.id, { active: true }).catch(() => undefined)
    return { ok: true, state: 'ready' }
  }
  await browser.tabs.create({ url: SINGAPAY_VA_URL, active: true })
  return { ok: true, state: 'no-tab' }
}

async function readSingapay(tabId: number): Promise<SingapayResponse> {
  for (let attempt = 0; attempt < 40; attempt++) {
    const result = (await sendSingapay(tabId, { type: 'singapay:read' })) as
      | SingapayResult
      | undefined
    if (result && result.kind !== 'unknown') return { ok: true, result }
    await new Promise((resolve) => setTimeout(resolve, SINGAPAY_POLL_MS))
  }
  return { ok: false, error: 'SingaPay returned a page the extension could not read.' }
}

async function runSingapayInquiry(request: SingapayRequest): Promise<SingapayResponse> {
  if (!request.bank || !request.va) {
    return { ok: false, error: 'Choose a bank and enter a VA number.' }
  }
  const tab = await findSingapayTab()
  if (tab?.id == null) return { ok: false, error: 'Open SingaPay and sign in first.' }
  const tabId = tab.id

  // Start from the form: a result or payment page has no fields. Skip the
  // navigation when the tab is already there so a reload cannot race the submit.
  const current = await browser.tabs.get(tabId).catch(() => null)
  if (!current?.url || !isSingapayForm(current.url)) {
    await browser.tabs.update(tabId, { url: SINGAPAY_VA_URL }).catch(() => undefined)
  }
  const form = await waitSingapay(tabId, isSingapayForm)
  if (!form) {
    const current = await browser.tabs.get(tabId).catch(() => null)
    return {
      ok: false,
      error: current?.url?.includes('/login')
        ? 'Login to SingaPay first.'
        : 'SingaPay simulator did not load.',
    }
  }

  const sent = (await sendSingapay(tabId, {
    type: 'singapay:inquiry',
    payload: { bank: request.bank, va: request.va },
  })) as { ok?: boolean; error?: string } | undefined
  if (!sent?.ok) return { ok: false, error: sent?.error ?? 'Could not fill the SingaPay form.' }

  const answered = await waitSingapay(tabId, (url) => url.includes('/inquiry'))
  if (!answered) {
    const current = await browser.tabs.get(tabId).catch(() => null)
    return {
      ok: false,
      error: current?.url?.includes('/login')
        ? 'Login to SingaPay first.'
        : 'SingaPay did not answer the inquiry.',
    }
  }
  return await readSingapay(tabId)
}

async function runSingapayPay(): Promise<SingapayResponse> {
  const tab = await findSingapayTab()
  if (tab?.id == null) return { ok: false, error: 'Open SingaPay and sign in first.' }
  const tabId = tab.id

  const sent = (await sendSingapay(tabId, { type: 'singapay:pay' })) as
    | { ok?: boolean; error?: string }
    | undefined
  if (!sent?.ok) return { ok: false, error: sent?.error ?? 'Run an inquiry first.' }

  const answered = await waitSingapay(tabId, (url) => url.includes('/pay'))
  if (!answered) return { ok: false, error: 'SingaPay did not answer the payment.' }
  return await readSingapay(tabId)
}

async function handleSingapay(request: SingapayRequest): Promise<SingapayResponse> {
  if (request.action === 'open') return await openSingapay()
  if (request.action === 'inquiry') return await runSingapayInquiry(request)
  if (request.action === 'pay') return await runSingapayPay()
  return { ok: false, error: 'Unknown SingaPay action.' }
}

async function loadJarvisTasks(force: boolean): Promise<JarvisTasksResponse> {
  const stored = await browser.storage.session.get(JARVIS_TASKS_KEY)
  const cached = stored[JARVIS_TASKS_KEY] as JarvisMyTasks | undefined
  if (!force && cached && Date.now() - cached.fetchedAt < JARVIS_TTL_MS) {
    return { ok: true, data: cached }
  }

  const tabs = await browser.tabs.query({ url: 'https://jarvis.smarketing.id/*' })
  const tab =
    tabs.find(
      (item) =>
        item.id != null && !hiddenFetchTabs.has(item.id) && item.status === 'complete' && !item.discarded,
    ) ??
    tabs.find((item) => item.id != null && !hiddenFetchTabs.has(item.id) && !item.discarded)

  let fetched: JarvisFetchResponse
  if (tab?.id != null) {
    try {
      fetched = await requestJarvis(tab.id)
    } catch (error) {
      await browser.storage.session.remove(JARVIS_TASKS_KEY)
      return {
        ok: false,
        reason: 'network',
        error: `Failed to reach the Jarvis tab: ${String(error)}`,
      }
    }
  } else {
    // No Jarvis tab is open: read it from a hidden tab that closes itself.
    fetched = await readJarvisInBackgroundTab()
  }

  if (!fetched?.ok) {
    // Signed out or broken: drop the cached tasks so the panel cannot show them again.
    await browser.storage.session.remove(JARVIS_TASKS_KEY)
    if (fetched?.status === 401) {
      return {
        ok: false,
        reason: 'unauthorized',
        error: 'Not signed in to Jarvis. Log in, then click Get Data again.',
      }
    }
    return {
      ok: false,
      reason: tab?.id == null ? 'no-tab' : 'network',
      error:
        tab?.id == null
          ? `Could not read Jarvis (${fetched?.error ?? 'unknown'}). Open Jarvis, log in, then try again.`
          : `Jarvis returned an error (${fetched?.error ?? 'unknown'}).`,
    }
  }

  try {
    const data = pickJarvisTasks(fetched.me, fetched.sprint)
    await browser.storage.session.set({ [JARVIS_TASKS_KEY]: data })
    return { ok: true, data }
  } catch (error) {
    await browser.storage.session.remove(JARVIS_TASKS_KEY)
    return { ok: false, reason: 'network', error: String(error) }
  }
}

async function handle(
  message: RuntimeMessage,
  sender: { tab?: { id?: number } },
): Promise<CaptureResponse | MetaResponse | TiksmartProfileResponse | ScreenshotResponse | VideoResponse | ActionResponse | AutoResponse | RecordResponse | NetworkListResponse | JarvisTasksResponse | YopmailReadResponse | MailReadResponse | MailCreateResponse | DokuCallResponse | RegisterResponse | { ok: true }> {
  const senderTabId = sender.tab?.id

  switch (message.type) {
    case 'qa:page': {
      if (senderTabId != null) {
        await mutate(senderTabId, (state) => {
          state.page = message.payload
        })
        // Hidden Get Data tabs are transient; do not replace the panel's page.
        if (hiddenFetchTabs.has(senderTabId)) return { ok: true }
      }
      // Tiksmart pages are not Linkreator account pages; broadcasting them would
      // wipe the Linkreator card and report metadata in an open panel.
      if (isTiksmartUrl(message.payload.url)) return { ok: true }
      // keep an open panel in sync with route, user, and viewport changes
      void browser.runtime
        .sendMessage({ type: 'qa:page-updated', payload: message.payload })
        .catch(() => undefined)
      return { ok: true }
    }
    case 'qa:step': {
      if (senderTabId != null) {
        await mutate(senderTabId, (state) => {
          // logs imply steps: API groups need the clicked action they belong to
          if (!state.recording && !state.logs) return false
          push(state.steps, message.payload, MAX_STEPS)
        })
      }
      return { ok: true }
    }
    case 'qa:console': {
      if (senderTabId != null) {
        await mutate(senderTabId, (state) => {
          if (!state.logs) return false
          push(state.console, message.payload, MAX_CONSOLE)
        })
      }
      return { ok: true }
    }
    case 'qa:step-remove': {
      const tabId = await activeTabId()
      if (tabId != null) {
        await mutate(tabId, (state) => {
          state.steps.splice(message.payload.index, 1)
        })
      }
      return { ok: true }
    }
    case 'qa:steps-clear': {
      const tabId = await activeTabId()
      if (tabId != null) {
        await mutate(tabId, (state) => {
          state.steps = []
        })
      }
      return { ok: true }
    }
    case 'qa:network-clear': {
      await clearNetwork(message.payload.tabId)
      void browser.runtime
        .sendMessage({ type: 'qa:network-cleared', payload: { tabId: message.payload.tabId } })
        .catch(() => undefined)
      return { ok: true }
    }
    case 'qa:network-clear-all': {
      await clearAllNetwork()
      void browser.runtime
        .sendMessage({ type: 'qa:network-reset' })
        .catch(() => undefined)
      return { ok: true }
    }
    case 'qa:network-list': {
      const data = await listNetwork(message.payload.tabId)
      return { ok: true, data }
    }
    case 'qa:console-clear': {
      await mutate(message.payload.tabId, (state) => {
        state.console = []
      })
      return { ok: true }
    }
    case 'qa:http': {
      if (senderTabId != null) {
        const state = await loadState(senderTabId)
        if (state.logs) await recordNetwork(senderTabId, message.payload)
      }
      return { ok: true }
    }
    case 'qa:record': {
      const tabId = message.payload.tabId ?? (await activeTabId())
      if (tabId == null) return { ok: false, error: 'No active tab to record' }
      await mutate(tabId, (state) => {
        state.recording = message.payload.active
      })
      return { ok: true, tabId }
    }
    case 'qa:logs': {
      const tabId = message.payload.tabId ?? (await activeTabId())
      if (tabId == null) return { ok: false, error: 'No active tab to record' }
      await mutate(tabId, (state) => {
        state.logs = message.payload.active
      })
      return { ok: true, tabId }
    }
    case 'qa:meta': {
      // No open Linkreator tab is required; staging then production are checked,
      // opening hidden tabs when necessary.
      return await loadLinkreatorMeta()
    }
    case 'qa:tiksmart-profile': {
      return await loadTiksmartProfile()
    }
    case 'qa:capture': {
      const tabId = message.payload?.tabId ?? (await activeTabId())
      const data: CaptureData = tabId != null
        ? await loadState(tabId)
        : { page: null, steps: [], console: [], recording: false, logs: false }
      return { ok: true, data, tabId }
    }
    case 'qa:video-start': {
      const existing = await loadVideo()
      if (existing) return { ok: true, state: existing }

      // A page overlay records its own tab; the panel has no tab and falls back
      // to the Linkreator tab.
      const tabId = senderTabId ?? (await captureTabId())
      if (tabId == null) return { ok: false, error: 'No active tab to record' }
      const state = await loadState(tabId)
      const base = videoFilename(state.page, tabId, message.payload?.label)

      // A picked screen/window records in its own tab, so the side panel
      // closing does not end the recording. Panel calls always take this path
      // because Chrome cannot grant activeTab from a side-panel click.
      if (needsScreenPicker(message.payload?.pick, senderTabId)) {
        return startPickedVideo(tabId, base)
      }

      try {
        await discardClip()
        await ensureOffscreen()
        const streamId = await browser.tabCapture.getMediaStreamId({ targetTabId: tabId })
        const started = await sendOffscreen({
          target: 'offscreen',
          type: 'start',
          streamId,
          base,
          crop: readCrop(message.payload?.crop),
        })
        if (!started?.ok) {
          await closeOffscreen()
          return { ok: false, error: started?.error ?? 'The recorder did not start' }
        }
        const video: VideoState = { tabId, startedAt: Date.now(), filename: `${base}.mp4` }
        await browser.storage.session.set({ [VIDEO_KEY]: video })
        return { ok: true, state: video }
      } catch (error) {
        await closeOffscreen()
        const text = errorText(error)
        // Chrome only captures a tab after the extension was invoked on it
        // (activeTab), and the grant is lost on reload or navigation.
        if (isTabCaptureUnavailable(error)) {
          return {
            ok: false,
            reason: 'tab-capture-unavailable',
            error: 'Tab capture is not available on this page. Use the screen picker to record instead.',
          }
        }
        return { ok: false, error: text }
      }
    }
    case 'qa:recorder-ready': {
      const pick = senderTabId != null ? await takePick(senderTabId) : null
      if (!pick) return { ok: true }
      const video: VideoState = {
        tabId: pick.videoTabId,
        startedAt: Date.now(),
        filename: `${pick.base}.mp4`,
        recorderTabId: pick.tabId,
      }
      await browser.storage.session.set({ [VIDEO_KEY]: video })
      pick.resolve({ ok: true, state: video })
      return { ok: true }
    }
    case 'qa:recorder-failed': {
      const pick = senderTabId != null ? await takePick(senderTabId) : null
      if (!pick) return { ok: true }
      await browser.tabs.remove(pick.tabId).catch(() => undefined)
      pick.resolve({
        ok: false,
        cancelled: message.payload.cancelled,
        error: message.payload.error,
      })
      return { ok: true }
    }
    case 'qa:video-stop': {
      const video = await loadVideo()
      if (!video) return { ok: true, state: null }

      const stopped =
        video.recorderTabId != null
          ? await stopRecorderTab(video.recorderTabId)
          : await sendOffscreen({ target: 'offscreen', type: 'stop' })
      await browser.storage.session.remove(VIDEO_KEY)
      if (!stopped?.ok || !stopped.clip) {
        return { ok: false, error: stopped?.error ?? 'The recording could not be saved' }
      }
      const clip =
        video.recorderTabId != null
          ? { ...stopped.clip, recorderTabId: video.recorderTabId }
          : stopped.clip
      await saveClip(clip)
      return { ok: true, clip }
    }
    case 'qa:video-state': {
      return { ok: true, state: await loadVideo(), clip: await loadClip() }
    }
    case 'qa:video-download': {
      const clip = await loadClip()
      if (!clip) return { ok: false, error: 'There is no recording to download' }
      try {
        await saveVideo(clip.url, clip.filename)
      } catch (error) {
        return { ok: false, error: `The video could not be downloaded: ${errorText(error)}` }
      }
      return { ok: true, clip }
    }
    case 'qa:video-discard': {
      await discardClip()
      return { ok: true }
    }
    case 'qa:video-finished': {
      // the recorders stop themselves at the duration cap
      await browser.storage.session.remove(VIDEO_KEY)
      const clip =
        senderTabId != null ? { ...message.payload, recorderTabId: senderTabId } : message.payload
      await saveClip(clip)
      void browser.runtime
        .sendMessage({ type: 'qa:video-ended', payload: clip })
        .catch(() => undefined)
      return { ok: true }
    }
    case 'qa:clear': {
      const tabId = await activeTabId()
      if (tabId != null) {
        await mutate(tabId, (state) => {
          state.steps = []
          state.console = []
        })
        await clearNetwork(tabId)
        void browser.runtime
          .sendMessage({ type: 'qa:network-cleared', payload: { tabId } })
          .catch(() => undefined)
      }
      return { ok: true }
    }
    case 'qa:screenshot': {
      try {
        // The Mobile View overlay captures its own tab; the panel has none.
        const tabId = senderTabId ?? (await captureTabId())
        if (tabId == null) return { ok: false, error: 'Open a Linkreator tab first.' }
        const tab = await browser.tabs.get(tabId)
        // a background tab cannot be captured; bring it to the front first
        if (!tab.active) await browser.tabs.update(tabId, { active: true })
        const dataUrl = await browser.tabs.captureVisibleTab(tab.windowId, { format: 'png' })
        return { ok: true, dataUrl }
      } catch (error) {
        const text = error instanceof Error ? error.message : String(error)
        return { ok: false, error: `${text}. Make sure the page is visible, then try again.` }
      }
    }
    case 'qa:shot-edit': {
      // Content scripts cannot open tabs, so the overlay hands the image here.
      const { dataUrl, filename } = message.payload
      // The overlay is page-side input; only a PNG data URL reaches storage.
      if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/') || typeof filename !== 'string') {
        return { ok: false, error: 'Invalid screenshot' }
      }
      await browser.storage.local.set({ [SHOT_EDIT_KEY]: { dataUrl, filename } })
      await browser.tabs.create({ url: browser.runtime.getURL('/editor.html') })
      return { ok: true }
    }
    case 'qa:tab-capture': {
      let { tabId } = message.payload
      const known = tabId >= 0 ? await browser.tabs.get(tabId).catch(() => null) : null
      // DOKU checkout, simulator, and Tiksmart pages are QA evidence too; the
      // Linkreator fallback must not steal the console away from them.
      const onQaPage =
        /^https:\/\/(staging\.)?linkreator\.id\//.test(known?.url ?? '') ||
        /^https:\/\/sandbox\.doku\.com\//.test(known?.url ?? '') ||
        /^https:\/\/(staging\.)?tiksmart\.ai\//.test(known?.url ?? '')
      if (!onQaPage) {
        tabId = (await linkreatorTabId()) ?? (known ? tabId : (await activeTabId()) ?? -1)
      }
      const state = await loadState(tabId)
      if (!state.page && tabId >= 0) {
        // content scripts are missing after an extension reload; ask the page once
        await refreshTabPage(tabId)
        return { ok: true, data: await loadState(tabId), tabId }
      }
      return { ok: true, data: state, tabId }
    }
    case 'qa:register': {
      const tabId = await linkreatorTabId()
      if (tabId == null) return { ok: false, error: 'Open Linkreator in a tab first.' }
      try {
        const response = (await browser.tabs.sendMessage(tabId, message)) as
          | RegisterResponse
          | undefined
        return response ?? { ok: false, error: 'No response from the page.' }
      } catch {
        return { ok: false, error: 'Reload the Linkreator page, then try again.' }
      }
    }
    case 'qa:auto-start': {
      const tabId = await activeTabId()
      if (tabId == null) return { ok: false, error: 'No active tab to generate products' }
      if (await runningJob()) return { ok: false, error: 'A generation is already running' }

      const requested = Array.isArray(message.payload.configs) ? message.payload.configs : []
      if (requested.length === 0) return { ok: false, error: 'No product config to generate' }
      if (requested.length > 7) return { ok: false, error: 'At most 7 product configs' }
      const configs: AutoConfig[] = []
      let total = 0
      for (const item of requested) {
        const parsed = normalizeAutoConfig(item)
        if ('error' in parsed) return { ok: false, error: parsed.error }
        configs.push(parsed.config)
        total += parsed.config.count
      }
      // Refuse to run on a content script left over from an older extension build.
      const ping = (await browser.tabs
        .sendMessage(tabId, { type: 'qa:auto-ping' })
        .catch(() => null)) as { protocol?: number } | null
      if (ping?.protocol !== AUTO_PROTOCOL) {
        return { ok: false, error: 'Reload the Linkreator page, then try again.' }
      }

      const job: AutoJob = { tabId, running: true, done: 0, total, items: [] }
      await saveJob(job)
      broadcastJob(job)
      try {
        await browser.tabs.sendMessage(tabId, {
          type: 'qa:auto-run',
          payload: { configs },
        })
      } catch {
        job.running = false
        job.error = 'Open a Linkreator page first, then try again.'
        await saveJob(job)
        broadcastJob(job)
        return { ok: false, error: job.error }
      }
      return { ok: true, job }
    }
    case 'qa:auto-stop': {
      const tabId = await activeTabId()
      const job = (tabId != null ? await loadJob(tabId) : null) ?? (await runningJob())
      if (!job) return { ok: true, job: null }
      job.running = false
      await saveJob(job)
      broadcastJob(job)
      void browser.tabs.sendMessage(job.tabId, { type: 'qa:auto-stop' }).catch(() => undefined)
      return { ok: true, job }
    }
    case 'qa:auto-clear': {
      const tabId = await activeTabId()
      const job = tabId != null ? await loadJob(tabId) : null
      if (job?.running) return { ok: false, error: 'A generation is running' }
      if (tabId != null) await browser.storage.session.remove(`${AUTO_PREFIX}${tabId}`)
      broadcastJob(null)
      return { ok: true, job: null }
    }
    case 'qa:auto-state': {
      const tabId = await activeTabId()
      const job = (tabId != null ? await loadJob(tabId) : null) ?? (await runningJob())
      return { ok: true, job }
    }
    case 'qa:auto-ready': {
      // A reload kills the content script loop, so any running job is dead.
      if (senderTabId != null) {
        const job = await loadJob(senderTabId)
        if (job?.running) {
          job.running = false
          job.error = 'Page reloaded; generation stopped.'
          await saveJob(job)
          broadcastJob(job)
        }
      }
      return { ok: true }
    }
    case 'qa:auto-progress': {
      if (senderTabId != null) {
        const job = await loadJob(senderTabId)
        if (job) {
          job.items.push(message.payload)
          job.done = job.items.length
          if (job.done >= job.total) job.running = false
          await saveJob(job)
          broadcastJob(job)
        }
      }
      return { ok: true }
    }
    case 'qa:auto-finished': {
      if (senderTabId != null) {
        const job = await loadJob(senderTabId)
        if (job) {
          job.running = false
          if (message.payload.error) job.error = message.payload.error
          await saveJob(job)
          broadcastJob(job)
        }
      }
      return { ok: true }
    }
    case 'qa:jarvis-tasks':
      return await loadJarvisTasks(message.payload?.force === true)
    case 'qa:yopmail':
      return await readYopmail(message.payload)
    case 'qa:yopmail-cancel':
      return cancelYopmail(message.payload.requestId)
    case 'qa:mail-inbox':
      return await readMailClient(message.payload)
    case 'qa:mail-cancel':
      return cancelMailRequest(message.payload.requestId)
    case 'qa:mail-create':
      return await createMailAccount(message.payload)
    case 'qa:mail-forget':
      return await forgetMailSecret(message.payload)
    case 'qa:doku':
      return await callDoku(message.payload)
    case 'qa:singapay':
      return await handleSingapay(message.payload)
    default:
      return { ok: false, error: 'Unknown message' }
  }
}

async function createQaMenuGroup(group: QaMenuGroup, parentPath: string[]): Promise<void> {
  const path = [...parentPath, group.id]
  const groupId = qaMenuId(path)
  const values = group.values ?? []
  // One value means the item itself inserts it, no extra submenu.
  const clickable = !group.groups?.length && values.length === 1
  await browser.contextMenus.create({
    id: groupId,
    parentId: qaMenuId(parentPath),
    title: group.title,
    contexts: ['editable'],
  })
  if (clickable) return
  for (const child of group.groups ?? []) await createQaMenuGroup(child, path)
  for (const [index, value] of values.entries()) {
    await browser.contextMenus.create({
      id: qaMenuId(path, index),
      parentId: groupId,
      title: qaMenuLabel(value),
      contexts: ['editable'],
    })
  }
}

async function sendQaValue(tabId: number, frameId: number, value: string): Promise<boolean> {
  const message = { type: 'qa:insert-value' as const, payload: { value } }
  const response = (await browser.tabs
    .sendMessage(tabId, message, { frameId })
    .catch(() => null)) as { ok?: boolean } | null
  return response?.ok === true
}

// A tab opened before the menu feature keeps an old content script, so inject
// the current one when the message is not handled.
async function insertQaValue(tabId: number, frameId: number, value: string): Promise<void> {
  if (await sendQaValue(tabId, frameId, value)) return
  await browser.scripting
    .executeScript({ target: { tabId }, files: ['content-scripts/content.js'] as never })
    .catch(() => undefined)
  await sendQaValue(tabId, frameId, value)
}

async function registerQaMenus(): Promise<void> {
  // The API is missing on dev builds loaded before the permission was added.
  if (!browser.contextMenus) return
  await browser.contextMenus.removeAll()
  await browser.contextMenus.create({
    id: qaMenuId([]),
    title: 'MEA Toolkit',
    contexts: ['editable'],
    documentUrlPatterns: QA_MENU_URLS,
  })
  for (const category of QA_MENUS) await createQaMenuGroup(category, [])
}

export default defineBackground(() => {
  // Chrome's own action-click toggle is the only way to close the panel:
  // sidePanel has an open() but no close(). Enabling it here means a second
  // click on the toolbar icon closes the panel, like every other extension.
  void browser.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: true })
    .catch(() => undefined)

  browser.tabs.onRemoved.addListener((tabId) => {
    pending.delete(tabId)
    void browser.storage.session.remove(stateKey(tabId))
    void browser.storage.session.remove(`${AUTO_PREFIX}${tabId}`)
    void finishVideoForClosedTab(tabId)
    void handleRecorderTabClosed(tabId)
    // the network log is per tab and would otherwise keep the tab's id forever
    void clearNetwork(tabId).catch(() => undefined)
  })

  // IndexedDB outlives a browser restart, so drop logs from the previous run
  // before a reused tab id can mix two sessions together.
  browser.runtime.onStartup.addListener(() => {
    void clearAllNetwork().catch(() => undefined)
    void registerQaMenus().catch(() => undefined)
  })
  browser.runtime.onInstalled.addListener(() => {
    void clearAllNetwork().catch(() => undefined)
    void browser.storage.session.remove(JARVIS_TASKS_KEY).catch(() => undefined)
    void ensureDokuRule().catch(() => undefined)
    void registerQaMenus().catch(() => undefined)
  })

  browser.contextMenus?.onClicked.addListener((info, tab) => {
    if (!tab?.id || typeof info.menuItemId !== 'string') return
    const value = qaValue(info.menuItemId)
    if (value === null) return
    void insertQaValue(tab.id, info.frameId ?? 0, value)
  })

  browser.webRequest.onBeforeRequest.addListener((details) => {
    if (details.tabId < 0) return
    pendingOf(details.tabId).set(details.requestId, Date.now())
  }, API_FILTER)

  browser.webRequest.onCompleted.addListener((details) => {
    if (details.tabId < 0) return
    const startedAt = pendingOf(details.tabId).get(details.requestId) ?? Date.now()
    pendingOf(details.tabId).delete(details.requestId)
    void loadState(details.tabId)
      .then((state) => {
        if (!state.logs) return
        return recordNetwork(details.tabId, {
          at: Date.now(),
          method: details.method,
          url: details.url,
          status: details.statusCode ?? 0,
          durationMs: Date.now() - startedAt,
        })
      })
      .catch(() => undefined)
  }, API_FILTER)

  browser.webRequest.onErrorOccurred.addListener((details) => {
    if (details.tabId < 0) return
    pendingOf(details.tabId).delete(details.requestId)
    void loadState(details.tabId)
      .then((state) => {
        if (!state.logs) return
        return recordNetwork(details.tabId, {
          at: Date.now(),
          method: details.method,
          url: details.url,
          status: 0,
          durationMs: 0,
          error: details.error,
        })
      })
      .catch(() => undefined)
  }, API_FILTER)

  browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
    // messages addressed to the offscreen recorder are handled there
    if ((message as { target?: string } | null)?.target === 'offscreen') return
    handle(message as RuntimeMessage, sender)
      .then(sendResponse)
      .catch((error: unknown) => sendResponse({ ok: false, error: String(error) }))
    return true
  })
})
