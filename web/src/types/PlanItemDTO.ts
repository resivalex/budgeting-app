// A line of the plan list: something to buy or pay for in a month.
export interface PlanItemDTO {
  _id: string // plan:<month or 'later'>:<uuid4>; the uuid stays when the item goes to another month
  kind: 'plan_item'
  month: string // YYYY-MM-01; '' — put off, a wish with no month and no money
  bucket: string
  person: string // for whom
  name: string
  amount: string
  currency: string
  author: string // who suggested the amount
  comment: string
  repeats?: true // copied into every new month
  bought?: true
  next?: 'kept' | 'later' | 'dropped' // what was decided when a later month was planned
}

// Names live only in the data: cfg:plan_list
export interface PlanListDTO {
  authors: string[] // in alphabetical order, the first one is the default
  people: string[] // the first one is the default
}
