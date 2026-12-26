// Self-check of refunds and new money: spending, envelopes, the form. Run in the web dev container:
//
//   docker exec budgeting_app__web__dev sh -c 'cd /app && npx esbuild scripts/new-money.check.ts --bundle --platform=node --log-level=warning --outfile=/tmp/new-money.cjs && node /tmp/new-money.cjs'
import { deepStrictEqual } from 'assert'
import { getBucketPostings } from '@/domain/BucketPostings'
import { buildEnvelopeMonth, isPiggyBank } from '@/domain/EnvelopesDomain'
import TransactionFormDomain from '@/domain/TransactionFormDomain'
import { deriveBucketId, getMainPartAmount, getStorageBuckets } from '@/utils/transaction-utils'
import { createMonthCalendar } from '@/utils/month-calendar'

const month = '2026-12-01'
const form = new TransactionFormDomain()
const income = (bucketFrom: string, bucketTo: string, parts: any[] = []) =>
  form.buildTransactionDTO({
    id: 'tx:1',
    datetime: '2026-12-10 10:00:00',
    category: 'Gift',
    type: 'income',
    amount: '150',
    currency: 'EUR',
    payee: '',
    comment: '',
    accountFrom: '',
    accountTo: 'card',
    bucketFrom,
    bucketTo,
    parts,
  })
const part = (from: string, amount: string) => ({ from, to: '', amount, category: '', comment: '' })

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
const refund = income('food', 'default')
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
const split = income('default', 'jar', [part('oldJar', '30')])
deepStrictEqual(split.reallocations![0].bucket_to, 'jar')
deepStrictEqual(spent(split), [])
deepStrictEqual(view(split), [
  ['default', 0, 0, 0],
  ['food', 0, 0, 0],
  ['jar', 120, 0, 120],
  ['oldJar', 30, 0, 30],
])
deepStrictEqual([deriveBucketId(split), getMainPartAmount(split, 'income')], ['jar', 120])
deepStrictEqual(getStorageBuckets(split), { from: '', to: '' })

// into the wallet, with a part for a piggy bank
const kept = income('default', 'default', [part('jar', '50')])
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
const isValid = (incomeKind: any, bucketFrom: string, parts: any[] = [], type = 'income') =>
  form.validateTransaction({
    datetime: 'now',
    amount: '1',
    category: 'c',
    type,
    currency: 'EUR',
    accountFrom: type === 'income' ? '' : 'card',
    accountTo: type === 'income' ? 'card' : '',
    incomeKind,
    bucketFrom,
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
console.log('ok')
