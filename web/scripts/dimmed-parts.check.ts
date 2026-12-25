// Self-check of getDimmedParts. Run in the web dev container:
//
//   docker exec budgeting_app__web__dev sh -c 'cd /app && npx esbuild scripts/dimmed-parts.check.ts --bundle --platform=node --log-level=warning --outfile=/tmp/check.cjs && node /tmp/check.cjs'
import { deepStrictEqual } from 'assert'
import { getDimmedParts } from '@/utils/transaction-utils'

const part = (bucket_from: string, bucket_to: string, category: string) => ({
  bucket_from,
  bucket_to,
  category,
  amount: '1.00',
  comment: '',
})
const expense: any = {
  account_from: 'card',
  account_to: '',
  bucket_from: 'default',
  bucket_to: 'food',
  category: 'Shop',
  amount: '10.00',
  reallocations: [part('food', 'toys', 'Toy'), part('food', 'clothes', 'Shop')],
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
// nothing to dim
deepStrictEqual(getDimmedParts({ ...expense, reallocations: undefined }, { bucketId: 'x' }), [])
deepStrictEqual(getDimmedParts({ ...expense, account_to: 'cash' }, { bucketId: 'toys' }), [])
console.log('ok')
