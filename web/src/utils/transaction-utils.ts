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

// The budget of an expense or income: the bucket of the outside side.
export function deriveBucketId(transaction: TransactionDTO): string {
  const type = deriveTransactionType(transaction)
  if (type === 'expense') return transaction.bucket_to
  if (type === 'income') return transaction.bucket_from
  return 'default'
}

// Where the money is kept, when it is not the wallet: the bucket(s) of the own account side(s).
export function getStorageBuckets(transaction: TransactionDTO): { from: string; to: string } {
  const own = (account: string, bucket: string) => (account && bucket !== 'default' ? bucket : '')
  return {
    from: own(transaction.account_from, transaction.bucket_from),
    to: own(transaction.account_to, transaction.bucket_to),
  }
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
  const storage = getStorageBuckets(transaction)
  const isWhole = !bucketId || storage.from === bucketId || storage.to === bucketId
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
      (!isWhole && p.bucketId !== bucketId) ||
      (!!category && p.category !== category) ||
      !matchesCrossLanguage(p.comment, comment),
  )
  return dimmed.every(Boolean) ? dimmed.map(() => false) : dimmed
}
