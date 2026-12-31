import { browser } from 'wxt/browser'
import { wireGlassMotion } from '../sidepanel/glass-motion'
import {
  DOKU_CHANNELS,
  cleanVa,
  paymentPayload,
  readBill,
  readPayment,
  vaValid,
  type DokuBill,
  type DokuPayment,
} from '../../utils/doku'
import { formatIdr, rupiahFormatter } from '../../utils/idr'
import { jsonTokens } from '../../utils/json-highlight'
import type { DokuCallResponse, DokuChannel, DokuPath } from '../../utils/types'
import {
  SINGAPAY_BANKS,
  type SingapayBank,
  type SingapayBill,
  type SingapayMessage,
  type SingapayResponse,
} from '../../utils/singapay'

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id)
  if (!node) throw new Error(`Element #${id} not found`)
  return node as T
}

// The side panel embeds this page and owns the logo header.
const embedded = new URLSearchParams(location.search).get('embed') === '1'
if (embedded) document.body.classList.add('embed')

const motion = wireGlassMotion({
  root: document.querySelector<HTMLElement>('main') ?? document.body,
  cardSelector: '.card',
  // Only the outer Virtual Account card opts out; result cards keep their original tilt.
  tiltSelector: '.card:not(.va-card)',
  pulseSelector: 'button',
  dealMs: 1400,
})
motion.playDealIn()

const ui = {
  providers: el<HTMLDivElement>('providers'),
  channels: el<HTMLDivElement>('channels'),
  singapayPanel: el<HTMLElement>('singapay-panel'),
  singapayGate: el<HTMLDivElement>('singapay-gate'),
  singapayBanks: el<HTMLDivElement>('singapay-banks'),
  singapayOpen: el<HTMLButtonElement>('singapay-open'),
  amountRow: el<HTMLLabelElement>('amount-row'),
  amountLabel: el<HTMLSpanElement>('amount-label'),
  amount: el<HTMLInputElement>('amount'),
  form: el<HTMLFormElement>('va-form'),
  va: el<HTMLInputElement>('va'),
  vaClear: el<HTMLButtonElement>('va-clear'),
  inquiry: el<HTMLButtonElement>('inquiry'),
  status: el<HTMLParagraphElement>('status'),
  bill: el<HTMLElement>('bill'),
  billPill: el<HTMLSpanElement>('bill-pill'),
  billAmount: el<HTMLParagraphElement>('bill-amount'),
  billRows: el<HTMLDListElement>('bill-rows'),
  billRaw: el<HTMLDivElement>('bill-raw'),
  billRawDetails: el<HTMLDetailsElement>('bill-raw-details'),
  pay: el<HTMLButtonElement>('pay'),
  payment: el<HTMLElement>('payment'),
  paymentPill: el<HTMLSpanElement>('payment-pill'),
  paymentAmount: el<HTMLParagraphElement>('payment-amount'),
  paymentRows: el<HTMLDListElement>('payment-rows'),
  paymentRaw: el<HTMLDivElement>('payment-raw'),
  paymentRawDetails: el<HTMLDetailsElement>('payment-raw-details'),
}

type Answer = {
  status: number
  raw: string
  data: Record<string, unknown> | null
  error?: string
}

type Provider = 'doku' | 'singapay'

let provider: Provider = 'doku'
let channel: DokuChannel = 'bca'
let singapayBank: SingapayBank = 'bca'
// The queried VA rides with the bill so Pay always echoes what was inspected.
// Open bills also keep the amount typed on inquiry; Sampoerna's answer omits it.
type BillState =
  | { provider: 'doku'; data: DokuBill; va: string; amount?: number }
  | { provider: 'singapay'; data: SingapayBill }
let bill: BillState | null = null
let busy = false

// Mandiri asks for the amount on inquiry, so remember the last one instead of
// retyping it every run. 10000 is the simulator's minimum.
const AMOUNT_KEY = 'doku:mandiri-amount'
const MIN_AMOUNT = 10_000
ui.amount.value = formatAmountText(localStorage.getItem(AMOUNT_KEY) ?? String(MIN_AMOUNT))

