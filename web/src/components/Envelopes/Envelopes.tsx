import { useEffect, useRef, useState } from 'react'
import dayjs from 'dayjs'
import Select from 'react-select'
import { v4 as uuidv4 } from 'uuid'
import { BucketDTO, MoveDTO } from '@/types'
import { BudgetResult, DEFAULT_BUCKET_ID, EnvelopeMonth } from '@/domain'
import type { CurrencyWeight } from '@/hooks/useBudgetsDomain'
import type { MonthCalendar } from '@/utils/month-calendar'
import {
  convertCurrencyCodeToSymbol,
  convertToLocaleTime,
  convertToUtcTime,
  formatFinancialAmount,
} from '@/utils'
import BudgetProgressBar from './BudgetProgressBar'
import EnvelopeModal from './EnvelopeModal'

interface Props {
  envelopes: EnvelopeMonth[]
  budgets: BudgetResult[] // ОБЩИЙ first, Другое last
  moves: MoveDTO[]
  buckets: BucketDTO[]
  currencies: string[]
  mainCurrency: string // the default currency of a new move
  calendar: MonthCalendar
  month: string
  availableMonths: string[]
  expectationRatio: number | null
  currencyWeights: CurrencyWeight[]
  onMonthSelect: (month: string) => void
  onSave: (move: MoveDTO) => Promise<void>
  onDelete: (id: string) => Promise<void>
  onCurrencyChange: (bucketId: string, currency: string) => Promise<void>
  onPlanChange: (
    bucketId: string,
    currency: string,
    amount: number,
    reason: string,
  ) => Promise<void>
  onTransactionRemove: (id: string) => Promise<void>
}

const money = (amount: number, currency: string, decimals = 0) =>
  `${formatFinancialAmount(amount, decimals)} ${convertCurrencyCodeToSymbol(currency)}`

const needsTransfer = (e: EnvelopeMonth) => e.toTransfer !== null && Math.abs(e.toTransfer) >= 0.005

// ids of the two summary cards; bucket ids are slugs
const TOTAL = ':total'
const REST = ':rest'

