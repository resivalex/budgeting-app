import {
  TransactionDTO,
  SpendingLimitsDTO,
  CurrencyConfigsDTO,
  BucketsDTO,
  BucketDTO,
  TimeZonesDTO,
} from '@/types'
import { DbService } from '@/services'
import { MonthCalendar, shiftMonth } from '@/utils/month-calendar'
import _ from 'lodash'
import { BucketPosting, DEFAULT_BUCKET_ID, getBucketPostings } from './BucketPostings'

type CurrencyWeightsType = Record<string, number>

interface MonthSpendingLimit {
  bucketId: string
  name: string
  color: string
  categories: string[]
  currency: string
  amount: number
  breakdown: string
}

export interface BudgetResult {
  bucketId: string
  name: string
  color: string
  currency: string
  amount: number
  breakdown: string
  categories: string[]
  transactions: TransactionDTO[]
  spentAmount: number
}

export interface PlanUpdate {
  bucketId: string
  currency: string
  amount: number
  topUp: boolean
}

class BudgetsDomain {
  private readonly dbService: DbService

  constructor(dbService: DbService) {
    this.dbService = dbService
  }

  async loadSpendingLimits(): Promise<SpendingLimitsDTO> {
    return this.dbService.getSpendingLimits()
  }

  async loadBuckets(): Promise<BucketsDTO> {
    return this.dbService.getBuckets()
  }

  async loadCurrencyConfigs(): Promise<CurrencyConfigsDTO> {
    return this.dbService.getCurrencyConfigs()
  }

  async loadTimeZones(): Promise<TimeZonesDTO> {
    return this.dbService.getTimeZones()
  }

  // Before the month starts the plan is edited in place. Once it has started, every edit
  // is an adjustment with a reason, and the currency and the mode (topUp) stay.
  // Several budgets are one save.
  async updatePlans(
    monthDate: string,
    plans: PlanUpdate[],
    reason: string,
    calendar: MonthCalendar,
  ): Promise<SpendingLimitsDTO> {
    const currentMonth = calendar.currentMonth()
    if (monthDate < currentMonth) {
      throw new Error(`The plan of a past month is read-only: ${monthDate}`)
    }
    const spendingLimits = await this.dbService.getSpendingLimits()

    for (const { bucketId, currency, amount, topUp } of plans) {
      let limit = spendingLimits.limits.find((l) => l.bucketId === bucketId)
      if (!limit) {
        limit = { bucketId, categories: [], monthLimits: [] }
        spendingLimits.limits.push(limit)
      }

      const existingMonth = limit.monthLimits.find((ml) => ml.date === monthDate)
      if (existingMonth && monthDate === currentMonth) {
        const change = _.round(amount - existingMonth.amount, 2)
        if (change === 0) continue
        if (!reason.trim()) throw new Error('An adjustment needs a reason')
        existingMonth.adjustments = [
          ...(existingMonth.adjustments ?? []),
          { amount: change, comment: reason.trim() },
        ]
        existingMonth.amount = amount
      } else if (existingMonth) {
        existingMonth.currency = currency
        existingMonth.amount = amount
        if (topUp) existingMonth.topUp = true
        else delete existingMonth.topUp
      } else {
        limit.monthLimits.push({
          date: monthDate,
          currency,
          amount,
          breakdown: '',
          ...(topUp ? { topUp: true as const } : {}),
        })
      }
    }

    await this.dbService.saveSpendingLimits(spendingLimits)
    return spendingLimits
  }

