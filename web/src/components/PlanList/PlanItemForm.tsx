import { type ReactNode, useState } from 'react'
import dayjs from 'dayjs'
import { BucketDTO, PlanItemDTO, PlanListDTO } from '@/types'

interface Props {
  item: PlanItemDTO
  isNew: boolean
  isReadOnly: boolean
  planList: PlanListDTO
  buckets: BucketDTO[]
  currencies: string[]
  months: string[] // where the item can be; '' — put off
  onSave: (item: PlanItemDTO) => Promise<void>
  onDelete: () => Promise<void>
  onClose: () => void
}

export default function PlanItemForm({
  item,
  isNew,
  isReadOnly,
  planList,
  buckets,
  currencies,
  months,
  onSave,
  onDelete,
  onClose,
}: Props) {
  const [draft, setDraft] = useState(item)
  const [isSaving, setIsSaving] = useState(false)
  const amount = parseFloat(draft.amount.replace(',', '.'))
  // a name that is not in the setting any more stays as it is
  const authors = [...new Set([...planList.authors, item.author])].filter(Boolean)
  const isValid = draft.name.trim() !== '' && draft.bucket !== '' && amount >= 0
  const set = (field: keyof PlanItemDTO) => (e: { target: { value: string } }) =>
    setDraft({ ...draft, [field]: e.target.value })

  async function run(action: () => Promise<void>) {
    setIsSaving(true)
    try {
      await action()
      onClose()
    } finally {
      setIsSaving(false)
    }
  }

  function save() {
    const { repeats, ...rest } = draft
    return onSave({
      ...rest,
      name: draft.name.trim(),
      comment: draft.comment.trim(),
      amount: amount.toFixed(2),
      // a put-off item belongs to no month, so it can't repeat
      ...(repeats && draft.month ? { repeats } : {}),
    })
  }

  const select = (
    field: 'bucket' | 'person' | 'currency' | 'month',
    options: [string, string][],
  ) => (
    <div className="select is-small is-fullwidth">
      <select value={draft[field]} onChange={set(field)}>
        {options.map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
    </div>
  )

  return (
    <div className="modal is-active">
      <div className="modal-background" onClick={onClose}></div>
      <div className="modal-card p-2">
        <header className="modal-card-head p-3">
          <p className="modal-card-title">{item.name ? 'Строка списка' : 'Новая строка'}</p>
          <button className="delete" onClick={onClose} aria-label="close"></button>
        </header>
        <section className="modal-card-body p-3">
          <fieldset disabled={isReadOnly}>
            <Field label="Название">
              <input className="input is-small" value={draft.name} onChange={set('name')} />
            </Field>
            <Field label="Бюджет">
              {select('bucket', [
                ['', '—'],
                ...buckets.map((b): [string, string] => [b.id, b.name]),
              ])}
            </Field>
            <Field label="Сумма">
              <div className="is-flex">
                <div style={{ flex: 'none' }}>
                  {select(
                    'currency',
                    currencies.map((c) => [c, c]),
                  )}
                </div>
                <input
                  className="input is-small ml-2"
                  inputMode="decimal"
                  aria-label="Сумма"
                  value={draft.amount}
                  onChange={set('amount')}
                />
              </div>
            </Field>
            {authors.length > 0 && (
              <Field label="Кто предложил сумму">
                {authors.map((a) => (
                  <label key={a} className="radio is-size-7 py-1 mr-4">
                    <input
                      type="radio"
                      name="author"
                      className="mr-2"
                      checked={draft.author === a}
                      onChange={() => setDraft({ ...draft, author: a })}
                    />
                    {a}
                  </label>
                ))}
              </Field>
            )}
            {planList.people.length > 0 && (
              <Field label="Для кого">
                {select(
                  'person',
                  [...new Set([...planList.people, draft.person])].map((p) => [p, p || '—']),
                )}
              </Field>
            )}
            <Field label="Месяц">
              {select(
                'month',
                months.map((m) => [m, m ? dayjs(m).format('MMMM YYYY') : 'Отложенное']),
              )}
            </Field>
            <Field label="Комментарий">
              <input className="input is-small" value={draft.comment} onChange={set('comment')} />
            </Field>
            {draft.month !== '' && (
              <label className="checkbox is-size-7">
                <input
                  type="checkbox"
                  className="mr-2"
                  checked={!!draft.repeats}
                  onChange={(e) => {
                    const { repeats: _repeats, ...rest } = draft
                    setDraft(e.target.checked ? { ...rest, repeats: true } : rest)
                  }}
                />
                Каждый месяц
              </label>
            )}
          </fieldset>
          {!isReadOnly && (
            <div className="buttons mt-3">
              <button
                className="button is-small is-info"
                disabled={!isValid || isSaving}
                onClick={() => run(save)}
              >
                Сохранить
              </button>
              {!isNew && (
                <button
                  className="button is-small is-danger is-light"
                  disabled={isSaving}
                  onClick={() => run(onDelete)}
                >
                  Удалить
                </button>
              )}
              <button className="button is-small" onClick={onClose}>
                Отмена
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="mb-2">
      <div className="label is-small mb-1">{label}</div>
      {children}
    </div>
  )
}
