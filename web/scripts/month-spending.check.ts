// Self-check of getMonthSpending. Run in the web dev container:
//
//   docker exec budgeting_app__web__dev sh -c 'cd /app && npx esbuild scripts/month-spending.check.ts --bundle --platform=node --log-level=warning --outfile=/tmp/check.cjs && node /tmp/check.cjs'
import { deepStrictEqual } from 'assert'
import { getMonthSpending } from '@/domain/MonthSpending'

const month = '2026-12-01'
const rates: any = {
  monthCurrencyConfigs: [
    {
      date: month,
      config: { mainCurrency: 'EUR', conversionRates: [{ currency: 'RSD', rate: 100 }] },
    },
  ],
}
const envelope = (id: string, extra = {}): any => ({
  id,
  name: id,
  currency: 'EUR',
  isCommon: true,
  isTopUp: false,
  accounts: [],
  plan: null,
  opening: 0,
  planned: 0,
  moved: 0,
  income: 0,
  planRate: 1,
  ...extra,
})
const plan = (amount: number) => ({ plan: { date: month, amount } })
const jar = (added: number) => ({ isTopUp: true, ...plan(added) })
const budget = (bucketId: string, amount: number, spentAmount: number, currency = 'EUR'): any => ({
  bucketId,
  amount,
  spentAmount,
  currency,
  transactions: [],
})
const expense = (bucket: string, amount: string): any => ({
  bucket_from: 'default',
  bucket_to: bucket,
  account_from: 'card',
  account_to: '',
  amount,
  currency: 'EUR',
})

const s = getMonthSpending(
  [
    budget('', 0, 0),
    budget('saved', 100, 40),
    budget('overspent', 5000, 8000, 'RSD'), // 30 € over; what «saved» has left doesn't hide it
    budget('refunded', 10, -5),
    budget('jar', 50, 20), // 5 added now to the 45 it had: only the 5 count
    budget('freshJar', 30, 8), // less than the 20 added, all 20 count
    budget('emptyJar', -10, 7), // still in debt: all of it is over
    budget('movedJar', 10, 25), // 20 more were moved in
    budget('giftedJar', 0, 12), // 40 of new money
    {
      ...budget('', 0, 0),
      transactions: [expense('noPlan', '3'), expense('wealth', '900'), expense('oldJar', '4')],
    },
  ],
  [
    envelope('default'),
    envelope('saved', plan(100)),
    envelope('overspent', { currency: 'RSD', ...plan(5000) }),
    envelope('refunded', plan(10)),
    envelope('jar', jar(5)),
    envelope('freshJar', jar(20)),
    envelope('emptyJar', jar(10)),
    envelope('movedJar', { ...jar(10), moved: 20 }),
    envelope('giftedJar', { ...jar(0), income: 40 }),
    envelope('noPlan', { planRate: null }),
    envelope('wealth', { planRate: null, accounts: ['broker'] }),
    envelope('oldJar', { planRate: null, isTopUp: true, opening: 6 }),
    envelope('idle', { planRate: null }),
  ],
  rates,
  month,
)!

deepStrictEqual([s.fromPlan, s.setAside, s.over, s.spent], [85, 45, 40, 170])
deepStrictEqual([s.planTotal, s.planFree], [205, 35])
deepStrictEqual([s.jarsSpent, s.jarsLeft], [69, 87])
deepStrictEqual(
  s.overItems.map((i) => [i.id, i.amount]),
  [
    ['overspent', 30],
    ['emptyJar', 7],
    ['noPlan', 3],
  ],
)
deepStrictEqual(
  [...s.envelopes].map(([id, e]) => `${id}:${e.group}`).join(' '),
  'saved:plan overspent:over refunded:plan jar:jar freshJar:jar emptyJar:over movedJar:jar giftedJar:jar noPlan:over oldJar:jar idle:none',
)
deepStrictEqual(getMonthSpending([], [], rates, month), null)
console.log('OK')
