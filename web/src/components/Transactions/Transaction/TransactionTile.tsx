import { ReactNode } from 'react'
import Measure from 'react-measure'
import {
  convertToLocaleTime,
  deriveTransactionType,
  deriveBucketId,
  getMainPartAmount,
  describeReallocation,
  getDimmedParts,
  isNewMoney,
} from '@/utils'
import { useLongPress, LongPressDetectEvents } from 'use-long-press'
import dayjs from 'dayjs'
import ruLocale from 'dayjs/locale/ru'
import { TransactionDTO } from '@/types'
import type { PartFilter, TransactionType } from '@/utils'
import TransactionContent, { PartRow } from './TransactionContent'
import { useAccountNameResolver, useBucketNameResolver } from '@/hooks'

dayjs.locale(ruLocale)

interface Props {
  t: TransactionDTO
  hasDateHeader?: boolean
  onDimensionsChange: any
  onLongPress: () => void
  footer?: ReactNode
  highlight?: PartFilter // parts that don't fit it are dimmed
}

export default function TransactionTile({
  t,
  hasDateHeader,
  onDimensionsChange,
  onLongPress,
  footer,
  highlight = {},
}: Props) {
  const resolveAccountName = useAccountNameResolver()
  const resolveBucketName = useBucketNameResolver()
  const longPressBind = useLongPress(onLongPress, {
    onFinish: onLongPress,
    threshold: 500,
    captureEvent: true,
    cancelOnMovement: true,
    detect: LongPressDetectEvents.BOTH,
  })

  return (
    // @ts-ignore
    <Measure
      bounds
      onResize={(contentRect: any) => {
        onDimensionsChange({
          width: contentRect.bounds?.width || 300,
          height: contentRect.bounds?.height || 100,
        })
      }}
    >
      {({ measureRef }: any) => {
        const datetimeString = convertToLocaleTime(t.datetime)
        const currentDate = dayjs(datetimeString)

        const formattedDate = currentDate.format('D MMMM YYYY, dddd')
        const type = deriveTransactionType(t)
        const dimmed = getDimmedParts(t, highlight)
        const parts = buildPartRows(t, type, resolveBucketName).map((part, i) => ({
          ...part,
          isDimmed: dimmed[i],
        }))
        return (
          <div ref={measureRef}>
            {hasDateHeader && (
              <div className="has-text-weight-semibold py-1 px-3" style={{ background: '#f3f3f3' }}>
                {formattedDate}
              </div>
            )}
            <div {...longPressBind()} className="box m-0 is-flex">
              <TransactionContent
                category={t.category}
                payee={t.counterparty}
                comment={t.comment}
                type={type}
                amount={t.amount}
                currency={t.currency}
                localTime={datetimeString.split(' ')[1]}
                budgetName={(() => {
                  const bid = deriveBucketId(t)
                  return bid ? resolveBucketName(bid) : ''
                })()}
                accountFrom={resolveAccountName(t.account_from)}
                accountTo={resolveAccountName(t.account_to)}
                storage={[describeIncome(t), describeStorage(t, resolveBucketName)]
                  .filter(Boolean)
                  .join(' · ')}
                parts={parts}
              />
            </div>
            {footer}
          </div>
        )
      }}
    </Measure>
  )
}

// '' for an income of the wallet: there is nothing to tell apart
export function describeIncome(t: TransactionDTO) {
  if (deriveTransactionType(t) !== 'income' || deriveBucketId(t) === 'default') return ''
  return isNewMoney(t) ? 'новые деньги' : 'возврат'
}

export function describeStorage(t: TransactionDTO, resolveBucketName: (id: string) => string) {
  if (deriveTransactionType(t) !== 'transfer') return '' // the envelope is the budget, shown anyway
  return [
    t.bucket_from !== 'default' && `из конверта ${resolveBucketName(t.bucket_from)}`,
    t.bucket_to !== 'default' && `в конверт ${resolveBucketName(t.bucket_to)}`,
  ]
    .filter(Boolean)
    .join(' · ')
}

// Main part (what is left on the main budget) first, then one row per reallocation.
export function buildPartRows(
  t: TransactionDTO,
  type: TransactionType,
  resolveBucketName: (id: string) => string,
): PartRow[] {
  const reallocations = t.reallocations ?? []
  if (reallocations.length === 0) return []
  if (type !== 'expense' && type !== 'income') {
    return reallocations.map((r) => ({
      label: `${resolveBucketName(r.bucket_from)} → ${resolveBucketName(r.bucket_to)}`,
      detail: '',
      category: r.category,
      comment: r.comment,
      amount: parseFloat(r.amount),
    }))
  }
  return [
    {
      label: resolveBucketName(deriveBucketId(t)),
      detail: '',
      category: t.category,
      comment: t.comment,
      amount: getMainPartAmount(t, type),
    },
    ...reallocations.map((r) => {
      const { bucketId, insteadOf } = describeReallocation(t, r, type)
      return {
        label: resolveBucketName(bucketId),
        detail: insteadOf ? `вместо ${resolveBucketName(insteadOf)}` : '',
        category: r.category,
        comment: r.comment,
        amount: parseFloat(r.amount),
      }
    }),
  ]
}
