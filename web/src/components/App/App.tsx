import { useRef, forwardRef, useImperativeHandle, useMemo, FC, Ref } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import Status from './Status'
import NotFound from './NotFound'
import Notification from './Notification'
import Menu from './Menu'
import { HomeContainer } from '@/components/Home'
import { TransactionFormContainer } from '@/components/TransactionForm'
import { EnvelopesContainer } from '../Envelopes'
import { PlanListContainer } from '../PlanList'
import { MoveDTO, PlanItemDTO, TransactionDTO, TransactionsAggregations } from '@/types'
import { appVersion } from '@/version'
import { TransactionsPageContainer } from '../Transactions'
import { ReviewPage } from '../Review'
import OfflineOverlay from './OfflineOverlay'
import ColoredAccountSelect from './ColoredAccountSelect'

type LimitedAccountSelectType = FC<{
  value: string
  onChange: (value: string) => void
  availableNames: string[]
  ref?: Ref<{ focus: () => void }>
}>

type FullAccountSelectType = FC<{
  value: string
  onChange: (value: string) => void
  ref?: Ref<{ focus: () => void }>
}>

export default function App({
  transactions,
  onSaveMove,
  onDeleteMove,
  onSavePlanItems,
  reviewTransactions,
  onApproveReview,
  onRejectReview,
  transactionAggregations,
  filterAccountName,
  filterPayee,
  filterComment,
  filterCategory,
  filterBucketId,
  isLoading,
  offlineMode,
  lastNotificationText,
  onLogout,
  onFilterAccountNameChange,
  onFilterPayeeChange,
  onFilterCommentChange,
  onFilterCategoryChange,
  onFilterBucketIdChange,
  onAddTransaction,
  onEditTransaction,
  onRemoveTransaction,
  onDismissNotification,
}: {
  transactions: TransactionDTO[]
  onSaveMove: (move: MoveDTO) => Promise<void>
  onDeleteMove: (id: string) => Promise<void>
  onSavePlanItems: (items: PlanItemDTO[], removedIds?: string[]) => Promise<void>
  reviewTransactions: TransactionDTO[]
  onApproveReview: (id: string) => Promise<void>
  onRejectReview: (id: string) => Promise<void>
  transactionAggregations: TransactionsAggregations
  filterAccountName: string
  filterPayee: string
  filterComment: string
  filterCategory: string
  filterBucketId: string
  isLoading: boolean
  offlineMode: boolean
  lastNotificationText: string
  onLogout: () => void
  onFilterAccountNameChange: (accountName: string) => void
  onFilterPayeeChange: (payee: string) => void
  onFilterCommentChange: (comment: string) => void
  onFilterCategoryChange: (category: string) => void
  onFilterBucketIdChange: (bucketId: string) => void
  onAddTransaction: (transaction: TransactionDTO) => Promise<void>
  onEditTransaction: (transaction: TransactionDTO) => Promise<void>
  onRemoveTransaction: (id: string) => Promise<void>
  onDismissNotification: () => void
}) {
  const LimitedAccountSelect: LimitedAccountSelectType = useMemo(
    () =>
      forwardRef(({ value, onChange, availableNames }: any, ref) => {
        const limitedSelectRef = useRef<any>(null)
        useImperativeHandle(ref, () => ({
          focus: () => {
            if (limitedSelectRef.current) {
              limitedSelectRef.current.focus()
            }
          },
        }))
        return (
          <ColoredAccountSelect
            ref={limitedSelectRef}
            value={value}
            onChange={onChange}
            availableAccountNames={availableNames}
            emptyOption={null}
          />
        )
      }),
    [transactionAggregations.accountDetails],
  )

  const FullAccountSelect: FullAccountSelectType = useMemo(
    () =>
      forwardRef(({ value, onChange }: any, ref) => {
        const fullSelectRef = useRef<any>(null)
        useImperativeHandle(ref, () => ({
          focus: () => {
            if (fullSelectRef.current) {
              fullSelectRef.current.focus()
            }
          },
        }))
        return (
          <ColoredAccountSelect
            ref={fullSelectRef}
            value={value}
            onChange={onChange}
            availableAccountNames={transactionAggregations.accountDetails.map(
              (account) => account.account,
            )}
            emptyOption="Все счета"
          />
        )
      }),
    [transactionAggregations.accountDetails],
  )

  return (
    <div>
      {lastNotificationText && (
        <Notification
          message={lastNotificationText}
          type="is-success"
          duration={1500}
          onDismiss={onDismissNotification}
        />
      )}
      <div
        style={{
          height: '100vh',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <Menu handleLogout={onLogout} appVersion={appVersion} />
        <Status isLoading={isLoading} />
        <div
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'auto',
          }}
        >
          <Routes>
            <Route path="/" element={<HomeContainer />} />
            <Route
              path="/transactions"
              element={
                <TransactionsPageContainer
                  AccountSelect={FullAccountSelect}
                  transactions={transactions}
                  accountDetails={transactionAggregations.accountDetails}
                  categories={transactionAggregations.categories}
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
                  onRemove={onRemoveTransaction}
                />
              }
            />
            <Route path="/budgets" element={<Navigate to="/envelopes" replace />} />
            <Route
              path="/envelopes"
              element={
                <EnvelopesContainer
                  onSave={onSaveMove}
                  onDelete={onDeleteMove}
                  onTransactionRemove={onRemoveTransaction}
                  onItemsSave={onSavePlanItems}
                />
              }
            />
            <Route path="/list" element={<PlanListContainer onItemsSave={onSavePlanItems} />} />
            <Route
              path="/review"
              element={
                <ReviewPage
                  transactions={reviewTransactions}
                  onApprove={onApproveReview}
                  onReject={onRejectReview}
                />
              }
            />
            <Route
              path="/add"
              element={
                <TransactionFormContainer
                  LimitedAccountSelect={LimitedAccountSelect}
                  onApply={onAddTransaction}
                />
              }
            />
            <Route
              path="/transactions/:transactionId"
              element={
                <TransactionFormContainer
                  LimitedAccountSelect={LimitedAccountSelect}
                  onApply={onEditTransaction}
                />
              }
            />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </div>
        {offlineMode && <OfflineOverlay />}
      </div>
    </div>
  )
}
