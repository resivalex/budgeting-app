import {
  AccountPropertiesDTO,
  BucketsDTO,
  CurrencyConfigsDTO,
  MoveDTO,
  SpendingLimitsDTO,
  TransactionDTO,
} from '@/types'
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
  accounts: string[] // names of the accounts a bound envelope lives on
  // in the envelope currency, every record at the rates of its month
  balance: number
}

type Delta = [bucketId: string, amount: number]

// Account → the envelope bound to it. A bound envelope lives only on its accounts:
// an amount on a bound account goes to its envelope whatever the record's budget;
// any other amount that names a bound envelope goes to the wallet.
export type BoundBuckets = Map<string, string>

export function getBoundBuckets(buckets: BucketsDTO): BoundBuckets {
  const bound: BoundBuckets = new Map()
  for (const b of buckets.buckets) {
    for (const account of b.accounts ?? []) {
      if (!bound.has(account)) bound.set(account, b.id) // an account listed twice: the first bucket wins
    }
  }
  return bound
}

function rebind(bound: BoundBuckets, bucketId: string, accountId: string | null): string {
  if (accountId != null && bound.has(accountId)) return bound.get(accountId)!
  for (const b of bound.values()) if (b === bucketId) return DEFAULT_BUCKET_ID
  return bucketId
}

// How a record changes envelope balances, in its own currency.
export function getEnvelopeDeltas(
  transaction: TransactionDTO,
  externalAccountIds: Set<string>,
  bound: BoundBuckets = new Map(),
): Delta[] {
  const amount = parseFloat(transaction.amount)
  const { bucket_from: from, bucket_to: to } = transaction
  const fromExternal = externalAccountIds.has(transaction.account_from)
  const toExternal = externalAccountIds.has(transaction.account_to)
  // the budget of an expense or income: the non-default side, else the wallet
  const budget = to !== DEFAULT_BUCKET_ID ? to : from

  const { account_from: accountFrom, account_to: accountTo } = transaction
  const on = (bucketId: string, accountId: string | null, value: number): Delta => [
    rebind(bound, bucketId, accountId),
    value,
  ]

  const deltas: Delta[] = []
  if (!fromExternal && toExternal) {
    deltas.push(on(budget, accountFrom, -amount))
  } else if (fromExternal && !toExternal) {
    deltas.push(on(from !== DEFAULT_BUCKET_ID ? from : to, accountTo, amount))
  } else if (!fromExternal && !toExternal) {
    deltas.push(on(from, accountFrom, -amount), on(to, accountTo, amount))
  } else {
    // legacy external → external: part of spending moved to another envelope
    deltas.push(on(from, null, amount), on(to, null, -amount))
  }
  for (const r of transaction.reallocations ?? []) {
    const partAmount = parseFloat(r.amount)
    deltas.push(on(r.bucket_from, null, partAmount), on(r.bucket_to, null, -partAmount))
  }
  return deltas
}

export function getMoveDeltas(move: MoveDTO, bound: BoundBuckets = new Map()): Delta[] {
  const amount = parseFloat(move.amount)
  return [
    [rebind(bound, move.bucket_from, null), -amount],
    [rebind(bound, move.bucket_to, null), amount],
  ]
}

interface EnvelopesParams {
  buckets: BucketsDTO
  transactions: TransactionDTO[]
  moves: MoveDTO[]
  externalAccountIds: Set<string>
  spendingLimits: SpendingLimitsDTO
  currencyConfigs: CurrencyConfigsDTO
  accountProperties: AccountPropertiesDTO
  fallbackCurrency: string // for a bucket with no currency and no limits
}

// A bound envelope: the currency of its first account. Otherwise the bucket's own currency,
// else the currency of its latest month limit, else the fallback.
// ponytail: bound accounts in different currencies drift by rates; forbid when such an envelope is needed
export function getEnvelopeCurrency(
  bucket: BucketsDTO['buckets'][number],
  spendingLimits: SpendingLimitsDTO,
  fallbackCurrency: string,
  accountProperties: AccountPropertiesDTO = { accounts: [] },
): string {
  const firstAccount = bucket.accounts?.[0]
  const accountCurrency = accountProperties.accounts.find((a) => a.id === firstAccount)?.currency
  if (accountCurrency) return accountCurrency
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
  accountProperties,
  fallbackCurrency,
}: EnvelopesParams): EnvelopeBalance[] {
  const bound = getBoundBuckets(buckets)
  const currencyOf = new Map(
    buckets.buckets.map((b) => [
      b.id,
      getEnvelopeCurrency(b, spendingLimits, fallbackCurrency, accountProperties),
    ]),
  )
  const accountName = new Map(accountProperties.accounts.map((a) => [a.id, a.name]))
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
    getEnvelopeDeltas(t, externalAccountIds, bound).forEach(add(t.currency, t.datetime)),
  )
  moves.forEach((m) => getMoveDeltas(m, bound).forEach(add(m.currency, m.datetime)))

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
      accountProperties,
    ),
    accounts: [...bound].filter(([, b]) => b === bucket.id).map(([a]) => accountName.get(a) ?? a),
    balance: sums.get(bucket.id)!,
  }))
  return [...envelopes.filter((e) => !e.isCommon), ...envelopes.filter((e) => e.isCommon)]
}
