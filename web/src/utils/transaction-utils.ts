import { TransactionDTO, ReallocationDTO } from '@/types'
import { matchesCrossLanguage } from './en-ru-matching'

export type TransactionType = 'income' | 'expense' | 'transfer'

// An empty account is the outside world.
export function deriveTransactionType(transaction: TransactionDTO): TransactionType {
  if (!transaction.account_from) return 'income'
  if (!transaction.account_to) return 'expense'
  return 'transfer'
}

export function deriveAccount(transaction: TransactionDTO): string {
  return transaction.account_from || transaction.account_to
}

type BucketSides = Pick<TransactionDTO, 'bucket_from' | 'bucket_to'>

// The budget of an expense or income: the envelope on the side of the own account.
export function getMainBucketId(sides: BucketSides, type: TransactionType): string {
  if (type === 'expense') return sides.bucket_from
  if (type === 'income') return sides.bucket_to
  return 'default'
}

export function deriveBucketId(transaction: TransactionDTO): string {
  return getMainBucketId(transaction, deriveTransactionType(transaction))
}

// An income is either a refund (its envelope spent less) or new money (nothing is spent less).
export function isNewMoney(transaction: TransactionDTO): boolean {
  return deriveTransactionType(transaction) === 'income' && !transaction.refund
}

// Amount left on the main budget after reallocations.
export function getMainPartAmount(transaction: TransactionDTO, type: TransactionType): number {
  const main = getMainBucketId(transaction, type)
  return (transaction.reallocations ?? []).reduce((left, r) => {
    const amount = parseFloat(r.amount)
    const away = type === 'expense' ? r.bucket_to : r.bucket_from
    const back = type === 'expense' ? r.bucket_from : r.bucket_to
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
  const main = getMainBucketId(transaction, type)
  const [bucketId, other] =
    type === 'expense' ? [r.bucket_from, r.bucket_to] : [r.bucket_to, r.bucket_from]
  return { bucketId, insteadOf: other === main ? '' : other }
}

export interface PartFilter {
  bucketId?: string
  category?: string
  comment?: string
}

// Which parts of a split expense or income the filter is not about: the main part first, then the reallocations.
// All false when no part fits the whole filter: then there is nothing to point at.
export function getDimmedParts(transaction: TransactionDTO, filter: PartFilter): boolean[] {
  const type = deriveTransactionType(transaction)
  const reallocations = transaction.reallocations ?? []
  if (reallocations.length === 0 || type === 'transfer') return []

  const { bucketId, category, comment = '' } = filter
  const dimmed = [
    {
      bucketId: deriveBucketId(transaction),
      category: transaction.category,
      comment: transaction.comment,
    },
    ...reallocations.map((r) => ({
      bucketId: describeReallocation(transaction, r, type).bucketId,
      category: r.category,
      comment: r.comment,
    })),
  ].map(
    (p) =>
      (!!bucketId && p.bucketId !== bucketId) ||
      (!!category && p.category !== category) ||
      !matchesCrossLanguage(p.comment, comment),
  )
  return dimmed.every(Boolean) ? dimmed.map(() => false) : dimmed
}
