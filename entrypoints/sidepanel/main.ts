import { browser } from 'wxt/browser'
import { envLabel } from '../../utils/env'
import { buildMarkdown, type ReportForm } from '../../utils/report'
import type { CaptureData, CaptureResponse, PageInfo, ScreenshotResponse } from '../../utils/types'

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
  downloadShot: el<HTMLButtonElement>('download-shot'),
  copyShot: el<HTMLButtonElement>('copy-shot'),
  removeShot: el<HTMLButtonElement>('remove-shot'),
  title: el<HTMLInputElement>('title'),
  module: el<HTMLInputElement>('module'),
  severity: el<HTMLSelectElement>('severity'),
  expected: el<HTMLTextAreaElement>('expected'),
  actual: el<HTMLTextAreaElement>('actual'),
  copy: el<HTMLButtonElement>('copy'),
  download: el<HTMLButtonElement>('download'),
  preview: el<HTMLPreElement>('preview'),
  stepCount: el<HTMLSpanElement>('step-count'),
  steps: el<HTMLOListElement>('steps'),
  consoleCount: el<HTMLSpanElement>('console-count'),
  consoleList: el<HTMLUListElement>('console'),
  networkCount: el<HTMLSpanElement>('network-count'),
  networkList: el<HTMLUListElement>('network'),
  notice: el<HTMLParagraphElement>('notice'),
}

let current: CaptureData | null = null
let shotDataUrl: string | null = null
let noticeTimer: number | undefined

function notify(message: string, ok = false): void {
  ui.notice.textContent = message
  ui.notice.classList.toggle('success', ok)
  ui.notice.hidden = false
  window.clearTimeout(noticeTimer)
  noticeTimer = window.setTimeout(() => {
    ui.notice.hidden = true
  }, 4000)
}

function readForm(): ReportForm {
  return {
    title: ui.title.value,
    module: ui.module.value,
    severity: ui.severity.value,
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
}

async function refresh(): Promise<void> {
  ui.capture.disabled = true
  try {
    const response = (await browser.runtime.sendMessage({ type: 'qa:capture' })) as CaptureResponse
    if (response?.ok) {
      current = response.data
      render()
      return
    }
    notify(response?.error ?? 'Failed to capture page data')
  } catch (error) {
    notify(error instanceof Error ? error.message : String(error))
  } finally {
    ui.capture.disabled = false
  }
}

function clearData(): void {
  renderMeta(null)
  notify('Page data cleared', true)
}

async function takeShot(): Promise<void> {
  ui.shot.disabled = true
  try {
    const response = (await browser.runtime.sendMessage({ type: 'qa:screenshot' })) as ScreenshotResponse
    if (!response?.ok) {
      notify(response?.error ?? 'Failed to capture screenshot')
      return
    }
    shotDataUrl = response.dataUrl
    ui.shotPreview.src = response.dataUrl
    ui.shotPreview.hidden = false
    ui.shotActions.hidden = false
    updatePreview()
    notify('Screenshot captured', true)
  } catch (error) {
    notify(error instanceof Error ? error.message : String(error))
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
  notify('Screenshot removed', true)
}

function fileSlug(): string {
  const base = ui.title.value.trim() || 'bug-report'
  return base
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'bug-report'
}

function saveUrl(url: string, filename: string): void {
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
}

async function copyReport(): Promise<void> {
  try {
    await navigator.clipboard.writeText(ui.preview.textContent ?? '')
    notify('Report copied to clipboard', true)
  } catch (error) {
    notify(error instanceof Error ? error.message : String(error))
  }
}

function downloadReport(): void {
  const blob = new Blob([ui.preview.textContent ?? ''], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  saveUrl(url, `${fileSlug()}.md`)
  window.setTimeout(() => URL.revokeObjectURL(url), 2000)
}

function downloadShot(): void {
  if (!shotDataUrl) return
  saveUrl(shotDataUrl, `${fileSlug()}.png`)
}

async function copyShot(): Promise<void> {
  if (!shotDataUrl) return
  try {
    const blob = await (await fetch(shotDataUrl)).blob()
    await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })])
    notify('Screenshot copied to clipboard', true)
  } catch (error) {
    notify(error instanceof Error ? error.message : String(error))
  }
}

ui.capture.addEventListener('click', () => void refresh())
ui.clear.addEventListener('click', clearData)
ui.shot.addEventListener('click', () => void takeShot())
ui.copy.addEventListener('click', () => void copyReport())
ui.download.addEventListener('click', downloadReport)
ui.downloadShot.addEventListener('click', downloadShot)
ui.copyShot.addEventListener('click', () => void copyShot())
ui.removeShot.addEventListener('click', removeShot)

for (const input of [ui.title, ui.module, ui.expected, ui.actual]) {
  input.addEventListener('input', updatePreview)
}
ui.severity.addEventListener('change', updatePreview)

void refresh()
