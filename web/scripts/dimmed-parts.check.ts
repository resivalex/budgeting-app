// Self-check of getDimmedParts and of the comment filter. Run in the web dev container:
//
//   docker exec budgeting_app__web__dev sh -c 'cd /app && npx esbuild scripts/dimmed-parts.check.ts --bundle --platform=node --log-level=warning --outfile=/tmp/check.cjs && node /tmp/check.cjs'
import { deepStrictEqual } from 'assert'
import { getDimmedParts } from '@/utils/transaction-utils'
import TransactionFilterDomain from '@/domain/TransactionFilterDomain'

const part = (bucket_from: string, bucket_to: string, category: string, comment = '') => ({
  bucket_from,
  bucket_to,
  category,
  amount: '1.00',
  comment,
})
const expense: any = {
  account_from: 'card',
  account_to: '',
  bucket_from: 'default',
  bucket_to: 'food',
  category: 'Shop',
  comment: 'bread',
  amount: '10.00',
  reallocations: [part('food', 'toys', 'Toy', 'робот'), part('food', 'clothes', 'Shop')],
}
const income: any = {
  ...expense,
  account_from: '',
  account_to: 'card',
  bucket_from: 'food',
  bucket_to: 'default',
  reallocations: [part('toys', 'food', 'Toy')],
}
const none = [false, false, false]

deepStrictEqual(getDimmedParts(expense, {}), none)
deepStrictEqual(getDimmedParts(expense, { bucketId: '', category: '' }), none)
deepStrictEqual(getDimmedParts(expense, { bucketId: 'food' }), [false, true, true])
deepStrictEqual(getDimmedParts(expense, { bucketId: 'toys' }), [true, false, true])
deepStrictEqual(getDimmedParts(expense, { category: 'Shop' }), [false, true, false])
deepStrictEqual(getDimmedParts(expense, { bucketId: 'clothes', category: 'Shop' }), [
  true,
  true,
  false,
])
// no part fits both
deepStrictEqual(getDimmedParts(expense, { bucketId: 'toys', category: 'Shop' }), none)
deepStrictEqual(getDimmedParts(expense, { bucketId: 'default' }), none)
// paid from the chosen envelope as a whole: only the category can dim
const paid = { ...expense, bucket_from: 'trip' }
deepStrictEqual(getDimmedParts(paid, { bucketId: 'trip' }), none)
deepStrictEqual(getDimmedParts(paid, { bucketId: 'trip', category: 'Toy' }), [true, false, true])

deepStrictEqual(getDimmedParts(income, { bucketId: 'toys' }), [true, false])
deepStrictEqual(getDimmedParts(income, { bucketId: 'food' }), [false, true])
// new money put into an envelope: its main part is not the whole income
const gift = { ...income, bucket_from: 'default', bucket_to: 'food' }
deepStrictEqual(getDimmedParts(gift, { bucketId: 'toys' }), [true, false])
deepStrictEqual(getDimmedParts(gift, { bucketId: 'food' }), [false, true])
// nothing to dim
deepStrictEqual(getDimmedParts({ ...expense, reallocations: undefined }, { bucketId: 'x' }), [])
deepStrictEqual(getDimmedParts({ ...expense, account_to: 'cash' }, { bucketId: 'toys' }), [])

// the comment of any part is found, in either alphabet, and points at that part
const found = (comment: string, transaction = expense) =>
  new TransactionFilterDomain().filterTransactions([transaction], {
    accountName: '',
    payee: '',
    comment,
    category: '',
    bucketId: '',
  }).length === 1
deepStrictEqual(
  ['', 'bread', 'Робот', 'robot', 'car'].map((c) => found(c)),
  [true, true, true, true, false],
)
deepStrictEqual(found('robot', { ...expense, reallocations: undefined }), false)
deepStrictEqual(getDimmedParts(expense, { comment: 'robot' }), [true, false, true])
deepStrictEqual(getDimmedParts(expense, { comment: 'bread' }), [false, true, true])
deepStrictEqual(getDimmedParts(expense, { comment: 'robot', bucketId: 'food' }), none)
console.log('ok')
