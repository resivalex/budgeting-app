import { TransactionDTO } from '@/types'

export const DEFAULT_BUCKET_ID = 'default'

export interface BucketPosting {
  bucketId: string
  account: string
  currency: string
  amount: number
}

// The outside world is one external account per currency.
export function externalAccountFor(currency: string): string {
  return `external_${currency.toLowerCase()}`
}

export function getBucketPostings(transaction: TransactionDTO): BucketPosting[] {
  const amount = parseFloat(transaction.amount)
  const { currency } = transaction
  const external = externalAccountFor(currency)

  return [
    {
      bucketId: transaction.bucket_from,
      account: transaction.account_from,
      currency,
      amount: -amount,
    },
    { bucketId: transaction.bucket_to, account: transaction.account_to, currency, amount },
    // Same postings as a standalone external → external reallocation document.
    ...(transaction.reallocations ?? []).flatMap((r) => {
      const partAmount = parseFloat(r.amount)
      return [
        { bucketId: r.bucket_from, account: external, currency, amount: -partAmount },
        { bucketId: r.bucket_to, account: external, currency, amount: partAmount },
      ]
    }),
  ]
}