function formatAmountText(value: string): string {
  const digits = value.replace(/\D/g, '')
  return digits ? `Rp ${formatIdr(digits)}` : 'Rp 0'
}

function setStatus(text: string, kind: 'info' | 'ok' | 'warn' | 'error'): void {
  ui.status.hidden = !text
  ui.status.textContent = text
  ui.status.dataset.kind = kind
}

function syncVaClear(): void {
  ui.vaClear.hidden = !ui.va.value
}

const ICON_INQUIRY = '<circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" />'
const ICON_CLEAR =
  '<path d="M3 6h18" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" /><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /><path d="M10 11v6M14 11v6" />'

// Payment and Bill both on screen and paid: the VA is spent, so the submit
// button turns into a Clear for the results instead of a re-inquiry.
function syncInquiryButton(): void {
  const done =
    !ui.payment.hidden && !ui.bill.hidden && ui.paymentPill.dataset.kind === 'ok'
  const next = done ? 'clear' : 'inquiry'
  if (ui.inquiry.dataset.mode === next) return
  ui.inquiry.dataset.mode = next
  ui.inquiry.innerHTML = `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${done ? ICON_CLEAR : ICON_INQUIRY}</svg>${done ? 'Clear' : 'Inquiry'}`
}

// The background worker makes the call: DOKU's edge WAF answers 403 to any
// request whose Origin is chrome-extension://, and the service worker lets a
// declarativeNetRequest rule drop that header.
async function call(
  path: DokuPath,
  body: unknown,
  options?: { method?: 'GET' | 'POST'; suffix?: string },
): Promise<Answer> {
  const response = (await browser.runtime
    .sendMessage({ type: 'qa:doku', payload: { channel, path, body, ...options } })
    .catch(() => undefined)) as DokuCallResponse | undefined
  if (!response) {
    return { status: 0, raw: '', data: null, error: 'The background worker did not answer.' }
  }
  if (!response.ok) return { status: 0, raw: '', data: null, error: response.error }

  let data: Record<string, unknown> | null = null
  try {
    data = JSON.parse(response.body) as Record<string, unknown>
  } catch {
    data = null
  }
  const answer: Answer = { status: response.status, raw: response.body, data }
  if (response.status >= 400) {
    const snippet = response.body
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 140)
    answer.error = `DOKU answered HTTP ${response.status}.${snippet ? ` ${snippet}` : ''}`
  }
  return answer
}

function money(value: string): string {
  const amount = Number(value)
  return value && Number.isFinite(amount) ? `Rp ${rupiahFormatter.format(amount)}` : '-'
}

function fillRows(list: HTMLDListElement, entries: [string, string][]): void {
  const fragment = document.createDocumentFragment()
  for (const [name, value] of entries) {
    if (!value) continue
    const term = document.createElement('dt')
    term.textContent = name
    const detail = document.createElement('dd')
    detail.textContent = value
    fragment.append(term, detail)
  }
  list.replaceChildren(fragment)
}

function fillRaw(target: HTMLElement, text: string): void {
  const pre = document.createElement('pre')
  pre.className = 'json'
  if (!text) pre.textContent = '-'
  for (const token of text ? jsonTokens(text) : []) {
    if (!token.cls) {
      pre.append(token.text)
      continue
    }
    const span = document.createElement('span')
    span.className = token.cls
    span.textContent = token.text
    pre.append(span)
  }
  target.replaceChildren(pre)
}

function setPill(pill: HTMLElement, status: string, text: string): void {
  const tone = status === '00' ? 'ok' : status ? 'warn' : 'error'
  pill.dataset.kind = tone
  pill.textContent = text || (status ? `Status ${status}` : 'Failed')
}

function meta(): (typeof DOKU_CHANNELS)[number] | undefined {
  return DOKU_CHANNELS.find((item) => item.id === channel)
}

// Open-bill channels show the amount row before inquiry; BTN shows it only
// after a successful inquiry, right before payment.
function syncAmountRow(open: boolean): void {
  const mode = meta()?.amount
  ui.amountRow.hidden = mode === undefined || (mode === 'payment' && !open)
  ui.amountLabel.textContent = mode === 'payment' ? 'Payment amount (IDR)' : 'Open bill amount (IDR)'
}

