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
  opening: 0,
  planned: 0,
  moved: 0,
  planRate: 1,
  ...extra,
})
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
    budget('jar', 50, 20),
    budget('emptyJar', -10, 7), // still in debt: all of it is over
    budget('movedJar', 10, 25), // 20 more were moved in
    {
      ...budget('', 0, 0),
      transactions: [expense('noPlan', '3'), expense('wealth', '900'), expense('oldJar', '4')],
    },
  ],
  [
    envelope('default'),
    envelope('saved'),
    envelope('overspent', { currency: 'RSD' }),
    envelope('refunded'),
    envelope('jar', { isTopUp: true }),
    envelope('emptyJar', { isTopUp: true }),
    envelope('movedJar', { isTopUp: true, moved: 20 }),
    envelope('noPlan', { planRate: null }),
    envelope('wealth', { planRate: null, accounts: ['broker'] }),
    envelope('oldJar', { planRate: null, isTopUp: true, opening: 6 }),
    envelope('idle', { planRate: null }),
  ],
  rates,
  month,
)!

deepStrictEqual([s.planTotal, s.fromPlan], [160, 85])
deepStrictEqual([s.jarsTotal, s.fromJars], [86, 49])
deepStrictEqual([s.over, s.spent], [40, 174])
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
  'saved:plan overspent:over refunded:plan jar:jar emptyJar:over movedJar:jar noPlan:over oldJar:jar idle:none',
)
deepStrictEqual(getMonthSpending([], [], rates, month), null)
console.log('OK')
