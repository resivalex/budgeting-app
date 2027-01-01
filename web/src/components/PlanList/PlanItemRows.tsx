import { ReactNode } from 'react'
import _ from 'lodash'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faCheck, faTimes } from '@fortawesome/free-solid-svg-icons'
import { PlanItemDTO } from '@/types'
import { PlanGroup } from '@/domain'
import { convertCurrencyCodeToSymbol, formatFinancialAmount } from '@/utils'

export const money = (amount: number, currency: string) =>
  `${formatFinancialAmount(amount, 0)} ${convertCurrencyCodeToSymbol(currency)}`

export const itemAmount = ({ amount, currency }: PlanItemDTO) => money(parseFloat(amount), currency)

const ONE_LINE = { minWidth: 0, whiteSpace: 'nowrap', textOverflow: 'ellipsis' } as const

interface Props {
  groups: PlanGroup[]
  currency: string // of the sums
  onToggle?: (item: PlanItemDTO) => void // absent: put-off items, there is nothing to tick
  onClick?: (item: PlanItemDTO) => void
  waiting?: PlanItemDTO[] // not in this month yet: pale, can't be ticked
  renderDecision?: (item: PlanItemDTO) => ReactNode // under a waiting item
  settled?: PlanItemDTO[] // bought or dropped last month: one short line, struck through, after the others
  renderUndo?: (item: PlanItemDTO) => ReactNode // at the end of a settled item
}

// The items of one budget, grouped by the person they are for.
export default function PlanItemRows({
  groups,
  currency,
  onToggle,
  onClick,
  waiting = [],
  renderDecision,
  settled = [],
  renderUndo,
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
          {_.sortBy(items, (i) => settled.includes(i)).map((item, n) => {
            const isWaiting = waiting.includes(item)
            const borderTop = !person || n > 0 ? '1px solid #f0f0f0' : undefined
            if (settled.includes(item)) {
              return (
                <div key={item._id} className="px-2" style={{ borderTop }}>
                  <SettledRow item={item}>{renderUndo?.(item)}</SettledRow>
                </div>
              )
            }
            return (
              <div key={item._id} className="py-2 px-2" style={{ borderTop }}>
                <Row
                  item={item}
                  isPale={isWaiting || !!item.bought}
                  onToggle={!isWaiting && onToggle ? () => onToggle(item) : undefined}
                  onClick={onClick && (() => onClick(item))}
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

function SettledRow({ item, children }: { item: PlanItemDTO; children: ReactNode }) {
  const isDropped = item.next === 'dropped'
  return (
    <div className="is-flex is-align-items-center is-size-7 has-text-grey">
      <FontAwesomeIcon
        icon={isDropped ? faTimes : faCheck}
        fixedWidth
        className="mr-2"
        title={isDropped ? 'Убрано' : 'Куплено'}
      />
      <del className="is-flex-grow-1 is-clipped" style={ONE_LINE} title={item.name}>
        {item.name}
      </del>
      <del className="px-2" style={{ flex: 'none' }}>
        {itemAmount(item)}
      </del>
      {children}
    </div>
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
