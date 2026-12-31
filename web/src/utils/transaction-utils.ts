import { TransactionDTO } from '@/types'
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

// The budget of an expense or income, or of its part: the envelope on the side of the own account.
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

// What the parts leave to the record's own buckets.
export function getMainPartAmount(record: {
  amount: string
  reallocations?: { amount: string }[]
}): number {
  return (record.reallocations ?? []).reduce(
    (left, r) => left - parseFloat(r.amount),
    parseFloat(record.amount),
  )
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
      bucketId: getMainBucketId(r, type),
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
