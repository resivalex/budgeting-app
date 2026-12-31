import { type ReactNode, useEffect, useRef, useState } from 'react'
import dayjs from 'dayjs'
import Select from 'react-select'
import { v4 as uuidv4 } from 'uuid'
import { BucketDTO, MoveDTO, PlanItemDTO } from '@/types'
import {
  BudgetResult,
  DEFAULT_BUCKET_ID,
  EnvelopeMonth,
  isPlannable,
  MonthSpending,
  PlanBudget,
} from '@/domain'
import type { CurrencyWeight } from '@/hooks/useBudgetsDomain'
import type { MonthCalendar } from '@/utils/month-calendar'
import { convertCurrencyCodeToSymbol, formatFinancialAmount } from '@/utils'
import BudgetProgressBar, {
  JAR_COLOR,
  OVER_COLOR,
  PLAN_COLOR,
  TodayMark,
} from './BudgetProgressBar'
import EnvelopeModal from './EnvelopeModal'

interface Props {
  envelopes: EnvelopeMonth[]
  budgets: BudgetResult[] // ОБЩИЙ first, Другое last
  spending: MonthSpending | null // null: no rates for the month yet
  moves: MoveDTO[]
  planBudgets: PlanBudget[]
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
    topUp: boolean,
    reason: string,
  ) => Promise<void>
  onTransactionRemove: (id: string) => Promise<void>
  onItemsSave: (items: PlanItemDTO[]) => Promise<void>
}

const money = (amount: number, currency: string, decimals = 0) =>
  `${formatFinancialAmount(amount, decimals)} ${convertCurrencyCodeToSymbol(currency)}`

const needsTransfer = (e: EnvelopeMonth) => e.toTransfer !== null && Math.abs(e.toTransfer) >= 0.005

// ids of the two cards that are not envelopes; bucket ids are slugs
const TOTAL = ':total'
const REST = ':rest'