function reset(): void {
  bill = null
  ui.payment.after(ui.bill)
  ui.bill.hidden = true
  ui.payment.hidden = true
  ui.billRows.replaceChildren()
  ui.billRaw.replaceChildren()
  ui.paymentRows.replaceChildren()
  ui.paymentRaw.replaceChildren()
  ui.billRawDetails.hidden = false
  ui.paymentRawDetails.hidden = false
  if (provider === 'doku') syncAmountRow(false)
  else ui.amountRow.hidden = true
  syncInquiryButton()
}

function renderBill(data: DokuBill, raw: string, va: string): void {
  ui.bill.hidden = false
  ui.payment.hidden = true
  setPill(ui.billPill, data.status, data.reason || data.responseMessage)
  ui.billAmount.textContent = money(data.totalAmount)
  fillRows(ui.billRows, [
    ['Customer', data.customerName],
    ['Virtual Account', va],
    ['Customer Number', data.customerNumber],
    ['Company Code', data.companyCode],
    ['Transaction Type', data.trxType],
    ['Transaction ID', data.trxId],
    ['Request ID', data.requestID],
  ])
  fillRaw(ui.billRaw, raw)

  const payable = data.status === '00'
  ui.pay.disabled = !payable
  ui.pay.textContent = payable ? `Pay ${money(data.totalAmount)}` : 'Not payable'
}

function renderPayment(data: DokuPayment, raw: string): void {
  ui.payment.hidden = false
  setPill(ui.paymentPill, data.status, data.reason || data.responseMessage)
  ui.paymentAmount.textContent = money(data.paidAmount)
  fillRows(ui.paymentRows, [
    ['Paid At', data.paidAt],
    ['Response', data.responseMessage],
  ])
  fillRaw(ui.paymentRaw, raw)
  syncInquiryButton()
}

function setTab(kind: 'non-snap' | 'snap'): void {
  for (const tab of ui.channels.querySelectorAll<HTMLButtonElement>('.tab')) {
    tab.setAttribute('aria-selected', String(tab.dataset.tab === kind))
  }
  for (const panel of ui.channels.querySelectorAll<HTMLElement>('.bank-panel')) {
    panel.hidden = panel.dataset.panel !== kind
  }
}

function setChannel(next: DokuChannel): void {
  channel = next
  const selected = DOKU_CHANNELS.find((item) => item.id === next)
  setTab(selected?.kind ?? 'snap')
  for (const button of ui.channels.querySelectorAll<HTMLButtonElement>('.bank')) {
    button.setAttribute('aria-pressed', String(button.dataset.channel === next))
  }
  ui.va.placeholder = selected?.sample ?? ''
  reset()
  setStatus('', 'ok')
}

function setSingapayBank(next: SingapayBank): void {
  singapayBank = next
  for (const button of ui.singapayBanks.querySelectorAll<HTMLButtonElement>('.bank')) {
    button.setAttribute('aria-pressed', String(button.dataset.singapayBank === next))
  }
  reset()
  setStatus('', 'ok')
}

function showSingapayGate(): void {
  ui.singapayGate.hidden = false
}

function setProvider(next: Provider): void {
  provider = next
  for (const button of ui.providers.querySelectorAll<HTMLButtonElement>('.provider')) {
    button.setAttribute('aria-selected', String(button.dataset.provider === next))
  }
  ui.channels.hidden = next !== 'doku'
  ui.singapayPanel.hidden = next !== 'singapay'
  reset()
  setStatus('', 'ok')

  if (next === 'doku') {
    ui.form.hidden = false
    setChannel(channel)
    return
  }

  ui.form.hidden = false
  ui.amountRow.hidden = true
  ui.va.placeholder = ''
  ui.singapayGate.hidden = true
  ui.singapayBanks.hidden = false
}

async function openSingapayTab(): Promise<void> {
  ui.singapayOpen.disabled = true
  const answer = (await browser.runtime
    .sendMessage({ type: 'qa:singapay', payload: { action: 'open' } })
    .catch(() => undefined)) as SingapayResponse | undefined
  ui.singapayOpen.disabled = false
  if (!answer?.ok) {
    setStatus(answer?.error ?? 'Could not open SingaPay.', 'error')
    return
  }
}

