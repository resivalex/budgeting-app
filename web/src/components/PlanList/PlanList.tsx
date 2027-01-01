import { useState } from 'react'
import dayjs from 'dayjs'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faRotateLeft } from '@fortawesome/free-solid-svg-icons'
import Select from 'react-select'
import { v4 as uuidv4 } from 'uuid'
import { BucketDTO, CurrencyConfigsDTO, PlanItemDTO, PlanListDTO } from '@/types'
import {
  copyToMonth,
  CurrencyRatesDomain,
  decide,
  getSettled,
  getUndecided,
  groupByPerson,
  groupWithEarlier,
  isPlanOutdated,
  planItemKey,
  PlanBudget,
  PlanGroup,
  PlanUpdate,
  reopen,
  toggleBought,
} from '@/domain'
import { shiftMonth } from '@/utils/month-calendar'
import PlanItemForm from './PlanItemForm'
import PlanItemRows, { money } from './PlanItemRows'

interface Props {
  month: string // '' — put-off items
  currentMonth: string
  items: PlanItemDTO[]
  budgets: PlanBudget[]
  planList: PlanListDTO
  buckets: BucketDTO[]
  currencies: string[]
  currencyConfigs: CurrencyConfigsDTO
  onMonthSelect: (month: string) => void
  onItemsSave: (items: PlanItemDTO[], removedIds?: string[]) => Promise<void>
  onPlansSave: (plans: PlanUpdate[], reason: string) => Promise<void>
}

