export interface ColoredAccountDetailsDTO {
  account: string
  name: string
  currency: string
  balance: number
  color: string
  groups?: Record<string, string>
}
