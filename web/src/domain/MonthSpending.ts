import { CurrencyConfigsDTO } from '@/types'
import type { BudgetResult } from './BudgetsDomain'
import { getBucketPostings } from './BucketPostings'
import CurrencyRatesDomain from './CurrencyRatesDomain'
import { type EnvelopeMonth, isPlannable } from './EnvelopesDomain'

export type SpendingGroup = 'over' | 'plan' | 'jar' | 'none'

export interface EnvelopeSpending {
  group: SpendingGroup
  // in the plan's currency; without a plan, in the envelope's
  total: number
  left: number // in the main currency of the month
}

// What a month used up, in the main currency of the month.
// spent = fromPlan + setAside + over; planTotal is the plans of all envelopes
export interface MonthSpending {
  currency: string
  spent: number
  planTotal: number
  fromPlan: number // spent by ordinary budgets within their plans
  setAside: number // added to piggy banks by plan: gone from the month's money at once
  planFree: number // planTotal − spent; negative: the plan is exceeded
  jarsSpent: number // purchases from piggy banks, not in `spent`: that money was set aside before
  jarsLeft: number
  over: number
  overItems: { id: string; name: string; amount: number }[] // the biggest first
  envelopes: Map<string, EnvelopeSpending>
}

// Overspending is counted per budget: what one saves doesn't hide what another overspends.
// The sum added to a piggy bank counts at once; what is bought with it later doesn't count again.
// Envelopes bound to accounts are left out: they are money, not a month's spending.
export function getMonthSpending(
  budgets: BudgetResult[], // ОБЩИЙ first, Другое last
  envelopes: EnvelopeMonth[],
  currencyConfigs: CurrencyConfigsDTO,
  month: string,
): MonthSpending | null {
  if (budgets.length === 0) return null
  const { currency } = budgets[0]
  const rest = budgets[budgets.length - 1]
  const budgetOf = new Map(budgets.slice(1, -1).map((b) => [b.bucketId, b]))

  const rates = CurrencyRatesDomain.buildMonthRates(currencyConfigs, month)
  // a currency with no rate yet is left out, as in the budgets
  const convert = (amount: number, from: string, to: string) =>
    from === to ? amount : (amount * (rates.get(from) ?? 0)) / (rates.get(to) ?? Infinity)

  // spending on budgets that have no plan this month
  const unplanned = new Map<string, number>()
  for (const p of rest.transactions.flatMap(getBucketPostings)) {
    const amount = convert(p.amount, p.currency, currency)
    unplanned.set(p.bucketId, (unplanned.get(p.bucketId) ?? 0) + amount)
  }

  const result: MonthSpending = {
    currency,
    spent: 0,
    planTotal: 0,
    fromPlan: 0,
    setAside: 0,
    planFree: 0,
    jarsSpent: 0,
    jarsLeft: 0,
    over: 0,
    overItems: [],
    envelopes: new Map(),
  }
  for (const e of envelopes) {
    if (!isPlannable(e)) continue
    const budget = budgetOf.get(e.id)
    const isJar = e.isTopUp
    const planned = budget && e.plan ? e.plan.amount : 0
    const own = budget?.currency ?? e.currency
    const spent = budget?.spentAmount ?? convert(unplanned.get(e.id) ?? 0, currency, own)
    // a jar has whatever was put into it, so ordinary moves and new money count too
    const total =
      (budget?.amount ?? (isJar ? e.opening + e.planned : 0)) +
      (isJar ? (e.moved + e.income) / (e.planRate ?? 1) : 0)

    const available = Math.max(total, 0)
    const covered = Math.min(spent, available)
    const left = convert(available - covered, own, currency)
    const over = convert(spent - covered, own, currency)
    result.planTotal += convert(planned, own, currency)
    result.over += over
    if (isJar) {
      result.setAside += convert(planned, own, currency)
      result.jarsSpent += convert(covered, own, currency)
      result.jarsLeft += left
    } else {
      result.fromPlan += convert(covered, own, currency)
    }
    const isOver = over >= 0.5 // less than that is rounding
    if (isOver) result.overItems.push({ id: e.id, name: e.name, amount: over })
    const group = isOver ? 'over' : isJar ? 'jar' : budget ? 'plan' : 'none'
    result.envelopes.set(e.id, { group, total, left })
  }
  result.spent = result.fromPlan + result.setAside + result.over
  result.planFree = result.planTotal - result.spent
  result.overItems.sort((a, b) => b.amount - a.amount)
  return result
}
