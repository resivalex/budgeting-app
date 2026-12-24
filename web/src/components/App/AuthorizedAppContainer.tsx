import { useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import App from './App'
import RenderErrorBoundary from './RenderErrorBoundary'
import { useServices } from '@/services'
import { MoveDTO, PlanItemDTO, TransactionDTO } from '@/types'
import { useTransactionsDomain, useSyncDomain, useSettingsDomain } from '@/hooks'
import { AuthDomain } from '@/domain'
import { deriveAccount } from '@/utils'
import { v4 as uuidv4 } from 'uuid'
import { useAtom } from 'jotai'
import { reviewTransactionsAtom } from '@/state'

const instanceId = uuidv4()

type SyncProps = {
  isLoading: boolean
  offlineMode: boolean
  addDbTransaction: (t: TransactionDTO) => Promise<void>
  replaceDbTransaction: (t: TransactionDTO) => Promise<void>
  removeDbTransaction: (id: string) => Promise<void>
  approveReviewTransaction: (id: string) => Promise<TransactionDTO>
  rejectReviewTransaction: (id: string) => Promise<void>
  saveMove: (move: MoveDTO) => Promise<void>
  deleteMove: (id: string) => Promise<void>
  savePlanItems: (items: PlanItemDTO[], removedIds?: string[]) => Promise<void>
  onLogout: () => void
  onNotify: (text: string) => void
}

function AppWithTransactions({
  filterAccountName,
  filterPayee,
  filterComment,
  filterCategory,
  filterBucketId,
  onFilterAccountNameChange,
  onFilterPayeeChange,
  onFilterCommentChange,
  onFilterCategoryChange,
  onFilterBucketIdChange,
  lastNotificationText,
  onDismissNotification,
  isLoading,
  offlineMode,
  addDbTransaction,
  replaceDbTransaction,
  removeDbTransaction,
  approveReviewTransaction,
  rejectReviewTransaction,
  saveMove,
  deleteMove,
  savePlanItems,
  onLogout,
  onNotify,
}: {
  filterAccountName: string
  filterPayee: string
  filterComment: string
  filterCategory: string
  filterBucketId: string
  onFilterAccountNameChange: (v: string) => void
  onFilterPayeeChange: (v: string) => void
  onFilterCommentChange: (v: string) => void
  onFilterCategoryChange: (v: string) => void
  onFilterBucketIdChange: (v: string) => void
  lastNotificationText: string
  onDismissNotification: () => void
} & SyncProps) {
  const navigate = useNavigate()
  const [reviewTransactions, setReviewTransactions] = useAtom(reviewTransactionsAtom)

  const {
    transactions,
    transactionsAggregations,
    addTransaction: addLocalTransaction,
    updateTransaction: updateLocalTransaction,
    deleteTransaction: deleteLocalTransaction,
  } = useTransactionsDomain()

  function goToTransactionFocused(id: string) {
    navigate('/transactions', { replace: true, state: { focusTransactionId: id } })
  }

  async function addTransaction(t: TransactionDTO) {
    await addDbTransaction(t)
    await addLocalTransaction(t)
    onNotify('Запись добавлена')
    onFilterAccountNameChange(deriveAccount(t))
    goToTransactionFocused(t._id)
  }

  async function editTransaction(t: TransactionDTO) {
    await replaceDbTransaction(t)
    await updateLocalTransaction(t)
    onNotify('Запись изменена')
    goToTransactionFocused(t._id)
  }

  async function removeTransaction(id: string) {
    await removeDbTransaction(id)
    await deleteLocalTransaction(id)
    onNotify('Запись удалена')
  }

  async function approveReview(id: string) {
    const approved = await approveReviewTransaction(id)
    await addLocalTransaction(approved)
    setReviewTransactions(reviewTransactions.filter((t) => t._id !== id))
    onNotify('Запись подтверждена')
  }

  async function rejectReview(id: string) {
    await rejectReviewTransaction(id)
    setReviewTransactions(reviewTransactions.filter((t) => t._id !== id))
    onNotify('Запись отклонена')
  }

  async function saveEnvelopeMove(move: MoveDTO) {
    await saveMove(move)
    onNotify('Перенос сохранён')
  }

  async function deleteEnvelopeMove(id: string) {
    await deleteMove(id)
    onNotify('Перенос удалён')
  }

  return (
    <App
      transactions={transactions}
      onSaveMove={saveEnvelopeMove}
      onDeleteMove={deleteEnvelopeMove}
      onSavePlanItems={savePlanItems}
      reviewTransactions={reviewTransactions}
      onApproveReview={approveReview}
      onRejectReview={rejectReview}
      transactionAggregations={transactionsAggregations}
      filterAccountName={filterAccountName}
      filterPayee={filterPayee}
      filterComment={filterComment}
      filterCategory={filterCategory}
      filterBucketId={filterBucketId}
      onFilterAccountNameChange={onFilterAccountNameChange}
      onFilterPayeeChange={onFilterPayeeChange}
      onFilterCommentChange={onFilterCommentChange}
      onFilterCategoryChange={onFilterCategoryChange}
      onFilterBucketIdChange={onFilterBucketIdChange}
      isLoading={isLoading}
      offlineMode={offlineMode}
      lastNotificationText={lastNotificationText}
      onLogout={onLogout}
      onAddTransaction={addTransaction}
      onEditTransaction={editTransaction}
      onRemoveTransaction={removeTransaction}
      onDismissNotification={onDismissNotification}
    />
  )
}

export default function AuthorizedAppContainer() {
  const { backendService, dbService, storageService } = useServices()

  const [filterAccountName, setFilterAccountName] = useState('')
  const [filterPayee, setFilterPayee] = useState('')
  const [filterComment, setFilterComment] = useState('')
  const [filterCategory, setFilterCategory] = useState('')
  const [filterBucketId, setFilterBucketId] = useState('')

  const authDomain = useMemo(() => new AuthDomain(storageService), [storageService])

  const { refreshSettings } = useSettingsDomain(dbService)

  const {
    isLoading,
    offlineMode,
    addDbTransaction,
    replaceDbTransaction,
    removeDbTransaction,
    approveReviewTransaction,
    rejectReviewTransaction,
    saveMove,
    deleteMove,
    savePlanItems,
    forceRefresh,
  } = useSyncDomain(backendService, dbService, instanceId, refreshSettings)

  const [lastNotificationText, setLastNotificationText] = useState('')

  function handleLogout() {
    authDomain.logout()
  }

  return (
    <RenderErrorBoundary onForceRefresh={forceRefresh}>
      <AppWithTransactions
        filterAccountName={filterAccountName}
        filterPayee={filterPayee}
        filterComment={filterComment}
        filterCategory={filterCategory}
        filterBucketId={filterBucketId}
        onFilterAccountNameChange={setFilterAccountName}
        onFilterPayeeChange={setFilterPayee}
        onFilterCommentChange={setFilterComment}
        onFilterCategoryChange={setFilterCategory}
        onFilterBucketIdChange={setFilterBucketId}
        isLoading={isLoading}
        offlineMode={offlineMode}
        lastNotificationText={lastNotificationText}
        onDismissNotification={() => setLastNotificationText('')}
        onLogout={handleLogout}
        addDbTransaction={addDbTransaction}
        replaceDbTransaction={replaceDbTransaction}
        removeDbTransaction={removeDbTransaction}
        approveReviewTransaction={approveReviewTransaction}
        rejectReviewTransaction={rejectReviewTransaction}
        saveMove={saveMove}
        deleteMove={deleteMove}
        savePlanItems={savePlanItems}
        onNotify={setLastNotificationText}
      />
    </RenderErrorBoundary>
  )
}
