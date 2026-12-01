import assert from 'node:assert/strict'
import { cleanVa, paymentPayload, readBill, readPayment, vaValid } from '../utils/doku.ts'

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

// Unknown VA: the simulator answers 0099 with no bill fields.
const rejected = readBill({ responseCode: '0099', responseMessage: 'Internal Server Error' })
assert.equal(rejected.status, '')
assert.equal(rejected.responseMessage, 'Internal Server Error')

console.log('doku.test: ok')
