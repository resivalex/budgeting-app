import { TransactionDTO } from '@/types'

export type BudgetDTO = {
  bucketId: string
  name: string
  color: string
  currency: string
  amount: number
  breakdown: string
  categories: string[]
  transactions: TransactionDTO[]
  spentAmount: number
  isEditable: boolean
}
