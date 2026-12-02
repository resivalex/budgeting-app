interface MonthSpendingLimit {
  date: string
  currency: string
  amount: number
  breakdown: string // free-text justification of the amount; may be ''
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
