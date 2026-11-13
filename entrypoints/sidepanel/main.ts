import { browser } from 'wxt/browser'
import { envLabel } from '../../utils/env'
import { buildMarkdown, type ReportForm } from '../../utils/report'
import type { CaptureData, CaptureResponse, MetaResponse, PageInfo, ScreenshotResponse } from '../../utils/types'

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id)
  if (!node) throw new Error(`Element #${id} not found`)
  return node as T
}

const ui = {
  url: el<HTMLDivElement>('page-url'),
  envRow: el<HTMLSpanElement>('env-row'),
  userId: el<HTMLSpanElement>('user-id'),
  fullName: el<HTMLSpanElement>('full-name'),
  email: el<HTMLSpanElement>('email'),
  emailStatus: el<HTMLSpanElement>('email-status'),
  phone: el<HTMLSpanElement>('phone'),
  phoneStatus: el<HTMLSpanElement>('phone-status'),
  packageName: el<HTMLSpanElement>('package'),
  kyc: el<HTMLSpanElement>('kyc'),
  affiliateStatus: el<HTMLSpanElement>('affiliate-status'),
  totalProduct: el<HTMLSpanElement>('total-product'),
  totalSubdomain: el<HTMLSpanElement>('total-subdomain'),
  totalLandingPage: el<HTMLSpanElement>('total-landing-page'),
  totalCreatorLink: el<HTMLSpanElement>('total-creator-link'),
  balance: el<HTMLSpanElement>('balance'),
  pendingBalance: el<HTMLSpanElement>('pending-balance'),
  remainingWithdrawalLimit: el<HTMLSpanElement>('remaining-withdrawal-limit'),
  capture: el<HTMLButtonElement>('capture'),
  clear: el<HTMLButtonElement>('clear'),
  shot: el<HTMLButtonElement>('shot'),
  shotPreview: el<HTMLImageElement>('shot-preview'),
  shotActions: el<HTMLDivElement>('shot-actions'),
  copyShot: el<HTMLButtonElement>('copy-shot'),
  removeShot: el<HTMLButtonElement>('remove-shot'),
  title: el<HTMLInputElement>('title'),
  summary: el<HTMLTextAreaElement>('summary'),
  device: el<HTMLSelectElement>('device'),
  expected: el<HTMLTextAreaElement>('expected'),
  actual: el<HTMLTextAreaElement>('actual'),
  copy: el<HTMLButtonElement>('copy'),
  clearForm: el<HTMLButtonElement>('clear-form'),
  start: el<HTMLButtonElement>('start'),
  stop: el<HTMLButtonElement>('stop'),
  preview: el<HTMLPreElement>('preview'),
  stepCount: el<HTMLSpanElement>('step-count'),
  steps: el<HTMLOListElement>('steps'),
  consoleCount: el<HTMLSpanElement>('console-count'),
  consoleList: el<HTMLUListElement>('console'),
  networkCount: el<HTMLSpanElement>('network-count'),
  networkList: el<HTMLUListElement>('network'),
}

let current: CaptureData | null = null
let shotDataUrl: string | null = null

function readForm(): ReportForm {
  return {
    title: ui.title.value,
    summary: ui.summary.value,
    device: ui.device.value as ReportForm['device'],
    expected: ui.expected.value,
    actual: ui.actual.value,
  }
}

function updatePreview(): void {
  if (!current) {
    ui.preview.textContent = 'Open a Linkreator page, then click "Capture page data".'
    return
  }
  const screenshotNote = shotDataUrl ? '\n\nScreenshot: attached (separate PNG file).' : ''
  ui.preview.textContent = buildMarkdown(current, readForm()) + screenshotNote
}

function statusLabel(verified: boolean): string {
  return verified ? 'Verified' : 'Unverified'
}

function setStatus(node: HTMLSpanElement, value: string): void {
  node.textContent = value || '-'
  node.className = ''
  if (value === 'Verified') node.classList.add('status-verified')
  if (value === 'Unverified') node.classList.add('status-unverified')
  if (value === 'In Process') node.classList.add('status-in-process')
  if (value === 'Rejected') node.classList.add('status-rejected')
}

function rupiah(value: number): string {
  return `Rp ${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(value)}`
}

function renderMeta(page: PageInfo | null): void {
  const user = page?.user ?? null
  const stats = page?.stats ?? null

  ui.url.textContent = page?.url ?? '-'
  ui.envRow.textContent = page ? envLabel(page.env) : '-'
  ui.userId.textContent = user?.id || '-'
  ui.fullName.textContent = user?.name || '-'
  ui.email.textContent = user?.email || '-'
  setStatus(ui.emailStatus, user ? statusLabel(user.emailVerified) : '')
  ui.phone.textContent = user?.phone || '-'
  setStatus(ui.phoneStatus, user ? statusLabel(user.phoneVerified) : '')
  ui.packageName.textContent = user?.package || '-'
  ui.totalProduct.textContent = stats ? String(stats.totalProduct) : '-'
  ui.totalSubdomain.textContent = stats ? String(stats.totalSubdomain) : '-'
  ui.totalLandingPage.textContent = stats ? String(stats.totalLandingPage) : '-'
  ui.totalCreatorLink.textContent = stats ? String(stats.totalCreatorLink) : '-'
  ui.balance.textContent = stats ? rupiah(stats.balance) : '-'
  ui.pendingBalance.textContent = stats ? rupiah(stats.pendingBalance) : '-'
  ui.remainingWithdrawalLimit.textContent = stats ? String(stats.remainingWithdrawalLimit) : '-'

  setStatus(ui.kyc, user?.kyc || '')
  setStatus(ui.affiliateStatus, user ? statusLabel(user.accountVerified) : '')
}

