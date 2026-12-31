import {
  TransactionDTO,
  ReallocationDTO,
  CategoryExpansionsDTO,
  ColoredAccountDetailsDTO,
  SpendingLimitsDTO,
} from '@/types'
import TransactionAggregator from '@/services/TransactionAggregator'
import { getMainBucketId, getMainPartAmount } from '@/utils/transaction-utils'
import { DEFAULT_BUCKET_ID } from './BucketPostings'

// A refund names its budget; new money is put into a piggy bank or left in the wallet.
export type IncomeKind = 'refund' | 'new'

interface CategoryOption {
  value: string
  label: string
}

interface AvailableCurrenciesAndAccounts {
  availableCurrencies: string[]
  availableColoredAccounts: ColoredAccountDetailsDTO[]
}

class TransactionFormDomain {
  buildCategoryExtensionsMap(
    categoryExpansions: CategoryExpansionsDTO | null,
  ): Record<string, string> {
    if (!categoryExpansions) {
      return {}
    }

    const map: Record<string, string> = {}
    categoryExpansions.expansions.forEach((e) => {
      map[e.name] = e.expandedName
    })
    return map
  }

  buildCategoryOptions(
    categories: string[],
    categoryExtensions: Record<string, string>,
  ): CategoryOption[] {
    return categories.map((c) => ({
      value: c,
      label: categoryExtensions[c] || c,
    }))
  }

  getAvailableCurrenciesAndAccounts(
    currency: string,
    allCurrencies: string[],
    coloredAccounts: ColoredAccountDetailsDTO[],
  ): AvailableCurrenciesAndAccounts {
    const availableCurrencies = allCurrencies

    const availableColoredAccounts = coloredAccounts.filter((a) => a.currency === currency)

    return {
      availableCurrencies,
      availableColoredAccounts,
    }
  }

  getPayeesByCategory(
    category: string,
    transactions: TransactionDTO[],
    defaultPayees: string[],
  ): string[] {
    if (!category) {
      return defaultPayees
    }
    const aggregator = new TransactionAggregator(transactions)
    return aggregator.getRecentPayeesByCategory(category)
  }

  getCommentsByCategory(
    category: string,
    transactions: TransactionDTO[],
    defaultComments: string[],
  ): string[] {
    if (!category) {
      return defaultComments
    }
    const aggregator = new TransactionAggregator(transactions)
    return aggregator.getRecentCommentsByCategory(category)
  }

  validateTransaction(params: {
    datetime: string
    amount: string
    category: string
    type: string
    currency: string
    accountFrom: string
    accountTo: string
    incomeKind: IncomeKind | ''
    bucketTo: string
    parts: { to: string; amount: string }[]
  }): boolean {
    const { datetime, amount, category, type, currency, accountFrom, accountTo } = params
    const { incomeKind, bucketTo, parts } = params

    if (!datetime || !amount || !type || !currency) return false

    // The own buckets pay a share themselves: a total given away whole or beyond has the wrong main budget or a typo.
    const isPositive = (value: number) => Math.round(value * 100) > 0
    if (parts.length > 0) {
      if (!parts.every((p) => isPositive(parseFloat(p.amount)))) return false
      if (!isPositive(getMainPartAmount({ amount, reallocations: parts }))) return false
    }

    if (type === 'income') {
      const hasBudget =
        incomeKind === 'new' || (incomeKind === 'refund' && bucketTo !== DEFAULT_BUCKET_ID)
      return !!(accountTo && category) && hasBudget && parts.every((p) => p.to)
    }
    if (type === 'transfer') {
      return !!(accountFrom && accountTo)
    }
    // expense
    return !!(accountFrom && category)
  }

  getBucketIdsForCategory(category: string, spendingLimits: SpendingLimitsDTO): string[] {
    return spendingLimits.limits
      .filter((limit) => limit.categories.includes(category))
      .map((limit) => limit.bucketId)
  }

  buildTransactionDTO(params: {
    id: string
    datetime: string
    category: string
    type: 'income' | 'expense' | 'transfer'
    amount: string
    currency: string
    payee: string
    comment: string
    accountFrom: string
    accountTo: string
    bucketFrom: string // of the outside side: ignored
    bucketTo: string
    isRefund: boolean
    // '' in from/to stands for the main budget, see getMainBucketId
    parts: { from: string; to: string; amount: string; category: string; comment: string }[]
  }): TransactionDTO {
    const { type } = params
    const buckets = {
      bucket_from: type === 'income' ? '' : params.bucketFrom,
      bucket_to: type === 'expense' ? '' : params.bucketTo,
    }
    const main = getMainBucketId(buckets, type)
    const reallocations: ReallocationDTO[] = params.parts.map((p) => ({
      bucket_from: type === 'income' ? '' : p.from || main,
      bucket_to: type === 'expense' ? '' : p.to || main,
      amount: (parseFloat(p.amount) || 0).toFixed(2),
      category: p.category,
      comment: p.comment,
    }))
    const withReallocations = reallocations.length > 0 ? { reallocations } : {}

    return {
      _id: params.id,
      datetime: params.datetime,
      account_from: type === 'income' ? '' : params.accountFrom,
      account_to: type === 'expense' ? '' : params.accountTo,
      category: type === 'transfer' ? '' : params.category,
      amount: (parseFloat(params.amount) || 0).toFixed(2),
      currency: params.currency,
      counterparty: type === 'transfer' ? '' : params.payee,
      comment: params.comment,
      ...buckets,
      kind: 'transaction',
      ...(type === 'income' && params.isRefund && { refund: true as const }),
      ...withReallocations,
    }
  }

  shouldResetCurrency(
    currency: string,
    allCurrencies: string[],
    coloredAccounts: ColoredAccountDetailsDTO[],
  ): boolean {
    const { availableCurrencies } = this.getAvailableCurrenciesAndAccounts(
      currency,
      allCurrencies,
      coloredAccounts,
    )
    return !availableCurrencies.includes(currency)
  }

  shouldResetAccount(
    account: string,
    currency: string,
    coloredAccounts: ColoredAccountDetailsDTO[],
  ): boolean {
    const availableAccountNames = coloredAccounts
      .filter((a) => a.currency === currency)
      .map((a) => a.account)
    return !availableAccountNames.includes(account)
  }
}

export default TransactionFormDomain