export default function Envelopes({
  envelopes,
  budgets,
  moves,
  buckets,
  currencies,
  mainCurrency,
  calendar,
  month,
  availableMonths,
  expectationRatio,
  currencyWeights,
  onMonthSelect,
  onSave,
  onDelete,
  onCurrencyChange,
  onPlanChange,
  onTransactionRemove,
}: Props) {
  const [editing, setEditing] = useState<MoveDTO | null>(null)
  const [openId, setOpenId] = useState('')
  const bucketName = (id: string) => buckets.find((b) => b.id === id)?.name ?? id

  const currentMonth = calendar.currentMonth()
  const wallet = envelopes.find((e) => e.id === DEFAULT_BUCKET_ID)
  const others = envelopes.filter((e) => e.id !== DEFAULT_BUCKET_ID)
  const total = budgets[0]
  const rest = budgets[budgets.length - 1]
  const budgetOf = new Map(budgets.map((b) => [b.bucketId, b]))
  const monthMoves = moves.filter((m) => calendar.monthOf(m.datetime) === month)

  const monthOptions = availableMonths
    .map((m) => ({ value: m, label: dayjs(m).format('MMMM YYYY') }))
    .reverse()

  function startNewMove() {
    setEditing({
      _id: 'move:' + uuidv4(),
      kind: 'move',
      datetime: convertToUtcTime(new Date()),
      bucket_from: DEFAULT_BUCKET_ID,
      bucket_to: '',
      amount: '',
      currency: mainCurrency,
      comment: '',
    })
  }

  function renderEnvelope(e: EnvelopeMonth) {
    const budget = e.plan ? budgetOf.get(e.id) : undefined
    return (
      <Card
        key={e.id}
        name={e.name}
        color={e.color}
        left={e.available}
        leftCurrency={e.currency}
        plan={budget?.amount ?? null}
        spent={budget?.spentAmount ?? e.spent}
        currency={budget?.currency ?? e.currency}
        toTransfer={needsTransfer(e) ? e.toTransfer : null}
        expectationRatio={expectationRatio}
        onClick={() => setOpenId(e.id)}
      />
    )
  }

  function renderBudget(id: string, budget: BudgetResult) {
    return (
      <Card
        name={budget.name}
        color={budget.color}
        left={id === REST ? null : budget.amount - budget.spentAmount}
        leftCurrency={budget.currency}
        plan={id === REST ? null : budget.amount}
        spent={budget.spentAmount}
        currency={budget.currency}
        toTransfer={null}
        expectationRatio={expectationRatio}
        onClick={() => setOpenId(id)}
      />
    )
  }

  const openEnvelope = envelopes.find((e) => e.id === openId) ?? null
  const openBudget =
    openId === TOTAL
      ? total
      : openId === REST
        ? rest
        : openEnvelope
          ? budgetOf.get(openId)
          : undefined

  return (
    <>
      <div className="px-2 pb-1">
        {/* @ts-ignore */}
        <Select
          className="basic-single"
          classNamePrefix="select"
          value={monthOptions.find((option) => option.value === month)}
          // @ts-ignore
          onChange={(option) => option && onMonthSelect(option.value)}
          options={monthOptions}
          isSearchable={false}
        />
      </div>
      <div className="box py-0 px-2" style={{ flex: 1, overflow: 'scroll' }}>
        {month >= currentMonth && wallet && (
          <Transfers
            envelopes={others.filter(needsTransfer)}
            wallet={wallet}
            isForecast={month > currentMonth}
            onSave={onSave}
          />
        )}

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

        {wallet && renderEnvelope(wallet)}
        {total && <div className="mt-5">{renderBudget(TOTAL, total)}</div>}
        {others.filter((e) => e.isCommon).map(renderEnvelope)}
        <div className="mt-5">{others.filter((e) => !e.isCommon).map(renderEnvelope)}</div>
        {rest && rest.transactions.length > 0 && (
          <div className="mt-5">{renderBudget(REST, rest)}</div>
        )}

        {monthMoves.length > 0 && <p className="has-text-grey is-size-7 mt-5">Переносы</p>}
        {monthMoves.map((m) => (
          <div
            key={m._id}
            className="box my-2 py-2 px-2 is-clickable"
            onClick={() => setEditing(m)}
          >
            <div className="is-flex is-justify-content-space-between">
              <span>
                {bucketName(m.bucket_from)} → {bucketName(m.bucket_to)}
              </span>
              <span className="is-size-7">{money(parseFloat(m.amount), m.currency)}</span>
            </div>
            <div className="is-size-7 has-text-grey">
              {calendar.localTime(m.datetime).slice(0, 16)}
              {m.plan && ' · по плану'}
              {m.comment && ` · ${m.comment}`}
            </div>
          </div>
        ))}

        {currencyWeights.length > 0 && (
          <div className="mt-5 mb-2" style={{ fontSize: '0.85rem', color: '#888' }}>
            {currencyWeights.map(({ currency, weight }) => (
              <div key={currency}>
                {currency}: {weight.toFixed(8)}
              </div>
            ))}
          </div>
        )}
      </div>

      {(openEnvelope || openBudget) && (
        <EnvelopeModal
          key={`${openId} ${month}`}
          envelope={openEnvelope}
          budget={openBudget}
          hasPlan={openId !== REST}
          ownCurrency={buckets.find((b) => b.id === openId)?.currency ?? ''}
          currencies={currencies}
          calendar={calendar}
          month={month}
          bucketName={bucketName}
          onClose={() => setOpenId('')}
          onMoveClick={(move) => {
            setOpenId('')
            setEditing(move)
          }}
          onCurrencyChange={onCurrencyChange}
          onPlanChange={onPlanChange}
          onTransactionRemove={onTransactionRemove}
        />
      )}
    </>
  )
}

