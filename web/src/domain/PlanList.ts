import _ from 'lodash'
import { CurrencyConfigsDTO, PlanItemDTO, SpendingLimitsDTO } from '@/types'
import { shiftMonth } from '@/utils/month-calendar'
import CurrencyRatesDomain from './CurrencyRatesDomain'
import { type EnvelopeMonth, isPlannable } from './EnvelopesDomain'

export const planItemKey = (item: PlanItemDTO) => item._id.slice(item._id.lastIndexOf(':') + 1)

// The key stays, so two phones that copy the same item make one record. month '': put off.
export function copyToMonth(item: PlanItemDTO, month: string): PlanItemDTO {
  const { bought: _bought, next: _next, ...rest } = item
  return { ...rest, _id: `plan:${month || 'later'}:${planItemKey(item)}`, month }
}

// Items of the latest month before this one that go into every month and were not copied yet.
export function getRepeating(items: PlanItemDTO[], month: string): PlanItemDTO[] {
  const latest = _.max(items.map((i) => i.month).filter((m) => m && m < month))
  return items.filter((i) => i.month === latest && i.repeats && !i.next)
}

// What was not bought in earlier months and waits for a decision.
export function getUndecided(items: PlanItemDTO[], month: string): PlanItemDTO[] {
  return items.filter((i) => i.month && i.month < month && !i.repeats && !i.bought && !i.next)
}

// The records to save.
export function decide(
  item: PlanItemDTO,
  next: NonNullable<PlanItemDTO['next']>,
  month: string,
): PlanItemDTO[] {
  const decided = { ...item, next }
  if (next === 'dropped') return [decided]
  // the copy goes first: if saving stops halfway, the item still waits for a decision
  return [copyToMonth(item, next === 'later' ? '' : month), decided]
}

export function toggleBought(item: PlanItemDTO): PlanItemDTO {
  const { bought, ...rest } = item
  return bought ? rest : { ...rest, bought: true }
}

// numbers in names go in their order: 1-6, 7-13, 14-20
export const sortPlanItems = (items: PlanItemDTO[]) =>
  [...items].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))

export interface PlanGroup {
  person: string
  items: PlanItemDTO[]
  sum: number | null // counted like `listed`. null: one person has it all, or there is no rate
}

// In the order of the setting, then those who are not in it any more.
export function groupByPerson(
  items: PlanItemDTO[],
  people: string[],
  sumOf: (items: PlanItemDTO[]) => number | null = () => null,
): PlanGroup[] {
  const groups = _.groupBy(sortPlanItems(items), 'person')
  const present = _.union(people, Object.keys(groups)).filter((person) => groups[person])
  return present.map((person) => ({
    person,
    items: groups[person],
    sum: present.length > 1 ? sumOf(groups[person]) : null,
  }))
}

export interface PlanBudget {
  envelope: EnvelopeMonth
  items: PlanItemDTO[]
  groups: PlanGroup[] // the same items
  sumOf: (items: PlanItemDTO[]) => number | null // counts them like `listed`
  currency: string // of the plan
  // The sum of the items; of a piggy bank, only of those not bought yet: the money for the rest is gone.
  // null: there is no rate for some of them
  listed: number | null
  balance: number | null // what is in the envelope now, in the plan's currency
  plan: number | null
  // What the plan should be. A piggy bank: what to add, by default the same as before, never the sum of its items.
  // null: nothing to write
  target: number | null
}

export function buildPlanBudgets(
  items: PlanItemDTO[],
  envelopes: EnvelopeMonth[],
  spendingLimits: SpendingLimitsDTO,
  currencyConfigs: CurrencyConfigsDTO,
  month: string,
  people: string[],
): PlanBudget[] {
  const rates = CurrencyRatesDomain.buildMonthRates(currencyConfigs, month)
  const convert = (amount: number, from: string, to: string): number | null => {
    if (from === to) return amount
    const [a, b] = [rates.get(from), rates.get(to)]
    return a && b ? (amount * a) / b : null
  }
  const byBucket = _.groupBy(
    items.filter((i) => i.month === month),
    'bucket',
  )

  return envelopes.filter(isPlannable).map((e) => {
    const own = byBucket[e.id] ?? []
    const monthLimits = spendingLimits.limits.find((l) => l.bucketId === e.id)?.monthLimits ?? []
    const latest = _.maxBy(
      monthLimits.filter((m) => m.date <= month),
      'date',
    )
    const previous = monthLimits.find((m) => m.date === shiftMonth(month, -1))
    const currency = latest?.currency ?? e.currency

    const sumOf = (some: PlanItemDTO[]) => {
      const amounts = some
        .filter((i) => !e.isTopUp || !i.bought)
        .map((i) => convert(parseFloat(i.amount), i.currency, currency))
      return amounts.includes(null) ? null : Math.round(_.sum(amounts))
    }
    const listed = sumOf(own)
    const isUsed = own.length > 0 || previous !== undefined || e.plan !== null
    const added = e.plan?.amount ?? (previous?.topUp ? previous.amount : 0)
    return {
      envelope: e,
      items: own,
      groups: groupByPerson(own, people, sumOf),
      sumOf,
      currency,
      listed,
      balance: convert(e.available, e.currency, currency),
      plan: e.plan?.amount ?? null,
      target: !isUsed ? null : e.isTopUp ? added : listed,
    }
  })
}

// The month as it will look: items of earlier months stand in their places, but are not counted yet.
export function groupWithWaiting(
  { items, sumOf }: PlanBudget,
  waiting: PlanItemDTO[],
  people: string[],
): PlanGroup[] {
  return groupByPerson([...items, ...waiting], people, (some) =>
    sumOf(some.filter((i) => !waiting.includes(i))),
  )
}

// Sums of items are written rounded; an added sum may have cents.
export function isPlanOutdated({ plan, envelope }: PlanBudget, target: number | null): boolean {
  if (target === null) return false
  return plan === null || (envelope.isTopUp ? plan : Math.round(plan)) !== target
}
