import { useEffect, useRef, useState } from 'react'
import { List, AutoSizer } from 'react-virtualized'
import { TransactionDTO } from '@/types'
import { TransactionTile } from '../Transactions/Transaction'

interface Props {
  transactions: TransactionDTO[]
  onApprove: (id: string) => Promise<void>
  onReject: (id: string) => Promise<void>
}

// Same virtualized, self-measuring list as Transactions.tsx; every tile carries its own date.
export default function ReviewPage({ transactions, onApprove, onReject }: Props) {
  const [heights, setHeights] = useState<{ [index: number]: number }>({})
  const [busyId, setBusyId] = useState('')
  const listRef: any = useRef(null)

  useEffect(() => {
    listRef.current?.recomputeRowHeights(0)
  }, [transactions, heights])

  if (transactions.length === 0) {
    return <div className="box m-3">Нет записей на проверку</div>
  }

  async function act(id: string, action: (id: string) => Promise<void>) {
    setBusyId(id)
    try {
      await action(id)
    } finally {
      setBusyId('')
    }
  }

  const rowRenderer = ({ index, key, style }: any) => {
    const t = transactions[index]
    return (
      <div key={key} style={style}>
        <TransactionTile
          t={t}
          hasDateHeader
          onDimensionsChange={(d: any) =>
            setHeights((prev) => ({ ...prev, [index]: d.height }))
          }
          onLongPress={() => {}}
          footer={
            <div className="buttons is-right px-3 py-2 mb-0">
              <button
                className="button is-danger is-light"
                disabled={busyId !== ''}
                onClick={() => act(t._id, onReject)}
              >
                Отклонить
              </button>
              <button
                className="button is-success"
                disabled={busyId !== ''}
                onClick={() => act(t._id, onApprove)}
              >
                Подтвердить
              </button>
            </div>
          }
        />
      </div>
    )
  }

  return (
    <div style={{ width: '100%', height: '100%', overflow: 'auto' }}>
      {/* @ts-ignore */}
      <AutoSizer>
        {({ height, width }: any) => (
          // @ts-ignore
          <List
            ref={listRef}
            height={height}
            width={width}
            rowCount={transactions.length}
            rowHeight={({ index }: any) => heights[index] || 140}
            rowRenderer={rowRenderer}
          />
        )}
      </AutoSizer>
    </div>
  )
}
