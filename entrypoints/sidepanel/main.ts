import { browser } from 'wxt/browser'
import { envLabel } from '../../utils/env'
import { buildMarkdown, type ReportForm } from '../../utils/report'
import type { CaptureData, CaptureResponse, ScreenshotResponse } from '../../utils/types'

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id)
  if (!node) throw new Error(`Element #${id} not found`)
  return node as T
}

const ui = {
  env: el<HTMLDivElement>('env'),
  url: el<HTMLDivElement>('page-url'),
  build: el<HTMLSpanElement>('build'),
  envRow: el<HTMLSpanElement>('env-row'),
  fullName: el<HTMLSpanElement>('full-name'),
  email: el<HTMLSpanElement>('email'),
  phone: el<HTMLSpanElement>('phone'),
  packageName: el<HTMLSpanElement>('package'),
  kyc: el<HTMLSpanElement>('kyc'),
  capture: el<HTMLButtonElement>('capture'),
  shot: el<HTMLButtonElement>('shot'),
  shotPreview: el<HTMLImageElement>('shot-preview'),
  downloadShot: el<HTMLButtonElement>('download-shot'),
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

function render(): void {
  const page = current?.page ?? null
  ui.env.textContent = page ? envLabel(page.env) : 'no data'
  ui.env.className = 'badge'
  if (page?.env === 'production') ui.env.classList.add('production')
  if (page?.env === 'staging') ui.env.classList.add('staging')

  ui.url.textContent = page?.url ?? '-'
  ui.build.textContent = page?.buildId ?? '-'
  ui.envRow.textContent = page ? envLabel(page.env) : '-'
  ui.fullName.textContent = page?.user?.name || '-'
  ui.email.textContent = page?.user?.email || '-'
  ui.phone.textContent = page?.user?.phone || '-'
  ui.packageName.textContent = page?.user?.package || '-'

  const kyc = page?.user?.kyc || '-'
  ui.kyc.textContent = kyc
  ui.kyc.className = ''
  if (kyc === 'Verified') ui.kyc.classList.add('kyc-verified')
  if (kyc === 'Unverified') ui.kyc.classList.add('kyc-unverified')
  if (kyc === 'Rejected') ui.kyc.classList.add('kyc-rejected')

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
    ui.downloadShot.hidden = false
    updatePreview()
    notify('Screenshot captured', true)
  } catch (error) {
    notify(error instanceof Error ? error.message : String(error))
  } finally {
    ui.shot.disabled = false
  }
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

ui.capture.addEventListener('click', () => void refresh())
ui.shot.addEventListener('click', () => void takeShot())
ui.copy.addEventListener('click', () => void copyReport())
ui.download.addEventListener('click', downloadReport)
ui.downloadShot.addEventListener('click', downloadShot)

for (const input of [ui.title, ui.module, ui.expected, ui.actual]) {
  input.addEventListener('input', updatePreview)
}
ui.severity.addEventListener('change', updatePreview)

void refresh()
