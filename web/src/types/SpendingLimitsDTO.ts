export interface PlanAdjustmentDTO {
  datetime: string // UTC
  amount: number // signed change of the plan
  comment: string // the reason
}

export interface MonthSpendingLimit {
  date: string
  currency: string
  amount: number // the current plan; the original one = amount − sum of adjustments
  breakdown: string // free-text justification of the amount; may be ''
  adjustments?: PlanAdjustmentDTO[] // absent when none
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