  calculateBudgets(
    transactions: TransactionDTO[],
    spendingLimits: SpendingLimitsDTO,
    currencyConfigs: CurrencyConfigsDTO,
    buckets: BucketsDTO,
    monthDate: string,
    calendar: MonthCalendar,
  ): BudgetResult[] {
    // the next month has no rates of its own yet: the latest known ones
    const monthCurrencyConfig = _.maxBy(
      currencyConfigs.monthCurrencyConfigs.filter((c) => c.date <= monthDate),
      (c) => c.date,
    )
    if (!monthCurrencyConfig) {
      return []
    }
    const currencyConfig = { ...monthCurrencyConfig.config }

    const bucketMap = new Map<string, BucketDTO>(buckets.buckets.map((b) => [b.id, b]))

    const currencyWeights = this.buildCurrencyWeights(currencyConfig)
    const monthTransactions = this.filterMonthTransactions(transactions, monthDate, calendar)
    const monthSpendingLimits = this.extractMonthSpendingLimits(
      spendingLimits,
      bucketMap,
      monthDate,
    )

    const commonBucketIds = new Set(spendingLimits.commonBucketIds)
    const totalLimit = this.buildTotalLimit(
      monthSpendingLimits,
      currencyConfig.mainCurrency,
      currencyWeights,
      commonBucketIds,
    )

    const realBudgets = monthSpendingLimits.map((spendingLimit) =>
      this.calculateBudget(
        monthTransactions,
        spendingLimit,
        currencyWeights,
        (posting) => posting.bucketId === spendingLimit.bucketId,
      ),
    )

    const assignedTransactionIds = new Set(
      realBudgets.flatMap((b) => b.transactions.map((t) => t._id)),
    )
    const unassignedTransactions = monthTransactions.filter(
      (t) => !assignedTransactionIds.has(t._id),
    )
    const restBudget = this.calculateBudget(
      unassignedTransactions,
      {
        bucketId: '',
        name: 'Другое',
        color: '#b6b6b6',
        currency: currencyConfig.mainCurrency,
        amount: 0,
        breakdown: '',
        categories: [],
      },
      currencyWeights,
      (posting) => posting.bucketId !== DEFAULT_BUCKET_ID,
    )

    const commonBudgets = realBudgets.filter((b) => commonBucketIds.has(b.bucketId))
    const nonCommonBudgets = realBudgets.filter((b) => !commonBucketIds.has(b.bucketId))

    const totalBudget: BudgetResult = {
      bucketId: '',
      name: totalLimit.name,
      color: totalLimit.color,
      currency: totalLimit.currency,
      amount: totalLimit.amount,
      breakdown: totalLimit.breakdown,
      categories: totalLimit.categories,
      // a purchase split between budgets is in each of them
      transactions: _.uniq(commonBudgets.flatMap((b) => b.transactions)),
      spentAmount: commonBudgets.reduce(
        (sum, b) =>
          sum +
          this.convertCurrency(b.spentAmount, b.currency, totalLimit.currency, currencyWeights),
        0,
      ),
    }

    return [totalBudget, ...commonBudgets, ...nonCommonBudgets, restBudget]
  }

  // Every month with a plan, plus the current and the next one.
  getAvailableMonths(spendingLimits: SpendingLimitsDTO, calendar: MonthCalendar): string[] {
    const currentMonth = calendar.currentMonth()
    const planned = spendingLimits.limits.flatMap((l) => l.monthLimits.map((m) => m.date))
    return _.uniq([...planned, currentMonth, shiftMonth(currentMonth, 1)]).sort()
  }

  // How much of the month has passed; null for any month but the current one.
  calculateExpectationRatio(selectedMonth: string, calendar: MonthCalendar): number | null {
    if (selectedMonth !== calendar.currentMonth()) return null

    const time = (datetime: string) => new Date(datetime.replace(' ', 'T') + 'Z').getTime()
    const start = time(calendar.startOf(selectedMonth))
    const end = time(calendar.startOf(shiftMonth(selectedMonth, 1)))
    return (Date.now() - start) / (end - start)
  }

  private buildCurrencyWeights(currencyConfig: {
    mainCurrency: string
    conversionRates: { currency: string; rate: number }[]
  }): CurrencyWeightsType {
    const currencyWeights: CurrencyWeightsType = { [currencyConfig.mainCurrency]: 1 }
    currencyConfig.conversionRates.forEach(({ currency, rate }) => {
      currencyWeights[currency] = 1 / rate
    })
    return currencyWeights
  }

