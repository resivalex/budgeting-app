import type { IncomeKind as Kind } from '@/domain'

interface Props {
  value: Kind | ''
  onChange: (kind: Kind) => void
  onComplete: () => void
}

const kinds: { value: Kind; label: string }[] = [
  { value: 'refund', label: 'Возврат покупки' },
  { value: 'new', label: 'Новые деньги' },
]

export default function IncomeKind({ value, onChange, onComplete }: Props) {
  return (
    <div className="field">
      <div className="is-size-7 has-text-grey">Что это?</div>
      <div className="buttons has-addons mb-0">
        {kinds.map((kind) => (
          <button
            key={kind.value}
            type="button"
            className={`button is-small ${value === kind.value ? 'is-info is-selected' : ''}`}
            aria-pressed={value === kind.value}
            onClick={() => {
              onChange(kind.value)
              onComplete()
            }}
          >
            {kind.label}
          </button>
        ))}
      </div>
    </div>
  )
}
