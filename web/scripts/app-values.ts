// Values the app shows on «Счета», «Бюджеты» and «Конверты», computed by the app's own code from a /backup dump.
// Same output as .claude/skills/budget-ops/app_values.py. Run from the repo root in the web dev container:
//
//   docker exec -i budgeting_app__web__dev sh -c 'cd /app && npx esbuild scripts/app-values.ts --bundle --platform=node --log-level=warning --outfile=/tmp/app-values.cjs && node /tmp/app-values.cjs' < data/baseline-2026-12-11/dump.json > values.json
import { readFileSync } from 'fs'
import BudgetsDomain from '@/domain/BudgetsDomain'
import { buildEnvelopeMonth, includeLeftovers } from '@/domain/EnvelopesDomain'
import TransactionAggregator from '@/services/TransactionAggregator'
import { mergeAccountDetailsAndProperties } from '@/utils/account-coloring'
import { createMonthCalendar } from '@/utils/month-calendar'
import { toOutsideForm } from '@/utils/two-sided-transaction'
import type {
  AccountPropertiesDTO,
  BucketsDTO,
  CurrencyConfigsDTO,
  MoveDTO,
  SpendingLimitsDTO,
} from '@/types'

const numberFormat = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 2,
  useGrouping: false,
})
const fmt = (x: number) => numberFormat.format(x)

const docs: any[] = JSON.parse(readFileSync(0, 'utf8')).docs
const byId = new Map(docs.map((d) => [d._id as string, d]))
const cfg = (name: string, fallback: any) => byId.get(`cfg:${name}`)?.value ?? fallback

// PouchDB allDocs order; review: drafts are not counted anywhere
const transactions = docs
  .filter((d) => d._id.startsWith('tx:'))
  .sort((a, b) => (a._id < b._id ? -1 : 1))
  .map(toOutsideForm)
const moves = docs
  .filter((d) => d._id.startsWith('move:'))
  .sort((a, b) => (a._id < b._id ? -1 : 1)) as MoveDTO[]
const accountProperties: AccountPropertiesDTO = cfg('account_properties', { accounts: [] })
const buckets: BucketsDTO = cfg('buckets', { buckets: [] })

// snake_case → DTO exactly as DbService.getSpendingLimits / getCurrencyConfigs
const limitsValue = cfg('spending_limits', {})
const spendingLimits: SpendingLimitsDTO = {
  commonBucketIds: limitsValue.common_bucket_ids || [],
  limits: (limitsValue.limits || []).map((limit: any) => ({
    bucketId: limit.bucket_id,
    categories: limit.categories || [],
    monthLimits: (limit.month_limits || []).map((ml: any) => ({
      date: ml.date,
      currency: ml.currency,
      amount: ml.amount,
      breakdown: ml.breakdown ?? '',
      ...(ml.top_up ? { topUp: true as const } : {}),
      ...(ml.adjustments?.length ? { adjustments: ml.adjustments } : {}),
    })),
  })),
}
const currencyConfigs: CurrencyConfigsDTO = {
  monthCurrencyConfigs: (cfg('currency_configs', {}).month_currency_configs || []).map(
    (mcc: any) => ({
      date: mcc.date,
      config: {
        mainCurrency: mcc.config.main_currency,
        conversionRates: mcc.config.conversion_rates,
      },
    }),
  ),
}

const calendar = createMonthCalendar({
  periods: (cfg('time_zones', {}).periods || []).map((p: any) => ({
    from: p.from,
    timeZone: p.time_zone,
  })),
})

// «Счета»: useColoredAccounts + HomeContainer
const accountDetails = new TransactionAggregator(transactions).getAccountDetails()
const accounts = mergeAccountDetailsAndProperties(accountDetails, accountProperties)
  .filter((a) => Math.abs(a.balance) >= 1e-6)
  .map((a) => ({ name: a.name, currency: a.currency, balance: fmt(a.balance) }))

const currencies = [...new Set(transactions.map((t) => t.currency))].sort()

// «Конверты»: each envelope in its own currency; every record at the rates of its month
const envelopeParams = {
  buckets,
  transactions,
  moves,
  spendingLimits,
  currencyConfigs,
  accountProperties,
  fallbackCurrency: currencies[0] ?? '',
  calendar,
}

// «Бюджеты»: every month that has limits; a month older than the currency configs shows nothing
const budgetsDomain = BudgetsDomain.prototype
const months = [
  ...new Set(spendingLimits.limits.flatMap((l) => l.monthLimits.map((m) => m.date))),
].sort()
const budgets: Record<string, unknown> = {}
for (const month of months) {
  const results = budgetsDomain.calculateBudgets(
    transactions,
    includeLeftovers(spendingLimits, buildEnvelopeMonth(envelopeParams, month), month),
    currencyConfigs,
    buckets,
    month,
    calendar,
  )
  if (results.length === 0) continue
  const config = currencyConfigs.monthCurrencyConfigs
    .filter((c) => c.date <= month)
    .reduce((a, b) => (b.date > a.date ? b : a)).config
  const weights: Record<string, number> = { [config.mainCurrency]: 1 }
  config.conversionRates.forEach((r) => (weights[r.currency] = 1 / r.rate))
  const base =
    'USD' in weights
      ? 'USD'
      : Object.keys(weights).reduce((a, b) => (weights[b] > weights[a] ? b : a))
  budgets[month] = {
    budgets: results.map((b) => ({
      name: b.name,
      currency: b.currency,
      amount: fmt(b.amount),
      spent: fmt(b.spentAmount),
      left: fmt(b.amount - b.spentAmount),
      categories: b.categories,
      breakdown: b.breakdown,
      transactions: b.transactions.map((t) => t._id).sort(),
    })),
    currency_weights: Object.fromEntries(
      Object.keys(weights).map((c) => [c, (weights[c] / weights[base]).toFixed(8)]),
    ),
  }
}

const latestMonth = [
  ...months,
  ...moves.map((m) => m.month),
  ...transactions.map((t) => calendar.monthOf(t.datetime)),
].reduce((a, b) => (b > a ? b : a), '')
const envelopeViews = buildEnvelopeMonth(envelopeParams, latestMonth).map((e) => ({
  name: e.name,
  currency: e.currency,
  balance: fmt(e.available),
}))

// «Конверты» by month
const envelopeMonths = Object.fromEntries(
  months.map((month) => [
    month,
    buildEnvelopeMonth(envelopeParams, month).map((e) => ({
      name: e.name,
      opening: fmt(e.opening),
      income: fmt(e.income),
      planned: fmt(e.planned),
      moved: fmt(e.moved),
      spent: fmt(e.spent),
      exchange: fmt(e.exchange),
      available: fmt(e.available),
      to_transfer: e.toTransfer === null ? null : fmt(e.toTransfer),
      allocated: e.allocated === null ? null : fmt(e.allocated),
      operations: e.operations.map((o) => o.id).sort(),
    })),
  ]),
)

console.log(
  JSON.stringify(
    { accounts, budgets, envelopes: envelopeViews, envelope_months: envelopeMonths },
    null,
    1,
  ),
)