export default function PlanList({
  month,
  currentMonth,
  items,
  budgets,
  planList,
  buckets,
  currencies,
  currencyConfigs,
  onMonthSelect,
  onItemsSave,
  onPlansSave,
}: Props) {
  const [editing, setEditing] = useState<PlanItemDTO | null>(null)
  const [added, setAdded] = useState<Record<string, string>>({}) // typed sums of piggy banks
  const [isSaving, setIsSaving] = useState(false)

  const nextMonth = shiftMonth(currentMonth, 1)
  const isLater = month === ''
  const isPast = !isLater && month < currentMonth
  const monthName = dayjs(month || currentMonth).format('MMMM')
  const months = [
    ...new Set([nextMonth, currentMonth, ...items.map((i) => i.month).filter(Boolean)]),
  ].sort((a, b) => b.localeCompare(a))
  const monthOptions = [
    ...months.map((m) => ({ value: m, label: dayjs(m).format('MMMM YYYY') })),
    { value: '', label: 'Отложенное' },
  ]

  const isEditable = !isLater && !isPast
  // not in this month yet, shown where they will be
  const waiting = isEditable
    ? getUndecided(items, month).filter((i) => budgets.some((b) => b.envelope.id === i.bucket))
    : []
  const settled = isEditable ? getSettled(items, month) : []
  const earlierOf = (b: PlanBudget) =>
    [...waiting, ...settled].filter((i) => i.bucket === b.envelope.id)
  // the form of a waiting item edits its copy for this month
  const edited = waiting.find((i) => editing && planItemKey(i) === planItemKey(editing))

  // null: not a number yet, there is nothing to write
  const targetOf = (b: PlanBudget) => {
    const typed = added[b.envelope.id]
    if (typed === undefined) return b.target
    const amount = parseFloat(typed.replace(',', '.'))
    return isNaN(amount) ? null : amount
  }
  const outdated = isEditable ? budgets.filter((b) => isPlanOutdated(b, targetOf(b))) : []
  const shown = budgets.filter(
    (b) =>
      b.items.length > 0 ||
      earlierOf(b).length > 0 ||
      b.plan ||
      (b.envelope.isTopUp && b.target !== null),
  )

  const mainCurrency = currencyConfigs.monthCurrencyConfigs.reduce(
    (latest, c) => (c.date > latest.date && c.date <= month ? c : latest),
    { date: '', config: { mainCurrency: '', conversionRates: [] } },
  ).config.mainCurrency
  const rates = CurrencyRatesDomain.buildMonthRates(currencyConfigs, month)
  const total = (amountOf: (b: PlanBudget) => number | null) =>
    budgets.reduce(
      (sum, b) =>
        sum +
        ((amountOf(b) ?? 0) * (rates.get(b.currency) ?? 0)) / (rates.get(mainCurrency) ?? Infinity),
      0,
    )

  async function run(action: () => Promise<void>) {
    setIsSaving(true)
    try {
      await action()
    } finally {
      setIsSaving(false)
    }
  }

  const writePlans = (selected: PlanBudget[], reason: string) =>
    run(async () => {
      await onPlansSave(
        selected.map((b) => ({
          bucketId: b.envelope.id,
          currency: b.currency,
          amount: targetOf(b)!,
          topUp: b.envelope.isTopUp,
        })),
        reason,
      )
      setAdded({})
    })

  function startNew(bucket = '') {
    setEditing({
      _id: `plan:${month || 'later'}:${uuidv4()}`,
      kind: 'plan_item',
      month,
      bucket,
      person: planList.people[0] ?? '',
      name: '',
      amount: '',
      currency: budgets.find((b) => b.envelope.id === bucket)?.currency ?? currencies[0] ?? '',
      author: planList.authors[0] ?? '',
      comment: '',
    })
  }

  // The month is a part of the id, so an item that goes to another month is a new record.
  async function saveItem(item: PlanItemDTO) {
    if (edited) return onItemsSave(decide(edited, item.month ? 'kept' : 'later', month, item))
    const saved = item.month === editing!.month ? item : copyToMonth(item, item.month)
    await onItemsSave([saved], saved._id === editing!._id ? [] : [editing!._id])
  }

  const renderDecision = (item: PlanItemDTO) => (
    <div className="is-flex mt-2" style={{ gap: 6 }}>
      {!item.bought && (
        <button
          className="button is-small px-2"
          disabled={isSaving}
          onClick={() => run(() => onItemsSave([toggleBought(item)]))}
        >
          Куплено
        </button>
      )}
      {(
        [
          ['kept', 'Оставить'],
          ['later', 'Отложить'],
          ['dropped', 'Убрать'],
        ] as const
      ).map(([next, label]) => (
        <button
          key={next}
          className="button is-small px-2"
          disabled={isSaving}
          onClick={() => run(() => onItemsSave(decide(item, next, month)))}
        >
          {label}
        </button>
      ))}
    </div>
  )

  const renderUndo = (item: PlanItemDTO) => (
    <button
      className="button is-small is-ghost px-2"
      disabled={isSaving}
      aria-label={`Вернуть: ${item.name}`}
      title="Вернуть"
      onClick={() => run(() => onItemsSave([reopen(item)]))}
    >
      <FontAwesomeIcon icon={faRotateLeft} />
    </button>
  )

  const renderItems = (groups: PlanGroup[], currency = '') => (
    <PlanItemRows
      groups={groups}
      currency={currency}
      onToggle={isLater ? undefined : (item) => void onItemsSave([toggleBought(item)])}
      onClick={(item) => setEditing(waiting.includes(item) ? copyToMonth(item, month) : item)}
      waiting={waiting}
      renderDecision={renderDecision}
      settled={settled}
      renderUndo={renderUndo}
    />
  )

  const putOff = budgets
    .map((b) => ({
      ...b.envelope,
      items: items.filter((i) => !i.month && i.bucket === b.envelope.id),
    }))
    .filter((b) => b.items.length > 0)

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
        {!isLater && (
          <div className="box my-2 py-2 px-3">
            <div className="is-flex is-justify-content-space-between">
              <span>По списку</span>
              <span className="has-text-weight-semibold">
                {money(total(isPast ? (b) => b.listed : targetOf), mainCurrency)}
              </span>
            </div>
            <div className="is-flex is-justify-content-space-between has-text-grey">
              <span>В плане</span>
              <span>
                {money(
                  total((b) => b.plan),
                  mainCurrency,
                )}
              </span>
            </div>
            {waiting.length > 0 && (
              <div className="is-flex is-justify-content-space-between has-text-grey">
                <span>Осталось решить</span>
                <span>{waiting.length}</span>
              </div>
            )}
            {month > currentMonth && outdated.length > 0 && (
              <button
                className="button is-small is-info mt-2"
                disabled={isSaving}
                onClick={() => writePlans(outdated, '')}
              >
                Записать в план
              </button>
            )}
          </div>
        )}

        {!isPast && (
          <div className="py-2 is-flex is-justify-content-flex-end" style={{ gap: 6 }}>
            {waiting.length > 0 && (
              <button
                className="button is-small"
                disabled={isSaving}
                onClick={() =>
                  window.confirm(`Оставить все (${waiting.length})? Они перейдут в ${monthName}`) &&
                  run(() => onItemsSave(waiting.flatMap((i) => decide(i, 'kept', month))))
                }
              >
                Оставить все
              </button>
            )}
            <button className="button is-small" onClick={() => startNew()}>
              + строка
            </button>
          </div>
        )}

        {isLater && putOff.length === 0 && (
          <p className="px-2 has-text-grey">Здесь будет то, что вы отложили</p>
        )}
        {isLater &&
          putOff.map((b) => (
            <div key={b.id} className="box my-3 p-0" style={{ overflow: 'hidden' }}>
              <div
                className="px-3 py-2 has-text-weight-semibold"
                style={{ borderLeft: `5px solid ${b.color}` }}
              >
                {b.name}
              </div>
              <div className="px-1">{renderItems(groupByPerson(b.items, planList.people))}</div>
            </div>
          ))}

        {!isLater &&
          shown.map((b) => (
            <div key={b.envelope.id} className="box my-3 p-0" style={{ overflow: 'hidden' }}>
              <div className="px-3 py-2" style={{ borderLeft: `5px solid ${b.envelope.color}` }}>
                <div className="is-flex is-justify-content-space-between">
                  <span className="has-text-weight-semibold">{b.envelope.name}</span>
                  <span className="has-text-weight-semibold">
                    {b.listed === null
                      ? 'нет курса'
                      : (b.items.length > 0 || !b.envelope.isTopUp) && money(b.listed, b.currency)}
                  </span>
                </div>
                {b.envelope.isTopUp && !isPast && (
                  <div className="is-flex is-align-items-center mt-1">
                    <span className="is-size-7 has-text-grey is-flex-grow-1">
                      Кубышка{b.balance !== null && `, в ней ${money(b.balance, b.currency)}`}.
                      Добавить
                    </span>
                    <input
                      className="input is-small ml-2"
                      style={{ width: 90 }}
                      aria-label={`Добавить: ${b.envelope.name}`}
                      value={added[b.envelope.id] ?? `${b.target ?? ''}`}
                      onChange={(e) => setAdded({ ...added, [b.envelope.id]: e.target.value })}
                    />
                  </div>
                )}
                {outdated.includes(b) && (b.plan !== null || month === currentMonth) && (
                  <Mismatch
                    text={`${b.envelope.isTopUp ? 'добавить' : 'по списку'} ${money(targetOf(b)!, b.currency)} · ${
                      b.plan === null ? 'плана нет' : `в плане ${money(b.plan, b.currency)}`
                    }`}
                    needsReason={b.plan !== null}
                    isDisabled={isSaving}
                    onWrite={
                      month === currentMonth ? (reason) => writePlans([b], reason) : undefined
                    }
                  />
                )}
              </div>
              <div className="px-1">
                {renderItems(groupWithEarlier(b, earlierOf(b), planList.people), b.currency)}
              </div>
              {isEditable && (
                <button
                  className="button is-small is-ghost"
                  onClick={() => startNew(b.envelope.id)}
                >
                  + строка
                </button>
              )}
            </div>
          ))}
      </div>

      {editing && (
        <PlanItemForm
          item={editing}
          isReadOnly={isPast}
          isNew={!items.some((i) => i._id === editing._id)}
          planList={planList}
          buckets={buckets.filter((b) => budgets.some((x) => x.envelope.id === b.id))}
          currencies={currencies}
          months={isPast ? [month] : edited ? [month, ''] : [currentMonth, nextMonth, '']}
          onSave={saveItem}
          onDelete={() => onItemsSave([], [editing._id])}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  )
}

// The list and the plan are different. Once the month has started, writing is an adjustment with a reason.
function Mismatch({
  text,
  needsReason,
  isDisabled,
  onWrite,
}: {
  text: string
  needsReason: boolean
  isDisabled: boolean
  onWrite?: (reason: string) => Promise<void> // absent: written together with the others
}) {
  const [reason, setReason] = useState('')
  return (
    <div className="mt-1">
      <div className="is-size-7" style={{ color: '#b35900' }}>
        {text}
      </div>
      {onWrite && (
        <div className="is-flex mt-1">
          {needsReason && (
            <input
              className="input is-small mr-2"
              placeholder="Причина"
              aria-label="Причина"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          )}
          <button
            className="button is-small"
            disabled={isDisabled || (needsReason && reason.trim() === '')}
            onClick={() => onWrite(reason)}
          >
            Записать в план
          </button>
        </div>
      )}
    </div>
  )
}
