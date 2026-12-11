import { useMemo, useState } from 'react'
import { useAtomValue } from 'jotai'
import {
  bucketsAtom,
  currencyConfigsAtom,
  externalAccountIdsAtom,
  movesAtom,
  spendingLimitsAtom,
  transactionsAggregationsAtom,
  transactionsAtom,
} from '@/state'
import { BucketsDomain, buildEnvelopes } from '@/domain'
import { MoveDTO } from '@/types'
import Envelopes from './Envelopes'

interface Props {
  onSave: (move: MoveDTO) => Promise<void>
  onDelete: (id: string) => Promise<void>
}

export default function EnvelopesContainer({ onSave, onDelete }: Props) {
  const transactions = useAtomValue(transactionsAtom)
  const moves = useAtomValue(movesAtom)
  const buckets = useAtomValue(bucketsAtom)
  const spendingLimits = useAtomValue(spendingLimitsAtom)
  const currencyConfigs = useAtomValue(currencyConfigsAtom)
  const externalAccountIds = useAtomValue(externalAccountIdsAtom)
  const currencies = useAtomValue(transactionsAggregationsAtom).currencies

  const [chosenCurrency, setChosenCurrency] = useState('')
  const mainCurrency = chosenCurrency || currencies[0] || ''

  const envelopes = useMemo(
    () =>
      buildEnvelopes({
        buckets,
        transactions,
        moves,
        externalAccountIds,
        commonBucketIds: spendingLimits.commonBucketIds,
        mainCurrency,
        latestRates: BucketsDomain.buildLatestRates(currencyConfigs, mainCurrency),
      }),
    [
      buckets,
      transactions,
      moves,
      externalAccountIds,
      spendingLimits,
      currencyConfigs,
      mainCurrency,
    ],
  )

  return (
    <Envelopes
      envelopes={envelopes}
      moves={moves}
      buckets={buckets.buckets}
      currencies={currencies}
      mainCurrency={mainCurrency}
      onMainCurrencyChange={setChosenCurrency}
      onSave={onSave}
      onDelete={onDelete}
    />
  )
}
