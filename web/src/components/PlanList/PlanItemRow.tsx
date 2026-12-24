import { PlanItemDTO } from '@/types'
import { convertCurrencyCodeToSymbol, formatFinancialAmount } from '@/utils'

export const itemAmount = ({ amount, currency }: PlanItemDTO) =>
  `${formatFinancialAmount(parseFloat(amount), 0)} ${convertCurrencyCodeToSymbol(currency)}`

interface Props {
  item: PlanItemDTO
  onToggle?: () => void // absent: a put-off item, there is nothing to tick
  onAuthorClick?: () => void // absent: read-only
  onClick?: () => void
}

export default function PlanItemRow({ item, onToggle, onAuthorClick, onClick }: Props) {
  const details = [item.person, item.repeats && 'каждый месяц', item.comment].filter(Boolean)
  return (
    <div className="is-flex py-2 px-2" style={{ borderTop: '1px solid #f0f0f0' }}>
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
        <div className={item.bought ? 'has-text-grey' : ''}>{item.name}</div>
        <div className="is-size-7 has-text-grey">{details.join(' · ')}</div>
      </div>
      <div className="has-text-right pl-2" style={{ flex: 'none' }}>
        <div className={item.bought ? 'has-text-grey' : ''}>{itemAmount(item)}</div>
        {item.author &&
          (onAuthorClick ? (
            <button
              className="button is-small is-light mt-1"
              aria-label={`Сумму предложил: ${item.author}. Сменить`}
              onClick={onAuthorClick}
            >
              {item.author}
            </button>
          ) : (
            <span className="is-size-7 has-text-grey">{item.author}</span>
          ))}
      </div>
    </div>
  )
}
