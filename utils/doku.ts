// DOKU sandbox simulator. Plain JSON POSTs, no credentials; the extension host
// permission keeps CORS out of the way.
import type { DokuChannel } from './types'

export const DOKU_SIM_BASE = 'https://sandbox.doku.com/doku/simulator/v1'

export type DokuReason = { indonesian?: string; indonesia?: string; english?: string }

export const DOKU_CHANNELS: { id: DokuChannel; label: string }[] = [
  { id: 'bca', label: 'BCA' },
  { id: 'bca-snap', label: 'BCA SNAP' },
]

// Normalised inquiry, so the page renders non-SNAP and SNAP the same way.
export type DokuBill = {
  status: string
  reason: string
  responseCode: string
  responseMessage: string
  customerName: string
  customerNumber: string
  companyCode: string
  currency: string
  totalAmount: string
  subCompany: string
  requestID: string
  trxType: string
}

export type DokuPayment = {
  status: string
  reason: string
  responseCode: string
  responseMessage: string
  paidAmount: string
  paidAt: string
}

type Json = Record<string, unknown>

// BCA non-SNAP answers flat; SNAP nests the bill in virtualAccountData.
function vaData(data: Json): Json {
  const inner = data.virtualAccountData
  return inner && typeof inner === 'object' ? (inner as Json) : data
}

function text(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value) : ''
}

// SNAP spells the Indonesian key "indonesia"; non-SNAP uses "indonesian".
function reasonText(reason: unknown): string {
  if (!reason || typeof reason !== 'object') return ''
  const entry = reason as DokuReason
  return [entry.indonesian ?? entry.indonesia, entry.english].filter(Boolean).join(' / ')
}

function amountValue(value: unknown): string {
  return value && typeof value === 'object' ? text((value as Json).value) : text(value)
}

function currencyValue(value: unknown): string {
  return value && typeof value === 'object' ? text((value as Json).currency) : ''
}

export function readBill(data: Json): DokuBill {
  const va = vaData(data)
  return {
    status: text(va.inquiryStatus),
    reason: reasonText(va.inquiryReason),
    responseCode: text(data.responseCode),
    responseMessage: text(data.responseMessage),
    customerName: text(va.virtualAccountName || va.customerName),
    customerNumber: text(va.customerNo || va.customerNumber),
    companyCode: text(va.partnerServiceId || va.companyCode).trim(),
    currency: text(va.currencyCode) || currencyValue(va.totalAmount),
    totalAmount: amountValue(va.totalAmount),
    subCompany: text(va.subCompany),
    requestID: text(va.inquiryRequestId || va.requestID),
    trxType: text(va.virtualAccountTrxType),
  }
}

export function readPayment(data: Json): DokuPayment {
  const va = vaData(data)
  return {
    status: text(va.paymentFlagStatus),
    reason: reasonText(va.paymentFlagReason),
    responseCode: text(data.responseCode),
    responseMessage: text(data.responseMessage),
    paidAmount: amountValue(va.paidAmount),
    paidAt: text(va.trxDateTime || va.transactionDate),
  }
}

// BCA VAs run to 23 digits and SNAP to 28, sometimes pasted with spaces.
export function cleanVa(input: string): string {
  return input.replace(/\D/g, '')
}

export function vaValid(va: string): boolean {
  return /^\d{10,28}$/.test(va)
}

// The payment call echoes the bill DOKU returned. Non-SNAP drops the cents from
// totalAmount ("199270.00" -> "199270"); SNAP sends the amount twice, with and
// without cents, and keeps billingNumber empty for a plain VA.
export function paymentPayload(
  channel: DokuChannel,
  bill: DokuBill,
  va: string,
): Record<string, string> {
  const totalAmount = bill.totalAmount || '0'
  const amount = String(Number(totalAmount))
  if (channel === 'bca-snap') {
    return {
      amount,
      paymentRequestId: bill.requestID,
      virtualAccountName: bill.customerName,
      virtualAccountNo: va,
      virtualAccountTrxType: bill.trxType,
      totalAmount,
      billingNumber: '',
    }
  }
  const payload: Record<string, string> = {
    companyCode: bill.companyCode,
    currencyCode: bill.currency,
    customerName: bill.customerName,
    customerNumber: bill.customerNumber,
    requestID: bill.requestID,
    totalAmount: amount,
    vaNumber: va,
  }
  if (bill.subCompany) payload.subCompany = bill.subCompany
  return payload
}
