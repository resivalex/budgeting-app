import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import dayjs from 'dayjs'
import { MoveDTO, PlanItemDTO, TransactionDTO } from '@/types'
import {
  BudgetResult,
  DEFAULT_BUCKET_ID,
  EnvelopeMonth,
  EnvelopeOperation,
  isPlannable,
  PlanBudget,
  toggleBought,
} from '@/domain'
import type { MonthCalendar } from '@/utils/month-calendar'
import { convertCurrencyCodeToSymbol, formatFinancialAmount } from '@/utils'
import TransactionTile from '../Transactions/Transaction/TransactionTile'
import TransactionInfoModal from '../Transactions/TransactionInfoModal'
import PlanItemRows from '../PlanList/PlanItemRows'

type Section = 'operations' | 'plan' | 'about'

interface Props {
  envelope: EnvelopeMonth | null // null: ОБЩИЙ or Другое, which are only budgets
  budget?: BudgetResult
  hasPlan: boolean // false: Другое
  ownCurrency: string // '' when the envelope uses the default one
  currencies: string[]
  calendar: MonthCalendar
  month: string
  bucketName: (id: string) => string
  onClose: () => void
  onMoveClick: (move: MoveDTO) => void
  onCurrencyChange: (bucketId: string, currency: string) => Promise<void>
  onPlanChange: (
    bucketId: string,
    currency: string,
    amount: number,
    topUp: boolean,
    reason: string,
  ) => Promise<void>
  onTransactionRemove: (id: string) => Promise<void>
  planBudget?: PlanBudget // the list of this envelope and month
  onItemsSave: (items: PlanItemDTO[]) => Promise<void>
}

const money = (amount: number, currency: string) =>
  `${formatFinancialAmount(amount, 2)} ${convertCurrencyCodeToSymbol(currency)}`
const signed = (amount: number, currency: string) =>
  `${amount > 0 ? '+' : ''}${money(amount, currency)}`

export default function EnvelopeModal(props: Props) {
  const { envelope, budget, calendar, month, onClose, onMoveClick, onTransactionRemove } = props
  const [section, setSection] = useState<Section>('operations')

  const sections: { id: Section; title: string }[] = [
    { id: 'operations', title: 'Операции' },
    ...(envelope && isPlannable(envelope) ? [{ id: 'plan' as const, title: 'План' }] : []),
    ...(envelope ? [{ id: 'about' as const, title: 'О конверте' }] : []),
  ]
  const operations: EnvelopeOperation[] =
    envelope?.operations ??
    (budget?.transactions ?? [])
      .map((t) => ({ id: t._id, datetime: t.datetime, amount: 0, transaction: t }))
      .sort((a, b) => b.datetime.localeCompare(a.datetime))

  return (
    <div className="modal is-active">
      <div className="modal-background" onClick={onClose}></div>
      <div className="modal-card p-2">
        <header className="modal-card-head p-3">
          <p className="modal-card-title">
            {envelope?.name ?? budget?.name}
            <span className="is-size-7 has-text-grey ml-2">{dayjs(month).format('MMMM YYYY')}</span>
          </p>
          <button className="delete" onClick={onClose} aria-label="close"></button>
        </header>
        <section className="modal-card-body p-3">
          {sections.length > 1 && (
            <div className="buttons has-addons mb-3">
              {sections.map(({ id, title }) => (
                <button
                  key={id}
                  className={`button is-small ${section === id ? 'is-info is-selected' : ''}`}
                  aria-pressed={section === id}
                  onClick={() => setSection(id)}
                >
                  {title}
                </button>
              ))}
            </div>
          )}
          {section === 'operations' && (
            <>
              {envelope ? (
                <Balance envelope={envelope} />
              ) : (
                budget && (
                  <Rows
                    rows={
                      props.hasPlan
                        ? [
                            ['План', money(budget.amount, budget.currency)],
                            ['Потрачено', money(budget.spentAmount, budget.currency)],
                            [
                              'Осталось',
                              money(budget.amount - budget.spentAmount, budget.currency),
                            ],
                          ]
                        : [['Потрачено', money(budget.spentAmount, budget.currency)]]
                    }
                  />
                )
              )}
              <Operations
                operations={operations}
                envelopeId={envelope?.id ?? null}
                currency={envelope?.currency ?? ''}
                calendar={calendar}
                bucketName={props.bucketName}
                onMoveClick={onMoveClick}
                onRemove={onTransactionRemove}
              />
            </>
          )}
          {section === 'plan' && envelope && <Plan {...props} envelope={envelope} />}
          {section === 'about' && envelope && <About {...props} envelope={envelope} />}
        </section>
      </div>
    </div>
  )
}

