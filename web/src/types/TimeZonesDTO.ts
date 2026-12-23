// Where the family lived: a month starts at 00:00 of the 1st in the zone of its period.
export interface TimeZonesDTO {
  periods: { from: string; timeZone: string }[] // from: 'YYYY-MM-01'
}
