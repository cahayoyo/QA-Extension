import assert from 'node:assert/strict'
import {
  DOKU_CHANNELS,
  cleanVa,
  paymentPayload,
  readBill,
  readPayment,
  vaValid,
} from '../utils/doku.ts'

// BTN's endpoint has no "-snap" suffix, so the UI relies on channel metadata.
assert.equal(DOKU_CHANNELS.find((item) => item.id === 'btn')?.kind, 'snap')
assert.equal(DOKU_CHANNELS.find((item) => item.id === 'btn')?.amount, 'payment')
assert.equal(DOKU_CHANNELS.find((item) => item.id === 'bri')?.kind, 'non-snap')
assert.equal(DOKU_CHANNELS.find((item) => item.id === 'bri')?.amount, undefined)
for (const id of ['mandiriSyariah', 'mandiri', 'permata', 'cimb', 'doku-va'] as const) {
  assert.equal(DOKU_CHANNELS.find((item) => item.id === id)?.kind, 'non-snap')
  assert.equal(DOKU_CHANNELS.find((item) => item.id === id)?.amount, undefined)
}
assert.equal(DOKU_CHANNELS.find((item) => item.id === 'bjb-snap')?.kind, 'snap')
assert.equal(DOKU_CHANNELS.find((item) => item.id === 'bjb-snap')?.amount, 'inquiry')
assert.equal(DOKU_CHANNELS.find((item) => item.id === 'bnc')?.kind, 'snap')
assert.equal(DOKU_CHANNELS.find((item) => item.id === 'bnc')?.amount, undefined)
assert.equal(DOKU_CHANNELS.find((item) => item.id === 'bss-snap')?.kind, 'snap')
assert.equal(DOKU_CHANNELS.find((item) => item.id === 'bss-snap')?.amount, 'inquiry')
assert.equal(DOKU_CHANNELS.find((item) => item.id === 'sinarmas-snap')?.kind, 'snap')
assert.equal(DOKU_CHANNELS.find((item) => item.id === 'sinarmas-snap')?.amount, undefined)

assert.equal(cleanVa('1900 8000 0038 8430'), '1900800000388430')
assert.equal(cleanVa('1900-8000-00388430'), '1900800000388430')
assert.equal(cleanVa('abc'), '')

assert.equal(vaValid('1900800000388430'), true)
assert.equal(vaValid('1900890000201473'), true)
assert.equal(vaValid('1234567890'), true)
assert.equal(vaValid('190080000'), false)
assert.equal(vaValid('1'.repeat(29)), false)
assert.equal(vaValid(''), false)

// BCA non-SNAP: flat response.
const bcaBill = readBill({
  companyCode: '19008',
  customerNumber: '00000388430',
  requestID: '817926',
  inquiryStatus: '00',
  inquiryReason: { indonesian: 'Sukses', english: 'Success' },
  customerName: 'qamoonraker03',
  currencyCode: 'IDR',
  totalAmount: '199270.00',
  subCompany: '16400',
})
assert.deepEqual(bcaBill, {
  status: '00',
  reason: 'Sukses / Success',
  responseCode: '',
  responseMessage: '',
  customerName: 'qamoonraker03',
  customerNumber: '00000388430',
  companyCode: '19008',
  currency: 'IDR',
  totalAmount: '199270.00',
  subCompany: '16400',
  requestID: '817926',
  trxType: '',
  trxId: '',
})
assert.deepEqual(paymentPayload('bca', bcaBill, '1900800000388430'), {
  companyCode: '19008',
  currencyCode: 'IDR',
  customerName: 'qamoonraker03',
  customerNumber: '00000388430',
  requestID: '817926',
  totalAmount: '199270',
  vaNumber: '1900800000388430',
  subCompany: '16400',
})

// BRI non-SNAP: its own envelope, StatusBill "0" means the bill is live.
const briBill = readBill({
  Info1: '',
  Info2: '',
  Info3: '',
  Info4: '',
  Info5: '',
  BillDetail: { BillAmount: '10000.00', BillName: 'QA BRIVA', BrivaNum: '8523133344445555' },
  StatusBill: '0',
  Currency: 'IDR',
})
assert.deepEqual(briBill, {
  status: '00',
  reason: 'Success',
  responseCode: '0',
  responseMessage: '',
  customerName: 'QA BRIVA',
  customerNumber: '8523133344445555',
  companyCode: '',
  currency: 'IDR',
  totalAmount: '10000.00',
  subCompany: '',
  requestID: '',
  trxType: '',
  trxId: '',
})
assert.deepEqual(paymentPayload('bri', briBill, '8523133344445555'), {
  amount: '10000',
  vaNumber: '8523133344445555',
})
assert.deepEqual(
  readPayment({
    Info1: '',
    Info2: '',
    Info3: '',
    Info4: '',
    Info5: '',
    StatusPayment: { ErrorDesc: 'Success', ErrorCode: '00', IsError: '0' },
  }),
  {
    status: '00',
    reason: 'Success',
    responseCode: '00',
    responseMessage: 'Success',
    paidAmount: '',
    paidAt: '',
  },
)
// Not found: StatusBill "2", simulator message in Info1.
const briMissing = readBill({
  Info1: 'Data tagihan tidak ditemukan',
  Info2: '',
  Info3: '',
  Info4: '',
  Info5: '',
  BillDetail: { BillAmount: '', BillName: '', BrivaNum: '8523133344445555' },
  StatusBill: '2',
  Currency: '',
})
assert.equal(briMissing.status, '')
assert.equal(briMissing.reason, 'Data tagihan tidak ditemukan')
assert.equal(briMissing.currency, 'IDR')

