import { useMemo } from 'react'
import { useAtom, useAtomValue } from 'jotai'
import {
  accountPropertiesAtom,
  bucketsAtom,
  currencyConfigsAtom,
  externalAccountIdsAtom,
  movesAtom,
  spendingLimitsAtom,
  transactionsAggregationsAtom,
  transactionsAtom,
} from '@/state'
import { buildEnvelopes } from '@/domain'
import { BucketDTO, MoveDTO } from '@/types'
import { useServices } from '@/services'
import Envelopes from './Envelopes'

interface Props {
  onSave: (move: MoveDTO) => Promise<void>
  onDelete: (id: string) => Promise<void>
}

export default function EnvelopesContainer({ onSave, onDelete }: Props) {
  const transactions = useAtomValue(transactionsAtom)
  const moves = useAtomValue(movesAtom)
  const [buckets, setBuckets] = useAtom(bucketsAtom)
  const { dbService } = useServices()
  const spendingLimits = useAtomValue(spendingLimitsAtom)
  const currencyConfigs = useAtomValue(currencyConfigsAtom)
  const externalAccountIds = useAtomValue(externalAccountIdsAtom)
  const accountProperties = useAtomValue(accountPropertiesAtom)
  const currencies = useAtomValue(transactionsAggregationsAtom).currencies

  const mainCurrency = currencies[0] || ''

  const envelopes = useMemo(
    () =>
      buildEnvelopes({
        buckets,
        transactions,
        moves,
        externalAccountIds,
        spendingLimits,
        currencyConfigs,
        accountProperties: accountProperties ?? { accounts: [] },
        fallbackCurrency: mainCurrency,
      }),
    [
      buckets,
      transactions,
      moves,
      externalAccountIds,
      spendingLimits,
      currencyConfigs,
      accountProperties,
      mainCurrency,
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
      moves={moves}
      buckets={buckets.buckets}
      currencies={currencies}
      mainCurrency={mainCurrency}
      onSave={onSave}
      onDelete={onDelete}
      onCurrencyChange={changeCurrency}
    />
  )
}
