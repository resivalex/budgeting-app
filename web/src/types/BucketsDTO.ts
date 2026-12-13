export interface BucketDTO {
  id: string
  name: string
  color: string
  currency?: string // envelope currency; default: the currency of the bucket's latest limit
  accounts?: string[] // accounts only this envelope lives on; it equals their sum
}

export interface BucketsDTO {
  buckets: BucketDTO[]
}