// BSI non-SNAP (mandiriSyariah): same BillDetail envelope, StatusInquiry "00".
const bsiNBill = readBill({
  info1: ' ',
  info2: ' ',
  info3: ' ',
  info4: null,
  info5: null,
  BillDetail: {
    BillKey: '6059000000519057',
    BillName: 'MarethaF moonraker01',
    BillAmount: '499000',
    BillStatus: '0',
    BillExpired: '2026-12-04 10:30:19',
    BillId: '15486',
    BillType: 'C',
  },
  StatusInquiry: '00',
  Currency: 'IDR',
})
assert.deepEqual(bsiNBill, {
  status: '00',
  reason: 'Success',
  responseCode: '00',
  responseMessage: '',
  customerName: 'MarethaF moonraker01',
  customerNumber: '6059000000519057',
  companyCode: '',
  currency: 'IDR',
  totalAmount: '499000',
  subCompany: '',
  requestID: '',
  trxType: 'C',
  trxId: '',
})
const bsiNPayload = paymentPayload('mandiriSyariah', bsiNBill, '6059000000519057')
assert.equal(bsiNPayload.BillKey, '6059000000519057')
assert.equal(bsiNPayload.PayAmount, 499000)
assert.equal(typeof bsiNPayload.trx_datetime, 'string')

// Mandiri non-SNAP: billDetails.billDetail[] and the status object.
const mandiriNBill = readBill({
  currency: '360',
  billInfo1: '8889940000256259',
  billInfo2: 'MarethaF moonraker01',
  billDetails: {
    billDetail: [
      {
        billCode: '01',
        billName: 'TOTAL TGH',
        billShortName: 'TOTAL TGH',
        billAmount: '499000',
        reference1: null,
        reference2: null,
        reference3: null,
      },
    ],
  },
  status: { isError: false, errorCode: '00', statusDescription: 'Sukses' },
})
assert.deepEqual(mandiriNBill, {
  status: '00',
  reason: 'Sukses',
  responseCode: '00',
  responseMessage: 'Sukses',
  customerName: 'MarethaF moonraker01',
  customerNumber: '8889940000256259',
  companyCode: '',
  currency: '360',
  totalAmount: '499000',
  subCompany: '',
  requestID: '',
  trxType: '',
  trxId: '',
})
assert.deepEqual(paymentPayload('mandiri', mandiriNBill, '8889940000256259'), {
  companyCode: '88899',
  billKey1: '40000256259',
  paymentAmount: 499000,
  currency: '360',
  channelId: '001',
  customerName: 'MarethaF moonraker01',
})

// Permata non-SNAP: GetBillRs/GetBillRq, payment echoes the trace fields.
const permataRaw = {
  GetBillRs: {
    CUSTNAME: 'MARETHAF MOONRAKER01',
    BILL_AMOUNT: '499000',
    VI_CCY: '360',
    STATUS: '00',
  },
  GetBillRq: {
    INSTCODE: '124',
    VI_VANUMBER: '8124600000129888',
    VI_TRACENO: '519512',
    VI_TRNDATE: '2026-12-04T09:29:16+07:00',
    VI_DELCHANNEL: '1234567890',
  },
}
const permataNBill = readBill(permataRaw)
assert.deepEqual(permataNBill, {
  status: '00',
  reason: 'Success',
  responseCode: '00',
  responseMessage: '00',
  customerName: 'MARETHAF MOONRAKER01',
  customerNumber: '8124600000129888',
  companyCode: '124',
  currency: '360',
  totalAmount: '499000',
  subCompany: '',
  requestID: '',
  trxType: '',
  trxId: '519512',
  raw: permataRaw,
})
assert.deepEqual(paymentPayload('permata', permataNBill, '8124600000129888'), {
  PayBillRq: {
    INSTCODE: '124',
    VI_VANUMBER: '8124600000129888',
    VI_TRACENO: '519512',
    VI_TRNDATE: '2026-12-04T09:29:16+07:00',
    BILL_AMOUNT: '499000',
    VI_CCY: '360',
    VI_DELCHANNEL: '1234567890',
  },
})

// CIMB non-SNAP: flat inquiry answer, payment echoes it with vaNumber "".
const cimbRaw = {
  transactionId: 'd1c18047-9e94-4a4f-a21a-04732edf71f8',
  channelId: 'ATM',
  terminalId: '123.456.890.111',
  transactionDate: '2026120409290017',
  companyCode: '1899',
  customerKey1: '000000159022',
  customerKey2: 'Toko Devex',
  customerKey3: 'Invoice-100000204',
  language: 'ID',
  currency: 'IDR',
  amount: 499000,
  fee: 0,
  paidAmount: 499000,
  referenceNumberTransaction: 'STB-U-20261204-2',
  flagAdvice: '1',
  customerName: 'MarethaF moonraker01',
  additionalData1: 'online shop 1',
  additionalData2: 'online shop 2',
  additionalData3: 'online shop 3',
  additionalData4: 'online shop 4',
  responseCode: '00',
  responseMessage: 'Transaction Success',
}
const cimbNBill = readBill(cimbRaw)
assert.deepEqual(cimbNBill, {
  status: '00',
  reason: 'Transaction Success',
  responseCode: '00',
  responseMessage: 'Transaction Success',
  customerName: 'MarethaF moonraker01',
  customerNumber: '000000159022',
  companyCode: '1899',
  currency: 'IDR',
  totalAmount: '499000',
  subCompany: '',
  requestID: '',
  trxType: '',
  trxId: 'd1c18047-9e94-4a4f-a21a-04732edf71f8',
  raw: cimbRaw,
})
assert.deepEqual(paymentPayload('cimb', cimbNBill, '1899000000159022'), {
  ...cimbRaw,
  vaNumber: '',
  amount: 499000,
})

// DOKU VA non-SNAP: isTransExist "1" is the live-bill signal.
const dokuVaBill = readBill({
  isTransExist: '1',
  vaNumber: '8000000000026139',
  transactionNo: '5c696fdafa4779e293b52277671f30693b568cfc',
  currency: 'IDR',
  amount: '499000',
  customerName: 'MarethaF moonraker01',
  customerEmail: 'moonraker01@yopmail.com',
  transactionDate: '04/12/2026 09:29:18',
  displayMessage: 'MarethaF moonraker01',
  description: null,
})
assert.deepEqual(dokuVaBill, {
  status: '00',
  reason: 'Success',
  responseCode: '1',
  responseMessage: 'Success',
  customerName: 'MarethaF moonraker01',
  customerNumber: '8000000000026139',
  companyCode: '',
  currency: 'IDR',
  totalAmount: '499000',
  subCompany: '',
  requestID: '',
  trxType: '',
  trxId: '5c696fdafa4779e293b52277671f30693b568cfc',
})
assert.deepEqual(paymentPayload('doku-va', dokuVaBill, '8000000000026139'), {
  transactionno: '5c696fdafa4779e293b52277671f30693b568cfc',
  currency: 'IDR',
  amount: 499000,
  vanumber: '8000000000026139',
})
const dokuVaPaid = readBill({
  isTransExist: '2',
  vaNumber: '8000000000026139',
  customerName: 'MarethaF moonraker01',
})
assert.equal(dokuVaPaid.status, '')
assert.equal(dokuVaPaid.reason, 'Already paid')

