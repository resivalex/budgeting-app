import { atom } from 'jotai'
import { TimeZonesDTO } from '@/types'
import { createMonthCalendar } from '@/utils/month-calendar'

export const timeZonesAtom = atom<TimeZonesDTO>({ periods: [] })

export const monthCalendarAtom = atom((get) => createMonthCalendar(get(timeZonesAtom)))
