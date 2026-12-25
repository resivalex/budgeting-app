import { AccountDetailsDTO, TransactionDTO } from '@/types'
import { FC, useState } from 'react'
import TransactionsContainer from './TransactionsContainer'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faSearch, faTimes } from '@fortawesome/free-solid-svg-icons'

export default function TransactionsPage({
  AccountSelect,
  filterAccountName,
  filterPayee,
  filterComment,
  filterCategory,
  filterBucketId,
  categories,
  bucketOptions,
  transactions,
  onFilterAccountNameChange,
  onFilterPayeeChange,
  onFilterCommentChange,
  onFilterCategoryChange,
  onFilterBucketIdChange,
  onRemove,
}: {
  AccountSelect: FC<{
    value: string
    onChange: (value: string) => void
  }>
  filterAccountName: string
  filterPayee: string
  filterComment: string
  filterCategory: string
  filterBucketId: string
  categories: string[]
  bucketOptions: { id: string; name: string }[]
  transactions: TransactionDTO[]
  accountDetails: AccountDetailsDTO[]
  onFilterAccountNameChange: (accountName: string) => void
  onFilterPayeeChange: (payee: string) => void
  onFilterCommentChange: (comment: string) => void
  onFilterCategoryChange: (category: string) => void
  onFilterBucketIdChange: (bucketId: string) => void
  onRemove: (id: string) => Promise<void>
}) {
  const [isFilterExpanded, setIsFilterExpanded] = useState(false)
  const [localFilterPayee, setLocalFilterPayee] = useState(filterPayee)
  const [localFilterComment, setLocalFilterComment] = useState(filterComment)
  const [localFilterCategory, setLocalFilterCategory] = useState(filterCategory)
  const [localFilterBucketId, setLocalFilterBucketId] = useState(filterBucketId)

  const handleSearchIconClick = () => {
    setIsFilterExpanded(!isFilterExpanded)
  }

  const handleApplyFilters = () => {
    onFilterPayeeChange(localFilterPayee)
    onFilterCommentChange(localFilterComment)
    onFilterCategoryChange(localFilterCategory)
    onFilterBucketIdChange(localFilterBucketId)
    setIsFilterExpanded(false)
  }

  const handleResetFilters = () => {
    setLocalFilterPayee('')
    setLocalFilterComment('')
    setLocalFilterCategory('')
    setLocalFilterBucketId('')
    onFilterPayeeChange('')
    onFilterCommentChange('')
    onFilterCategoryChange('')
    onFilterBucketIdChange('')
    setIsFilterExpanded(false)
  }

  const selectedBucketName = bucketOptions.find((b) => b.id === filterBucketId)?.name || ''
  const activeFilters: string[] = []
  if (filterPayee) activeFilters.push(`Получатель: ${filterPayee}`)
  if (filterComment) activeFilters.push(`Комментарий: ${filterComment}`)
  if (filterCategory) activeFilters.push(`Категория: ${filterCategory}`)
  if (filterBucketId) activeFilters.push(`Бюджет: ${selectedBucketName}`)

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'auto',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          width: '100%',
          justifyContent: 'space-between',
        }}
      >
        <div style={{ flex: 1, marginRight: '8px' }}>
          <AccountSelect value={filterAccountName} onChange={onFilterAccountNameChange} />
        </div>
        <button onClick={handleSearchIconClick} style={{ background: 'none', border: 'none' }}>
          {/* @ts-ignore */}
          <FontAwesomeIcon icon={faSearch} size="lg" />
        </button>
      </div>
      {isFilterExpanded ? (
        <div className="box mt-3">
          <div className="field">
            <label className="label is-small">Получатель</label>
            <div className="control">
              <input
                className="input is-small"
                value={localFilterPayee}
                placeholder="Введите имя получателя"
                onChange={(e) => setLocalFilterPayee(e.target.value)}
              />
            </div>
          </div>
          <div className="field">
            <label className="label is-small">Комментарий</label>
            <div className="control">
              <input
                className="input is-small"
                value={localFilterComment}
                placeholder="Введите текст комментария"
                onChange={(e) => setLocalFilterComment(e.target.value)}
              />
            </div>
          </div>
          <div className="field">
            <label className="label is-small">Категория</label>
            <div className="control">
              <div className="select is-small">
                <select
                  value={localFilterCategory}
                  onChange={(e) => setLocalFilterCategory(e.target.value)}
                >
                  <option value="">(все)</option>
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
          <div className="field">
            <label className="label is-small">Бюджет</label>
            <div className="control">
              <div className="select is-small">
                <select
                  value={localFilterBucketId}
                  onChange={(e) => setLocalFilterBucketId(e.target.value)}
                >
                  <option value="">(все)</option>
                  {bucketOptions.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
          <div className="field is-grouped">
            <div className="control">
              <button className="button is-primary is-small" onClick={handleApplyFilters}>
                <span className="icon is-small">
                  {/* @ts-ignore */}
                  <FontAwesomeIcon icon={faSearch} />
                </span>
                <span>Найти</span>
              </button>
            </div>
            <div className="control">
              <button className="button is-light is-small" onClick={handleResetFilters}>
                <span className="icon is-small">
                  {/* @ts-ignore */}
                  <FontAwesomeIcon icon={faTimes} />
                </span>
                <span>Сбросить</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        activeFilters.length > 0 && (
          <div className="notification is-light is-small mt-2" style={{ padding: '0.75rem' }}>
            <div className="content is-small">
              <div
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
              >
                <strong>Активные фильтры:</strong>
                <button
                  className="delete is-small"
                  onClick={handleResetFilters}
                  title="Сбросить все фильтры"
                ></button>
              </div>
              <div className="tags mt-1">
                {activeFilters.map((filter, index) => (
                  <span key={index} className="tag is-info is-light">
                    {filter}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )
      )}
      <div
        style={{
          width: '100%',
          height: '100%',
          overflow: 'auto',
        }}
      >
        <TransactionsContainer
          transactions={transactions}
          highlight={{
            bucketId: filterBucketId,
            category: filterCategory,
            comment: filterComment,
          }}
          onRemove={onRemove}
        />
      </div>
    </div>
  )
}