// Payment answers, recorded from the sandbox.
assert.deepEqual(
  readPayment({
    info1: '',
    info2: '',
    info3: '',
    info4: null,
    info5: null,
    StatusPayment: { ErrorDesc: 'SUCCESS', ErrorCode: '00', isError: 'N', StatusFlagging: null },
  }),
  {
    status: '00',
    reason: 'SUCCESS',
    responseCode: '00',
    responseMessage: 'SUCCESS',
    paidAmount: '',
    paidAt: '',
  },
)
assert.deepEqual(
  readPayment({
    billInfo1: '8889940000256259',
    billInfo2: 'MarethaF moonraker01',
    status: { isError: false, errorCode: '00', statusDescription: 'Sukses' },
  }),
  {
    status: '00',
    reason: 'Sukses',
    responseCode: '00',
    responseMessage: 'Sukses',
    paidAmount: '',
    paidAt: '',
  },
)
assert.deepEqual(readPayment({ PayBillRs: { STATUS: '00' } }), {
  status: '00',
  reason: 'Success',
  responseCode: '00',
  responseMessage: '00',
  paidAmount: '',
  paidAt: '',
})
assert.deepEqual(
  readPayment({
    customerKey1: '000000159022',
    amount: 499000,
    paidAmount: 499000,
    customerName: 'MarethaF moonraker01',
    responseCode: '00',
    responseMessage: 'Transaction Success',
  }),
  {
    status: '00',
    reason: 'Transaction Success',
    responseCode: '00',
    responseMessage: 'Transaction Success',
    paidAmount: '499000',
    paidAt: '',
  },
)
assert.deepEqual(readPayment({ status: 'Continue' }), {
  status: '00',
  reason: 'Success',
  responseCode: 'Continue',
  responseMessage: '',
  paidAmount: '',
  paidAt: '',
})

// BCA SNAP: bill nested in virtualAccountData, "indonesia" key, object amount.
const snapBill = readBill({
  responseCode: '2002400',
  responseMessage: 'Successful',
  virtualAccountData: {
    partnerServiceId: '   19008',
    customerNo: '90000201473',
    virtualAccountNo: '1900890000201473',
    inquiryRequestId: 'VA001261201143852424GemTBbY2MS',
    virtualAccountName: 'MarethaF cahayoyodesktop@gmail.com',
    virtualAccountEmail: 'cahayoyodesktop@gmail.com',
    inquiryStatus: '00',
    inquiryReason: { english: 'Successful', indonesia: 'Sukses' },
    totalAmount: { value: '159495.00', currency: 'IDR' },
    subCompany: '08635',
    virtualAccountTrxType: '1',
  },
})
assert.equal(snapBill.status, '00')
assert.equal(snapBill.reason, 'Sukses / Successful')
assert.equal(snapBill.responseCode, '2002400')
assert.equal(snapBill.customerName, 'MarethaF cahayoyodesktop@gmail.com')
assert.equal(snapBill.customerNumber, '90000201473')
assert.equal(snapBill.companyCode, '19008')
assert.equal(snapBill.currency, 'IDR')
assert.equal(snapBill.totalAmount, '159495.00')
assert.equal(snapBill.requestID, 'VA001261201143852424GemTBbY2MS')
assert.equal(snapBill.trxType, '1')

assert.deepEqual(paymentPayload('bca-snap', snapBill, '1900890000201473'), {
  amount: '159495',
  paymentRequestId: 'VA001261201143852424GemTBbY2MS',
  virtualAccountName: 'MarethaF cahayoyodesktop@gmail.com',
  virtualAccountNo: '1900890000201473',
  virtualAccountTrxType: '1',
  totalAmount: '159495.00',
  billingNumber: '',
})

// Payment responses, both shapes.
assert.deepEqual(
  readPayment({
    responseCode: '2002500',
    responseMessage: 'Successful',
    virtualAccountData: {
      paymentFlagReason: { english: 'Successful', indonesia: 'Sukses' },
      paymentRequestId: 'VA001261201143852424GemTBbY2MS',
      paidAmount: { value: 159495.0, currency: 'IDR' },
      trxDateTime: '2026-12-01T14:38:58+07:00',
      paymentFlagStatus: '00',
    },
  }),
  {
    status: '00',
    reason: 'Sukses / Successful',
    responseCode: '2002500',
    responseMessage: 'Successful',
    paidAmount: '159495',
    paidAt: '2026-12-01T14:38:58+07:00',
  },
)

assert.deepEqual(
  readPayment({
    requestID: '817926',
    paymentFlagStatus: '00',
    paymentFlagReason: { indonesian: 'Sukses', english: 'Success' },
    paidAmount: '199270.00',
    transactionDate: '01/12/2026 14:04:17',
  }),
  {
    status: '00',
    reason: 'Sukses / Success',
    responseCode: '',
    responseMessage: '',
    paidAmount: '199270.00',
    paidAt: '01/12/2026 14:04:17',
  },
)

