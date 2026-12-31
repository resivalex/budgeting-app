// A part of a transaction that is another envelope's: moves between envelopes, not between accounts.
// An expense: from the part's envelope to the main one, which has paid for all. An income: the other way.
export interface ReallocationDTO {
  bucket_from: string
  bucket_to: string
  amount: string
  category: string
  comment: string
}

// Money leaves the `from` side and comes to the `to` side; '' is the outside world, for accounts and buckets alike.
export interface TransactionDTO {
  _id: string
  datetime: string
  account_from: string
  account_to: string
  category: string
  amount: string
  currency: string
  counterparty: string
  comment: string
  bucket_from: string
  bucket_to: string
  kind: 'transaction'
  refund?: true // an income that lowers what its envelope spent; without it an income is new money
  reallocations?: ReallocationDTO[]
}
