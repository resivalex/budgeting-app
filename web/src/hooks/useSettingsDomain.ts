import { useCallback, useMemo } from 'react'
import { useSetAtom } from 'jotai'
import {
  categoryExpansionsAtom,
  accountPropertiesAtom,
  spendingLimitsAtom,
  currencyConfigsAtom,
  bucketsAtom,
  timeZonesAtom,
  planListAtom,
} from '@/state'
import { SettingsDomain, BudgetsDomain } from '@/domain'
import { DbService } from '@/services'

export function useSettingsDomain(dbService: DbService) {
  const setCategoryExpansions = useSetAtom(categoryExpansionsAtom)
  const setAccountProperties = useSetAtom(accountPropertiesAtom)
  const setSpendingLimits = useSetAtom(spendingLimitsAtom)
  const setCurrencyConfigs = useSetAtom(currencyConfigsAtom)
  const setBuckets = useSetAtom(bucketsAtom)
  const setTimeZones = useSetAtom(timeZonesAtom)
  const setPlanList = useSetAtom(planListAtom)

  const settingsDomain = useMemo(() => new SettingsDomain(dbService), [dbService])

  const budgetsDomain = useMemo(() => new BudgetsDomain(dbService), [dbService])

  const loadSettings = useCallback(async () => {
    const [
      categoryExpansions,
      accountProperties,
      spendingLimits,
      currencyConfigs,
      buckets,
      timeZones,
      planList,
    ] = await Promise.all([
      settingsDomain.loadCategoryExpansions(),
      settingsDomain.loadAccountProperties(),
      budgetsDomain.loadSpendingLimits(),
      budgetsDomain.loadCurrencyConfigs(),
      budgetsDomain.loadBuckets(),
      budgetsDomain.loadTimeZones(),
      settingsDomain.loadPlanList(),
    ])
    return () => {
      setCategoryExpansions(categoryExpansions)
      setAccountProperties(accountProperties)
      setSpendingLimits(spendingLimits)
      setCurrencyConfigs(currencyConfigs)
      setBuckets(buckets)
      setTimeZones(timeZones)
      setPlanList(planList)
    }
  }, [
    settingsDomain,
    budgetsDomain,
    setCategoryExpansions,
    setAccountProperties,
    setSpendingLimits,
    setCurrencyConfigs,
    setBuckets,
    setTimeZones,
    setPlanList,
  ])

  return { loadSettings }
}
