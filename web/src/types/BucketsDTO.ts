export interface BucketDTO {
  id: string
  name: string
  color: string
  currency?: string // envelope currency; default: the currency of the bucket's latest limit
}

export interface BucketsDTO {
  buckets: BucketDTO[]
}
