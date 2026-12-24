import { atom } from 'jotai'
import { PlanItemDTO, PlanListDTO } from '@/types'

export const planItemsAtom = atom<PlanItemDTO[]>([])

export const planListAtom = atom<PlanListDTO>({ authors: [], people: [] })
