import { useState } from 'react'
import {
  convertToLocaleTime,
  convertCurrencyCodeToSymbol,
  formatFinancialAmount,
  deriveTransactionType,
  deriveAccount,
  deriveBucketId,
} from '@/utils'
import { TransactionDTO } from '@/types'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faEdit, faTrash } from '@fortawesome/free-solid-svg-icons'
import { useAccountNameResolver, useBucketNameResolver } from '@/hooks'
import { useAtomValue } from 'jotai'
import { externalAccountIdsAtom } from '@/state'
import { buildPartRows } from './Transaction/TransactionTile'

interface Props {
  transaction: TransactionDTO
  onEdit: (id: string) => void
  onRemove: (id: string) => Promise<void>
  onClose: () => void
}

export default function TransactionInfoModal({ transaction, onClose, onRemove, onEdit }: Props) {
  const [isRemoveActive, setIsRemoveActive] = useState(false)
  const resolveAccountName = useAccountNameResolver()
  const resolveBucketName = useBucketNameResolver()
  const externalAccountIds = useAtomValue(externalAccountIdsAtom)
  if (!transaction) return null

  const { datetime, category, amount, currency, comment } = transaction
  const type = deriveTransactionType(transaction, externalAccountIds)
  const accountId = deriveAccount(transaction, externalAccountIds)
  const bucketId = deriveBucketId(transaction, externalAccountIds)
  const parts = buildPartRows(transaction, type, resolveBucketName)

  const datetimeString = convertToLocaleTime(datetime)
  const accountName = resolveAccountName(accountId)
  const payeeDisplay =
    type === 'transfer' ? resolveAccountName(transaction.account_to) : transaction.counterparty

  async function handleRemoveClick(transactionId: string) {
    if (isRemoveActive) {
      await onRemove(transactionId)
    } else {
      setIsRemoveActive(true)
    }
  }

  function translateType(type: string) {
    if (type === 'expense') return 'Расход'
    if (type === 'income') return 'Доход'
    if (type === 'transfer') return 'Перевод'
    if (type === 'custom') return 'Кастомный'
    return type
  }

  return (
    <div className="modal is-active">
      <div className="modal-background" onClick={onClose}></div>
      <div className="modal-card p-2">
        <header className="modal-card-head">
          <p className="modal-card-title">Запись</p>
          <button className="delete" onClick={onClose} aria-label="close"></button>
        </header>
        <section className="modal-card-body">
          <p>
            <strong>Дата и время:</strong> {datetimeString}
          </p>
          {type === 'custom' ? (
            <>
              <p>
                <strong>Счёт откуда:</strong> {resolveAccountName(transaction.account_from)}
              </p>
              <p>
                <strong>Счёт куда:</strong> {resolveAccountName(transaction.account_to)}
              </p>
              <p>
                <strong>Бюджет откуда:</strong>{' '}
                {transaction.bucket_from ? resolveBucketName(transaction.bucket_from) : '—'}
              </p>
              <p>
                <strong>Бюджет куда:</strong>{' '}
                {transaction.bucket_to ? resolveBucketName(transaction.bucket_to) : '—'}
              </p>
            </>
          ) : (
            <>
              <p>
                <strong>Счёт:</strong> {accountName}
              </p>
              {bucketId && (
                <p>
                  <strong>Бюджет:</strong> {resolveBucketName(bucketId)}
                </p>
              )}
            </>
          )}
          <p>
            <strong>Категория:</strong> {category}
          </p>
          <p>
            <strong>Тип:</strong> {translateType(type)}
          </p>
          <p>
            <strong>Сумма:</strong> {formatFinancialAmount(parseFloat(amount), 2)}{' '}
            {convertCurrencyCodeToSymbol(currency)}
          </p>
          <p>
            <strong>Получатель:</strong> {payeeDisplay}
          </p>
          <p>
            <strong>Комментарий:</strong> {comment}
          </p>
          {parts.length > 0 && (
            <>
              <p className="mt-3">
                <strong>Части:</strong>
              </p>
              {parts.map((part, index) => (
                <p key={index}>
                  {part.label}
                  {part.detail && <span className="has-text-grey"> · {part.detail}</span>}:{' '}
                  {formatFinancialAmount(part.amount, 2)} {convertCurrencyCodeToSymbol(currency)}
                  {part.category && <span className="has-text-grey"> · {part.category}</span>}
                  {part.comment && <span> · {part.comment}</span>}
                </p>
              ))}
            </>
          )}
        </section>
        <footer className="modal-card-foot">
          <button className="button is-info" onClick={() => onEdit(transaction._id)}>
            {/* @ts-ignore */}
            <FontAwesomeIcon icon={faEdit} style={{ color: 'white' }} />
          </button>

          <button
            className="button is-danger"
            style={{ marginLeft: 'auto' }}
            onClick={() => handleRemoveClick(transaction._id)}
          >
            {isRemoveActive ? (
              <span>Подтвердите удаление</span>
            ) : (
              // @ts-ignore
              <FontAwesomeIcon icon={faTrash} style={{ color: 'white' }} />
            )}
          </button>
        </footer>
      </div>
    </div>
  )
}
