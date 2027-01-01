// Self-check of the plan list rules. Run in the web dev container:
//
//   docker exec budgeting_app__web__dev sh -c 'cd /app && npx esbuild scripts/plan-list.check.ts --bundle --platform=node --log-level=warning --outfile=/tmp/list-check.cjs && node /tmp/list-check.cjs'
import { deepStrictEqual as equal } from 'assert'
import {
  buildPlanBudgets,
  copyToMonth,
  decide,
  getSettled,
  getUndecided,
  groupByPerson,
  groupWithEarlier,
  isPlanOutdated,
  reopen,
  sortPlanItems,
  toggleBought,
} from '@/domain/PlanList'
import BudgetsDomain from '@/domain/BudgetsDomain'

const [nov, dec, jan] = ['2026-11-01', '2026-12-01', '2027-01-01']
const item = (key: string, month: string, extra = {}): any => ({
  _id: `plan:${month || 'later'}:${key}`,
  kind: 'plan_item',
  month,
  bucket: 'a',
  person: '',
  name: key,
  amount: '100.00',
  currency: 'EUR',
  author: 'Author 1',
  comment: '',
  ...extra,
})
const ids = (items: any[]) => items.map((i) => i._id)

// decisions
const skipped = item('skipped', nov)
const rent = item('rent', dec, { repeats: true, bought: true })
const coat = item('coat', dec)
const items = [skipped, rent, coat, item('done', dec, { bought: true }), item('wish', '')]
// «every month» goes on when bought too, everything else only when not bought
equal(ids(getUndecided(items, jan)), [skipped._id, rent._id, coat._id])
equal(getUndecided([item('x', jan)], jan), [])
const [kept, old] = decide(coat, 'kept', jan)
equal(kept, { ...coat, _id: 'plan:2027-01-01:coat', month: jan })
equal(old, { ...coat, next: 'kept' })
equal(decide(coat, 'later', jan)[0], { ...coat, _id: 'plan:later:coat', month: '' })
// a new price is only for the new month
equal(decide(rent, 'kept', jan, { ...copyToMonth(rent, jan), amount: '120.00' }), [
  { ...item('rent', jan), repeats: true, amount: '120.00' },
  { ...rent, next: 'kept' },
])
equal(decide(coat, 'dropped', jan), [{ ...coat, next: 'dropped' }])
equal(decide(rent, 'later', jan)[0].repeats, undefined)
// bought and dropped ones of the month before are shown until they are taken back
const done = item('done', dec, { bought: true })
const dropped = item('dropped', dec, { next: 'dropped' })
const droppedRent = { ...rent, next: 'dropped' }
const hidden = [
  skipped,
  rent,
  coat,
  item('kept', dec, { bought: true, next: 'kept' }),
  item('later', dec, { bought: true, next: 'later' }),
  item('old', nov, { bought: true }),
  item('this month', jan, { bought: true }),
  item('wish', ''),
]
equal(
  ids(getSettled([...hidden, done, dropped, droppedRent], jan)),
  ids([done, dropped, droppedRent]),
)
equal(getUndecided([done, dropped, droppedRent], jan), [])
equal([done, dropped, droppedRent].map(reopen), [item('done', dec), item('dropped', dec), rent])
equal(getUndecided([done, dropped, droppedRent].map(reopen), jan).length, 3)
// both the copy and the decision are saved; two phones make one record
const save = (all: any[], changed: any[]) => [
  ...new Map([...all, ...changed].map((i) => [i._id, i])).values(),
]
const start = getUndecided(items, jan).flatMap((i) => decide(i, 'kept', jan))
const once = save(items, start)
equal(getUndecided(once, jan), [])
equal(ids(save(once, start)), ids(once))
equal(
  once.find((i) => i.name === 'rent' && i.month === jan),
  { ...item('rent', jan), repeats: true },
)
equal(copyToMonth(toggleBought(coat), dec), coat)
equal(toggleBought(toggleBought(coat)), coat)
equal(
  sortPlanItems(['Week 14-20', 'Week 7-13', 'Week 1-6'].map((n) => item(n, dec))).map(
    (i) => i.name,
  ),
  ['Week 1-6', 'Week 7-13', 'Week 14-20'],
)

// people in the order of the setting, then the rest
equal(
  groupByPerson(
    [
      item('b', dec, { person: 'P3' }),
      item('d', dec, { person: 'P2' }),
      item('c', dec, { person: 'P1' }),
      item('a', dec, { person: 'P2' }),
    ],
    ['P2', 'P0', 'P1'],
  ).map((g) => [g.person, g.items.map((i) => i.name)]),
  [
    ['P2', ['a', 'd']],
    ['P1', ['c']],
    ['P3', ['b']],
  ],
)