function renderSingapayBill(data: SingapayBill): void {
  ui.bill.hidden = false
  ui.payment.hidden = true
  ui.billRawDetails.hidden = true
  ui.paymentRawDetails.hidden = true
  ui.billPill.dataset.kind =
    data.status === 'UNPAID' ? 'warn' : data.status === 'PAID' ? 'ok' : 'error'
  ui.billPill.textContent = data.status || 'Unknown'
  ui.billAmount.textContent = money(data.amount)
  fillRows(
    ui.billRows,
    data.rows.filter(([name]) => name !== 'Amount'),
  )
  const payable = data.status === 'UNPAID'
  ui.pay.disabled = !payable
  ui.pay.textContent = payable ? `Pay ${money(data.amount)}` : 'Not payable'
}

function renderSingapayMessage(data: SingapayMessage): void {
  const current = bill?.provider === 'singapay' ? bill.data : null
  ui.payment.hidden = false
  ui.paymentRawDetails.hidden = true
  ui.paymentPill.dataset.kind = data.paid ? 'ok' : 'warn'
  ui.paymentPill.textContent = data.paid ? 'Paid' : 'Failed'
  ui.paymentAmount.textContent = current ? money(current.amount) : '-'
  fillRows(ui.paymentRows, [
    ['Message', data.message],
    ['Virtual Account', current?.va ?? ''],
  ])

  if (!data.paid) {
    setStatus(data.message, 'warn')
    if (current) {
      ui.bill.hidden = false
      ui.pay.disabled = false
    }
    return
  }

  setStatus('', 'ok')
  if (!current) {
    ui.bill.hidden = true
    return
  }
  current.status = 'PAID'
  ui.bill.hidden = false
  ui.billPill.dataset.kind = 'ok'
  ui.billPill.textContent = 'PAID'
  ui.pay.disabled = true
  ui.pay.textContent = 'Paid'
  // A successful payment is the answer; lift it above the bill it paid.
  ui.bill.before(ui.payment)
  syncInquiryButton()
  ui.payment.scrollIntoView({ block: 'start' })
}

async function singapayInquiry(): Promise<void> {
  if (busy) return
  const va = cleanVa(ui.va.value)
  ui.va.value = va
  syncVaClear()
  reset()
  if (!vaValid(va)) {
    setStatus('Enter a VA number with 10 to 28 digits.', 'error')
    return
  }

  ui.singapayGate.hidden = true
  busy = true
  ui.inquiry.disabled = true
  ui.va.disabled = true
  setStatus('Sending inquiry to SingaPay…', 'info')
  const answer = (await browser.runtime
    .sendMessage({ type: 'qa:singapay', payload: { action: 'inquiry', bank: singapayBank, va } })
    .catch(() => undefined)) as SingapayResponse | undefined
  busy = false
  ui.inquiry.disabled = false
  ui.va.disabled = false

  if (!answer) {
    setStatus('The background worker did not answer.', 'error')
    return
  }
  if (!answer.ok) {
    setStatus(answer.error, 'error')
    if (/login|sign in/i.test(answer.error)) {
      showSingapayGate()
    }
    return
  }
  const result = answer.result
  if (!result) {
    setStatus('SingaPay sent no result.', 'error')
    return
  }
  if (result.kind === 'bill') {
    setStatus('', 'ok')
    ui.singapayGate.hidden = true
    bill = { provider: 'singapay', data: result }
    renderSingapayBill(result)
    return
  }
  if (result.kind === 'message') {
    ui.singapayGate.hidden = true
    renderSingapayMessage(result)
    return
  }
  setStatus('SingaPay returned a page the extension could not read.', 'error')
}

