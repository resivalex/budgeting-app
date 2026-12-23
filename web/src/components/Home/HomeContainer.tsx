import { useMemo, useState } from 'react'
import { useAtomValue } from 'jotai'
import { useColoredAccounts } from '@/hooks'
import { accountPropertiesAtom, currencyConfigsAtom, transactionsAggregationsAtom } from '@/state'
import { CurrencyRatesDomain } from '@/domain'
import Home, { AccountGroup } from './Home'

const GROUPING_KEY = 'homeGrouping'
const CURRENCY_KEY = 'homeCurrency'
const NO_GROUP = 'Без группы'

export default function HomeContainer() {
  const coloredAccounts = useColoredAccounts()
  const accountProperties = useAtomValue(accountPropertiesAtom)
  const currencyConfigs = useAtomValue(currencyConfigsAtom)
  const { currencies } = useAtomValue(transactionsAggregationsAtom)
  const groupings = accountProperties?.groupings ?? []

  const [groupingName, setGroupingName] = useState(() => localStorage.getItem(GROUPING_KEY) ?? '')
  const [currency, setCurrency] = useState(() => localStorage.getItem(CURRENCY_KEY) ?? '')
  const grouping = groupings.find((g) => g.name === groupingName)
  const viewCurrency = currencies.includes(currency) ? currency : (currencies[0] ?? '')

  const accounts = useMemo(
    () => coloredAccounts.filter((account) => Math.abs(account.balance) >= 1e-6),
    [coloredAccounts],
  )

  const groups = useMemo((): AccountGroup[] | null => {
    if (!grouping) return null
    const rates = new Map(
      CurrencyRatesDomain.buildLatestRates(currencyConfigs, viewCurrency).map((r) => [
        r.currency,
        r.rate,
      ]),
    )
    rates.set(viewCurrency, 1)
    const groupOf = (value?: string) =>
      value && grouping.values.includes(value) ? value : NO_GROUP
    const names = [...grouping.values, NO_GROUP]
    return names
      .map((name) => {
        const members = accounts.filter((a) => groupOf(a.groups?.[grouping.name]) === name)
        // ponytail: an account whose currency has no rate is left out of the total
        const total = members.reduce((sum, a) => {
          const rate = rates.get(a.currency)
          return rate ? sum + a.balance / rate : sum
        }, 0)
        return { name, total, accounts: members }
      })
      .filter((g) => g.accounts.length > 0)
  }, [grouping, accounts, currencyConfigs, viewCurrency])

  const remember = (key: string, set: (v: string) => void) => (value: string) => {
    localStorage.setItem(key, value)
    set(value)
  }

  return (
    <Home
      accounts={accounts}
      groupings={groupings.map((g) => g.name)}
      groupingName={grouping ? grouping.name : ''}
      onGroupingChange={remember(GROUPING_KEY, setGroupingName)}
      currencies={currencies}
      currency={viewCurrency}
      onCurrencyChange={remember(CURRENCY_KEY, setCurrency)}
      groups={groups}
    />
  )
}
