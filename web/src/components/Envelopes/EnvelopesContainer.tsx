import { useAtom, useAtomValue } from 'jotai'
import {
  bucketsAtom,
  monthCalendarAtom,
  movesAtom,
  planItemsAtom,
  planListAtom,
  transactionsAggregationsAtom,
} from '@/state'
import { BucketDTO, MoveDTO, PlanItemDTO } from '@/types'
import { useServices } from '@/services'
import { useBudgetsDomain } from '@/hooks'
import Envelopes from './Envelopes'

interface Props {
  onSave: (move: MoveDTO) => Promise<void>
  onDelete: (id: string) => Promise<void>
  onTransactionRemove: (id: string) => Promise<void>
  onItemsSave: (items: PlanItemDTO[]) => Promise<void>
}

export default function EnvelopesContainer({
  onSave,
  onDelete,
  onTransactionRemove,
  onItemsSave,
}: Props) {
  const moves = useAtomValue(movesAtom)
  const planItems = useAtomValue(planItemsAtom)
  const { people } = useAtomValue(planListAtom)
  const [buckets, setBuckets] = useAtom(bucketsAtom)
  const { dbService } = useServices()
  const currencies = useAtomValue(transactionsAggregationsAtom).currencies
  const calendar = useAtomValue(monthCalendarAtom)

  const {
    envelopes,
    budgets,
    spending,
    availableMonths,
    selectedMonth,
    expectationRatio,
    currencyWeights,
    setSelectedMonth,
    updateBudgetItem,
  } = useBudgetsDomain(dbService)

  const mainCurrency = currencies[0] || ''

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
      spending={spending}
      moves={moves}
      planItems={planItems}
      people={people}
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
      onItemsSave={onItemsSave}
    />
  )
}
