import { convertCurrencyCodeToSymbol, formatFinancialAmount, TransactionType } from '@/utils'

// '' in from/to stands for the transaction's main budget (expense: from, income: to).
export interface PartDraft {
  from: string
  to: string
  amount: string
  category: string
  comment: string
}

interface SelectOption {
  value: string
  label: string
}

interface Props {
  type: TransactionType
  parts: PartDraft[]
  mainPartAmount: number | null
  currency: string
  budgetOptions: SelectOption[]
  allBucketOptions: SelectOption[]
  categoryOptions: SelectOption[]
  onChange: (parts: PartDraft[]) => void
}

function BucketSelect({
  value,
  options,
  placeholder,
  onChange,
}: {
  value: string
  options: SelectOption[]
  placeholder: string
  onChange: (value: string) => void
}) {
  return (
    <div className="select is-small is-fullwidth mb-1">
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{placeholder}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  )
}

export default function Parts({
  type,
  parts,
  mainPartAmount,
  currency,
  budgetOptions,
  allBucketOptions,
  categoryOptions,
  onChange,
}: Props) {
  const hasMain = type === 'expense' || type === 'income'
  // The side a part assigns its amount to, and the side it takes it from.
  const partSide = type === 'income' ? 'from' : 'to'
  const mainSide = type === 'income' ? 'to' : 'from'

  const update = (index: number, patch: Partial<PartDraft>) =>
    onChange(parts.map((p, i) => (i === index ? { ...p, ...patch } : p)))

  return (
    <div className="field">
      <div className="is-size-7 has-text-grey">Части</div>
      {hasMain && parts.length > 0 && mainPartAmount !== null && (
        <div className="is-size-7 mb-1">
          Основная часть: {formatFinancialAmount(mainPartAmount, 2)}{' '}
          {convertCurrencyCodeToSymbol(currency)}
        </div>
      )}
      {parts.map((part, index) => (
        <div key={index} className="box p-2 mb-2">
          <div className="is-flex is-align-items-center mb-1">
            <input
              className="input is-small"
              inputMode="decimal"
              placeholder="Сумма"
              value={part.amount}
              onChange={(e) => update(index, { amount: e.target.value.replace(',', '.') })}
            />
            <button
              type="button"
              className="delete ml-2"
              aria-label="Удалить часть"
              onClick={() => onChange(parts.filter((_, i) => i !== index))}
            />
          </div>
          {hasMain ? (
            <>
              <BucketSelect
                value={part[partSide]}
                options={budgetOptions}
                placeholder="Бюджет части"
                onChange={(value) => update(index, { [partSide]: value })}
              />
              <BucketSelect
                value={part[mainSide]}
                options={allBucketOptions}
                placeholder="Вместо основного: нет"
                onChange={(value) => update(index, { [mainSide]: value })}
              />
            </>
          ) : (
            <>
              <BucketSelect
                value={part.from}
                options={allBucketOptions}
                placeholder="Откуда"
                onChange={(from) => update(index, { from })}
              />
              <BucketSelect
                value={part.to}
                options={allBucketOptions}
                placeholder="Куда"
                onChange={(to) => update(index, { to })}
              />
            </>
          )}
          <input
            className="input is-small mb-1"
            list="part-categories"
            placeholder="Категория"
            value={part.category}
            onChange={(e) => update(index, { category: e.target.value })}
          />
          <input
            className="input is-small"
            placeholder="Комментарий"
            value={part.comment}
            onChange={(e) => update(index, { comment: e.target.value })}
          />
        </div>
      ))}
      <datalist id="part-categories">
        {categoryOptions.map((o) => (
          <option key={o.value} value={o.value} />
        ))}
      </datalist>
      <button
        type="button"
        className="button is-small"
        onClick={() =>
          onChange([...parts, { from: '', to: '', amount: '', category: '', comment: '' }])
        }
      >
        + часть
      </button>
    </div>
  )
}
