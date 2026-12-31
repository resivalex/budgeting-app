import { TransactionDTO } from '@/types'

// Records used to name a bucket on the outside side too: an expense its budget, a refund the budget it returns to,
// new money 'default'; parts pointed the other way. Turns such a record into the present form (see TransactionDTO),
// leaves any other as is.
// ponytail: delete once the database has no such records
export function toOutsideForm(t: TransactionDTO): TransactionDTO {
  const isOld = (!t.account_to && t.bucket_to !== '') || (!t.account_from && t.bucket_from !== '')
  if (!isOld) return t

  const isRefund = !t.account_from && t.bucket_from !== 'default'
  const main = t.bucket_from !== 'default' ? t.bucket_from : t.bucket_to
  return {
    ...t,
    bucket_from: t.account_from ? main : '',
    bucket_to: t.account_from ? '' : main,
    ...(isRefund && { refund: true as const }),
    ...(t.reallocations && {
      reallocations: t.reallocations.map((r) => ({
        ...r,
        bucket_from: r.bucket_to,
        bucket_to: r.bucket_from,
      })),
    }),
  }
}
