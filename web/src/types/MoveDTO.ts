// Money moved between envelopes (buckets) without accounts: a top-up, a cover for overspending, a correction.
export interface MoveDTO {
  _id: string
  kind: 'move'
  month: string // YYYY-MM-01; acts from the start of the month, has no time of its own
  bucket_from: string
  bucket_to: string
  amount: string
  currency: string
  comment: string
  plan?: true // fills an envelope up to its month plan (or returns the excess)
}
