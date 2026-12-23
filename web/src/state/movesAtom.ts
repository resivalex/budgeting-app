import { atom } from 'jotai'
import _ from 'lodash'
import { MoveDTO } from '@/types'

const rawMovesAtom = atom<MoveDTO[]>([])

// latest month first, transfers by plan before the others
export const movesAtom = atom(
  (get) => get(rawMovesAtom),
  (_get, set, moves: MoveDTO[]) => {
    set(rawMovesAtom, _.orderBy(moves, ['month', (m) => !m.plan], ['desc', 'asc']))
  },
)
