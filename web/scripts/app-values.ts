// Values the app shows on «Счета», «Бюджеты» and «Назначения», computed by the app's own code from a /backup dump.
// Same output as .claude/skills/budget-ops/app_values.py. Run from the repo root in the web dev container:
//
//   docker exec -i budgeting_app__web__dev sh -c 'cd /app && npx esbuild scripts/app-values.ts --bundle --platform=node --log-level=warning --outfile=/tmp/app-values.cjs && TZ=Europe/Belgrade node /tmp/app-values.cjs' < data/baseline-2026-12-11/dump.json > values.json
import { readFileSync } from 'fs'
import BudgetsDomain from '@/domain/BudgetsDomain'
import BucketsDomain from '@/domain/BucketsDomain'
import { buildEnvelopes } from '@/domain/EnvelopesDomain'
import TransactionAggregator from '@/services/TransactionAggregator'
import { mergeAccountDetailsAndProperties } from '@/utils/account-coloring'
import type {
  AccountPropertiesDTO,
  BucketsDTO,
  CurrencyConfigsDTO,
  MoveDTO,
  SpendingLimitsDTO,
  TransactionDTO,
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
  .sort((a, b) => (a._id < b._id ? -1 : 1)) as TransactionDTO[]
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

// «Счета»: useColoredAccounts + HomeContainer
const externalAccountIds = new Set(
  accountProperties.accounts.filter((a) => a.owner === 'external').map((a) => a.id),
)
const accountDetails = new TransactionAggregator(
  transactions,
  externalAccountIds,
).getAccountDetails()
const accounts = mergeAccountDetailsAndProperties(accountDetails, accountProperties)
  .filter((a) => Math.abs(a.balance) >= 1e-6)
  .map((a) => ({ name: a.name, currency: a.currency, balance: fmt(a.balance) }))

// «Бюджеты»: every month that has limits; a month without a currency config shows nothing
const budgetsDomain = BudgetsDomain.prototype
const months = [
  ...new Set(spendingLimits.limits.flatMap((l) => l.monthLimits.map((m) => m.date))),
].sort()
const budgets: Record<string, unknown> = {}
for (const month of months) {
  const results = budgetsDomain.calculateBudgets(
    transactions,
    spendingLimits,
    currencyConfigs,
    buckets,
    month,
  )
  if (results.length === 0) continue
  const config = currencyConfigs.monthCurrencyConfigs.find((c) => c.date === month)!.config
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

// «Назначения»: one view per main currency the app offers (currencies of transactions)
const nameOf = new Map(accountProperties.accounts.map((a) => [a.id, a.name]))
const currencies = [...new Set(transactions.map((t) => t.currency))].sort()
const bucketViews: Record<string, unknown> = {}
for (const mainCurrency of currencies) {
  const view = BucketsDomain.buildBucketBalanceView({
    buckets,
    transactions,
    accountProperties,
    currencyConfigs,
    mainCurrency,
  })
  bucketViews[mainCurrency] = {
    rates: Object.fromEntries(
      [...view.latestRates]
        .sort((a, b) => (a.currency < b.currency ? -1 : 1))
        .map((r) => [r.currency, { rate: fmt(r.rate), date: r.date }]),
    ),
    buckets: view.buckets.map((b) => ({
      name: b.name,
      total: fmt(
        Object.values(b.ownerTotals)
          .filter((v): v is number => v != null)
          .reduce((sum, v) => sum + v, 0),
      ),
      owners: Object.fromEntries(
        Object.entries(b.ownerTotals).map(([o, v]) => [o, v == null ? null : fmt(v)]),
      ),
      balances: b.balances.map((x) => ({
        account: nameOf.get(x.account) ?? x.account,
        currency: x.currency,
        balance: fmt(x.balance),
      })),
    })),
  }
}

// «Конверты»: one view per main currency, like «Назначения»
const envelopeViews: Record<string, unknown> = {}
for (const mainCurrency of currencies) {
  envelopeViews[mainCurrency] = buildEnvelopes({
    buckets,
    transactions,
    moves,
    externalAccountIds,
    commonBucketIds: spendingLimits.commonBucketIds,
    mainCurrency,
    latestRates: BucketsDomain.buildLatestRates(currencyConfigs, mainCurrency),
  }).map((e) => ({
    name: e.name,
    total: fmt(e.total),
    balances: Object.fromEntries(e.balances.map((b) => [b.currency, fmt(b.amount)])),
  }))
}

console.log(
  JSON.stringify({ accounts, budgets, buckets: bucketViews, envelopes: envelopeViews }, null, 1),
)