// BRI SNAP (BRI SNAP VA): same SNAP shape as BCA SNAP, only the endpoint differs.
const briSnapBill = readBill({
  responseCode: '2002400',
  responseMessage: 'Successful',
  virtualAccountData: {
    partnerServiceId: '   13925',
    customerNo: '60000646779',
    virtualAccountNo: '1392560000646779',
    inquiryRequestId: 'VA003261201171139198FDMczWcHny',
    virtualAccountName: 'MarethaF admin@mail.com',
    inquiryStatus: '00',
    inquiryReason: { english: 'Successful', indonesia: 'Sukses' },
    totalAmount: { value: '12875.00', currency: 'IDR' },
  },
})
assert.deepEqual(briSnapBill, {
  status: '00',
  reason: 'Sukses / Successful',
  responseCode: '2002400',
  responseMessage: 'Successful',
  customerName: 'MarethaF admin@mail.com',
  customerNumber: '60000646779',
  companyCode: '13925',
  currency: 'IDR',
  totalAmount: '12875.00',
  subCompany: '',
  requestID: 'VA003261201171139198FDMczWcHny',
  trxType: '',
  trxId: '',
})

assert.deepEqual(paymentPayload('bri-snap', briSnapBill, '1392560000646779'), {
  amount: '12875',
  paymentRequestId: 'VA003261201171139198FDMczWcHny',
  virtualAccountName: 'MarethaF admin@mail.com',
  virtualAccountNo: '1392560000646779',
  virtualAccountTrxType: '',
  totalAmount: '12875.00',
  billingNumber: '',
})

// BRI SNAP payment answer carries no trxDateTime.
assert.deepEqual(
  readPayment({
    responseCode: '2002500',
    responseMessage: 'Successful',
    virtualAccountData: {
      paymentFlagStatus: '00',
      paymentFlagReason: { english: 'Successful', indonesia: 'Sukses' },
      paymentRequestId: 'VA003261201171139198FDMczWcHny',
      paidAmount: { value: '12875.00', currency: 'IDR' },
      partnerServiceId: '13925',
      customerNo: '60000646779',
      virtualAccountNo: '1392560000646779',
      virtualAccountName: 'MarethaF admin@mail.com',
    },
  }),
  {
    status: '00',
    reason: 'Sukses / Successful',
    responseCode: '2002500',
    responseMessage: 'Successful',
    paidAmount: '12875.00',
    paidAt: '',
  },
)

// BNI SNAP: no inquiryStatus/paymentFlagStatus, bill carries a trxId that the
// payment call must echo.
const bniBill = readBill({
  responseCode: '2002400',
  responseMessage: 'Successful',
  virtualAccountData: {
    partnerServiceId: '    8492',
    customerNo: '300000071865',
    virtualAccountNo: '8492300000071865',
    inquiryRequestId: 'VA004261201172312173LnitshR7zw',
    virtualAccountName: 'MarethaF superadmin@mail.com',
    trxId: 'VA004T1796120577711TP2zrlerXBS',
    totalAmount: { value: '52530.00', currency: 'IDR' },
  },
})
assert.equal(bniBill.status, '00')
assert.equal(bniBill.reason, '')
assert.equal(bniBill.companyCode, '8492')
assert.equal(bniBill.trxId, 'VA004T1796120577711TP2zrlerXBS')
assert.deepEqual(paymentPayload('bni-snap', bniBill, '8492300000071865'), {
  amount: '52530',
  paymentRequestId: 'VA004261201172312173LnitshR7zw',
  virtualAccountName: 'MarethaF superadmin@mail.com',
  virtualAccountNo: '8492300000071865',
  virtualAccountTrxType: '',
  totalAmount: '52530.00',
  billingNumber: '',
  trxId: 'VA004T1796120577711TP2zrlerXBS',
})
assert.deepEqual(
  readPayment({
    responseCode: '2002500',
    responseMessage: 'Successful',
    virtualAccountData: {
      partnerServiceId: '    8492',
      customerNo: '300000071865',
      virtualAccountNo: '    8492300000071865',
      virtualAccountName: 'MarethaF superadmin@mail.com',
      trxId: 'VA004T1796120577711TP2zrlerXBS',
      paymentRequestId: 'VA004261201172312173LnitshR7zw',
      paidAmount: { value: 52530.0, currency: 'IDR' },
      totalAmount: { value: 52530.0, currency: 'IDR' },
      journalNum: '370505',
    },
  }),
  {
    status: '00',
    reason: '',
    responseCode: '2002500',
    responseMessage: 'Successful',
    paidAmount: '52530',
    paidAt: '',
  },
)

// BSI SNAP: plain SNAP shape plus billDetails.
const bsiBill = readBill({
  responseCode: '2002400',
  responseMessage: 'Successful',
  virtualAccountData: {
    partnerServiceId: '    2020',
    customerNo: '200000007800',
    virtualAccountNo: '2020200000007800',
    virtualAccountName: 'MarethaF sebaridoku1@yopmail.com',
    inquiryRequestId: 'VA010261201172402540S7',
    inquiryStatus: '00',
    inquiryReason: { english: 'Successful', indonesia: 'Sukses' },
    totalAmount: { value: '44651.00', currency: 'IDR' },
    billDetails: [
      {
        billCode: '01',
        billName: 'MarethaF sebaridoku1@yopmail.com',
        billAmount: { value: '44651.00', currency: 'IDR' },
      },
    ],
  },
})
assert.equal(bsiBill.status, '00')
assert.equal(bsiBill.reason, 'Sukses / Successful')
assert.equal(bsiBill.companyCode, '2020')
assert.deepEqual(paymentPayload('bsi-snap', bsiBill, '2020200000007800'), {
  amount: '44651',
  paymentRequestId: 'VA010261201172402540S7',
  virtualAccountName: 'MarethaF sebaridoku1@yopmail.com',
  virtualAccountNo: '2020200000007800',
  virtualAccountTrxType: '',
  totalAmount: '44651.00',
  billingNumber: '',
})
assert.deepEqual(
  readPayment({
    responseCode: '2002500',
    responseMessage: 'Successful',
    virtualAccountData: {
      paymentFlagReason: { english: 'Successful', indonesia: 'Sukses' },
      partnerServiceId: '2020',
      customerNo: '200000007800',
      virtualAccountNo: '2020200000007800',
      virtualAccountName: 'MarethaF sebaridoku1@yopmail.com',
      paymentRequestId: 'VA010261201172402540S7',
      paidAmount: { value: 44651.0, currency: 'IDR' },
      trxDateTime: '2026-12-01T10:24:03Z',
      paymentFlagStatus: '00',
    },
  }),
  {
    status: '00',
    reason: 'Sukses / Successful',
    responseCode: '2002500',
    responseMessage: 'Successful',
    paidAmount: '44651',
    paidAt: '2026-12-01T10:24:03Z',
  },
)

