import { CurrencyConfigsDTO } from '@/types'
import type { BudgetResult } from './BudgetsDomain'
import { getBucketPostings } from './BucketPostings'
import CurrencyRatesDomain from './CurrencyRatesDomain'
import { type EnvelopeMonth, isPlannable } from './EnvelopesDomain'

export type SpendingGroup = 'over' | 'plan' | 'jar' | 'none'

export interface EnvelopeSpending {
  group: SpendingGroup
  isJar: boolean
  // in the plan's currency; without a plan, in the envelope's
  total: number
  spent: number
}

// Where the spending of a month came from, in the main currency of the month.
// spent = fromPlan + fromJars + over
export interface MonthSpending {
  currency: string
  spent: number
  planTotal: number
  fromPlan: number
  jarsTotal: number
  fromJars: number
  over: number
  overItems: { id: string; name: string; amount: number }[] // the biggest first
  envelopes: Map<string, EnvelopeSpending>
}

// Overspending is counted per budget: what one saves doesn't hide what another overspends.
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
    jarsTotal: 0,
    fromJars: 0,
    over: 0,
    overItems: [],
    envelopes: new Map(),
  }
  for (const e of envelopes) {
    if (!isPlannable(e)) continue
    const budget = budgetOf.get(e.id)
    const isJar = e.isTopUp || (!!budget && !e.isCommon)
    const own = budget?.currency ?? e.currency
    const spent = budget?.spentAmount ?? convert(unplanned.get(e.id) ?? 0, currency, own)
    // a jar has whatever was put into it, so ordinary moves count too
    const total =
      (budget?.amount ?? (isJar ? e.opening + e.planned : 0)) +
      (isJar ? e.moved / (e.planRate ?? 1) : 0)

    const covered = Math.min(spent, Math.max(total, 0))
    const over = convert(spent - covered, own, currency)
    result.spent += convert(spent, own, currency)
    result.over += over
    if (isJar) {
      result.jarsTotal += convert(Math.max(total, 0), own, currency)
      result.fromJars += convert(covered, own, currency)
    } else {
      result.planTotal += convert(Math.max(total, 0), own, currency)
      result.fromPlan += convert(covered, own, currency)
    }
    const isOver = over >= 0.5 // less than that is rounding
    if (isOver) result.overItems.push({ id: e.id, name: e.name, amount: over })
    const group = isOver ? 'over' : isJar ? 'jar' : budget ? 'plan' : 'none'
    result.envelopes.set(e.id, { group, isJar, total, spent })
  }
  result.overItems.sort((a, b) => b.amount - a.amount)
  return result
}
