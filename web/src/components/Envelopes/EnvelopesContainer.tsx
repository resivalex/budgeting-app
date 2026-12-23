import { useMemo } from 'react'
import { useAtom, useAtomValue } from 'jotai'
import {
  accountPropertiesAtom,
  bucketsAtom,
  currencyConfigsAtom,
  monthCalendarAtom,
  movesAtom,
  spendingLimitsAtom,
  transactionsAggregationsAtom,
  transactionsAtom,
} from '@/state'
import { buildEnvelopeMonth } from '@/domain'
import { BucketDTO, MoveDTO } from '@/types'
import { useServices } from '@/services'
import { useBudgetsDomain } from '@/hooks'
import Envelopes from './Envelopes'

interface Props {
  onSave: (move: MoveDTO) => Promise<void>
  onDelete: (id: string) => Promise<void>
  onTransactionRemove: (id: string) => Promise<void>
}

export default function EnvelopesContainer({ onSave, onDelete, onTransactionRemove }: Props) {
  const transactions = useAtomValue(transactionsAtom)
  const moves = useAtomValue(movesAtom)
  const [buckets, setBuckets] = useAtom(bucketsAtom)
  const { dbService } = useServices()
  const spendingLimits = useAtomValue(spendingLimitsAtom)
  const currencyConfigs = useAtomValue(currencyConfigsAtom)
  const accountProperties = useAtomValue(accountPropertiesAtom)
  const currencies = useAtomValue(transactionsAggregationsAtom).currencies
  const calendar = useAtomValue(monthCalendarAtom)

  const {
    budgets,
    availableMonths,
    selectedMonth,
    expectationRatio,
    currencyWeights,
    setSelectedMonth,
    updateBudgetItem,
  } = useBudgetsDomain(dbService)

  const mainCurrency = currencies[0] || ''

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
          fallbackCurrency: mainCurrency,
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
      mainCurrency,
      calendar,
      selectedMonth,
    ],
  )

  // '' clears the bucket's own currency: back to the default
  async function changeCurrency(bucketId: string, currency: string) {
    const next = {
      ...buckets,
      buckets: buckets.buckets.map((b): BucketDTO => {
        if (b.id !== bucketId) return b
        const { currency: _, ...rest } = b
        return currency ? { ...rest, currency } : rest
      }),
    }
    await dbService.saveBuckets(next)
    setBuckets(next)
  }

  return (
    <Envelopes
      envelopes={envelopes}
      budgets={budgets}
      moves={moves}
      buckets={buckets.buckets}
      currencies={currencies}
      mainCurrency={mainCurrency}
      calendar={calendar}
      month={selectedMonth}
      availableMonths={availableMonths}
      expectationRatio={expectationRatio}
      currencyWeights={currencyWeights}
      onMonthSelect={setSelectedMonth}
      onSave={onSave}
      onDelete={onDelete}
      onCurrencyChange={changeCurrency}
      onPlanChange={updateBudgetItem}
      onTransactionRemove={onTransactionRemove}
    />
  )
}