// PERMATA SNAP: bill and payment send empty reason strings and a feeAmount block.
const permataBill = readBill({
  responseCode: '2002400',
  responseMessage: 'Successful',
  virtualAccountData: {
    partnerServiceId: '    8856',
    customerNo: '8856600000703119',
    virtualAccountNo: '8856600000703119',
    inquiryRequestId: 'VA006261201172537359QpENTlhpOJ',
    virtualAccountName: 'MarethaF admin@mail.com',
    inquiryStatus: '00',
    inquiryReason: { english: '', indonesia: '' },
    totalAmount: { value: '52530.00', currency: 'IDR' },
    billDetails: [
      {
        billCode: '',
        billNo: '',
        billName: '',
        billShortName: '',
        billDescription: { english: '', indonesia: '' },
        billSubCompany: '',
        billAmount: { value: '52530.00', currency: 'IDR' },
      },
    ],
    feeAmount: { value: '', currency: '' },
  },
})
assert.equal(permataBill.status, '00')
assert.equal(permataBill.reason, '')
assert.equal(permataBill.companyCode, '8856')
assert.equal(permataBill.totalAmount, '52530.00')
assert.deepEqual(paymentPayload('permata-snap', permataBill, '8856600000703119'), {
  amount: '52530',
  paymentRequestId: 'VA006261201172537359QpENTlhpOJ',
  virtualAccountName: 'MarethaF admin@mail.com',
  virtualAccountNo: '8856600000703119',
  virtualAccountTrxType: '',
  totalAmount: '52530.00',
  billingNumber: '',
})
assert.equal(
  readPayment({
    responseCode: '2002500',
    responseMessage: 'Successful',
    virtualAccountData: {
      paymentFlagReason: { english: '', indonesia: '' },
      partnerServiceId: '8856',
      customerNo: '8856600000703119',
      virtualAccountNo: '8856600000703119',
      virtualAccountName: 'MarethaF admin@mail.com',
      paymentRequestId: 'VA006261201172537359QpENTlhpOJ',
      channelCode: '2',
      paidAmount: { value: 52530.0, currency: 'IDR' },
      trxDateTime: '2026-12-01T17:25:39+07:00',
      paymentFlagStatus: '00',
    },
  }).status,
  '00',
)

// MANDIRI SNAP: open bill — the amount is sent on inquiry and echoed as numbers.
const mandiriBill = readBill({
  responseCode: '2002400',
  responseMessage: 'Successful',
  virtualAccountData: {
    partnerServiceId: '   86188',
    customerNo: '8618800000134449',
    virtualAccountNo: '8618800000134449',
    inquiryRequestId: '1796120990495218685000',
    virtualAccountName: 'MarethaF manualwithdraw01@yopmail.com',
    inquiryStatus: '00',
    inquiryReason: { english: 'Successful', indonesia: 'Sukses' },
    totalAmount: { value: '44651.00', currency: 'IDR' },
  },
})
assert.equal(mandiriBill.status, '00')
assert.equal(mandiriBill.companyCode, '86188')
assert.deepEqual(paymentPayload('mandiri-snap', mandiriBill, '8618800000134449'), {
  amount: 44651,
  paymentRequestId: '1796120990495218685000',
  virtualAccountName: 'MarethaF manualwithdraw01@yopmail.com',
  virtualAccountNo: '8618800000134449',
  virtualAccountTrxType: '',
  totalAmount: 44651,
  billingNumber: '',
  customerName: 'MarethaF manualwithdraw01@yopmail.com',
  currency: 'IDR',
})
const mandiriPaid = readPayment({
  responseCode: '2002500',
  responseMessage: 'Successful',
  virtualAccountData: {
    paymentFlagReason: { english: 'Successful', indonesia: 'Sukses' },
    partnerServiceId: '86188',
    customerNo: '8618800000134449',
    virtualAccountNo: '8618800000134449',
    virtualAccountName: 'MarethaF manualwithdraw01@yopmail.com',
    paymentRequestId: '1796120990495218685000',
    paidAmount: { value: 44651.0, currency: 'IDR' },
    trxDateTime: '2026-12-01T17:29:52+07:00',
  },
})
assert.equal(mandiriPaid.status, '00')
assert.equal(mandiriPaid.paidAmount, '44651')
assert.equal(mandiriPaid.paidAt, '2026-12-01T17:29:52+07:00')

// CIMB SNAP: standard SNAP shape, trxType "C".
const cimbBill = readBill({
  responseCode: '2002400',
  responseMessage: 'Successful',
  virtualAccountData: {
    partnerServiceId: '    1899',
    customerNo: '000000682187',
    virtualAccountNo: '    1899000000682187',
    inquiryRequestId: 'VA011261202103906464aP9ddrGxQc',
    virtualAccountName: 'MarethaF cahayoyotest@gmail.com',
    inquiryStatus: '00',
    inquiryReason: { english: 'Successful', indonesia: 'Sukses' },
    totalAmount: { value: '55940.00', currency: 'IDR' },
    virtualAccountTrxType: 'C',
  },
})
assert.deepEqual(cimbBill, {
  status: '00',
  reason: 'Sukses / Successful',
  responseCode: '2002400',
  responseMessage: 'Successful',
  customerName: 'MarethaF cahayoyotest@gmail.com',
  customerNumber: '000000682187',
  companyCode: '1899',
  currency: 'IDR',
  totalAmount: '55940.00',
  subCompany: '',
  requestID: 'VA011261202103906464aP9ddrGxQc',
  trxType: 'C',
  trxId: '',
})
assert.deepEqual(paymentPayload('cimb-snap', cimbBill, '1899000000682187'), {
  amount: '55940',
  paymentRequestId: 'VA011261202103906464aP9ddrGxQc',
  virtualAccountName: 'MarethaF cahayoyotest@gmail.com',
  virtualAccountNo: '1899000000682187',
  virtualAccountTrxType: 'C',
  totalAmount: '55940.00',
  billingNumber: '',
})
assert.deepEqual(
  readPayment({
    responseCode: '2002500',
    responseMessage: 'Successful',
    virtualAccountData: {
      paymentFlagReason: { english: 'Successful', indonesia: 'Sukses' },
      partnerServiceId: '    1899',
      customerNo: '000000682187',
      virtualAccountNo: '    1899000000682187',
      virtualAccountName: 'MarethaF cahayoyotest@gmail.com',
      paymentRequestId: 'VA011261202103906464aP9ddrGxQc',
      paidAmount: { value: 55940.0, currency: 'IDR' },
      totalAmount: { value: 55940.0, currency: 'IDR' },
      trxDateTime: '2026-12-02T10:39:09+07:00',
      referenceNo: '17961827491050008265',
      paymentFlagStatus: '00',
    },
  }),
  {
    status: '00',
    reason: 'Sukses / Successful',
    responseCode: '2002500',
    responseMessage: 'Successful',
    paidAmount: '55940',
    paidAt: '2026-12-02T10:39:09+07:00',
  },
)