// sums
const rates: any = {
  monthCurrencyConfigs: [
    {
      date: dec,
      config: { mainCurrency: 'EUR', conversionRates: [{ currency: 'USD', rate: 2 }] },
    },
  ],
}
const envelope = (id: string, extra = {}): any => ({
  id,
  name: id,
  currency: 'EUR',
  accounts: [],
  isTopUp: false,
  plan: null,
  available: 70,
  ...extra,
})
const limits: any = {
  limits: [
    { bucketId: 'empty', monthLimits: [{ date: dec, currency: 'USD', amount: 40 }] },
    { bucketId: 'jar', monthLimits: [{ date: dec, currency: 'EUR', amount: 20, topUp: true }] },
  ],
}
const list = [
  item('one', jan, { person: 'P2' }),
  item('two', jan, { currency: 'USD', amount: '10.70', bought: true, person: 'P1' }),
  item('other month', dec),
  item('three', jan, { bucket: 'jar' }),
  item('four', jan, { bucket: 'jar', bought: true }),
  item('five', jan, { bucket: 'unknown rate', currency: 'XXX' }),
]
const budgets = buildPlanBudgets(
  list,
  [
    envelope('default'),
    envelope('a'),
    envelope('empty'),
    envelope('jar', { isTopUp: true }),
    envelope('unknown rate'),
    envelope('unused'),
    envelope('bound', { accounts: ['x'] }),
  ],
  limits,
  rates,
  jan,
  ['P1', 'P2'],
)
equal(
  budgets.map((b) => [b.envelope.id, b.currency, b.listed, b.target]),
  [
    ['a', 'EUR', 105, 105], // a bought item is still a part of the plan
    ['empty', 'USD', 0, 0], // had a plan last month
    ['jar', 'EUR', 100, 20], // what is left to buy; the added sum is the previous one
    ['unknown rate', 'EUR', null, null],
    ['unused', 'EUR', 0, null],
  ],
)
// sums of people add up to the sum of the budget; one person has no own sum
equal(
  budgets[0].groups.map((g) => [g.person, g.sum]),
  [
    ['P1', 5],
    ['P2', 100],
  ],
)
equal(
  budgets[2].groups.map((g) => g.sum),
  [null],
)
// items of earlier months stand among the others, but are not in the sums
equal(
  groupWithEarlier(
    budgets[0],
    [item('more', dec, { person: 'P2' }), item('new', dec, { person: 'P3' })],
    ['P1', 'P2'],
  ).map((g) => [g.person, g.items.map((i) => i.name), g.sum]),
  [
    ['P1', ['two'], 5],
    ['P2', ['more', 'one'], 100],
    ['P3', ['new'], 0],
  ],
)
const planned = (plan: number | null, isTopUp = false): any => ({ plan, envelope: { isTopUp } })
equal(isPlanOutdated(planned(null), 0), true)
equal(isPlanOutdated(planned(104.7), 105), false)
equal(isPlanOutdated(planned(100), 105), true)
equal(isPlanOutdated(planned(20.09, true), 20), true)
equal(isPlanOutdated(planned(20), null), false)

// writing: several budgets are one save; a started month needs a reason and keeps currency and mode
async function checkWriting() {
  let stored: any = {
    commonBucketIds: [],
    limits: [
      {
        bucketId: 'a',
        categories: [],
        monthLimits: [{ date: dec, currency: 'EUR', amount: 50, breakdown: '' }],
      },
    ],
  }
  let saves = 0
  const domain = new BudgetsDomain({
    getSpendingLimits: async () => structuredClone(stored),
    saveSpendingLimits: async (v: any) => {
      saves++
      stored = v
    },
  } as any)
  const calendar: any = { currentMonth: () => dec }
  const update = (bucketId: string, amount: number, topUp = false) => ({
    bucketId,
    currency: 'USD',
    amount,
    topUp,
  })
  await domain.updatePlans(jan, [update('a', 10), update('jar', 20, true)], '', calendar)
  equal(saves, 1)
  const of = (id: string, month: string) =>
    stored.limits.find((l: any) => l.bucketId === id).monthLimits.find((m: any) => m.date === month)
  equal(of('a', jan), { date: jan, currency: 'USD', amount: 10, breakdown: '' })
  equal(of('jar', jan), { date: jan, currency: 'USD', amount: 20, breakdown: '', topUp: true })
  const fails = async (month: string) =>
    domain.updatePlans(month, [update('a', 60, true)], ' ', calendar).then(
      () => false,
      () => true,
    )
  equal(await fails(dec), true)
  equal(await fails(nov), true)
  equal(saves, 1)
  await domain.updatePlans(dec, [update('a', 60, true)], 'reason', calendar)
  equal(of('a', dec), {
    date: dec,
    currency: 'EUR',
    amount: 60,
    breakdown: '',
    adjustments: [{ amount: 10, comment: 'reason' }],
  })
  console.log('OK')
}
void checkWriting()
