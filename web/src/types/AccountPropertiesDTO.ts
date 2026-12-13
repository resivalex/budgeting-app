export interface AccountPropertiesDTO {
  accounts: {
    id: string
    currency: string
    name: string
    color: string
    owner: string
    groups?: Record<string, string> // grouping name → value
  }[]
  groupings?: { name: string; values: string[] }[] // value order = group order on Home
}
