import { useCallback, useMemo, useState } from 'react'
import { useAtom, useAtomValue } from 'jotai'
import {
  accountPropertiesAtom,
  movesAtom,
  transactionsAggregationsAtom,
  spendingLimitsAtom,
  currencyConfigsAtom,
  transactionsAtom,
  bucketsAtom,
  monthCalendarAtom,
} from '@/state'
import {
  BudgetsDomain,
  BudgetResult,
  buildEnvelopeMonth,
  EnvelopeMonth,
  getMonthSpending,
  includeLeftovers,
  MonthSpending,
  PlanUpdate,
} from '@/domain'
import { DbService } from '@/services'

export interface CurrencyWeight {
  currency: string
  weight: number
}

interface UseBudgetsDomainReturn {
  envelopes: EnvelopeMonth[]
  budgets: BudgetResult[]
  spending: MonthSpending | null
  availableMonths: string[]
  selectedMonth: string
  expectationRatio: number | null
  currencyWeights: CurrencyWeight[]
  setSelectedMonth: (month: string) => void
  updateBudgetItem: (
    bucketId: string,
    currency: string,
    amount: number,
    topUp: boolean,
    reason: string,
  ) => Promise<void>
  updatePlans: (plans: PlanUpdate[], reason: string) => Promise<void>
}

export function useBudgetsDomain(dbService: DbService): UseBudgetsDomainReturn {
  const [spendingLimits, setSpendingLimits] = useAtom(spendingLimitsAtom)
  const currencyConfigs = useAtomValue(currencyConfigsAtom)
  const transactions = useAtomValue(transactionsAtom)
  const buckets = useAtomValue(bucketsAtom)
  const calendar = useAtomValue(monthCalendarAtom)
  const moves = useAtomValue(movesAtom)
  const accountProperties = useAtomValue(accountPropertiesAtom)
  const fallbackCurrency = useAtomValue(transactionsAggregationsAtom).currencies[0] || ''
  const [chosenMonth, setSelectedMonth] = useState<string>('')
  const selectedMonth = chosenMonth || calendar.currentMonth()

  const budgetsDomain = useMemo(() => new BudgetsDomain(dbService), [dbService])

  const availableMonths = useMemo(
    () => budgetsDomain.getAvailableMonths(spendingLimits, calendar),
    [budgetsDomain, spendingLimits, calendar],
  )

  const envelopes = useMemo(
    () =>
      buildEnvelopeMonth(
        {
          buckets,
          transactions,
          moves,
          spendingLimits,
          currencyConfigs,
          accountProperties: accountProperties ?? { accounts: [] },
          fallbackCurrency,
          calendar,
        },
        selectedMonth,
      ),
    [
      buckets,
      transactions,
      moves,
      spendingLimits,
      currencyConfigs,
      accountProperties,
      fallbackCurrency,
      calendar,
      selectedMonth,
    ],
  )

  const budgets = useMemo(() => {
    return budgetsDomain.calculateBudgets(
      transactions,
      includeLeftovers(spendingLimits, envelopes, selectedMonth),
      currencyConfigs,
      buckets,
      selectedMonth,
      calendar,
    )
  }, [
    budgetsDomain,
    transactions,
    spendingLimits,
    envelopes,
    currencyConfigs,
    buckets,
    selectedMonth,
    calendar,
  ])

  const spending = useMemo(
    () => getMonthSpending(budgets, envelopes, currencyConfigs, selectedMonth),
    [budgets, envelopes, currencyConfigs, selectedMonth],
  )

  const expectationRatio = useMemo(
    () => budgetsDomain.calculateExpectationRatio(selectedMonth, calendar),
    [budgetsDomain, selectedMonth, calendar],
  )

  const currencyWeights = useMemo(() => {
    const monthConfig = currencyConfigs.monthCurrencyConfigs.find((c) => c.date === selectedMonth)
    if (!monthConfig) return []

    const { mainCurrency, conversionRates } = monthConfig.config
    const valueInMain: Record<string, number> = { [mainCurrency]: 1 }
    conversionRates.forEach(({ currency, rate }) => {
      valueInMain[currency] = 1 / rate
    })

    let baseCurrency = 'USD'
    if (!(baseCurrency in valueInMain)) {
      baseCurrency = Object.entries(valueInMain).reduce((a, b) => (b[1] > a[1] ? b : a))[0]
    }
    const baseValue = valueInMain[baseCurrency]

    return Object.entries(valueInMain)
      .map(([currency, value]) => ({ currency, weight: value / baseValue }))
      .sort((a, b) => b.weight - a.weight)
  }, [currencyConfigs, selectedMonth])

  const updatePlans = useCallback(
    async (plans: PlanUpdate[], reason: string) => {
      setSpendingLimits(await budgetsDomain.updatePlans(selectedMonth, plans, reason, calendar))
    },
    [budgetsDomain, selectedMonth, setSpendingLimits, calendar],
  )

  const updateBudgetItem = useCallback(
    (bucketId: string, currency: string, amount: number, topUp: boolean, reason: string) =>
      updatePlans([{ bucketId, currency, amount, topUp }], reason),
    [updatePlans],
  )

  return {
    envelopes,
    budgets,
    spending,
    availableMonths,
    selectedMonth,
    expectationRatio,
    currencyWeights,
    setSelectedMonth,
    updateBudgetItem,
    updatePlans,
  }
}
