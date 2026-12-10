import { TransactionDTO, ReallocationDTO } from '@/types'

export type TransactionType = 'income' | 'expense' | 'transfer' | 'custom'

export function isExternalAccount(accountId: string, externalAccountIds: Set<string>): boolean {
  return externalAccountIds.has(accountId)
}

export function deriveTransactionType(
  transaction: TransactionDTO,
  externalAccountIds: Set<string>,
): TransactionType {
  const fromExternal = isExternalAccount(transaction.account_from, externalAccountIds)
  const toExternal = isExternalAccount(transaction.account_to, externalAccountIds)

  if (fromExternal && !toExternal && transaction.bucket_to === 'default') return 'income'
  if (!fromExternal && toExternal && transaction.bucket_from === 'default') return 'expense'
  if (
    !fromExternal &&
    !toExternal &&
    transaction.bucket_from === 'default' &&
    transaction.bucket_to === 'default'
  )
    return 'transfer'
  return 'custom'
}

export function deriveAccount(
  transaction: TransactionDTO,
  externalAccountIds: Set<string>,
): string {
  if (isExternalAccount(transaction.account_from, externalAccountIds)) return transaction.account_to
  return transaction.account_from
}

export function derivePayee(transaction: TransactionDTO, externalAccountIds: Set<string>): string {
  const type = deriveTransactionType(transaction, externalAccountIds)
  if (type === 'transfer') return transaction.account_to
  return transaction.counterparty
}

export function deriveBucketId(
  transaction: TransactionDTO,
  externalAccountIds: Set<string>,
): string {
  const type = deriveTransactionType(transaction, externalAccountIds)
  if (type === 'expense') return transaction.bucket_to
  if (type === 'income') return transaction.bucket_from
  return 'default'
}

// Amount left on the main budget (expense: bucket_to, income: bucket_from) after reallocations.
export function getMainPartAmount(transaction: TransactionDTO, type: TransactionType): number {
  const main = type === 'expense' ? transaction.bucket_to : transaction.bucket_from
  return (transaction.reallocations ?? []).reduce((left, r) => {
    const amount = parseFloat(r.amount)
    const away = type === 'expense' ? r.bucket_from : r.bucket_to
    const back = type === 'expense' ? r.bucket_to : r.bucket_from
    return left - (away === main ? amount : 0) + (back === main ? amount : 0)
  }, parseFloat(transaction.amount))
}

// The budget a reallocation assigns its part to, and the bucket it takes the part from
// ('' when that is the transaction's main budget). Only expenses and incomes have a main budget.
export function describeReallocation(
  transaction: TransactionDTO,
  r: ReallocationDTO,
  type: TransactionType,
): { bucketId: string; insteadOf: string } {
  const main = type === 'expense' ? transaction.bucket_to : transaction.bucket_from
  const [bucketId, other] =
    type === 'expense' ? [r.bucket_to, r.bucket_from] : [r.bucket_from, r.bucket_to]
  return { bucketId, insteadOf: other === main ? '' : other }
}