// DANAMON SNAP: standard SNAP shape, trxType "1", paidAt in compact UTC form.
const danamonBill = readBill({
  responseCode: '2002400',
  responseMessage: 'Successful',
  virtualAccountData: {
    partnerServiceId: '    8922',
    customerNo: '600000622442',
    virtualAccountNo: '    8922600000622442',
    inquiryRequestId: 'VA005261202104025227GdC8zJowx9',
    virtualAccountName: 'MarethaF ediregression@yopmail.com',
    virtualAccountEmail: 'ediregression@yopmail.com',
    inquiryStatus: '00',
    inquiryReason: { english: 'Successful', indonesia: 'Sukses' },
    totalAmount: { value: '55940.00', currency: 'IDR' },
    virtualAccountTrxType: '1',
  },
})
assert.deepEqual(danamonBill, {
  status: '00',
  reason: 'Sukses / Successful',
  responseCode: '2002400',
  responseMessage: 'Successful',
  customerName: 'MarethaF ediregression@yopmail.com',
  customerNumber: '600000622442',
  companyCode: '8922',
  currency: 'IDR',
  totalAmount: '55940.00',
  subCompany: '',
  requestID: 'VA005261202104025227GdC8zJowx9',
  trxType: '1',
  trxId: '',
})
assert.deepEqual(paymentPayload('danamon-snap', danamonBill, '8922600000622442'), {
  amount: '55940',
  paymentRequestId: 'VA005261202104025227GdC8zJowx9',
  virtualAccountName: 'MarethaF ediregression@yopmail.com',
  virtualAccountNo: '8922600000622442',
  virtualAccountTrxType: '1',
  totalAmount: '55940.00',
  billingNumber: '',
})
assert.deepEqual(
  readPayment({
    responseCode: '2002500',
    responseMessage: 'Successful',
    virtualAccountData: {
      paymentFlagReason: { english: 'Successful', indonesia: 'Sukses' },
      partnerServiceId: '    8922',
      customerNo: '600000622442',
      virtualAccountNo: '    8922600000622442',
      virtualAccountName: 'MarethaF ediregression@yopmail.com',
      virtualAccountEmail: 'simulator.1796182827@doku.com',
      virtualAccountPhone: '6281796182827',
      paymentRequestId: 'VA005261202104025227GdC8zJowx9',
      paidAmount: { value: 55940.0, currency: 'IDR' },
      trxDateTime: '20261202T034027Z',
      paymentFlagStatus: '00',
    },
  }),
  {
    status: '00',
    reason: 'Sukses / Successful',
    responseCode: '2002500',
    responseMessage: 'Successful',
    paidAmount: '55940',
    paidAt: '20261202T034027Z',
  },
)

// MAYBANK SNAP: standard SNAP shape with subCompany; payment sends an empty
// trxType even though inquiry returns "1".
const maybankBill = readBill({
  responseCode: '2002400',
  responseMessage: 'Successful',
  virtualAccountData: {
    inquiryStatus: '00',
    inquiryReason: { english: 'Successful', indonesia: 'Sukses' },
    partnerServiceId: '   78675',
    customerNo: '90000000730',
    virtualAccountNo: '7867590000000730',
    virtualAccountName: 'MarethaF cahayoyotest@gmail.com',
    virtualAccountEmail: 'cahayoyotest@gmail.com',
    virtualAccountPhone: '',
    inquiryRequestId: 'VA0072612021046492356tlyRGEhpX',
    totalAmount: { value: '55940.00', currency: 'IDR' },
    subCompany: '786759',
    billDetails: null,
    freeTexts: null,
    virtualAccountTrxType: '1',
    feeAmount: null,
    additionalInfo: null,
  },
})
assert.deepEqual(maybankBill, {
  status: '00',
  reason: 'Sukses / Successful',
  responseCode: '2002400',
  responseMessage: 'Successful',
  customerName: 'MarethaF cahayoyotest@gmail.com',
  customerNumber: '90000000730',
  companyCode: '78675',
  currency: 'IDR',
  totalAmount: '55940.00',
  subCompany: '786759',
  requestID: 'VA0072612021046492356tlyRGEhpX',
  trxType: '1',
  trxId: '',
})
assert.deepEqual(paymentPayload('maybank-snap', maybankBill, '7867590000000730'), {
  amount: '55940',
  paymentRequestId: 'VA0072612021046492356tlyRGEhpX',
  virtualAccountName: 'MarethaF cahayoyotest@gmail.com',
  virtualAccountNo: '7867590000000730',
  virtualAccountTrxType: '',
  totalAmount: '55940.00',
  billingNumber: '',
})
assert.deepEqual(
  readPayment({
    responseCode: '2002500',
    responseMessage: 'Successful',
    virtualAccountData: {
      paymentFlagReason: { english: 'Success', indonesia: 'Sukses' },
      partnerServiceId: '78675',
      customerNo: '90000000730',
      virtualAccountNo: '7867590000000730',
      virtualAccountName: 'MarethaF cahayoyotest@gmail.com',
      virtualAccountEmail: 'simulator@doku.com',
      paymentRequestId: 'VA0072612021046492356tlyRGEhpX',
      paidAmount: { value: 55940.0, currency: 'IDR' },
      paidBills: '1',
      paymentFlagStatus: '00',
      billDetails: [
        {
          billAmount: { value: 55940.0, currency: 'IDR' },
          status: '00',
          reason: { english: 'Success', indonesia: 'Sukses' },
        },
      ],
      freeTexts: [{ english: 'EN', indonesia: 'ID' }],
    },
  }),
  {
    status: '00',
    reason: 'Sukses / Success',
    responseCode: '2002500',
    responseMessage: 'Successful',
    paidAmount: '55940',
    paidAt: '',
  },
)

