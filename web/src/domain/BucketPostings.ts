import { ReallocationDTO, TransactionDTO } from '@/types'
import { deriveTransactionType, getMainPartAmount } from '@/utils/transaction-utils'

export const DEFAULT_BUCKET_ID = 'default'

export interface BucketPosting {
  bucketId: string
  currency: string
  amount: number
}

type Sides = Pick<ReallocationDTO, 'bucket_from' | 'bucket_to' | 'amount'>

// How a transaction or a move changes envelopes, in its own currency: from loses, to gets, '' is outside.
// Parts take their amounts out of the total; the record's own buckets have the rest.
export function getEnvelopeDeltas(
  record: Sides & { reallocations?: Sides[] },
): [bucketId: string, amount: number][] {
  const own = { ...record, value: getMainPartAmount(record) }
  const parts = (record.reallocations ?? []).map((r) => ({ ...r, value: parseFloat(r.amount) }))
  return [own, ...parts].flatMap(({ bucket_from: from, bucket_to: to, value }) => {
    const deltas: [string, number][] = []
    if (from) deltas.push([from, -value])
    if (to) deltas.push([to, value])
    return deltas
  })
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
