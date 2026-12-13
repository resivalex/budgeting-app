import { useEffect, useRef, useState } from 'react'
import dayjs from 'dayjs'
import { v4 as uuidv4 } from 'uuid'
import { BucketDTO, MoveDTO } from '@/types'
import type { EnvelopeBalance } from '@/domain'
import {
  convertCurrencyCodeToSymbol,
  convertToLocaleTime,
  convertToUtcTime,
  formatFinancialAmount,
} from '@/utils'

interface Props {
  envelopes: EnvelopeBalance[]
  moves: MoveDTO[]
  buckets: BucketDTO[]
  currencies: string[]
  mainCurrency: string // the default currency of a new move
  onSave: (move: MoveDTO) => Promise<void>
  onDelete: (id: string) => Promise<void>
  onCurrencyChange: (bucketId: string, currency: string) => Promise<void>
}

const money = (amount: number, currency: string) =>
  `${formatFinancialAmount(amount)} ${convertCurrencyCodeToSymbol(currency)}`

export default function Envelopes({
  envelopes,
  moves,
  buckets,
  currencies,
  mainCurrency,
  onSave,
  onDelete,
  onCurrencyChange,
}: Props) {
  const [editing, setEditing] = useState<MoveDTO | null>(null)
  const [currencyOpen, setCurrencyOpen] = useState('') // bucket id whose currency picker is open
  const bucketName = (id: string) => buckets.find((b) => b.id === id)?.name ?? id
  const firstCommonIndex = envelopes.findIndex((e) => e.isCommon)

  function startNewMove() {
    setEditing({
      _id: 'move:' + uuidv4(),
      kind: 'move',
      datetime: convertToUtcTime(new Date()),
      bucket_from: 'default',
      bucket_to: '',
      amount: '',
      currency: mainCurrency,
      comment: '',
    })
  }

  return (
    <div className="box py-0 px-2">
      <div className="py-2 is-flex is-justify-content-flex-end">
        <button className="button is-small" onClick={startNewMove}>
          + перенос
        </button>
      </div>

      {editing && (
        <MoveForm
          key={editing._id}
          move={editing}
          isNew={!moves.some((m) => m._id === editing._id)}
          buckets={buckets}
          currencies={currencies}
          onSave={async (m) => {
            await onSave(m)
            setEditing(null)
          }}
          onDelete={async (id) => {
            await onDelete(id)
            setEditing(null)
          }}
          onCancel={() => setEditing(null)}
        />
      )}

      {envelopes.map((e, i) => (
        <div key={e.id}>
          {i === firstCommonIndex && <p className="has-text-grey is-size-7 mt-3">Бюджеты</p>}
          <div className="box my-2 py-0 pr-2 pl-0">
            <div className="is-flex">
              <div style={{ backgroundColor: e.color, width: 5, borderBottomLeftRadius: 5 }} />
              <div className="is-flex-grow-1 py-2 px-2">
                <div
                  className="is-flex is-justify-content-space-between is-clickable"
                  onClick={() => setCurrencyOpen(currencyOpen === e.id ? '' : e.id)}
                >
                  <span>{e.name}</span>
                  <span className="has-text-weight-semibold is-size-7">
                    {money(e.balance, e.currency)}
                  </span>
                </div>
                {currencyOpen === e.id && e.accounts.length > 0 && (
                  <p className="is-size-7 has-text-grey mt-2">Счета: {e.accounts.join(', ')}</p>
                )}
                {currencyOpen === e.id && e.accounts.length === 0 && (
                  <div className="is-flex is-align-items-center mt-2">
                    <span className="is-size-7 has-text-grey mr-2">Валюта конверта</span>
                    <div className="select is-small">
                      <select
                        value={buckets.find((b) => b.id === e.id)?.currency ?? ''}
                        onChange={async (ev) => {
                          await onCurrencyChange(e.id, ev.target.value)
                          setCurrencyOpen('')
                        }}
                      >
                        <option value="">по умолчанию: {e.defaultCurrency}</option>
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
            </div>
          </div>
        </div>
      ))}

      <p className="has-text-grey is-size-7 mt-3">Переносы</p>
      {moves.length === 0 && <p className="has-text-grey is-size-7 mb-3">Переносов пока нет</p>}
      {moves.map((m) => (
        <div key={m._id} className="box my-2 py-2 px-2 is-clickable" onClick={() => setEditing(m)}>
          <div className="is-flex is-justify-content-space-between">
            <span>
              {bucketName(m.bucket_from)} → {bucketName(m.bucket_to)}
            </span>
            <span className="is-size-7">{money(parseFloat(m.amount), m.currency)}</span>
          </div>
          <div className="is-size-7 has-text-grey">
            {convertToLocaleTime(m.datetime).slice(0, 16)}
            {m.comment && ` · ${m.comment}`}
          </div>
        </div>
      ))}
    </div>
  )
}

function MoveForm({
  move,
  isNew,
  buckets,
  currencies,
  onSave,
  onDelete,
  onCancel,
}: {
  move: MoveDTO
  isNew: boolean
  buckets: BucketDTO[]
  currencies: string[]
  onSave: (move: MoveDTO) => Promise<void>
  onDelete: (id: string) => Promise<void>
  onCancel: () => void
}) {
  const [draft, setDraft] = useState(move)
  const formRef = useRef<HTMLDivElement>(null)
  // a move is opened from the list far below the form
  useEffect(() => {
    formRef.current?.scrollIntoView({ block: 'nearest' })
  }, [])
  const [localTime, setLocalTime] = useState(
    convertToLocaleTime(move.datetime).replace(' ', 'T').slice(0, 16),
  )
  const amount = parseFloat(draft.amount.replace(',', '.'))
  const isValid =
    draft.bucket_from !== '' &&
    draft.bucket_to !== '' &&
    draft.bucket_from !== draft.bucket_to &&
    amount > 0 &&
    dayjs(localTime).isValid()
  const set = (field: keyof MoveDTO) => (e: { target: { value: string } }) =>
    setDraft({ ...draft, [field]: e.target.value })

  const bucketSelect = (field: 'bucket_from' | 'bucket_to') => (
    <div className="select is-small is-fullwidth">
      <select value={draft[field]} onChange={set(field)}>
        <option value="">—</option>
        {/* a bound envelope gets money only through its accounts */}
        {buckets
          .filter((b) => !b.accounts?.length)
          .map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
      </select>
    </div>
  )

  return (
    <div ref={formRef} className="box my-2 px-2 py-2">
      <label className="label is-small mb-1">Из</label>
      {bucketSelect('bucket_from')}
      <label className="label is-small mt-2 mb-1">В</label>
      {bucketSelect('bucket_to')}
      <label className="label is-small mt-2 mb-1">Сумма</label>
      <div className="field has-addons">
        <div className="control">
          <div className="select is-small">
            <select value={draft.currency} onChange={set('currency')}>
              {currencies.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="control is-expanded">
          <input
            className="input is-small"
            inputMode="decimal"
            value={draft.amount}
            onChange={set('amount')}
          />
        </div>
      </div>
      <label className="label is-small mb-1">Дата и время</label>
      <input
        className="input is-small"
        type="datetime-local"
        value={localTime}
        onChange={(e) => setLocalTime(e.target.value)}
      />
      <label className="label is-small mt-2 mb-1">Комментарий</label>
      <input className="input is-small" value={draft.comment} onChange={set('comment')} />
      <div className="buttons mt-3">
        <button
          className="button is-small is-info"
          disabled={!isValid}
          onClick={() =>
            onSave({ ...draft, amount: amount.toFixed(2), datetime: convertToUtcTime(localTime) })
          }
        >
          Сохранить
        </button>
        {!isNew && (
          <button
            className="button is-small is-danger is-light"
            onClick={() => onDelete(draft._id)}
          >
            Удалить
          </button>
        )}
        <button className="button is-small" onClick={onCancel}>
          Отмена
        </button>
      </div>
    </div>
  )
}