function renderRecording(): void {
  const active = current?.recording ?? false
  ui.start.disabled = active
  ui.stop.disabled = !active
}

function render(): void {
  renderMeta(current?.page ?? null)

  ui.stepCount.textContent = String(current?.steps.length ?? 0)
  ui.steps.replaceChildren(
    ...(current?.steps ?? []).map((step) => {
      const item = document.createElement('li')
      item.textContent = step.label
      return item
    }),
  )

  ui.consoleCount.textContent = String(current?.console.length ?? 0)
  ui.consoleList.replaceChildren(
    ...(current?.console ?? []).map((entry) => {
      const item = document.createElement('li')
      item.textContent = `[${entry.level}] ${entry.message}`
      return item
    }),
  )

  ui.networkCount.textContent = String(current?.network.length ?? 0)
  ui.networkList.replaceChildren(
    ...(current?.network ?? []).map((entry) => {
      const item = document.createElement('li')
      const status = entry.status === 0 ? entry.error ?? 'failed' : String(entry.status)
      item.textContent = `${entry.method} ${entry.url} -> ${status} (${entry.durationMs} ms)`
      if (entry.status === 0 || entry.status >= 400) item.classList.add('failed')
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
        : { page, steps: [], console: [], network: [], recording: false }
      renderMeta(page)
      updatePreview()
    }
  } catch {
    // keep showing the previous data
  } finally {
    setCaptureLoading(false)
  }
}

async function refresh(): Promise<void> {
  setCaptureLoading(true)
  try {
    const response = (await browser.runtime.sendMessage({ type: 'qa:capture' })) as CaptureResponse
    if (response?.ok) {
      current = response.data
      render()
    }
  } catch {
    // keep showing the previous data
  } finally {
    setCaptureLoading(false)
  }
}

function clearData(): void {
  renderMeta(null)
}

async function takeShot(): Promise<void> {
  ui.shot.disabled = true
  try {
    const response = (await browser.runtime.sendMessage({ type: 'qa:screenshot' })) as ScreenshotResponse
    if (!response?.ok) return
    shotDataUrl = response.dataUrl
    ui.shotPreview.src = response.dataUrl
    ui.shotPreview.hidden = false
    ui.shotActions.hidden = false
    updatePreview()
  } catch {
    // screenshot stays as-is on failure
  } finally {
    ui.shot.disabled = false
  }
}

function removeShot(): void {
  shotDataUrl = null
  ui.shotPreview.hidden = true
  ui.shotPreview.removeAttribute('src')
  ui.shotActions.hidden = true
  updatePreview()
}

async function copyReport(): Promise<void> {
  try {
    await navigator.clipboard.writeText(ui.preview.textContent ?? '')
  } catch {
    // clipboard may be unavailable
  }
}

async function clearForm(): Promise<void> {
  ui.title.form?.reset()
  if (current) current = { ...current, steps: [], console: [], network: [] }
  render()
  try {
    await browser.runtime.sendMessage({ type: 'qa:clear' })
  } catch {
    // evidence is still cleared locally
  }
}

async function setRecording(active: boolean): Promise<void> {
  try {
    await browser.runtime.sendMessage({ type: 'qa:record', payload: { active } })
    if (current) current = { ...current, recording: active }
  } catch {
    // keep the previous recording state
  }
  if (active) {
    renderRecording()
    return
  }
  await refresh()
}

async function copyShot(): Promise<void> {
  if (!shotDataUrl) return
  try {
    const blob = await (await fetch(shotDataUrl)).blob()
    await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })])
  } catch {
    // clipboard may be unavailable
  }
}

ui.capture.addEventListener('click', () => void refreshMeta())
ui.clear.addEventListener('click', clearData)
ui.shot.addEventListener('click', () => void takeShot())
ui.copy.addEventListener('click', () => void copyReport())
ui.clearForm.addEventListener('click', () => void clearForm())
ui.start.addEventListener('click', () => void setRecording(true))
ui.stop.addEventListener('click', () => void setRecording(false))
ui.copyShot.addEventListener('click', () => void copyShot())
ui.removeShot.addEventListener('click', removeShot)

for (const input of [ui.title, ui.summary, ui.expected, ui.actual]) {
  input.addEventListener('input', updatePreview)
}
ui.device.addEventListener('change', updatePreview)

void refresh()
