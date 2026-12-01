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

// Unknown VA: the simulator answers 0099 with no bill fields.
const rejected = readBill({ responseCode: '0099', responseMessage: 'Internal Server Error' })
assert.equal(rejected.status, '')
assert.equal(rejected.responseMessage, 'Internal Server Error')

console.log('doku.test: ok')
