import { convertCurrencyCodeToSymbol, formatFinancialAmount } from '@/utils'

interface Account {
  name: string
  currency: string
  balance: number
  color: string
}

export interface AccountGroup {
  name: string
  total: number
  accounts: Account[]
}

interface Props {
  accounts: Account[]
  groupings: string[]
  groupingName: string
  onGroupingChange: (name: string) => void
  currencies: string[]
  currency: string
  onCurrencyChange: (currency: string) => void
  groups: AccountGroup[] | null
}

function AccountCards({ accounts }: { accounts: Account[] }) {
  return (
    <>
      {accounts.map(({ name, currency, balance, color }, index) => (
        <div key={index} className="box my-2" style={{ backgroundColor: color }}>
          <div className="columns is-mobile">
            <div className="column is-flex-grow-1 has-text-left-tablet">
              <h3 className="title is-6">{name}</h3>
            </div>
            <div className="column has-text-right">
              <p>
                {formatFinancialAmount(balance, 2)} {convertCurrencyCodeToSymbol(currency)}
              </p>
            </div>
          </div>
        </div>
      ))}
    </>
  )
}

export default function Home({
  accounts,
  groupings,
  groupingName,
  onGroupingChange,
  currencies,
  currency,
  onCurrencyChange,
  groups,
}: Props) {
  return (
    <div className="box py-0 px-2">
      {groupings.length > 0 && (
        <div className="field is-grouped pt-2">
          <div className="control">
            <div className="select is-small">
              <select value={groupingName} onChange={(e) => onGroupingChange(e.target.value)}>
                <option value="">Без группировки</option>
                {groupings.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {groups && (
            <div className="control">
              <div className="select is-small">
                <select value={currency} onChange={(e) => onCurrencyChange(e.target.value)}>
                  {currencies.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>
      )}
      {groups ? (
        groups.map((g) => (
          <div key={g.name} className="pt-2">
            <h2 className="title is-6 mb-1">
              {g.name} — ≈ {formatFinancialAmount(g.total)} {convertCurrencyCodeToSymbol(currency)}
            </h2>
            <AccountCards accounts={g.accounts} />
          </div>
        ))
      ) : (
        <div>
          <AccountCards accounts={accounts} />
        </div>
      )}
    </div>
  )
}
