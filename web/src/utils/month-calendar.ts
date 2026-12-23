import dayjs from 'dayjs'
import utc from 'dayjs/plugin/utc'
import timezone from 'dayjs/plugin/timezone'
import { TimeZonesDTO } from '@/types'

dayjs.extend(utc)
dayjs.extend(timezone)

const FORMAT = 'YYYY-MM-DD HH:mm:ss'

// Months are 'YYYY-MM-01', times are UTC 'YYYY-MM-DD HH:mm:ss'.
export interface MonthCalendar {
  monthOf: (datetime: string) => string
  startOf: (month: string) => string
  currentMonth: () => string
  // the clock of the place where the family lived that month
  localTime: (datetime: string) => string
}

export function shiftMonth(month: string, delta: number): string {
  const index = parseInt(month.slice(0, 4)) * 12 + parseInt(month.slice(5, 7)) - 1 + delta
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}-01`
}

// A month starts at 00:00 of the 1st in the zone of its period and lasts until the next month starts,
// so every record falls into exactly one month, moves between zones included.
// Without periods the phone's own zone is used.
export function createMonthCalendar({ periods }: TimeZonesDTO): MonthCalendar {
  const sorted = [...periods].sort((a, b) => a.from.localeCompare(b.from))
  const zoneOf = (month: string): string | undefined =>
    (sorted.filter((p) => p.from <= month).pop() ?? sorted[0])?.timeZone

  const starts = new Map<string, string>()
  const startOf = (month: string) => {
    let start = starts.get(month)
    if (!start) {
      const midnight = `${month} 00:00:00`
      const zone = zoneOf(month)
      start = (zone ? dayjs.tz(midnight, zone) : dayjs(midnight)).utc().format(FORMAT)
      starts.set(month, start)
    }
    return start
  }

  const monthOf = (datetime: string) => {
    const utcMonth = datetime.slice(0, 7) + '-01'
    const next = shiftMonth(utcMonth, 1)
    if (datetime >= startOf(next)) return next
    return datetime >= startOf(utcMonth) ? utcMonth : shiftMonth(utcMonth, -1)
  }

  return {
    monthOf,
    startOf,
    currentMonth: () => monthOf(dayjs.utc().format(FORMAT)),
    localTime: (datetime) => {
      const zone = zoneOf(monthOf(datetime))
      const time = dayjs.utc(datetime)
      return (zone ? time.tz(zone) : time.local()).format(FORMAT)
    },
  }
}