async function singapayPay(): Promise<void> {
  if (busy || bill?.provider !== 'singapay' || bill.data.status !== 'UNPAID') return
  busy = true
  ui.pay.disabled = true
  ui.inquiry.disabled = true
  ui.va.disabled = true
  setStatus('Sending payment to SingaPay…', 'info')
  const answer = (await browser.runtime
    .sendMessage({ type: 'qa:singapay', payload: { action: 'pay' } })
    .catch(() => undefined)) as SingapayResponse | undefined
  busy = false
  ui.inquiry.disabled = false
  ui.va.disabled = false

  if (!answer) {
    setStatus('The background worker did not answer.', 'error')
    ui.pay.disabled = false
    return
  }
  if (!answer.ok) {
    setStatus(answer.error, 'error')
    if (/login|sign in/i.test(answer.error)) {
      showSingapayGate()
    } else {
      ui.pay.disabled = false
    }
    return
  }
  const result = answer.result
  if (result?.kind === 'message') {
    renderSingapayMessage(result)
    return
  }
  setStatus('SingaPay returned an unexpected payment page.', 'error')
  ui.pay.disabled = false
}

async function inquiry(): Promise<void> {
  if (provider === 'singapay') {
    await singapayInquiry()
    return
  }
  if (busy) return
  const va = cleanVa(ui.va.value)
  ui.va.value = va
  syncVaClear()
  reset()
  if (!vaValid(va)) {
    setStatus('Enter a VA number with 10 to 28 digits.', 'error')
    return
  }

  // Open bills ask for the amount up front: DOKU builds the bill from it.
  const mode = meta()?.amount
  let amount = 0
  if (mode === 'inquiry') {
    amount = Number(ui.amount.value.replace(/\D/g, ''))
    if (!Number.isFinite(amount) || amount < MIN_AMOUNT) {
      setStatus(
        `${meta()?.label ?? 'This channel'} needs an amount of at least Rp ${rupiahFormatter.format(MIN_AMOUNT)}.`,
        'error',
      )
      return
    }
    ui.amount.value = formatAmountText(String(amount))
    localStorage.setItem(AMOUNT_KEY, String(amount))
  }

  busy = true
  ui.inquiry.disabled = true
  ui.va.disabled = true
  setStatus('Sending inquiry to DOKU…', 'info')
  // BNC reads the VA through its payment-notification feed instead of inquiry.
  const bnc = channel === 'bnc'
  const answer = await call(
    bnc ? 'payment-notification' : 'inquiry',
    mode === 'inquiry'
      ? channel === 'mandiri-snap'
        ? { virtualAccountNo: va, amount, currency: 'IDR' }
        : { virtualAccountNo: va, amount }
      : meta()?.kind === 'snap'
        ? { virtualAccountNo: va }
        : { vaNumber: va },
    bnc ? { method: 'GET', suffix: va } : undefined,
  )
  busy = false
  ui.inquiry.disabled = false
  ui.va.disabled = false

  if (answer.error || !answer.data) {
    setStatus(answer.error ?? 'DOKU sent a response that is not JSON.', 'error')
    return
  }
  setStatus('', 'ok')
  const data = readBill(answer.data)
  // Sampoerna's inquiry has no totalAmount; the entered amount is the bill.
  if (mode === 'inquiry' && amount > 0 && !data.totalAmount) data.totalAmount = String(amount)
  bill = { provider: 'doku', data, va, amount: mode === 'inquiry' ? amount : undefined }
  renderBill(data, answer.raw, va)
  if (mode === 'payment' && data.status === '00') {
    const total = Math.round(Number(data.totalAmount))
    ui.amount.value = Number.isFinite(total) && total > 0 ? formatAmountText(String(total)) : ''
    syncAmountRow(true)
  }
}

