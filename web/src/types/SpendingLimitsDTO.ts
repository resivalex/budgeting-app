interface MonthSpendingLimit {
  date: string
  currency: string
  amount: number
  breakdown: string // why this amount: usually a numbered list of planned purchases; may be ''
}

interface SpendingLimit {
  bucketId: string
  categories: string[]
  monthLimits: MonthSpendingLimit[]
}

export interface SpendingLimitsDTO {
  commonBucketIds: string[]
  limits: SpendingLimit[]
}
