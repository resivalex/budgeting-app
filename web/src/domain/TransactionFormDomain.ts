import {
  TransactionDTO,
  ReallocationDTO,
  CategoryExpansionsDTO,
  ColoredAccountDetailsDTO,
  SpendingLimitsDTO,
} from '@/types'
import { TransactionAggregator } from '@/services'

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
    externalAccountIds: Set<string>,
  ): string[] {
    if (!category) {
      return defaultPayees
    }
    const aggregator = new TransactionAggregator(transactions, externalAccountIds)
    return aggregator.getRecentPayeesByCategory(category)
  }

  getCommentsByCategory(
    category: string,
    transactions: TransactionDTO[],
    defaultComments: string[],
    externalAccountIds: Set<string>,
  ): string[] {
    if (!category) {
      return defaultComments
    }
    const aggregator = new TransactionAggregator(transactions, externalAccountIds)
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
  }): boolean {
    const { datetime, amount, category, type, currency, accountFrom, accountTo } = params

    if (!datetime || !amount || !type || !currency) return false

    if (type === 'custom') {
      return !!(accountFrom && accountTo)
    }

    if (type === 'income') {
      return !!(accountTo && category)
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
    type: 'income' | 'expense' | 'transfer' | 'custom'
    amount: string
    currency: string
    payee: string
    comment: string
    accountFrom: string
    accountTo: string
    bucketFrom: string
    bucketTo: string
    // '' in from/to stands for the main budget (expense: bucketTo, income: bucketFrom)
    parts: { from: string; to: string; amount: string; category: string; comment: string }[]
  }): TransactionDTO {
    const { type } = params
    const externalAccount = `external_${params.currency.toLowerCase()}`
    const main =
      type === 'expense'
        ? params.bucketTo || 'default'
        : type === 'income'
          ? params.bucketFrom || 'default'
          : 'default'
    const reallocations: ReallocationDTO[] = params.parts.map((p) => ({
      bucket_from: p.from || main,
      bucket_to: p.to || main,
      amount: (parseFloat(p.amount) || 0).toFixed(2),
      category: p.category,
      comment: p.comment,
    }))
    const withReallocations = reallocations.length > 0 ? { reallocations } : {}

    if (type === 'custom') {
      return {
        _id: params.id,
        datetime: params.datetime,
        account_from: params.accountFrom,
        account_to: params.accountTo,
        category: params.category,
        amount: (parseFloat(params.amount) || 0).toFixed(2),
        currency: params.currency,
        counterparty: params.payee,
        comment: params.comment,
        bucket_from: params.bucketFrom || 'default',
        bucket_to: params.bucketTo || 'default',
        kind: 'transaction',
        ...withReallocations,
      }
    }

    return {
      _id: params.id,
      datetime: params.datetime,
      account_from: type === 'income' ? externalAccount : params.accountFrom,
      account_to: type === 'expense' ? externalAccount : params.accountTo,
      category: type === 'transfer' ? '' : params.category,
      amount: (parseFloat(params.amount) || 0).toFixed(2),
      currency: params.currency,
      counterparty: type === 'transfer' ? '' : params.payee,
      comment: params.comment,
      bucket_from: params.bucketFrom || 'default',
      bucket_to: params.bucketTo || 'default',
      kind: 'transaction',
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
