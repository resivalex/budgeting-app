import { ReactNode } from 'react'
import { PlanItemDTO } from '@/types'
import { PlanGroup } from '@/domain'
import { convertCurrencyCodeToSymbol, formatFinancialAmount } from '@/utils'

export const money = (amount: number, currency: string) =>
  `${formatFinancialAmount(amount, 0)} ${convertCurrencyCodeToSymbol(currency)}`

export const itemAmount = ({ amount, currency }: PlanItemDTO) => money(parseFloat(amount), currency)

interface Props {
  groups: PlanGroup[]
  currency: string // of the sums
  onToggle?: (item: PlanItemDTO) => void // absent: put-off items, there is nothing to tick
  onClick?: (item: PlanItemDTO) => void
  waiting?: PlanItemDTO[] // not in this month yet: pale, can't be ticked or opened
  renderDecision?: (item: PlanItemDTO) => ReactNode // under a waiting item
}

// The items of one budget, grouped by the person they are for.
export default function PlanItemRows({
  groups,
  currency,
  onToggle,
  onClick,
  waiting = [],
  renderDecision,
}: Props) {
  return (
    <>
      {groups.map(({ person, items, sum }) => (
        <div key={person}>
          {person && (
            <div
              className="is-size-7 has-text-grey is-flex is-justify-content-space-between px-2 pt-2"
              style={{ borderTop: '1px solid #f0f0f0' }}
            >
              <span className="has-text-weight-semibold">{person}</span>
              {sum !== null && <span>{money(sum, currency)}</span>}
            </div>
          )}
          {items.map((item, n) => {
            const isWaiting = waiting.includes(item)
            return (
              <div
                key={item._id}
                className="py-2 px-2"
                style={{ borderTop: !person || n > 0 ? '1px solid #f0f0f0' : undefined }}
              >
                <Row
                  item={item}
                  isPale={isWaiting || !!item.bought}
                  onToggle={!isWaiting && onToggle ? () => onToggle(item) : undefined}
                  onClick={!isWaiting && onClick ? () => onClick(item) : undefined}
                />
                {isWaiting && renderDecision?.(item)}
              </div>
            )
          })}
        </div>
      ))}
    </>
  )
}

function Row({
  item,
  isPale,
  onToggle,
  onClick,
}: {
  item: PlanItemDTO
  isPale: boolean
  onToggle?: () => void
  onClick?: () => void
}) {
  const details = [item.repeats && 'каждый месяц', item.comment].filter(Boolean)
  return (
    <div className="is-flex">
      {onToggle && (
        <label className="pr-3" style={{ flex: 'none' }}>
          <input
            type="checkbox"
            style={{ width: 20, height: 20 }}
            checked={!!item.bought}
            onChange={onToggle}
            aria-label={`Куплено: ${item.name}`}
          />
        </label>
      )}
      <div
        className={`is-flex-grow-1 ${onClick ? 'is-clickable' : ''}`}
        style={{ minWidth: 0 }}
        onClick={onClick}
      >
        <div className={isPale ? 'has-text-grey' : ''}>{item.name}</div>
        <div className="is-size-7 has-text-grey">{details.join(' · ')}</div>
      </div>
      <div className="has-text-right pl-2" style={{ flex: 'none' }}>
        <div className={isPale ? 'has-text-grey' : ''}>{itemAmount(item)}</div>
      </div>
    </div>
  )
}
