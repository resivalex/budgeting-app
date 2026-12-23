import { TransactionDTO } from '@/types'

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
