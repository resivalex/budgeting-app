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

  const refreshSettings = useCallback(async () => {
    setCategoryExpansions(await settingsDomain.loadCategoryExpansions())
    setAccountProperties(await settingsDomain.loadAccountProperties())
    setSpendingLimits(await budgetsDomain.loadSpendingLimits())
    setCurrencyConfigs(await budgetsDomain.loadCurrencyConfigs())
    setBuckets(await budgetsDomain.loadBuckets())
    setTimeZones(await budgetsDomain.loadTimeZones())
    setPlanList(await settingsDomain.loadPlanList())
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

  return { refreshSettings }
}