async function pay(): Promise<void> {
  if (provider === 'singapay') {
    await singapayPay()
    return
  }
  if (busy || !bill || bill.provider !== 'doku' || bill.data.status !== '00') return
  // BTN takes the amount after inquiry; it must be typed in before paying.
  let manualAmount: string | undefined
  if (meta()?.amount === 'payment') {
    const value = Number(ui.amount.value.replace(/\D/g, ''))
    if (!Number.isFinite(value) || value < MIN_AMOUNT) {
      setStatus(
        `Enter a payment amount of at least Rp ${rupiahFormatter.format(MIN_AMOUNT)}.`,
        'error',
      )
      return
    }
    manualAmount = String(value)
  }

  busy = true
  ui.pay.disabled = true
  ui.inquiry.disabled = true
  ui.va.disabled = true
  setStatus('Sending payment to DOKU…', 'info')
  const answer = await call(
    channel === 'bnc' ? 'payment-notification' : 'payment',
    paymentPayload(channel, bill.data, bill.va, manualAmount ?? bill.amount),
  )
  busy = false
  ui.inquiry.disabled = false
  ui.va.disabled = false

  if (answer.error || !answer.data) {
    setStatus(answer.error ?? 'DOKU sent a response that is not JSON.', 'error')
    ui.pay.disabled = false
    return
  }
  const paid = readPayment(answer.data)
  // BNC confirms without echoing an amount; show the bill it paid.
  if (paid.status === '00' && !paid.paidAmount) paid.paidAmount = bill.data.totalAmount
  if (paid.status === '00') {
    setStatus('', 'ok')
    ui.pay.textContent = 'Paid'
    // A successful payment is the answer; lift it above the bill it paid.
    ui.bill.before(ui.payment)
    ui.payment.scrollIntoView({ block: 'start' })
  } else {
    setStatus('DOKU rejected the payment.', 'warn')
    ui.pay.disabled = false
  }
  renderPayment(paid, answer.raw)
}

ui.vaClear.addEventListener('click', () => {
  if (busy) return
  ui.va.value = ''
  syncVaClear()
  reset()
  setStatus('', 'ok')
  ui.va.focus()
})
ui.channels.addEventListener('click', (event) => {
  const target = event.target
  if (!(target instanceof Element)) return
  const tab = target.closest<HTMLButtonElement>('.tab')
  if (tab?.dataset.tab === 'non-snap' || tab?.dataset.tab === 'snap') {
    // Switching tabs also selects that tab's first bank, keeping the pill,
    // placeholder and channel state in sync with what is shown.
    const first = ui.channels.querySelector<HTMLButtonElement>(
      `.bank-panel[data-panel="${tab.dataset.tab}"] .bank`,
    )
    const next = first?.dataset.channel
    if (DOKU_CHANNELS.some((item) => item.id === next)) setChannel(next as DokuChannel)
    return
  }
  const button = target.closest<HTMLButtonElement>('.bank')
  const next = button?.dataset.channel
  if (DOKU_CHANNELS.some((item) => item.id === next)) setChannel(next as DokuChannel)
})
ui.providers.addEventListener('click', (event) => {
  const target = event.target
  if (!(target instanceof Element)) return
  const button = target.closest<HTMLButtonElement>('.provider')
  if (button?.dataset.provider === 'doku' || button?.dataset.provider === 'singapay') {
    if (provider !== button.dataset.provider) setProvider(button.dataset.provider)
  }
})
ui.singapayBanks.addEventListener('click', (event) => {
  const target = event.target
  if (!(target instanceof Element)) return
  const button = target.closest<HTMLButtonElement>('.bank')
  const next = button?.dataset.singapayBank
  if (SINGAPAY_BANKS.some((item) => item.id === next)) setSingapayBank(next as SingapayBank)
})
ui.singapayOpen.addEventListener('click', () => void openSingapayTab())
ui.form.addEventListener('submit', (event) => {
  event.preventDefault()
  if (ui.inquiry.dataset.mode === 'clear') {
    ui.va.value = ''
    syncVaClear()
    reset()
    setStatus('', 'ok')
    ui.va.focus()
    return
  }
  void inquiry()
})
ui.va.addEventListener('input', () => {
  ui.va.value = cleanVa(ui.va.value)
  syncVaClear()
  if (ui.bill.hidden) return
  reset()
  setStatus('', 'ok')
})
ui.amount.addEventListener('input', () => {
  ui.amount.value = formatAmountText(ui.amount.value)
  // BTN's amount belongs to the bill already on screen; editing it must not
  // throw that bill away.
  if (meta()?.amount === 'payment') return
  if (ui.bill.hidden) return
  reset()
  setStatus('', 'ok')
})
ui.pay.addEventListener('click', () => void pay())

syncVaClear()
ui.va.focus()
