import { BucketsDTO, TransactionDTO } from '@/types'

export const DEFAULT_BUCKET_ID = 'default'

export interface BucketPosting {
  bucketId: string
  account: string
  currency: string
  amount: number
}

export function getBucketPostings(transaction: TransactionDTO): BucketPosting[] {
  const amount = parseFloat(transaction.amount)
  const { currency } = transaction

  return [
    {
      bucketId: transaction.bucket_from,
      account: transaction.account_from,
      currency,
      amount: -amount,
    },
    { bucketId: transaction.bucket_to, account: transaction.account_to, currency, amount },
    // Moves a budget, not money: both postings are on the outside account ''.
    ...(transaction.reallocations ?? []).flatMap((r) => {
      const partAmount = parseFloat(r.amount)
      return [
        { bucketId: r.bucket_from, account: '', currency, amount: -partAmount },
        { bucketId: r.bucket_to, account: '', currency, amount: partAmount },
      ]
    }),
  ]
}

// Account → the envelope bound to it. A bound envelope lives only on its accounts:
// an amount on a bound account goes to its envelope whatever the record's budget;
// any other amount that names a bound envelope goes to the wallet.
export type BoundBuckets = Map<string, string>

export function getBoundBuckets(buckets: BucketsDTO): BoundBuckets {
  const bound: BoundBuckets = new Map()
  for (const b of buckets.buckets) {
    for (const account of b.accounts ?? []) {
      if (!bound.has(account)) bound.set(account, b.id) // an account listed twice: the first bucket wins
    }
  }
  return bound
}

export function rebind(bound: BoundBuckets, bucketId: string, accountId: string | null): string {
  if (accountId != null && bound.has(accountId)) return bound.get(accountId)!
  for (const b of bound.values()) if (b === bucketId) return DEFAULT_BUCKET_ID
  return bucketId
}
