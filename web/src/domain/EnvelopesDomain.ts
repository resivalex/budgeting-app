import { BucketsDTO, CurrencyConfigsDTO, MoveDTO, SpendingLimitsDTO, TransactionDTO } from '@/types'
import { convertToLocaleTime } from '@/utils/date-utils'
import { DEFAULT_BUCKET_ID } from './BucketPostings'
import BucketsDomain from './BucketsDomain'

export interface EnvelopeBalance {
  id: string
  name: string
  color: string
  isCommon: boolean
  currency: string
  defaultCurrency: string // the currency when the bucket has none set
  // in the envelope currency, every record at the rates of its month
  balance: number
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
  spendingLimits: SpendingLimitsDTO
  currencyConfigs: CurrencyConfigsDTO
  fallbackCurrency: string // for a bucket with no currency and no limits
}

// The bucket's own currency, else the currency of its latest month limit, else the fallback.
export function getEnvelopeCurrency(
  bucket: BucketsDTO['buckets'][number],
  spendingLimits: SpendingLimitsDTO,
  fallbackCurrency: string,
): string {
  if (bucket.currency) return bucket.currency
  const monthLimits = spendingLimits.limits.find((l) => l.bucketId === bucket.id)?.monthLimits ?? []
  const latest = [...monthLimits].sort((a, b) => b.date.localeCompare(a.date))[0]
  return latest?.currency ?? fallbackCurrency
}

// Converts amounts into one currency at the rates of the record's month (local time).
// No rate yet in that month (record older than the configs, or the currency not in them yet):
// the amount waits for the first later month whose own-or-older configs know both currencies.
function makeConverter(currencyConfigs: CurrencyConfigsDTO, viewCurrency: string) {
  const configMonths = [...new Set(currencyConfigs.monthCurrencyConfigs.map((c) => c.date))].sort()
  const ratesByMonth = new Map<string, Map<string, number>>()
  const monthRates = (month: string) => {
    if (!ratesByMonth.has(month)) {
      ratesByMonth.set(month, BucketsDomain.buildMonthRates(currencyConfigs, month))
    }
    return ratesByMonth.get(month)!
  }
  return (amount: number, currency: string, datetime: string): number | null => {
    if (currency === viewCurrency) return amount
    const month = convertToLocaleTime(datetime).slice(0, 7) + '-01'
    for (const m of [month, ...configMonths.filter((d) => d > month)]) {
      const rates = monthRates(m)
      const from = rates.get(currency)
      const to = rates.get(viewCurrency)
      if (from != null && to != null) return (amount * from) / to
    }
    return null // ponytail: a currency never seen in the configs is left out
  }
}

// Piggy banks (buckets outside the common budgets) first, then the common budgets; cfg:buckets order inside.
export function buildEnvelopes({
  buckets,
  transactions,
  moves,
  externalAccountIds,
  spendingLimits,
  currencyConfigs,
  fallbackCurrency,
}: EnvelopesParams): EnvelopeBalance[] {
  const currencyOf = new Map(
    buckets.buckets.map((b) => [b.id, getEnvelopeCurrency(b, spendingLimits, fallbackCurrency)]),
  )
  const converters = new Map<string, ReturnType<typeof makeConverter>>()
  const converterTo = (currency: string) => {
    if (!converters.has(currency))
      converters.set(currency, makeConverter(currencyConfigs, currency))
    return converters.get(currency)!
  }
  const sums = new Map<string, number>(buckets.buckets.map((b) => [b.id, 0]))
  const add =
    (currency: string, datetime: string) =>
    ([bucketId, amount]: Delta) => {
      if (!sums.has(bucketId)) return
      const converted = converterTo(currencyOf.get(bucketId)!)(amount, currency, datetime)
      if (converted != null) sums.set(bucketId, sums.get(bucketId)! + converted)
    }
  transactions.forEach((t) =>
    getEnvelopeDeltas(t, externalAccountIds).forEach(add(t.currency, t.datetime)),
  )
  moves.forEach((m) => getMoveDeltas(m).forEach(add(m.currency, m.datetime)))

  const common = new Set(spendingLimits.commonBucketIds)
  const envelopes = buckets.buckets.map((bucket) => ({
    id: bucket.id,
    name: bucket.name,
    color: bucket.color,
    isCommon: common.has(bucket.id),
    currency: currencyOf.get(bucket.id)!,
    defaultCurrency: getEnvelopeCurrency(
      { ...bucket, currency: undefined },
      spendingLimits,
      fallbackCurrency,
    ),
    balance: sums.get(bucket.id)!,
  }))
  return [...envelopes.filter((e) => !e.isCommon), ...envelopes.filter((e) => e.isCommon)]
}
