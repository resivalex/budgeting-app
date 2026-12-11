import { BucketsDTO, MoveDTO, TransactionDTO } from '@/types'
import { DEFAULT_BUCKET_ID } from './BucketPostings'
import { LatestRate } from './BucketsDomain'

export interface EnvelopeBalance {
  id: string
  name: string
  color: string
  isCommon: boolean
  balances: { currency: string; amount: number }[]
  // in the main currency; currencies without a rate are left out
  total: number
}

type Delta = [bucketId: string, amount: number]

// How a record changes envelope balances, in its own currency.
export function getEnvelopeDeltas(
  transaction: TransactionDTO,
  externalAccountIds: Set<string>,
): Delta[] {
  const amount = parseFloat(transaction.amount)
  const { bucket_from: from, bucket_to: to } = transaction
  const fromExternal = externalAccountIds.has(transaction.account_from)
  const toExternal = externalAccountIds.has(transaction.account_to)
  // the budget of an expense or income: the non-default side, else the wallet
  const budget = to !== DEFAULT_BUCKET_ID ? to : from

  const deltas: Delta[] = []
  if (!fromExternal && toExternal) {
    deltas.push([budget, -amount])
  } else if (fromExternal && !toExternal) {
    deltas.push([from !== DEFAULT_BUCKET_ID ? from : to, amount])
  } else if (!fromExternal && !toExternal) {
    deltas.push([from, -amount], [to, amount])
  } else {
    // legacy external → external: part of spending moved to another envelope
    deltas.push([from, amount], [to, -amount])
  }
  for (const r of transaction.reallocations ?? []) {
    const partAmount = parseFloat(r.amount)
    deltas.push([r.bucket_from, partAmount], [r.bucket_to, -partAmount])
  }
  return deltas
}

export function getMoveDeltas(move: MoveDTO): Delta[] {
  const amount = parseFloat(move.amount)
  return [
    [move.bucket_from, -amount],
    [move.bucket_to, amount],
  ]
}

interface EnvelopesParams {
  buckets: BucketsDTO
  transactions: TransactionDTO[]
  moves: MoveDTO[]
  externalAccountIds: Set<string>
  commonBucketIds: string[]
  mainCurrency: string
  latestRates: LatestRate[]
}

// Piggy banks (buckets outside the common budgets) first, then the common budgets; cfg:buckets order inside.
export function buildEnvelopes({
  buckets,
  transactions,
  moves,
  externalAccountIds,
  commonBucketIds,
  mainCurrency,
  latestRates,
}: EnvelopesParams): EnvelopeBalance[] {
  const sums = new Map<string, Map<string, number>>()
  buckets.buckets.forEach((b) => sums.set(b.id, new Map()))
  const add =
    (currency: string) =>
    ([bucketId, amount]: Delta) => {
      const perCurrency = sums.get(bucketId)
      if (!perCurrency) return
      perCurrency.set(currency, (perCurrency.get(currency) ?? 0) + amount)
    }
  transactions.forEach((t) => getEnvelopeDeltas(t, externalAccountIds).forEach(add(t.currency)))
  moves.forEach((m) => getMoveDeltas(m).forEach(add(m.currency)))

  const rates = new Map(latestRates.map((r) => [r.currency, r.rate]))
  const common = new Set(commonBucketIds)
  const envelopes = buckets.buckets.map((bucket) => {
    const balances = [...sums.get(bucket.id)!]
      .filter(([, amount]) => Math.abs(amount) >= 1e-6)
      .map(([currency, amount]) => ({ currency, amount }))
      .sort((a, b) => a.currency.localeCompare(b.currency))
    const total = balances.reduce((sum, { currency, amount }) => {
      if (currency === mainCurrency) return sum + amount
      const rate = rates.get(currency)
      return rate != null ? sum + amount / rate : sum
    }, 0)
    return {
      id: bucket.id,
      name: bucket.name,
      color: bucket.color,
      isCommon: common.has(bucket.id),
      balances,
      total,
    }
  })
  return [...envelopes.filter((e) => !e.isCommon), ...envelopes.filter((e) => e.isCommon)]
}
