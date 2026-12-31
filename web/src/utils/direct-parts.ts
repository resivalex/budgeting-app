import { TransactionDTO } from '@/types'

// Parts used to settle with the main envelope, which had paid for all. Now they pay or get their share directly:
// the side that was the main envelope becomes the outside world.
// ponytail: delete once the database has no such records
export function toDirectParts(t: TransactionDTO): TransactionDTO {
  const isTransfer = t.account_from && t.account_to
  if (isTransfer || !t.reallocations?.some((r) => r.bucket_from && r.bucket_to)) return t
  const outside = t.account_from ? { bucket_to: '' } : { bucket_from: '' }
  return { ...t, reallocations: t.reallocations.map((r) => ({ ...r, ...outside })) }
}