export default function Envelopes({
  envelopes,
  budgets,
  spending,
  moves,
  planBudgets,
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
  onItemsSave,
}: Props) {
  const [editing, setEditing] = useState<MoveDTO | null>(null)
  const [openId, setOpenId] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const bucketName = (id: string) => buckets.find((b) => b.id === id)?.name ?? id

  const currentMonth = calendar.currentMonth()
  const wallet = envelopes.find((e) => e.id === DEFAULT_BUCKET_ID)
  const others = envelopes.filter((e) => e.id !== DEFAULT_BUCKET_ID)
  const total = budgets[0]
  const rest = budgets[budgets.length - 1]
  const budgetOf = new Map(budgets.map((b) => [b.bucketId, b]))
  const pending = month >= currentMonth ? others.filter(needsTransfer) : []
  const isForecast = month > currentMonth
  const planned = others.filter((e) => e.allocated !== null)
  const planTotal = planned.reduce((sum, e) => sum + e.allocated!, 0) // in the wallet's currency
  // common envelopes first within a group
  const cards = [...others.filter((e) => e.isCommon), ...others.filter((e) => !e.isCommon)]
  const inGroup = (group: string) =>
    cards.filter((e) => (spending?.envelopes.get(e.id)?.group ?? 'none') === group)

  const monthOptions = availableMonths
    .map((m) => ({ value: m, label: dayjs(m).format('MMMM YYYY') }))
    .reverse()

  function startNewMove() {
    setEditing({
      _id: 'move:' + uuidv4(),
      kind: 'move',
      month,
      bucket_from: DEFAULT_BUCKET_ID,
      bucket_to: '',
      amount: '',
      currency: mainCurrency,
      comment: '',
    })
  }

  // Transfers that bring the envelopes to their plans.
  async function transfer(selected: EnvelopeMonth[]) {
    setIsSaving(true)
    try {
      for (const e of selected) {
        const isTopUp = e.toTransfer! > 0
        await onSave({
          _id: 'move:' + uuidv4(),
          kind: 'move',
          month,
          bucket_from: isTopUp ? DEFAULT_BUCKET_ID : e.id,
          bucket_to: isTopUp ? e.id : DEFAULT_BUCKET_ID,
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

  function renderEnvelope(e: EnvelopeMonth) {
    const budget = e.plan ? budgetOf.get(e.id) : undefined
    // the money is shown in the plan's currency when there is a plan
    const [rate, currency] = budget && e.planRate ? [e.planRate, budget.currency] : [1, e.currency]
    const own = spending?.envelopes.get(e.id)
    return (
      <Card
        key={e.id}
        name={e.name}
        color={e.color}
        left={e.available / rate}
        leftCurrency={currency}
        hasLeftLabel={isPlannable(e)}
        flows={e.isTopUp ? jarFlows(e, rate) : undefined}
        plan={budget ? (own?.total ?? budget.amount) : null}
        spent={budget?.spentAmount ?? e.spent}
        barColor={e.isTopUp ? JAR_COLOR : PLAN_COLOR}
        isUnplanned={!budget && own?.group === 'over'}
        currency={budget?.currency ?? e.currency}
        movement={
          e.id === DEFAULT_BUCKET_ID
            ? walletMovement(e, others.some(needsTransfer) ? null : planTotal)
            : movement(e, currency, rate)
        }
        expectationRatio={e.isTopUp ? null : expectationRatio}
        onClick={() => setOpenId(e.id)}
      >
        {pending.includes(e) && (
          <TransferLine
            envelope={e}
            isDisabled={isSaving}
            onTransfer={isForecast ? null : () => transfer([e])}
          />
        )}
      </Card>
    )
  }

  function renderGroup(title: string, group: string, amount: string | null = null) {
    const selected = inGroup(group)
    if (selected.length === 0) return null
    const left = selected.reduce((sum, e) => sum + (spending?.envelopes.get(e.id)?.left ?? 0), 0)
    return (
      <div className="mt-5">
        <div className="px-2 is-flex is-justify-content-space-between has-text-grey">
          <span>{title}</span>
          <span>{amount ?? (spending && `осталось ${money(left, spending.currency)}`)}</span>
        </div>
        {selected.map(renderEnvelope)}
      </div>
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
        {spending && (
          <SpendingSummary
            spending={spending}
            month={month}
            todayRatio={expectationRatio}
            onClick={() => setOpenId(TOTAL)}
          />
        )}
        {!spending && planned.length > 0 && wallet && (
          <div className="pt-2 px-2 is-flex is-justify-content-space-between">
            <span>Распределено на {dayjs(month).format('MMMM')}</span>
            <span className="has-text-weight-semibold">{money(planTotal, wallet.currency)}</span>
          </div>
        )}
        {pending.length > 0 && wallet && (
          <div className="box my-2 py-2 px-2 is-flex is-justify-content-space-between is-align-items-center">
            <div>
              <div>Конвертов к переводу: {pending.length}</div>
              <div className="is-size-7 has-text-grey">
                {isForecast && 'Прогноз по остаткам на сегодня. '}В конверте «{wallet.name}»
                останется{' '}
                <span style={{ whiteSpace: 'nowrap' }}>
                  {money(
                    wallet.available -
                      pending.reduce((sum, e) => sum + (e.toTransferFromWallet ?? 0), 0),
                    wallet.currency,
                  )}
                </span>
              </div>
            </div>
            {!isForecast && (
              <button
                className="button is-small is-info ml-2"
                disabled={isSaving}
                onClick={() => transfer(pending)}
              >
                Перевести всё
              </button>
            )}
          </div>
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
        {spending && (
          <>
            {renderGroup('Сверх плана', 'over', money(spending.over, spending.currency))}
            {renderGroup('В пределах плана', 'plan')}
            {renderGroup('Кубышки', 'jar')}
          </>
        )}
        {renderGroup('Без плана', 'none', '')}
        {rest && rest.transactions.length > 0 && (
          <div className="mt-5">
            <Card
              name={rest.name}
              color={rest.color}
              left={null}
              leftCurrency={rest.currency}
              plan={null}
              spent={rest.spentAmount}
              currency={rest.currency}
              expectationRatio={expectationRatio}
              onClick={() => setOpenId(REST)}
            />
          </div>
        )}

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
          planBudget={planBudgets.find((b) => b.envelope.id === openId)}
          onItemsSave={onItemsSave}
        />
      )}
    </>
  )
}

// How much of the month's spending came from the plan, from the jars and from nowhere.
function SpendingSummary({
  spending: s,
  month,
  todayRatio,
  onClick,
}: {
  spending: MonthSpending
  month: string
  todayRatio: number | null
  onClick: () => void
}) {
  const sum = (amount: number) => money(amount, s.currency)
  const parts = [
    { name: 'Траты в пределах плана', color: PLAN_COLOR, amount: s.fromPlan, note: '' },
    { name: 'Отложено в кубышки', color: JAR_COLOR, amount: s.setAside, note: '' },
    {
      name: 'Сверх плана',
      color: OVER_COLOR,
      amount: s.over,
      note: s.overItems.map((i) => `${i.name} ${sum(i.amount)}`).join(', '),
    },
  ]
  // The bar is the plan of the month.
  const isExceeded = s.planFree <= -0.5
  const whole = Math.max(
    s.planTotal,
    parts.reduce((all, p) => all + Math.max(p.amount, 0), 0),
  )
  const hasMark = todayRatio !== null && !isExceeded && s.planTotal > 0
  return (
    <div className="box my-2 py-2 px-3 is-clickable" onClick={onClick}>
      <div className="is-flex is-justify-content-space-between is-align-items-baseline">
        <span>Израсходовано за {dayjs(month).format('MMMM')}</span>
        <span className="is-size-5 has-text-weight-semibold">{sum(s.spent)}</span>
      </div>
      <div className="my-2" style={{ position: 'relative' }}>
        <div
          className="is-flex"
          style={{ height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: '#edf4ff' }}
        >
          {whole > 0 &&
            parts.map((p) => (
              <div
                key={p.name}
                style={{
                  width: `${(Math.max(p.amount, 0) / whole) * 100}%`,
                  backgroundColor: p.color,
                }}
              />
            ))}
        </div>
        {hasMark && <TodayMark $left={todayRatio} />}
      </div>
      <div className="is-flex is-justify-content-space-between is-size-7 has-text-grey">
        <span>
          {!isSeen(s.planTotal)
            ? 'планов нет'
            : isExceeded
              ? `план ${sum(s.planTotal)} превышен на ${sum(-s.planFree)}`
              : `по плану свободно ${sum(s.planFree)} из ${sum(s.planTotal)}`}
        </span>
        {hasMark && <span>| сегодня</span>}
      </div>
      {parts.map((p) => (
        <div key={p.name} className="is-flex mt-1">
          <div
            className="mr-2"
            style={{
              flex: 'none',
              width: 9,
              height: 9,
              marginTop: 8,
              borderRadius: '50%',
              backgroundColor: p.color,
            }}
          />
          <div className="is-flex-grow-1">
            <div className="is-flex is-justify-content-space-between">
              <span>{p.name}</span>
              <span className="has-text-weight-semibold">{sum(p.amount)}</span>
            </div>
            {p.note && <div className="is-size-7 has-text-grey">{p.note}</div>}
          </div>
        </div>
      ))}
      {(isSeen(s.jarsSpent) || isSeen(s.jarsLeft)) && (
        <div
          className="mt-2 pt-1 is-size-7 has-text-grey"
          style={{ borderTop: '1px solid #ededed' }}
        >
          Отдельно: куплено из кубышек {sum(s.jarsSpent)}, осталось {sum(s.jarsLeft)}
        </div>
      )}
    </div>
  )
}

function Card({
  name,
  color,
  left,
  leftCurrency,
  hasLeftLabel = false,
  flows,
  plan,
  spent,
  currency,
  barColor,
  isUnplanned = false,
  movement = null,
  expectationRatio,
  onClick,
  children,
}: {
  name: string
  color: string
  left: number | null // null: no plan and no money of its own
  leftCurrency: string
  hasLeftLabel?: boolean // the wallet and envelopes bound to accounts are just money
  flows?: [label: string, amount: string][] // a piggy bank: they add up to `left`
  plan: number | null
  spent: number
  currency: string
  barColor?: string
  isUnplanned?: boolean // money was spent, but there is no plan
  movement?: string | null
  expectationRatio: number | null
  onClick: () => void
  children?: ReactNode
}) {
  const isNegative = left !== null && left <= -0.5
  const hasBar = plan !== null && (isSeen(plan) || isSeen(spent)) // a zero plan with no spending says nothing
  return (
    <div className="box my-2 py-0 pr-2 pl-0 is-clickable" onClick={onClick}>
      <div className="is-flex">
        <div style={{ backgroundColor: color, width: 5, borderBottomLeftRadius: 5 }} />
        <div className="is-flex-grow-1 py-2 px-2">
          <div className="is-flex is-justify-content-space-between">
            <span>{name}</span>
            {left !== null && (
              <span>
                {hasLeftLabel && (
                  <span className="is-size-7 has-text-grey">
                    {isNegative ? 'не хватает ' : 'осталось '}
                  </span>
                )}
                <span
                  className="has-text-weight-semibold"
                  style={isNegative ? { color: '#8f2626' } : undefined}
                >
                  {money(hasLeftLabel && isNegative ? -left : left, leftCurrency)}
                </span>
              </span>
            )}
          </div>
          {hasBar && (
            <div className="py-1">
              <BudgetProgressBar
                totalAmount={plan!}
                spentAmount={spent}
                externalRatio={expectationRatio}
                color={barColor}
              />
            </div>
          )}
          {flows && flows.length > 0 && (
            <div className="is-flex is-justify-content-space-between">
              {flows.map(([label, amount], i) => (
                <div key={label} className={i === flows.length - 1 ? 'has-text-right' : ''}>
                  <div className="is-size-7 has-text-grey">{label}</div>
                  <div className="is-size-7">{amount}</div>
                </div>
              ))}
            </div>
          )}
          {!flows && (hasBar || isSeen(spent)) && (
            <div className="is-size-7 has-text-grey">
              {spent <= -0.5
                ? `возвраты больше трат на ${money(-spent, currency)}`
                : `потрачено ${plan === null ? money(spent, currency) : `${formatFinancialAmount(spent)} из ${money(plan, currency)}`}`}
              {isUnplanned && ' · плана нет'}
            </div>
          )}
          {movement && (
            <div className="is-size-7 has-text-grey" style={{ whiteSpace: 'pre-line' }}>
              {movement}
            </div>
          )}
          {children}
        </div>
      </div>
    </div>
  )
}

const isSeen = (amount: number) => Math.abs(amount) >= 0.5
const signed = (amount: number) =>
  `${amount >= 0.5 ? '+' : ''}${formatFinancialAmount(isSeen(amount) ? amount : 0)}`

// was + came − spent = left; empty when the piggy bank is empty and untouched.
// Spent is what left this envelope: a purchase paid from another one is only in its window.
function jarFlows(e: EnvelopeMonth, rate: number): [string, string][] {
  const [was, came, spent] = [e.opening, e.planned + e.moved + e.income, e.spent].map(
    (amount) => amount / rate,
  )
  if (![was, came, spent].some(isSeen)) return []
  return [
    ['было', formatFinancialAmount(isSeen(was) ? was : 0)],
    [came <= -0.5 ? 'ушло' : 'пришло', signed(came)],
    ['потрачено', signed(-spent)],
  ]
}

// Moves that the plan and the spending don't explain; null when there are none.
function movement(e: EnvelopeMonth, currency: string, rate: number): string | null {
  if (e.isTopUp || !isSeen(e.moved / rate)) return null // a piggy bank: see jarFlows
  return `переносы ${signed(e.moved / rate)} ${convertCurrencyCodeToSymbol(currency)}`
}

// Transfers by plan also close the debts of earlier months or take their leftovers into account,
// so they differ from the plan. planTotal is null while some transfers are not made yet.
function walletMovement(e: EnvelopeMonth, planTotal: number | null): string | null {
  const lines: string[] = []
  const transferred = Math.round(-e.planned)
  if (transferred < 0) lines.push(`возвращено из конвертов ${money(-transferred, e.currency)}`)
  if (transferred > 0) {
    const plan = planTotal === null ? transferred : Math.round(planTotal)
    const debts = transferred - plan // of rounded numbers, so that the line adds up
    const parts = `: план ${money(plan, e.currency)} ${debts > 0 ? '+ долги' : '− остатки'} прошлых месяцев ${money(Math.abs(debts), e.currency)}`
    lines.push(`переведено в конверты ${money(transferred, e.currency)}${debts === 0 ? '' : parts}`)
  }
  return [...lines, movement(e, e.currency, 1)].filter(Boolean).join('\n') || null
}

// What to move so that the envelope starts the month with its plan.
function TransferLine({
  envelope: e,
  isDisabled,
  onTransfer,
}: {
  envelope: EnvelopeMonth
  isDisabled: boolean
  onTransfer: (() => void) | null // null: a forecast
}) {
  const text = `${e.toTransfer! > 0 ? 'Перевести' : 'Вернуть'} ${money(Math.abs(e.toTransfer!), e.currency, 2)}`
  if (!onTransfer) return <div className="is-size-7 has-text-grey">{text}</div>
  return (
    <button
      className="button is-small mt-1"
      disabled={isDisabled}
      onClick={(event) => {
        event.stopPropagation() // the card itself opens the window
        onTransfer()
      }}
    >
      {text}
    </button>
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
  // a move is opened from the window of a card that may be far below the form
  useEffect(() => {
    formRef.current?.scrollIntoView({ block: 'nearest' })
  }, [])
  const amount = parseFloat(draft.amount.replace(',', '.'))
  const isValid =
    draft.bucket_from !== '' &&
    draft.bucket_to !== '' &&
    draft.bucket_from !== draft.bucket_to &&
    amount > 0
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
      <label className="label is-small mb-1">Месяц</label>
      <p className="is-size-7">{dayjs(move.month).format('MMMM YYYY')}</p>
      <label className="label is-small mt-2 mb-1">Комментарий</label>
      <input className="input is-small" value={draft.comment} onChange={set('comment')} />
      <div className="buttons mt-3">
        <button
          className="button is-small is-info"
          disabled={!isValid}
          onClick={() => onSave({ ...draft, amount: amount.toFixed(2) })}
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
