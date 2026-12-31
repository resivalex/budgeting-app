import { ReallocationDTO, TransactionDTO } from '@/types'
import { deriveTransactionType } from '@/utils/transaction-utils'

export const DEFAULT_BUCKET_ID = 'default'

export interface BucketPosting {
  bucketId: string
  currency: string
  amount: number
}

type Sides = Pick<ReallocationDTO, 'bucket_from' | 'bucket_to' | 'amount'>

// How a transaction or a move changes envelopes, in its own currency: from loses, to gets, '' is outside.
// Its parts are moves between envelopes too.
export function getEnvelopeDeltas(
  record: Sides & { reallocations?: Sides[] },
): [bucketId: string, amount: number][] {
  return [record, ...(record.reallocations ?? [])].flatMap(
    ({ bucket_from: from, bucket_to: to, amount }) => {
      const value = parseFloat(amount)
      const deltas: [string, number][] = []
      if (from) deltas.push([from, -value])
      if (to) deltas.push([to, value])
      return deltas
    },
  )
}

// Spent is what an expense takes from envelopes and a refund brings back.
export function getBucketPostings(transaction: TransactionDTO): BucketPosting[] {
  if (deriveTransactionType(transaction) !== 'expense' && !transaction.refund) return []
  return getEnvelopeDeltas(transaction).map(([bucketId, amount]) => ({
    bucketId,
    currency: transaction.currency,
    amount: -amount,
  }))
}
