import { useState } from 'react'
import classNames from 'classnames'
import { convertCurrencyCodeToSymbol, formatFinancialAmount } from '@/utils'
import dayjs from 'dayjs'
import ruLocale from 'dayjs/locale/ru'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faArrowRightLong } from '@fortawesome/free-solid-svg-icons'

dayjs.locale(ruLocale)

export interface PartRow {
  label: string
  detail: string
  category: string
  comment: string
  amount: number
  isDimmed?: boolean
}

// Lower contrast over white looks like a light grey layer on top: paper, text and amounts all turn grey.
const dim = (isDimmed?: boolean) =>
  isDimmed
    ? {
        background: '#fff',
        filter: 'grayscale(1) contrast(0.6) brightness(1.13)',
        margin: '0 -8px',
        padding: '0 8px 4px',
        borderRadius: 4,
      }
    : {}

interface Props {
  category: string
  payee: string
  comment: string
  type: string
  amount: string
  currency: string
  localTime: string
  budgetName: string
  accountFrom: string
  accountTo: string
  storage?: string
  parts?: PartRow[]
}

export default function TransactionContent({
  category,
  payee,
  comment,
  type,
  amount,
  currency,
  localTime,
  budgetName,
  accountFrom,
  accountTo,
  storage,
  parts = [],
}: Props) {
  const [showTime, setShowTime] = useState(false)

  const toggleShowTime = () => {
    setShowTime(!showTime)
  }

  const internalAccount = type === 'income' ? accountTo : accountFrom
  // With reallocations the budget, category and comment of an expense/income belong to its main part row.
  const isSplit = parts.length > 0 && (type === 'income' || type === 'expense')
  const currencySymbol = convertCurrencyCodeToSymbol(currency)

  return (
    <div className="is-flex-grow-1">
      <div className="is-flex is-justify-content-space-between">
        <div>
          {isSplit ? (
            <>
              <div className="has-text-weight-semibold">{internalAccount}</div>
              {payee && <div className="is-size-7 has-text-weight-semibold">{payee}</div>}
            </>
          ) : type === 'income' || type === 'expense' ? (
            <>
              <div className="has-text-weight-semibold">{budgetName || category}</div>
              <div>{internalAccount}</div>
              {budgetName && category && <div className="is-size-7 has-text-grey">{category}</div>}
              {payee && <div className="is-size-7 has-text-weight-semibold">{payee}</div>}
            </>
          ) : (
            <>
              <div className="has-text-weight-semibold">
                {/* @ts-ignore */}
                {accountFrom} <FontAwesomeIcon icon={faArrowRightLong} /> {accountTo}
              </div>
              {category && <div className="is-size-7 has-text-grey">{category}</div>}
            </>
          )}
          {storage && <div className="is-size-7 has-text-grey">{storage}</div>}
          {!isSplit && <div className="is-size-7">{comment}</div>}
        </div>
        <div className="has-text-right">
          <div
            className={classNames('is-size-5', {
              'has-text-success': type === 'income',
              'has-text-danger': type === 'expense',
            })}
            // the total is not the filtered amount once some parts are dimmed
            style={{ whiteSpace: 'nowrap', ...dim(parts.some((p) => p.isDimmed)) }}
            onClick={toggleShowTime}
          >
            {type === 'expense' && '-'}
            {type === 'income' && '+'}
            {formatFinancialAmount(parseFloat(amount), 2)} {currencySymbol}
          </div>
          {showTime && (
            <div className="is-size-7">
              <div className="has-text-grey">{localTime}</div>
            </div>
          )}
        </div>
      </div>
      {parts.map((part, index) => (
        <div
          key={index}
          className="is-flex is-justify-content-space-between mt-1 pt-1"
          style={{ borderTop: '1px solid #eee', ...dim(part.isDimmed) }}
        >
          <div>
            <div className="is-size-7 has-text-weight-semibold">
              {part.label}
              {part.detail && (
                <span className="has-text-grey has-text-weight-normal"> · {part.detail}</span>
              )}
            </div>
            {part.category && <div className="is-size-7 has-text-grey">{part.category}</div>}
            {part.comment && <div className="is-size-7">{part.comment}</div>}
          </div>
          <div className="is-size-7" style={{ whiteSpace: 'nowrap' }}>
            {formatFinancialAmount(part.amount, 2)} {currencySymbol}
          </div>
        </div>
      ))}
    </div>
  )
}