function Card({
  name,
  color,
  left,
  leftCurrency,
  plan,
  spent,
  currency,
  toTransfer,
  expectationRatio,
  onClick,
}: {
  name: string
  color: string
  left: number | null // null: no plan and no money of its own
  leftCurrency: string
  plan: number | null
  spent: number
  currency: string
  toTransfer: number | null
  expectationRatio: number | null
  onClick: () => void
}) {
  const isNegative = left !== null && left <= -0.5
  return (
    <div className="box my-2 py-0 pr-2 pl-0 is-clickable" onClick={onClick}>
      <div className="is-flex">
        <div style={{ backgroundColor: color, width: 5, borderBottomLeftRadius: 5 }} />
        <div className="is-flex-grow-1 py-2 px-2">
          <div className="is-flex is-justify-content-space-between">
            <span>{name}</span>
            <span
              className="has-text-weight-semibold"
              style={isNegative ? { color: '#8f2626' } : undefined}
            >
              {left !== null && money(left, leftCurrency)}
            </span>
          </div>
          {plan !== null && (
            <div className="py-1">
              <BudgetProgressBar
                totalAmount={plan}
                spentAmount={spent}
                externalRatio={expectationRatio}
              />
            </div>
          )}
          {(plan !== null || Math.abs(spent) >= 0.5) && (
            <div className="is-flex is-justify-content-space-between is-size-7 has-text-grey">
              <span>
                потрачено {money(spent, currency)}
                {plan !== null && ` из ${money(plan, currency)}`}
              </span>
              {toTransfer !== null && (
                <span>
                  {toTransfer > 0 ? 'перевести ' : 'вернуть '}
                  {money(Math.abs(toTransfer), leftCurrency)}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// What to move so that every envelope starts the month with its plan.
function Transfers({
  envelopes,
  wallet,
  isForecast,
  onSave,
}: {
  envelopes: EnvelopeMonth[]
  wallet: EnvelopeMonth
  isForecast: boolean
  onSave: (move: MoveDTO) => Promise<void>
}) {
  const [isSaving, setIsSaving] = useState(false)
  if (envelopes.length === 0) return null

  async function transfer(selected: EnvelopeMonth[]) {
    setIsSaving(true)
    try {
      for (const e of selected) {
        const isTopUp = e.toTransfer! > 0
        await onSave({
          _id: 'move:' + uuidv4(),
          kind: 'move',
          datetime: convertToUtcTime(new Date()),
          bucket_from: isTopUp ? wallet.id : e.id,
          bucket_to: isTopUp ? e.id : wallet.id,
          amount: Math.abs(e.toTransfer!).toFixed(2),
          currency: e.currency,
          comment: '',
          plan: true,
        })
      }
    } finally {
      setIsSaving(false)
    }
  }

  const walletAfter =
    wallet.available - envelopes.reduce((sum, e) => sum + (e.toTransferFromWallet ?? 0), 0)

  return (
    <div className="box my-2 py-2 px-2">
      <p className="has-text-weight-semibold">
        {isForecast ? 'К переводу, прогноз по остаткам на сегодня' : 'К переводу'}
      </p>
      {envelopes.map((e) => (
        <div
          key={e.id}
          className="is-flex is-justify-content-space-between is-align-items-center mt-2"
        >
          <span className="is-size-7">
            {e.toTransfer! > 0 ? `${wallet.name} → ${e.name}` : `${e.name} → ${wallet.name}`}
          </span>
          <span className="is-flex is-align-items-center" style={{ whiteSpace: 'nowrap' }}>
            <span className="is-size-7">{money(Math.abs(e.toTransfer!), e.currency, 2)}</span>
            {!isForecast && (
              <button
                className="button is-small ml-2"
                disabled={isSaving}
                onClick={() => transfer([e])}
              >
                Перевести
              </button>
            )}
          </span>
        </div>
      ))}
      <div className="is-flex is-justify-content-space-between is-align-items-center mt-3">
        <span className="is-size-7 has-text-grey">
          Останется в конверте «{wallet.name}»:{' '}
          <span style={{ whiteSpace: 'nowrap' }}>{money(walletAfter, wallet.currency)}</span>
        </span>
        {!isForecast && envelopes.length > 1 && (
          <button
            className="button is-small is-info ml-2"
            disabled={isSaving}
            onClick={() => transfer(envelopes)}
          >
            Перевести всё
          </button>
        )}
      </div>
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
