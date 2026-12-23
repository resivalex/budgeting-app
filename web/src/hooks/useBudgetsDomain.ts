import { useCallback, useMemo, useState } from 'react'
import { useAtom, useAtomValue } from 'jotai'
import {
  spendingLimitsAtom,
  currencyConfigsAtom,
  transactionsAtom,
  bucketsAtom,
  monthCalendarAtom,
} from '@/state'
import { BudgetsDomain, BudgetResult } from '@/domain'
import { DbService } from '@/services'

export interface CurrencyWeight {
  currency: string
  weight: number
}

interface UseBudgetsDomainReturn {
  budgets: BudgetResult[]
  availableMonths: string[]
  selectedMonth: string
  expectationRatio: number | null
  currencyWeights: CurrencyWeight[]
  setSelectedMonth: (month: string) => void
  updateBudgetItem: (
    bucketId: string,
    currency: string,
    amount: number,
    reason: string,
  ) => Promise<void>
}

export function useBudgetsDomain(dbService: DbService): UseBudgetsDomainReturn {
  const [spendingLimits, setSpendingLimits] = useAtom(spendingLimitsAtom)
  const currencyConfigs = useAtomValue(currencyConfigsAtom)
  const transactions = useAtomValue(transactionsAtom)
  const buckets = useAtomValue(bucketsAtom)
  const calendar = useAtomValue(monthCalendarAtom)
  const [chosenMonth, setSelectedMonth] = useState<string>('')
  const selectedMonth = chosenMonth || calendar.currentMonth()

  const budgetsDomain = useMemo(() => new BudgetsDomain(dbService), [dbService])

  const availableMonths = useMemo(
    () => budgetsDomain.getAvailableMonths(spendingLimits, calendar),
    [budgetsDomain, spendingLimits, calendar],
  )

  const budgets = useMemo(() => {
    return budgetsDomain.calculateBudgets(
      transactions,
      spendingLimits,
      currencyConfigs,
      buckets,
      selectedMonth,
      calendar,
    )
  }, [
    budgetsDomain,
    transactions,
    spendingLimits,
    currencyConfigs,
    buckets,
    selectedMonth,
    calendar,
  ])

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

  const updateBudgetItem = useCallback(
    async (bucketId: string, currency: string, amount: number, reason: string) => {
      const updated = await budgetsDomain.updateBudgetItem(
        selectedMonth,
        bucketId,
        currency,
        amount,
        reason,
        calendar,
      )
      setSpendingLimits(updated)
    },
    [budgetsDomain, selectedMonth, setSpendingLimits, calendar],
  )

  return {
    budgets,
    availableMonths,
    selectedMonth,
    expectationRatio,
    currencyWeights,
    setSelectedMonth,
    updateBudgetItem,
  }
}
