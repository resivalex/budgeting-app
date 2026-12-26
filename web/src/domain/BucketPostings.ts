import { TransactionDTO } from '@/types'
import { isNewMoney } from '@/utils/transaction-utils'

export const DEFAULT_BUCKET_ID = 'default'

export interface BucketPosting {
  bucketId: string
  currency: string
  amount: number
}

// What a record spends from budgets: an expense on bucket_to, an income (refund) back from bucket_from.
// New money and a transfer spend nothing. Which envelope pays is another matter: see getEnvelopeDeltas.
export function getBucketPostings(transaction: TransactionDTO): BucketPosting[] {
  if (isNewMoney(transaction)) return []
  const amount = parseFloat(transaction.amount)
  const { currency } = transaction

  const postings: BucketPosting[] = []
  if (!transaction.account_to) {
    postings.push({ bucketId: transaction.bucket_to, currency, amount })
  } else if (!transaction.account_from) {
    postings.push({ bucketId: transaction.bucket_from, currency, amount: -amount })
  }
  // Moves a budget, not money.
  for (const r of transaction.reallocations ?? []) {
    const partAmount = parseFloat(r.amount)
    postings.push(
      { bucketId: r.bucket_from, currency, amount: -partAmount },
      { bucketId: r.bucket_to, currency, amount: partAmount },
    )
  }
  return postings
}
