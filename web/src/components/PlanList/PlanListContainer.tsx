import { useMemo, useState } from 'react'
import { useAtomValue } from 'jotai'
import {
  bucketsAtom,
  currencyConfigsAtom,
  monthCalendarAtom,
  planItemsAtom,
  planListAtom,
  spendingLimitsAtom,
  transactionsAggregationsAtom,
} from '@/state'
import { PlanItemDTO } from '@/types'
import { buildPlanBudgets } from '@/domain'
import { useServices } from '@/services'
import { useBudgetsDomain } from '@/hooks'
import PlanList from './PlanList'

interface Props {
  onItemsSave: (items: PlanItemDTO[], removedIds?: string[]) => Promise<void>
}

export default function PlanListContainer({ onItemsSave }: Props) {
  const { dbService } = useServices()
  const items = useAtomValue(planItemsAtom)
  const planList = useAtomValue(planListAtom)
  const spendingLimits = useAtomValue(spendingLimitsAtom)
  const currencyConfigs = useAtomValue(currencyConfigsAtom)
  const calendar = useAtomValue(monthCalendarAtom)
  const { buckets } = useAtomValue(bucketsAtom)
  const { currencies } = useAtomValue(transactionsAggregationsAtom)
  const [isLater, setIsLater] = useState(false)
  const { envelopes, selectedMonth, setSelectedMonth, updatePlans } = useBudgetsDomain(dbService)

  const budgets = useMemo(
    () =>
      buildPlanBudgets(
        items,
        envelopes,
        spendingLimits,
        currencyConfigs,
        selectedMonth,
        planList.people,
      ),
    [items, envelopes, spendingLimits, currencyConfigs, selectedMonth, planList],
  )
  const month = isLater ? '' : selectedMonth

  return (
    <PlanList
      key={month}
      month={month}
      currentMonth={calendar.currentMonth()}
      items={items}
      budgets={budgets}
      planList={planList}
      buckets={buckets}
      currencies={currencies}
      currencyConfigs={currencyConfigs}
      onMonthSelect={(m) => {
        setIsLater(m === '')
        if (m) setSelectedMonth(m)
      }}
      onItemsSave={onItemsSave}
      onPlansSave={updatePlans}
    />
  )
}
