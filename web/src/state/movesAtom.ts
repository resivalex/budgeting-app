import { atom } from 'jotai'
import _ from 'lodash'
import { MoveDTO } from '@/types'

const rawMovesAtom = atom<MoveDTO[]>([])

// newest first
export const movesAtom = atom(
  (get) => get(rawMovesAtom),
  (_get, set, moves: MoveDTO[]) => {
    set(rawMovesAtom, _.sortBy(moves, (m) => m.datetime).reverse())
  },
)