  private convertCurrency(
    amount: number,
    from: string,
    to: string,
    currencyWeights: CurrencyWeightsType,
  ): number {
    return amount * (currencyWeights[from] / currencyWeights[to])
  }

  private filterMonthTransactions(
    transactions: TransactionDTO[],
    monthDate: string,
    calendar: MonthCalendar,
  ): TransactionDTO[] {
    return transactions.filter((transaction) => {
      if (
        !getBucketPostings(transaction).some((posting) => posting.bucketId !== DEFAULT_BUCKET_ID)
      ) {
        return false
      }
      return calendar.monthOf(transaction.datetime) === monthDate
    })
  }

  private extractMonthSpendingLimits(
    spendingLimits: SpendingLimitsDTO,
    bucketMap: Map<string, BucketDTO>,
    monthDate: string,
  ): MonthSpendingLimit[] {
    const monthDateObject = new Date(monthDate)
    const monthSpendingLimitsWithNulls = spendingLimits.limits.map((spendingLimit) => {
      const monthLimit = spendingLimit.monthLimits.find((monthLimit) => {
        const monthLimitDateObject = new Date(monthLimit.date)
        return (
          monthLimitDateObject.getMonth() === monthDateObject.getMonth() &&
          monthLimitDateObject.getFullYear() === monthDateObject.getFullYear()
        )
      })
      if (!monthLimit) {
        return null
      }
      const bucket = bucketMap.get(spendingLimit.bucketId)
      return {
        bucketId: spendingLimit.bucketId,
        name: bucket?.name ?? spendingLimit.bucketId,
        color: bucket?.color ?? '#b6b6b6',
        categories: spendingLimit.categories ?? [],
        currency: monthLimit.currency,
        amount: monthLimit.amount,
        breakdown: monthLimit.breakdown,
      }
    })
    return monthSpendingLimitsWithNulls.filter(
      (spendingLimit) => spendingLimit !== null,
    ) as MonthSpendingLimit[]
  }

  private buildTotalLimit(
    monthSpendingLimits: MonthSpendingLimit[],
    mainCurrency: string,
    currencyWeights: CurrencyWeightsType,
    commonBucketIds: Set<string>,
  ): MonthSpendingLimit {
    const totalLimit: MonthSpendingLimit = {
      bucketId: '',
      name: 'ОБЩИЙ',
      color: '#b6b6b6',
      categories: [],
      currency: mainCurrency,
      amount: 0,
      breakdown: '',
    }
    monthSpendingLimits
      .filter((sl) => commonBucketIds.has(sl.bucketId))
      .forEach((spendingLimit) => {
        totalLimit.amount += this.convertCurrency(
          spendingLimit.amount,
          spendingLimit.currency,
          mainCurrency,
          currencyWeights,
        )
        totalLimit.categories = totalLimit.categories.concat(spendingLimit.categories)
      })
    return totalLimit
  }

  private calculateBudget(
    transactions: TransactionDTO[],
    spendingLimit: MonthSpendingLimit,
    currencyWeights: CurrencyWeightsType,
    includePosting: (posting: BucketPosting) => boolean,
  ): BudgetResult {
    const budget: BudgetResult = {
      bucketId: spendingLimit.bucketId,
      name: spendingLimit.name,
      color: spendingLimit.color,
      currency: spendingLimit.currency,
      amount: spendingLimit.amount,
      breakdown: spendingLimit.breakdown,
      categories: spendingLimit.categories,
      transactions: [],
      spentAmount: 0,
    }

    transactions.forEach((transaction) => {
      const postings = getBucketPostings(transaction).filter(includePosting)

      if (postings.length === 0) return

      budget.transactions.push(transaction)
      if (currencyWeights[transaction.currency] !== undefined) {
        budget.spentAmount += postings.reduce(
          (sum, posting) =>
            sum +
            this.convertCurrency(
              posting.amount,
              posting.currency,
              budget.currency,
              currencyWeights,
            ),
          0,
        )
      }
    })

    return budget
  }
}

export default BudgetsDomain
