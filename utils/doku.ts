// DOKU sandbox simulator. Plain JSON POSTs, no credentials; the extension host
// permission keeps CORS out of the way.
import type { DokuChannel } from './types'

export const DOKU_SIM_BASE = 'https://sandbox.doku.com/doku/simulator/v1'

export type DokuReason = { indonesian?: string; indonesia?: string; english?: string }

export type DokuAmountMode = 'inquiry' | 'payment'

export type DokuChannelMeta = {
  id: DokuChannel
  label: string
  sample: string
  kind: 'non-snap' | 'snap'
  // 'inquiry': amount shown before inquiry; 'payment': amount shown after a
  // successful inquiry, right before the payment call.
  amount?: DokuAmountMode
}

export const DOKU_CHANNELS: DokuChannelMeta[] = [
  { id: 'bca', label: 'BCA', sample: '1900800000388430', kind: 'non-snap' },
  // BRI BRIVA and BSI both answer in a BillDetail envelope, parsed by readBill.
  { id: 'bri', label: 'BRI', sample: '1236260000177617', kind: 'non-snap' },
  { id: 'mandiriSyariah', label: 'BSI', sample: '6059000000519057', kind: 'non-snap' },
  { id: 'mandiri', label: 'MANDIRI', sample: '8889940000256259', kind: 'non-snap' },
  { id: 'permata', label: 'PERMATA', sample: '8124600000129888', kind: 'non-snap' },
  { id: 'cimb', label: 'CIMB', sample: '1899000000159022', kind: 'non-snap' },
  { id: 'doku-va', label: 'DOKU VA', sample: '8000000000026139', kind: 'non-snap' },
  { id: 'bca-snap', label: 'BCA SNAP', sample: '1900890000201473', kind: 'snap' },
  { id: 'bri-snap', label: 'BRI SNAP', sample: '1392560000646779', kind: 'snap' },
  { id: 'bni-snap', label: 'BNI SNAP', sample: '8492300000071865', kind: 'snap' },
  { id: 'bsi-snap', label: 'BSI SNAP', sample: '2020200000007800', kind: 'snap' },
  { id: 'permata-snap', label: 'PERMATA SNAP', sample: '8856600000703119', kind: 'snap' },
  { id: 'mandiri-snap', label: 'MANDIRI SNAP', sample: '8618800000134449', kind: 'snap', amount: 'inquiry' },
  { id: 'cimb-snap', label: 'CIMB SNAP', sample: '1899000000682187', kind: 'snap' },
  { id: 'danamon-snap', label: 'DANAMON SNAP', sample: '8922600000622442', kind: 'snap' },
  { id: 'maybank-snap', label: 'MAYBANK SNAP', sample: '7867590000000730', kind: 'snap' },
  { id: 'bjb-snap', label: 'BJB SNAP', sample: '12000000000000000982', kind: 'snap', amount: 'inquiry' },
  { id: 'btn', label: 'BTN SNAP', sample: '9596260000000050549', kind: 'snap', amount: 'payment' },
  { id: 'bnc', label: 'BNC SNAP', sample: '9034153700000838', kind: 'snap' },
  { id: 'bss-snap', label: 'SAMPOERNA SNAP', sample: '6000100000013360', kind: 'snap', amount: 'inquiry' },
  { id: 'sinarmas-snap', label: 'SINARMAS SNAP', sample: '8890100000000489', kind: 'snap' },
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
  trxId: string
  // Permata and CIMB payments echo fields the normalised bill does not keep.
  raw?: Record<string, unknown>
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

// BTN answers with no totalAmount, only billDetails[].billAmount.
function billDetailAmount(value: unknown): unknown {
  if (!Array.isArray(value)) return undefined
  const first = value[0]
  return first && typeof first === 'object' ? (first as Json).billAmount : undefined
}

export function readBill(data: Json): DokuBill {
  const va = vaData(data)
  // BNC's payment-notification feed is flat snake_case and carries no status;
  // a trx_id is the signal that the VA is known and payable.
  if (va.trx_id !== undefined || va.virtual_account !== undefined) {
    const trxId = text(va.trx_id)
    return {
      status: trxId ? '00' : '',
      reason: trxId ? 'Success' : '',
      responseCode: '',
      responseMessage: '',
      customerName: text(va.customer_name),
      customerNumber: '',
      companyCode: '',
      currency: text(va.currency_code) || 'IDR',
      totalAmount: text(va.trx_amount),
      subCompany: '',
      requestID: trxId,
      trxType: '',
      trxId: '',
    }
  }
  const responseCode = text(data.responseCode)
  // BRI BRIVA and BSI (mandiriSyariah) share the BillDetail envelope but not
  // the status key: BRI StatusBill "0", BSI StatusInquiry "00".
  const billDetail = data.BillDetail
  if (billDetail && typeof billDetail === 'object') {
    const detail = billDetail as Json
    const bsi = data.StatusInquiry !== undefined
    const status = text(bsi ? data.StatusInquiry : data.StatusBill)
    const paid = bsi ? status === '00' : status === '0'
    const reason = text(data.Info1).trim() || text(data.info1).trim()
    return {
      status: paid ? '00' : '',
      reason: paid ? 'Success' : reason,
      responseCode: status,
      responseMessage: reason,
      customerName: text(detail.BillName),
      customerNumber: text(detail.BrivaNum || detail.BillKey),
      companyCode: '',
      currency: text(data.Currency) || 'IDR',
      totalAmount: text(detail.BillAmount),
      subCompany: '',
      requestID: '',
      trxType: text(detail.BillType),
      trxId: '',
    }
  }
  // Mandiri wraps the bill in billDetails.billDetail[] and its status object.
  if (data.status && typeof data.status === 'object' && data.billInfo1 !== undefined) {
    const detail = (data.billDetails && typeof data.billDetails === 'object'
      ? data.billDetails
      : {}) as Json
    const list = detail.billDetail
    const first = Array.isArray(list) && list[0] && typeof list[0] === 'object' ? (list[0] as Json) : {}
    const status = data.status as Json
    const code = text(status.errorCode)
    return {
      status: code === '00' ? '00' : '',
      reason: text(status.statusDescription),
      responseCode: code,
      responseMessage: text(status.statusDescription),
      customerName: text(data.billInfo2),
      customerNumber: text(data.billInfo1),
      companyCode: '',
      currency: text(data.currency),
      totalAmount: text(first.billAmount),
      subCompany: '',
      requestID: '',
      trxType: '',
      trxId: '',
    }
  }
  // Permata answers GetBillRs/GetBillRq; STATUS "00" is a live bill.
  const getBillRs = data.GetBillRs
  if (getBillRs && typeof getBillRs === 'object') {
    const rs = getBillRs as Json
    const rq = data.GetBillRq && typeof data.GetBillRq === 'object' ? (data.GetBillRq as Json) : {}
    const code = text(rs.STATUS)
    return {
      status: code === '00' ? '00' : '',
      reason: code === '00' ? 'Success' : '',
      responseCode: code,
      responseMessage: code,
      customerName: text(rs.CUSTNAME),
      customerNumber: text(rq.VI_VANUMBER),
      companyCode: text(rq.INSTCODE),
      currency: text(rs.VI_CCY),
      totalAmount: text(rs.BILL_AMOUNT),
      subCompany: '',
      requestID: '',
      trxType: '',
      trxId: text(rq.VI_TRACENO),
      raw: data,
    }
  }
  // CIMB's flat response is also the base of its payment request.
  if (data.customerKey1 !== undefined) {
    const code = text(data.responseCode)
    return {
      status: code === '00' ? '00' : '',
      reason: text(data.responseMessage),
      responseCode: code,
      responseMessage: text(data.responseMessage),
      customerName: text(data.customerName),
      customerNumber: text(data.customerKey1),
      companyCode: text(data.companyCode),
      currency: text(data.currency) || 'IDR',
      totalAmount: text(data.amount),
      subCompany: '',
      requestID: '',
      trxType: '',
      trxId: text(data.transactionId),
      raw: data,
    }
  }
  // DOKU VA (ALTO/ATM Bersama/Prima) reports isTransExist "1" for a live bill.
  if (data.isTransExist !== undefined) {
    const code = text(data.isTransExist)
    const state: Record<string, string> = {
      '1': 'Success',
      '2': 'Already paid',
      '3': 'Expired',
      '4': 'Not found',
      '0': 'Cannot process',
    }
    return {
      status: code === '1' ? '00' : '',
      reason: state[code] ?? '',
      responseCode: code,
      responseMessage: state[code] ?? '',
      customerName: text(data.customerName),
      customerNumber: text(data.vaNumber),
      companyCode: '',
      currency: text(data.currency) || 'IDR',
      totalAmount: text(data.amount),
      subCompany: '',
      requestID: '',
      trxType: '',
      trxId: text(data.transactionNo),
    }
  }
  return {
    // BNI SNAP sends no inquiryStatus; its success code is the only signal.
    status: text(va.inquiryStatus) || (responseCode === '2002400' ? '00' : ''),
    reason: reasonText(va.inquiryReason),
    responseCode,
    responseMessage: text(data.responseMessage),
    customerName: text(va.virtualAccountName || va.customerName),
    customerNumber: text(va.customerNo || va.customerNumber),
    companyCode: text(va.partnerServiceId || va.companyCode).trim(),
    currency:
      text(va.currencyCode) ||
      currencyValue(va.totalAmount) ||
      currencyValue(billDetailAmount(va.billDetails)),
    totalAmount: amountValue(va.totalAmount) || amountValue(billDetailAmount(va.billDetails)),
    subCompany: text(va.subCompany),
    requestID: text(va.inquiryRequestId || va.requestID),
    trxType: text(va.virtualAccountTrxType),
    trxId: text(va.trxId),
  }
}

export function readPayment(data: Json): DokuPayment {
  const va = vaData(data)
  const responseCode = text(data.responseCode)
  // BRI and BSI report the payment result through StatusPayment.ErrorCode.
  const statusPayment = data.StatusPayment
  if (statusPayment && typeof statusPayment === 'object') {
    const detail = statusPayment as Json
    const code = text(detail.ErrorCode)
    return {
      status: code === '00' ? '00' : '',
      reason: text(detail.ErrorDesc),
      responseCode: code,
      responseMessage: text(detail.ErrorDesc),
      paidAmount: '',
      paidAt: '',
    }
  }
  // Mandiri wraps the payment result in its status object.
  if (data.status && typeof data.status === 'object') {
    const detail = data.status as Json
    const code = text(detail.errorCode)
    return {
      status: code === '00' ? '00' : '',
      reason: text(detail.statusDescription),
      responseCode: code,
      responseMessage: text(detail.statusDescription),
      paidAmount: '',
      paidAt: '',
    }
  }
  // Permata answers PayBillRs; STATUS "00" is a successful payment.
  const payBillRs = data.PayBillRs
  if (payBillRs && typeof payBillRs === 'object') {
    const detail = payBillRs as Json
    const code = text(detail.STATUS)
    return {
      status: code === '00' ? '00' : '',
      reason: code === '00' ? 'Success' : '',
      responseCode: code,
      responseMessage: code,
      paidAmount: text(detail.BILL_AMOUNT),
      paidAt: text(detail.PAYMENT_DATETIME),
    }
  }
  // CIMB's flat payment answer reports responseCode "00" and paidAmount.
  if (data.customerKey1 !== undefined || data.transactionId !== undefined) {
    const code = text(data.responseCode)
    return {
      status: code === '00' ? '00' : '',
      reason: text(data.responseMessage),
      responseCode: code,
      responseMessage: text(data.responseMessage),
      paidAmount: text(data.paidAmount || data.amount),
      paidAt: text(data.transactionDate),
    }
  }
  // DOKU VA marks a finished payment with status "continue".
  if (typeof data.status === 'string' && data.status.toLowerCase() === 'continue') {
    return {
      status: '00',
      reason: text(data.message) || 'Success',
      responseCode: text(data.status),
      responseMessage: text(data.message),
      paidAmount: text(data.amount),
      paidAt: text(data.transactionDate),
    }
  }
  return {
    // BNI SNAP sends no paymentFlagStatus; BNC reports a flat status/message.
    status:
      text(va.paymentFlagStatus) ||
      (responseCode === '2002500' ? '00' : '') ||
      text(va.status),
    reason: reasonText(va.paymentFlagReason) || text(va.message),
    responseCode,
    responseMessage: text(data.responseMessage) || text(va.message),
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
// without cents, and keeps billingNumber empty for a plain VA. Mandiri and BJB
// are open bills: they take the amount on inquiry. BTN takes it on payment.
export function paymentPayload(
  channel: DokuChannel,
  bill: DokuBill,
  va: string,
  manualAmount?: string | number,
): Record<string, unknown> {
  const totalAmount = bill.totalAmount || '0'
  const amount = String(Number(totalAmount))
  if (channel === 'mandiri-snap') {
    return {
      amount: Number(amount),
      paymentRequestId: bill.requestID,
      virtualAccountName: bill.customerName,
      virtualAccountNo: va,
      virtualAccountTrxType: bill.trxType,
      totalAmount: Number(amount),
      billingNumber: '',
      customerName: bill.customerName,
      currency: bill.currency || 'IDR',
    }
  }
  if (channel === 'bnc') {
    // BNC's payment-notification call takes the VA and a numeric amount only.
    return {
      virtual_account: va,
      amount: Number(totalAmount) || 0,
    }
  }
  if (channel === 'bri') {
    // BRI BRIVA's payment call takes only the VA and the amount.
    return {
      amount,
      vaNumber: va,
    }
  }
  if (channel === 'mandiri') {
    // Mandiri splits the VA into companyCode + billKey1.
    return {
      companyCode: va.slice(0, 5),
      billKey1: va.slice(5),
      paymentAmount: Number(amount),
      currency: bill.currency,
      channelId: '001',
      ...(bill.customerName ? { customerName: bill.customerName } : {}),
    }
  }
  if (channel === 'mandiriSyariah') {
    // BSI's payment takes the bill key and amount; the timestamp is advisory.
    return {
      BillKey: va,
      PayAmount: Number(amount),
      trx_datetime: new Date().toISOString(),
    }
  }
  if (channel === 'permata') {
    // Permata echoes the inquiry's GetBillRq trace fields.
    const raw = (bill.raw ?? {}) as { GetBillRq?: Json; GetBillRs?: Json }
    const rq = raw.GetBillRq ?? {}
    const rs = raw.GetBillRs ?? {}
    return {
      PayBillRq: {
        INSTCODE: text(rq.INSTCODE),
        VI_VANUMBER: va,
        VI_TRACENO: text(rq.VI_TRACENO),
        VI_TRNDATE: text(rq.VI_TRNDATE),
        BILL_AMOUNT: amount,
        VI_CCY: text(rs.VI_CCY),
        VI_DELCHANNEL: text(rq.VI_DELCHANNEL),
      },
    }
  }
  if (channel === 'cimb') {
    // CIMB's payment call echoes the whole inquiry answer.
    return { ...(bill.raw ?? {}), vaNumber: '', amount: Number(amount) }
  }
  if (channel === 'doku-va') {
    return {
      transactionno: bill.trxId,
      currency: bill.currency,
      amount: Number(amount),
      vanumber: va,
    }
  }
  if (channel === 'bss-snap') {
    // Sampoerna answers without a total, so the amount typed on inquiry is
    // echoed back with numbers instead of the usual SNAP string fields.
    return {
      virtualAccountNo: va,
      amount: manualAmount === undefined ? Number(totalAmount) : Number(manualAmount),
      paymentRequestId: bill.requestID,
      virtualAccountName: bill.customerName,
    }
  }
  if (channel === 'btn') {
    // BTN only answers with billDetails and sends totalAmount as "0"; the
    // amount typed in after inquiry is what the payment call carries.
    return {
      amount: manualAmount === undefined ? amount : String(Number(manualAmount)),
      paymentRequestId: bill.requestID,
      virtualAccountName: bill.customerName,
      virtualAccountNo: va,
      virtualAccountTrxType: '',
      totalAmount: '0',
      billingNumber: '',
    }
  }
  if (channel.endsWith('-snap')) {
    return {
      amount,
      paymentRequestId: bill.requestID,
      virtualAccountName: bill.customerName,
      virtualAccountNo: va,
      // MAYBANK SNAP's simulator payment call sends an empty trxType even
      // though inquiry returns "1"; mirror that proven payload.
      virtualAccountTrxType: channel === 'maybank-snap' ? '' : bill.trxType,
      totalAmount,
      billingNumber: '',
      // BNI SNAP bills the trxId from inquiry; other channels do not send it.
      ...(bill.trxId ? { trxId: bill.trxId } : {}),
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