function Rows({ rows }: { rows: [string, string][] }) {
  return (
    <div className="mb-3">
      {rows.map(([label, value], i) => (
        <div
          key={label}
          className={`is-flex is-justify-content-space-between ${i === rows.length - 1 ? 'has-text-weight-semibold' : ''}`}
        >
          <span>{label}</span>
          <span>{value}</span>
        </div>
      ))}
    </div>
  )
}

// How the available amount adds up; zero lines are left out.
function Balance({ envelope: e }: { envelope: EnvelopeMonth }) {
  const isShort = isPlannable(e) && e.available <= -0.005
  const flows: [string, number][] = [
    // on a bound account any income is just money that came
    [e.accounts.length > 0 ? 'Поступления' : 'Новые деньги', e.income],
    ['По плану', e.planned],
    ['Переносы', e.moved],
    ['Потрачено', -e.spent],
    ['Курсовая разница', e.exchange],
  ]
  return (
    <Rows
      rows={[
        ['Было на начало месяца', money(e.opening, e.currency)],
        ...flows
          .filter(([, amount]) => Math.abs(amount) >= 0.005)
          .map(([label, amount]): [string, string] => [label, signed(amount, e.currency)]),
        [
          isShort ? 'Не хватает' : 'Осталось',
          money(isShort ? -e.available : e.available, e.currency),
        ],
      ]}
    />
  )
}

// Only the other side of the move: the window already names this one.
function moveTitle(move: MoveDTO, envelopeId: string | null, bucketName: (id: string) => string) {
  const isIncoming = move.bucket_to === envelopeId
  const other = isIncoming ? move.bucket_from : move.bucket_to
  if (other === DEFAULT_BUCKET_ID) return isIncoming ? 'Из Кошелька' : 'В Кошелёк'
  if (envelopeId === DEFAULT_BUCKET_ID) return bucketName(other)
  return `${isIncoming ? 'Из' : 'В'} «${bucketName(other)}»`
}

// Days are cut by the zone of the month, so a record of this month never shows a date of another one.
function Operations({
  operations,
  envelopeId,
  currency,
  calendar,
  bucketName,
  onMoveClick,
  onRemove,
}: {
  operations: EnvelopeOperation[]
  envelopeId: string | null // null: only a budget
  currency: string
  calendar: MonthCalendar
  bucketName: (id: string) => string
  onMoveClick: (move: MoveDTO) => void
  onRemove: (id: string) => Promise<void>
}) {
  const navigate = useNavigate()
  const [focused, setFocused] = useState<TransactionDTO | null>(null)

  if (operations.length === 0) return <p className="has-text-grey">Операций нет</p>

  // moves have no day: they act from the start of the month
  const dayOf = (o: EnvelopeOperation) =>
    o.transaction ? calendar.localTime(o.transaction.datetime).slice(0, 10) : ''

  return (
    <>
      {operations.map((o, i) => (
        <div key={o.id}>
          {(i === 0 || dayOf(operations[i - 1]) !== dayOf(o)) && (
            <div className="has-text-weight-semibold py-1 px-3" style={{ background: '#f3f3f3' }}>
              {o.transaction ? dayjs(dayOf(o)).format('D MMMM, dddd') : 'Начало месяца'}
            </div>
          )}
          {o.transaction && (
            // paid from another envelope: counted in the budget, this envelope is untouched
            <div style={envelopeId && o.amount === 0 ? { opacity: 0.5 } : undefined}>
              <TransactionTile
                t={o.transaction}
                highlight={{ bucketId: envelopeId ?? undefined }}
                onDimensionsChange={() => {}}
                onLongPress={() => setFocused(o.transaction!)}
              />
            </div>
          )}
          {o.move && (
            <div
              className="box m-0 is-flex is-justify-content-space-between is-clickable"
              onClick={() => onMoveClick(o.move!)}
            >
              <div>
                <div>{moveTitle(o.move, envelopeId, bucketName)}</div>
                <div className="is-size-7 has-text-grey">
                  {o.move.comment || (o.move.plan ? 'По плану' : 'Перенос')}
                </div>
              </div>
              <div style={{ whiteSpace: 'nowrap' }}>{signed(o.amount, currency)}</div>
            </div>
          )}
        </div>
      ))}
      {focused && (
        <TransactionInfoModal
          transaction={focused}
          onClose={() => setFocused(null)}
          onRemove={async (id) => {
            await onRemove(id)
            setFocused(null)
          }}
          onEdit={(id) => navigate(`/transactions/${id}`, { replace: true })}
        />
      )}
    </>
  )
}

