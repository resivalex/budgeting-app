import { atom } from 'jotai'
import _ from 'lodash'
import { TransactionDTO } from '@/types'

const rawReviewTransactionsAtom = atom<TransactionDTO[]>([])

export const reviewTransactionsAtom = atom(
  (get) => get(rawReviewTransactionsAtom),
  (_get, set, transactions: TransactionDTO[]) => {
    set(rawReviewTransactionsAtom, _.sortBy(transactions, (t) => t.datetime).reverse())
  },
)