// BJB SNAP: open bill, amount is sent on inquiry; success carries no
// inquiryStatus and no trxType.
const bjbBill = readBill({
  responseCode: '2002400',
  responseMessage: 'Successful',
  virtualAccountData: {
    partnerServiceId: '   12000',
    customerNo: '000000000000982',
    virtualAccountNo: '   12000000000000000982',
    virtualAccountName: 'MarethaF edipromo@yopmail.com',
    inquiryRequestId: 'VA016261202110109699a4JPmopGZa',
    sourceBankCode: '009',
    totalAmount: { value: '56940.00', currency: 'IDR' },
    trxDateTime: '2026-12-02T11:01:09+07:00',
    inquiryReason: { english: 'Success', indonesia: 'Sukses' },
    additionalInfo: {
      remark: 'test inquiry 12000000000000000982',
      sourceAccountNo: '676701784316201944',
      sourceAccountName: 'Lenore',
      paymentInterface: 'ATM',
      transferMethod: 'INHOUSE',
    },
  },
})
assert.deepEqual(bjbBill, {
  status: '00',
  reason: 'Sukses / Success',
  responseCode: '2002400',
  responseMessage: 'Successful',
  customerName: 'MarethaF edipromo@yopmail.com',
  customerNumber: '000000000000982',
  companyCode: '12000',
  currency: 'IDR',
  totalAmount: '56940.00',
  subCompany: '',
  requestID: 'VA016261202110109699a4JPmopGZa',
  trxType: '',
  trxId: '',
})
assert.deepEqual(paymentPayload('bjb-snap', bjbBill, '12000000000000000982'), {
  amount: '56940',
  paymentRequestId: 'VA016261202110109699a4JPmopGZa',
  virtualAccountName: 'MarethaF edipromo@yopmail.com',
  virtualAccountNo: '12000000000000000982',
  virtualAccountTrxType: '',
  totalAmount: '56940.00',
  billingNumber: '',
})
assert.deepEqual(
  readPayment({
    responseCode: '2002500',
    responseMessage: 'Successful',
    virtualAccountData: {
      paymentFlagReason: { english: 'Success', indonesia: 'Sukses' },
      partnerServiceId: '   12000',
      customerNo: '000000000000982',
      virtualAccountNo: '   12000000000000000982',
      virtualAccountName: 'MarethaF edipromo@yopmail.com',
      paymentRequestId: 'VA016261202110109699a4JPmopGZa',
      paidAmount: { value: 56940.0, currency: 'IDR' },
      trxDateTime: '2026-12-02T11:01:12+07:00',
    },
  }),
  {
    status: '00',
    reason: 'Sukses / Success',
    responseCode: '2002500',
    responseMessage: 'Successful',
    paidAmount: '56940',
    paidAt: '2026-12-02T11:01:12+07:00',
  },
)

// BTN SNAP: inquiry has no totalAmount (only billDetails), and payment needs
// the amount typed in after inquiry while totalAmount is sent as "0".
const btnBill = readBill({
  responseCode: '2002400',
  responseMessage: 'Successful',
  virtualAccountData: {
    inquiryStatus: '00',
    partnerServiceId: '   95962',
    customerNo: '60000000050549',
    virtualAccountNo: '   9596260000000050549',
    virtualAccountName: 'MarethaF ediregression@yopmail.com',
    inquiryRequestId: '79618421527',
    subCompany: '00000',
    billDetails: [
      {
        billCode: '1',
        billName: 'MarethaF ediregressio',
        billSubCompany: '00000',
        billAmount: { value: '56940.00', currency: 'IDR' },
      },
    ],
  },
})
assert.deepEqual(btnBill, {
  status: '00',
  reason: '',
  responseCode: '2002400',
  responseMessage: 'Successful',
  customerName: 'MarethaF ediregression@yopmail.com',
  customerNumber: '60000000050549',
  companyCode: '95962',
  currency: 'IDR',
  totalAmount: '56940.00',
  subCompany: '00000',
  requestID: '79618421527',
  trxType: '',
  trxId: '',
})
const btnPayload = {
  amount: '56940',
  paymentRequestId: '79618421527',
  virtualAccountName: 'MarethaF ediregression@yopmail.com',
  virtualAccountNo: '9596260000000050549',
  virtualAccountTrxType: '',
  totalAmount: '0',
  billingNumber: '',
}
assert.deepEqual(paymentPayload('btn', btnBill, '9596260000000050549', 56940), btnPayload)
// Without a manual amount the bill's billDetails amount is used.
assert.deepEqual(paymentPayload('btn', btnBill, '9596260000000050549'), btnPayload)
assert.deepEqual(
  readPayment({
    responseCode: '2002500',
    responseMessage: 'Successful',
    virtualAccountData: {
      partnerServiceId: '   95962',
      customerNo: '60000000050549',
      virtualAccountNo: '   9596260000000050549',
      virtualAccountName: 'MarethaF ediregression@yopmail.com',
      paymentRequestId: '79618421527',
      paidAmount: { value: '56940.00', currency: 'IDR' },
      totalAmount: { value: '56940.00', currency: 'IDR' },
    },
    additionalInfo: { flagAdvice: 'N', accountName: 'Simulator Dummy' },
  }),
  {
    status: '00',
    reason: '',
    responseCode: '2002500',
    responseMessage: 'Successful',
    paidAmount: '56940.00',
    paidAt: '',
  },
)