function Plan({
  envelope: e,
  currencies,
  calendar,
  month,
  onPlanChange,
  planBudget,
  onItemsSave,
}: Props & { envelope: EnvelopeMonth }) {
  const { plan } = e
  const currentMonth = calendar.currentMonth()
  // once the month has started, the plan changes only by adjustments
  const isAdjustment = plan !== null && month === currentMonth
  const [isEditing, setIsEditing] = useState(false)
  const [amount, setAmount] = useState(plan ? `${plan.amount}` : '')
  const [currency, setCurrency] = useState(plan?.currency ?? e.currency)
  const [topUp, setTopUp] = useState(e.isTopUp)
  const [reason, setReason] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  const newAmount = parseFloat(amount.replace(',', '.'))
  const isValid =
    // a negative top-up returns money to the wallet
    (topUp ? !isNaN(newAmount) : newAmount >= 0) &&
    (!isAdjustment || (newAmount !== plan.amount && reason.trim() !== ''))
  const adjustments = plan?.adjustments ?? []

  async function save() {
    setIsSaving(true)
    try {
      await onPlanChange(e.id, currency, newAmount, topUp, reason)
      setReason('')
      setIsEditing(false)
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <>
      {plan ? (
        <>
          {adjustments.length > 0 && (
            <>
              <div className="is-flex is-justify-content-space-between">
                <span>Исходный план</span>
                <span>
                  {money(
                    adjustments.reduce((sum, a) => sum - a.amount, plan.amount),
                    plan.currency,
                  )}
                </span>
              </div>
              {adjustments.map((a, i) => (
                <div key={i} className="is-flex is-justify-content-space-between is-size-7">
                  <span className="has-text-grey">{a.comment}</span>
                  <span className="ml-2" style={{ whiteSpace: 'nowrap' }}>
                    {signed(a.amount, plan.currency)}
                  </span>
                </div>
              ))}
            </>
          )}
          {plan.topUp ? (
            <Rows
              rows={[
                ['Добавить', signed(plan.amount, plan.currency)],
                ['Остаток прошлого месяца', money(e.planTotal! - plan.amount, plan.currency)],
                ['Всего на месяц', money(e.planTotal!, plan.currency)],
              ]}
            />
          ) : (
            <>
              <div className="is-flex is-justify-content-space-between has-text-weight-semibold">
                <span>Всего на месяц</span>
                <span>{money(plan.amount, plan.currency)}</span>
              </div>
              <p className="is-size-7 has-text-grey">Вместе с остатком прошлого месяца</p>
            </>
          )}
        </>
      ) : (
        <p className="has-text-grey">Плана на этот месяц нет</p>
      )}

      {month >= currentMonth && !isEditing && (
        <button className="button is-small mt-3" onClick={() => setIsEditing(true)}>
          {plan ? 'Изменить план' : 'Задать план'}
        </button>
      )}
      {isEditing && (
        <div className="mt-3">
          <label className="label is-small mb-1">Новый план</label>
          <div className="buttons has-addons mb-2">
            {[false, true].map((mode) => (
              <button
                key={`${mode}`}
                className={`button is-small ${topUp === mode ? 'is-info is-selected' : ''}`}
                aria-pressed={topUp === mode}
                disabled={isAdjustment}
                onClick={() => setTopUp(mode)}
              >
                {mode ? 'Добавить к остатку' : 'Всего на месяц'}
              </button>
            ))}
          </div>
          <div className="field has-addons mb-2">
            <div className="control">
              <div className="select is-small">
                <select
                  value={currency}
                  disabled={isAdjustment}
                  onChange={(ev) => setCurrency(ev.target.value)}
                >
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
                inputMode={topUp ? 'text' : 'decimal'} // the decimal keypad has no minus
                value={amount}
                onChange={(ev) => setAmount(ev.target.value)}
              />
            </div>
          </div>
          {isAdjustment && (
            <>
              <label className="label is-small mb-1">Причина</label>
              <input
                className="input is-small"
                value={reason}
                onChange={(ev) => setReason(ev.target.value)}
              />
            </>
          )}
          <div className="buttons mt-3">
            <button
              className="button is-small is-info"
              disabled={!isValid || isSaving}
              onClick={save}
            >
              Сохранить
            </button>
            <button className="button is-small" onClick={() => setIsEditing(false)}>
              Отмена
            </button>
          </div>
        </div>
      )}

      {planBudget && planBudget.items.length > 0 && (
        <div className="mt-4">
          <PlanItemRows
            groups={planBudget.groups}
            currency={planBudget.currency}
            onToggle={(item) => void onItemsSave([toggleBought(item)])}
          />
        </div>
      )}
    </>
  )
}

function About({
  envelope: e,
  ownCurrency,
  currencies,
  onCurrencyChange,
}: Props & { envelope: EnvelopeMonth }) {
  return (
    <>
      {e.accounts.length > 0 ? (
        <p>Счета: {e.accounts.join(', ')}</p>
      ) : (
        <div className="is-flex is-align-items-center">
          <span className="mr-2">Валюта конверта</span>
          <div className="select is-small">
            <select value={ownCurrency} onChange={(ev) => onCurrencyChange(e.id, ev.target.value)}>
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
      {e.categories.length > 0 && <p className="mt-3">Категории: {e.categories.join(', ')}</p>}
    </>
  )
}
