export interface PlanAdjustmentDTO {
  amount: number // signed change of the plan
  comment: string // the reason
}

export interface MonthSpendingLimit {
  date: string
  currency: string
  amount: number // the current plan; the original one = amount − sum of adjustments
  topUp?: true // amount is added to the leftover; absent: amount is the whole month, leftover included
  breakdown: string // free-text justification of the amount; may be ''
  adjustments?: PlanAdjustmentDTO[] // in the order they were made; absent when none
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
