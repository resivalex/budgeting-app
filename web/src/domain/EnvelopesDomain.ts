import {
  AccountPropertiesDTO,
  BucketsDTO,
  CurrencyConfigsDTO,
  MonthSpendingLimit,
  MoveDTO,
  SpendingLimitsDTO,
  TransactionDTO,
} from '@/types'
import { type MonthCalendar, shiftMonth } from '@/utils/month-calendar'
import { isNewMoney } from '@/utils/transaction-utils'
import { DEFAULT_BUCKET_ID, getBucketPostings } from './BucketPostings'
import CurrencyRatesDomain from './CurrencyRatesDomain'

export interface EnvelopeInfo {
  id: string
  name: string
  color: string
  isCommon: boolean
  currency: string
  defaultCurrency: string // the currency when the bucket has none set
  accounts: string[] // names of the accounts a bound envelope lives on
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
  bound: BoundBuckets = new Map(),
): Delta[] {
  const amount = parseFloat(transaction.amount)
  const { bucket_from: from, bucket_to: to } = transaction

  const { account_from: accountFrom, account_to: accountTo } = transaction
  const on = (bucketId: string, accountId: string | null, value: number): Delta => [
    rebind(bound, bucketId, accountId),
    value,
  ]

  const deltas: Delta[] = []
  if (!accountTo) {
    // An expense paid from a chosen envelope takes the whole amount there; its parts split only budgets.
    if (from !== DEFAULT_BUCKET_ID) return [on(from, accountFrom, -amount)]
    deltas.push(on(to, accountFrom, -amount))
  } else if (!accountFrom) {
    deltas.push(on(from !== DEFAULT_BUCKET_ID ? from : to, accountTo, amount))
  } else {
    deltas.push(on(from, accountFrom, -amount), on(to, accountTo, amount))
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
  spendingLimits: SpendingLimitsDTO
  currencyConfigs: CurrencyConfigsDTO
  accountProperties: AccountPropertiesDTO
  fallbackCurrency: string // for a bucket with no currency and no limits
  calendar: MonthCalendar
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

// Converts amounts into one currency at the rates of the record's month (see MonthCalendar).
// No rate yet in that month (record older than the configs, or the currency not in them yet):
// the amount waits for the first later month whose own-or-older configs know both currencies.
function makeConverter(currencyConfigs: CurrencyConfigsDTO, viewCurrency: string) {
  const configMonths = [...new Set(currencyConfigs.monthCurrencyConfigs.map((c) => c.date))].sort()
  const ratesByMonth = new Map<string, Map<string, number>>()
  const monthRates = (month: string) => {
    if (!ratesByMonth.has(month)) {
      ratesByMonth.set(month, CurrencyRatesDomain.buildMonthRates(currencyConfigs, month))
    }
    return ratesByMonth.get(month)!
  }
  return (amount: number, currency: string, month: string): number | null => {
    if (currency === viewCurrency) return amount
    for (const m of [month, ...configMonths.filter((d) => d > month)]) {
      const rates = monthRates(m)
      const from = rates.get(currency)
      const to = rates.get(viewCurrency)
      if (from != null && to != null) return (amount * from) / to
    }
    return null // ponytail: a currency never seen in the configs is left out
  }
}

type EnvelopeRecord = { transaction?: TransactionDTO; move?: MoveDTO; month: string }

function prepare({
  buckets,
  transactions,
  moves,
  spendingLimits,
  currencyConfigs,
  accountProperties,
  fallbackCurrency,
  calendar,
}: EnvelopesParams) {
  const bound = getBoundBuckets(buckets)
  const currencyOf = new Map(
    buckets.buckets.map((b) => [
      b.id,
      getEnvelopeCurrency(b, spendingLimits, fallbackCurrency, accountProperties),
    ]),
  )
  const converters = new Map<string, ReturnType<typeof makeConverter>>()
  // into the envelope's own currency; null when there is no such envelope or no rate
  const convert = (bucketId: string, amount: number, currency: string, month: string) => {
    const envelopeCurrency = currencyOf.get(bucketId)
    if (envelopeCurrency === undefined) return null
    if (!converters.has(envelopeCurrency))
      converters.set(envelopeCurrency, makeConverter(currencyConfigs, envelopeCurrency))
    return converters.get(envelopeCurrency)!(amount, currency, month)
  }
  // every change of every envelope, transactions first
  const forEachDelta = (
    visit: (record: EnvelopeRecord, bucketId: string, amount: number) => void,
  ) => {
    const visitAll = (record: EnvelopeRecord, currency: string, deltas: Delta[]) =>
      deltas.forEach(([bucketId, amount]) => {
        const converted = convert(bucketId, amount, currency, record.month)
        if (converted != null) visit(record, bucketId, converted)
      })
    transactions.forEach((t) =>
      visitAll(
        { transaction: t, month: calendar.monthOf(t.datetime) },
        t.currency,
        getEnvelopeDeltas(t, bound),
      ),
    )
    moves.forEach((m) => visitAll({ move: m, month: m.month }, m.currency, getMoveDeltas(m, bound)))
  }

  const accountName = new Map(accountProperties.accounts.map((a) => [a.id, a.name]))
  const common = new Set(spendingLimits.commonBucketIds)
  const infos = buckets.buckets.map(
    (bucket): EnvelopeInfo => ({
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
    }),
  )
  return { bound, convert, forEachDelta, infos }
}

export interface EnvelopeOperation {
  id: string
  // change of the envelope in its currency; 0: a purchase of this budget paid from another envelope
  amount: number
  transaction?: TransactionDTO
  move?: MoveDTO
}

export interface EnvelopeMonth extends EnvelopeInfo {
  // in the envelope currency: available = opening + income + planned + moved − spent + exchange
  opening: number
  income: number // new money; what came to a budget as a refund lowers `spent`
  planned: number // transfers by plan
  moved: number // other moves and transfers between envelopes
  spent: number // expenses minus refunds
  exchange: number // the wallet only: what the change of rates did to the money on the accounts
  available: number
  planRate: number | null // one unit of the plan's currency in the envelope's; null: no plan
  plan: MonthSpendingLimit | null
  planTotal: number | null // the plan with the leftover, in the plan's currency
  isTopUp: boolean // see isPiggyBank
  allocated: number | null // what the plan takes from the month's money, in the wallet's currency
  categories: string[]
  toTransfer: number | null // plan − opening (a top-up: − 0) − planned; negative: the excess goes back to the wallet
  toTransferFromWallet: number | null // the same in the wallet's currency
  operations: EnvelopeOperation[] // newest first, moves (the start of the month) last, in the order of cards
}

// The mode of the month's plan; with no plan, of the latest one before.
export function isPiggyBank(
  spendingLimits: SpendingLimitsDTO,
  bucketId: string,
  month: string,
): boolean {
  const monthLimits = spendingLimits.limits.find((l) => l.bucketId === bucketId)?.monthLimits ?? []
  const latest = monthLimits
    .filter((m) => m.date <= month)
    .reduce<MonthSpendingLimit | null>((a, b) => (a && a.date > b.date ? a : b), null)
  return latest?.topUp ?? false
}

// One month of every envelope, cfg:buckets order.
export function buildEnvelopeMonth(params: EnvelopesParams, month: string): EnvelopeMonth[] {
  const { bound, convert, forEachDelta, infos } = prepare(params)
  const envelopes = infos.map((info): EnvelopeMonth => {
    const limit = params.spendingLimits.limits.find((l) => l.bucketId === info.id)
    const plan = limit?.monthLimits.find((m) => m.date === month) ?? null
    return {
      ...info,
      opening: 0,
      income: 0,
      planned: 0,
      moved: 0,
      spent: 0,
      exchange: 0,
      available: 0,
      planRate: null,
      plan,
      planTotal: null,
      isTopUp: isPiggyBank(params.spendingLimits, info.id, month),
      allocated: null,
      categories: limit?.categories ?? [],
      toTransfer: null,
      toTransferFromWallet: null,
      operations: [],
    }
  })
  const byId = new Map(envelopes.map((e) => [e.id, e]))
  const operations = new Map<string, Map<string, EnvelopeOperation>>(
    envelopes.map((e) => [e.id, new Map()]),
  )
  const addOperation = (
    bucketId: string,
    amount: number,
    record: Omit<EnvelopeRecord, 'month'>,
  ) => {
    const { _id: id } = (record.transaction ?? record.move)!
    const ofEnvelope = operations.get(bucketId)
    if (!ofEnvelope) return
    const operation = ofEnvelope.get(id) ?? {
      id,
      amount: 0,
      transaction: record.transaction,
      move: record.move,
    }
    ofEnvelope.set(id, { ...operation, amount: operation.amount + amount })
  }

  forEachDelta((record, bucketId, amount) => {
    if (record.month > month) return
    const e = byId.get(bucketId)!
    if (record.month < month) {
      e.opening += amount
      return
    }
    const { transaction: t, move } = record
    if (move) {
      if (move.plan) e.planned += amount
      else e.moved += amount
    } else if (t!.account_from && t!.account_to) {
      e.moved += amount
    } else if (t!.account_to && (isNewMoney(t!) || !isPlannable(e))) {
      e.income += amount
    } else {
      e.spent -= amount // an expense or a refund
    }
    addOperation(bucketId, amount, record)
  })

  // purchases of a budget that another envelope paid for
  const budgeted = new Map<string, Set<string>>()
  // money on the accounts no envelope is bound to, by currency: at the start and at the end of the month
  const before = new Map<string, number>()
  const after = new Map<string, number>()
  for (const t of params.transactions) {
    const recordMonth = params.calendar.monthOf(t.datetime)
    if (recordMonth > month) continue
    const change = (account: string, amount: number) => {
      if (!account || bound.has(account)) return
      after.set(t.currency, (after.get(t.currency) ?? 0) + amount)
      if (recordMonth < month) before.set(t.currency, (before.get(t.currency) ?? 0) + amount)
    }
    change(t.account_from, -parseFloat(t.amount))
    change(t.account_to, parseFloat(t.amount))
    if (recordMonth !== month) continue
    const ids = new Set(
      getBucketPostings(t)
        .map((p) => p.bucketId)
        .filter((id) => id !== DEFAULT_BUCKET_ID),
    )
    budgeted.set(t._id, ids)
    ids.forEach((bucketId) => addOperation(bucketId, 0, { transaction: t }))
  }

  // cards go common envelopes first; one side of a move is the envelope itself, so the sum orders by the other
  const cards = [...infos.filter((e) => e.isCommon), ...infos.filter((e) => !e.isCommon)]
  const rank = new Map(cards.map((e, i) => [e.id, i]))
  const moveRank = (m?: MoveDTO) =>
    m ? (rank.get(m.bucket_from) ?? 0) + (rank.get(m.bucket_to) ?? 0) : 0

  const flows = (e: EnvelopeMonth) => e.income + e.planned + e.moved - e.spent
  envelopes.forEach((e) => (e.available = e.opening + flows(e)))

  // The wallet is what the other envelopes leave of the money on the accounts, at the rates of the month.
  const wallet = byId.get(DEFAULT_BUCKET_ID)
  if (wallet) {
    const rest = (money: Map<string, number>, field: 'opening' | 'available', at: string) => {
      let sum = 0
      money.forEach((amount, currency) => {
        sum += convert(wallet.id, amount, currency, at) ?? 0
      })
      for (const e of envelopes)
        if (isPlannable(e)) sum -= convert(wallet.id, e[field], e.currency, at) ?? 0
      return sum
    }
    const available = rest(after, 'available', month)
    wallet.opening = rest(before, 'opening', shiftMonth(month, -1))
    wallet.available = available
    wallet.exchange = available - wallet.opening - flows(wallet)
  }

  return envelopes.map((e) => {
    const plan = e.plan && convert(e.id, e.plan.amount, e.plan.currency, month)
    const planRate = e.plan && convert(e.id, 1, e.plan.currency, month)
    const leftover = e.plan?.topUp ? e.opening : 0
    const toTransfer =
      plan != null && isPlannable(e) ? plan - (e.plan?.topUp ? 0 : e.opening) - e.planned : null
    return {
      ...e,
      planRate,
      planTotal: e.plan && e.plan.amount + (planRate ? leftover / planRate : 0),
      allocated:
        e.plan && isPlannable(e)
          ? convert(DEFAULT_BUCKET_ID, e.plan.amount, e.plan.currency, month)
          : null,
      toTransfer,
      toTransferFromWallet: toTransfer && convert(DEFAULT_BUCKET_ID, toTransfer, e.currency, month),
      operations: [...operations.get(e.id)!.values()]
        // a transfer inside one envelope changes nothing
        .filter((o) => o.amount !== 0 || budgeted.get(o.id)?.has(e.id))
        .sort(
          (a, b) =>
            (b.transaction?.datetime ?? '').localeCompare(a.transaction?.datetime ?? '') ||
            moveRank(a.move) - moveRank(b.move),
        ),
    }
  })
}

// The limits as budgets see them: a top-up of the month includes its leftover.
export function includeLeftovers(
  spendingLimits: SpendingLimitsDTO,
  envelopes: EnvelopeMonth[],
  month: string,
): SpendingLimitsDTO {
  const totals = new Map(envelopes.map((e) => [e.id, e.planTotal]))
  return {
    ...spendingLimits,
    limits: spendingLimits.limits.map((l) => ({
      ...l,
      monthLimits: l.monthLimits.map((m) =>
        m.topUp && m.date === month ? { ...m, amount: totals.get(l.bucketId) ?? m.amount } : m,
      ),
    })),
  }
}

// The wallet fills the others; a bound envelope equals its accounts.
export function isPlannable(envelope: Pick<EnvelopeInfo, 'id' | 'accounts'>): boolean {
  return envelope.id !== DEFAULT_BUCKET_ID && envelope.accounts.length === 0
}
