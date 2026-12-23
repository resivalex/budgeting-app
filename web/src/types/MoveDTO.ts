// Money moved between envelopes (buckets) without accounts: a top-up, a cover for overspending, a correction.
export interface MoveDTO {
  _id: string
  kind: 'move'
  datetime: string
  bucket_from: string
  bucket_to: string
  amount: string
  currency: string
  comment: string
  plan?: true // fills an envelope up to its month plan (or returns the excess)
}
