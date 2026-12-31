// Self-check of the sides of a record: spending, envelopes, the form, records of the old form. Run in the web dev container:
//
//   docker exec budgeting_app__web__dev sh -c 'cd /app && npx esbuild scripts/new-money.check.ts --bundle --platform=node --log-level=warning --outfile=/tmp/new-money.cjs && node /tmp/new-money.cjs'
import { deepStrictEqual } from 'assert'
import { getBucketPostings } from '@/domain/BucketPostings'
import { buildEnvelopeMonth, isPiggyBank } from '@/domain/EnvelopesDomain'
import TransactionFormDomain from '@/domain/TransactionFormDomain'
import { deriveBucketId, getMainPartAmount } from '@/utils/transaction-utils'
import { toOutsideForm } from '@/utils/two-sided-transaction'
import { createMonthCalendar } from '@/utils/month-calendar'

const month = '2026-12-01'
const form = new TransactionFormDomain()
const build = (
  type: 'income' | 'expense',
  bucketId: string,
  isRefund: boolean,
  parts: any[] = [],
) =>
  form.buildTransactionDTO({
    id: 'tx:1',
    datetime: '2026-12-10 10:00:00',
    category: 'Gift',
    type,
    amount: '150',
    currency: 'EUR',
    payee: '',
    comment: '',
    accountFrom: 'card',
    accountTo: 'card',
    bucketFrom: type === 'expense' ? bucketId : 'default',
    bucketTo: type === 'income' ? bucketId : 'default',
    isRefund,
    parts,
  })
const part = (to: string, amount: string) => ({ from: '', to, amount, category: '', comment: '' })
const sides = (r: any) => [r.bucket_from, r.bucket_to]

const limit = (bucketId: string, date: string, topUp?: true) => ({
  bucketId,
  categories: [],
  monthLimits: [{ date, currency: 'EUR', amount: 10, breakdown: '', topUp }],
})
const spendingLimits: any = {
  commonBucketIds: [],
  limits: [
    limit('food', month),
    limit('jar', month, true),
    limit('oldJar', '2026-10-01', true),
    limit('futureJar', '2027-01-01', true),
  ],
}
const view = (transaction: any) =>
  buildEnvelopeMonth(
    {
      buckets: {
        buckets: ['default', 'food', 'jar', 'oldJar'].map((id) => ({ id, name: id, color: '' })),
      },
      transactions: [transaction],
      moves: [],
      spendingLimits,
      currencyConfigs: { monthCurrencyConfigs: [] },
      accountProperties: { accounts: [] },
      fallbackCurrency: 'EUR',
      calendar: createMonthCalendar({ periods: [{ from: '2000-01-01', timeZone: 'UTC' }] }),
    } as any,
    month,
  ).map((e) => [e.id, e.income, e.spent, e.available])
const spent = (t: any) => getBucketPostings(t).filter((p) => p.bucketId !== 'default')

// a refund lowers the spending of its budget
const refund = build('income', 'food', true)
deepStrictEqual([...sides(refund), refund.refund], ['', 'food', true])
deepStrictEqual(
  spent(refund).map((p) => [p.bucketId, p.amount]),
  [['food', -150]],
)
deepStrictEqual(view(refund), [
  ['default', 0, 0, 0],
  ['food', 0, -150, 150],
  ['jar', 0, 0, 0],
  ['oldJar', 0, 0, 0],
])

// new money lowers nothing, whole or split between piggy banks
const split = build('income', 'jar', false, [part('oldJar', '30')])
deepStrictEqual([...sides(split), split.refund], ['', 'jar', undefined])
deepStrictEqual(sides(split.reallocations![0]), ['jar', 'oldJar'])
deepStrictEqual(spent(split), [])
deepStrictEqual(view(split), [
  ['default', 0, 0, 0],
  ['food', 0, 0, 0],
  ['jar', 120, 0, 120],
  ['oldJar', 30, 0, 30],
])
deepStrictEqual([deriveBucketId(split), getMainPartAmount(split, 'income')], ['jar', 120])

// into the wallet, with a part for a piggy bank
const kept = build('income', 'default', false, [part('jar', '50')])
deepStrictEqual(spent(kept), [])
deepStrictEqual(view(kept), [
  ['default', 100, 0, 100],
  ['food', 0, 0, 0],
  ['jar', 50, 0, 50],
  ['oldJar', 0, 0, 0],
])

deepStrictEqual(
  ['food', 'jar', 'oldJar', 'futureJar', 'none'].map((id) =>
    isPiggyBank(spendingLimits, id, month),
  ),
  [false, true, true, false, false],
)

// the kind is chosen by hand; a refund needs a budget, every part needs one too
const isValid = (incomeKind: any, bucketTo: string, parts: any[] = [], type = 'income') =>
  form.validateTransaction({
    datetime: 'now',
    amount: '1',
    category: 'c',
    type,
    currency: 'EUR',
    accountFrom: type === 'income' ? '' : 'card',
    accountTo: type === 'income' ? 'card' : '',
    incomeKind,
    bucketTo,
    parts,
  })
deepStrictEqual(
  [
    isValid('', 'default'),
    isValid('refund', 'default'),
    isValid('refund', 'food'),
    isValid('new', 'default'),
    isValid('new', 'default', [part('', '1')]),
    isValid('new', 'default', [part('jar', '1')]),
    isValid('', 'default', [part('', '1')], 'expense'),
  ],
  [false, false, true, true, false, true, true],
)
// an expense: each envelope pays its share, both count it as spent
const purchase = build('expense', 'food', false, [{ ...part('', '40'), from: 'jar' }])
deepStrictEqual(
  [sides(purchase), sides(purchase.reallocations![0])],
  [
    ['food', ''],
    ['jar', 'food'],
  ],
)
deepStrictEqual(view(purchase), [
  ['default', 0, 0, 0],
  ['food', 0, 110, -110],
  ['jar', 0, 40, -40],
  ['oldJar', 0, 0, 0],
])

// records of the old form turn into what the form saves now; the present ones stay as they are
const old = ({ refund: _, ...t }: any, from: string, to: string) => ({
  ...t,
  bucket_from: from,
  bucket_to: to,
  ...(t.reallocations && {
    reallocations: t.reallocations.map((r: any) => ({
      ...r,
      bucket_from: r.bucket_to,
      bucket_to: r.bucket_from,
    })),
  }),
})
deepStrictEqual(toOutsideForm(old(purchase, 'default', 'food')), purchase)
deepStrictEqual(toOutsideForm(old(refund, 'food', 'default')), refund)
deepStrictEqual(toOutsideForm(old(split, 'default', 'jar')), split)
deepStrictEqual(toOutsideForm(old(kept, 'default', 'default')), kept)
for (const t of [purchase, refund, split, kept]) deepStrictEqual(toOutsideForm(t), t)
const transfer = { ...purchase, account_to: 'cash', bucket_from: 'default', bucket_to: 'jar' }
deepStrictEqual(toOutsideForm(transfer), transfer)
console.log('ok')