// BNC SNAP: no inquiry/payment pair. The GET payment-notification feed is
// flat snake_case, and the POST confirmation only reports status/message.
const bncBill = readBill({
  trx_id: 'VA008261202110926336GzFhTNxAZB',
  trx_amount: '56940.00',
  customer_name: 'MarethaF cahayoyodesktop@gmail.com',
  customer_email: 'cahayoyodesktop@gmail.com',
  virtual_account: '9034153700000838',
  prefix: true,
})
assert.deepEqual(bncBill, {
  status: '00',
  reason: 'Success',
  responseCode: '',
  responseMessage: '',
  customerName: 'MarethaF cahayoyodesktop@gmail.com',
  customerNumber: '',
  companyCode: '',
  currency: 'IDR',
  totalAmount: '56940.00',
  subCompany: '',
  requestID: 'VA008261202110926336GzFhTNxAZB',
  trxType: '',
  trxId: '',
})
assert.deepEqual(paymentPayload('bnc', bncBill, '9034153700000838'), {
  virtual_account: '9034153700000838',
  amount: 56940,
})
assert.deepEqual(readPayment({ message: 'Success Payment', status: '00' }), {
  status: '00',
  reason: 'Success Payment',
  responseCode: '',
  responseMessage: 'Success Payment',
  paidAmount: '',
  paidAt: '',
})

// SAMPOERNA SNAP (bss-snap): open bill. Inquiry returns no total/reason/status;
// payment takes the inquiry amount as a number plus the request id.
const bssBill = readBill({
  responseCode: '2002400',
  responseMessage: 'Successful',
  virtualAccountData: {
    partnerServiceId: '    6000',
    customerNo: '100000013360',
    virtualAccountNo: '    6000100000013360',
    inquiryRequestId: 'VA014261202111330437G9Pk30QQfs',
    virtualAccountName: 'MarethaF cahayakyc@yopmail.com',
  },
})
assert.deepEqual(bssBill, {
  status: '00',
  reason: '',
  responseCode: '2002400',
  responseMessage: 'Successful',
  customerName: 'MarethaF cahayakyc@yopmail.com',
  customerNumber: '100000013360',
  companyCode: '6000',
  currency: '',
  totalAmount: '',
  subCompany: '',
  requestID: 'VA014261202111330437G9Pk30QQfs',
  trxType: '',
  trxId: '',
})
assert.deepEqual(paymentPayload('bss-snap', bssBill, '6000100000013360', 56940), {
  virtualAccountNo: '6000100000013360',
  amount: 56940,
  paymentRequestId: 'VA014261202111330437G9Pk30QQfs',
  virtualAccountName: 'MarethaF cahayakyc@yopmail.com',
})
assert.deepEqual(
  readPayment({
    responseCode: '2002500',
    responseMessage: 'Successful',
    virtualAccountData: {
      partnerServiceId: '    6000',
      customerNo: '100000013360',
      virtualAccountNo: '    6000100000013360',
      virtualAccountName: 'MarethaF cahayakyc@yopmail.com',
      paymentRequestId: 'VA014261202111333663XgxRrHXBsZ',
    },
  }),
  {
    status: '00',
    reason: '',
    responseCode: '2002500',
    responseMessage: 'Successful',
    paidAmount: '',
    paidAt: '',
  },
)

// SINARMAS SNAP: standard SNAP shape with trxType "C".
const sinarmasBill = readBill({
  responseCode: '2002400',
  responseMessage: 'Successful',
  virtualAccountData: {
    partnerServiceId: '8890',
    customerNo: '100000000489',
    virtualAccountNo: '8890100000000489',
    inquiryRequestId: 'VA012261202111443313sownH0T9zY',
    virtualAccountName: 'MarethaF cahayoyotest@gmail.com',
    totalAmount: { value: '56940.00', currency: 'IDR' },
    virtualAccountTrxType: 'C',
    feeAmount: { value: '0.00', currency: 'IDR' },
  },
})
assert.deepEqual(sinarmasBill, {
  status: '00',
  reason: '',
  responseCode: '2002400',
  responseMessage: 'Successful',
  customerName: 'MarethaF cahayoyotest@gmail.com',
  customerNumber: '100000000489',
  companyCode: '8890',
  currency: 'IDR',
  totalAmount: '56940.00',
  subCompany: '',
  requestID: 'VA012261202111443313sownH0T9zY',
  trxType: 'C',
  trxId: '',
})
assert.deepEqual(paymentPayload('sinarmas-snap', sinarmasBill, '8890100000000489'), {
  amount: '56940',
  paymentRequestId: 'VA012261202111443313sownH0T9zY',
  virtualAccountName: 'MarethaF cahayoyotest@gmail.com',
  virtualAccountNo: '8890100000000489',
  virtualAccountTrxType: 'C',
  totalAmount: '56940.00',
  billingNumber: '',
})
assert.deepEqual(
  readPayment({
    responseCode: '2002500',
    responseMessage: 'Successful',
    virtualAccountData: {
      partnerServiceId: '8890',
      customerNo: '100000000489',
      virtualAccountNo: '8890100000000489',
      virtualAccountName: 'MarethaF cahayoyotest@gmail.com',
      paymentRequestId: 'VA012261202111443313sownH0T9zY',
      paidAmount: { value: 56940.0, currency: 'IDR' },
      totalAmount: { value: 56940.0, currency: 'IDR' },
      trxDateTime: '2026-12-02T11:14:45+07:00',
      referenceNo: '0',
    },
  }),
  {
    status: '00',
    reason: '',
    responseCode: '2002500',
    responseMessage: 'Successful',
    paidAmount: '56940',
    paidAt: '2026-12-02T11:14:45+07:00',
  },
)

// Unknown VA: the simulator answers 0099 with no bill fields.
const rejected = readBill({ responseCode: '0099', responseMessage: 'Internal Server Error' })
assert.equal(rejected.status, '')
assert.equal(rejected.responseMessage, 'Internal Server Error')

console.log('doku.test: ok')
