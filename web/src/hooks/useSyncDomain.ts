import { useEffect, useCallback, useMemo, useRef, useState } from 'react'
import { useAtom } from 'jotai'
import {
  syncStatusAtom,
  transactionsAtom,
  reviewTransactionsAtom,
  movesAtom,
  planItemsAtom,
} from '@/state'
import { SyncDomain } from '@/domain'
import { BackendService, DbService, StorageService } from '@/services'
import { MoveDTO, PlanItemDTO, TransactionDTO } from '@/types'

const IMMEDIATE_FIRST_PULL = 0
const RETRY_PUSH_DELAY = 3000
const SYNC_INTERVAL_MS = 10000

export function useSyncDomain(
  backendService: BackendService,
  dbService: DbService,
  instanceId: string,
  onSettingsReload: () => Promise<void>,
) {
  const [syncStatus, setSyncStatus] = useAtom(syncStatusAtom)
  const [, setTransactions] = useAtom(transactionsAtom)
  const [, setReviewTransactions] = useAtom(reviewTransactionsAtom)
  const [, setMoves] = useAtom(movesAtom)
  const [, setPlanItems] = useAtom(planItemsAtom)
  const [loadingCount, setLoadingCount] = useState(0)
  const isLoading = loadingCount > 0

  const storageService = useMemo(() => new StorageService(), [])

  const onOfflineChange = useCallback(
    (isOffline: boolean) => {
      setSyncStatus((prev) => ({ ...prev, isOffline }))
    },
    [setSyncStatus],
  )

  const onTransactionsLoaded = useCallback(
    (transactions: TransactionDTO[]) => {
      setTransactions(transactions)
    },
    [setTransactions],
  )

  const onReviewTransactionsLoaded = useCallback(
    (transactions: TransactionDTO[]) => {
      setReviewTransactions(transactions)
    },
    [setReviewTransactions],
  )

  const onMovesLoaded = useCallback((moves: MoveDTO[]) => setMoves(moves), [setMoves])

  const onLoadingChange = useCallback((loading: boolean) => {
    setLoadingCount((c) => (loading ? c + 1 : Math.max(0, c - 1)))
  }, [])

  const syncDomain = useMemo(
    () =>
      new SyncDomain(backendService, dbService, storageService, {
        onOfflineChange,
        onTransactionsLoaded,
        onReviewTransactionsLoaded,
        onMovesLoaded,
        onPlanItemsLoaded: setPlanItems,
        onLoadingChange,
        onSettingsReload,
      }),
    [
      backendService,
      dbService,
      storageService,
      onOfflineChange,
      onTransactionsLoaded,
      onReviewTransactionsLoaded,
      onMovesLoaded,
      setPlanItems,
      onLoadingChange,
      onSettingsReload,
    ],
  )

  const syncDomainRef = useRef(syncDomain)
  syncDomainRef.current = syncDomain

  useEffect(() => {
    let cancelled = false
    let pullIntervalId: ReturnType<typeof setTimeout> | null = null
    let retryIntervalId: ReturnType<typeof setInterval> | null = null

    const retryFailedPush = () => {
      if (syncDomainRef.current.hasPushError) {
        void syncDomainRef.current.pushToRemote()
      }
    }

    const scheduleSync = () => {
      void syncDomainRef.current.syncWithRemote().finally(() => {
        if (!cancelled) {
          pullIntervalId = setTimeout(scheduleSync, SYNC_INTERVAL_MS)
        }
      })
    }

    const initialPullTimeout = setTimeout(scheduleSync, IMMEDIATE_FIRST_PULL)

    const retryTimeout = setTimeout(() => {
      retryFailedPush()
      retryIntervalId = setInterval(retryFailedPush, SYNC_INTERVAL_MS)
    }, RETRY_PUSH_DELAY)

    return () => {
      cancelled = true
      clearTimeout(initialPullTimeout)
      clearTimeout(retryTimeout)
      if (pullIntervalId) {
        clearTimeout(pullIntervalId)
      }
      if (retryIntervalId) {
        clearInterval(retryIntervalId)
      }
    }
  }, [instanceId])

  const addDbTransaction = useCallback(
    async (transaction: TransactionDTO) => {
      await syncDomain.addTransaction(transaction)
    },
    [syncDomain],
  )

  const replaceDbTransaction = useCallback(
    async (transaction: TransactionDTO) => {
      await syncDomain.updateTransaction(transaction)
    },
    [syncDomain],
  )

  const removeDbTransaction = useCallback(
    async (transactionId: string) => {
      await syncDomain.deleteTransaction(transactionId)
    },
    [syncDomain],
  )

  const approveReviewTransaction = useCallback(
    (id: string) => syncDomain.approveReviewTransaction(id),
    [syncDomain],
  )

  const rejectReviewTransaction = useCallback(
    (id: string) => syncDomain.rejectReviewTransaction(id),
    [syncDomain],
  )

  const saveMove = useCallback((move: MoveDTO) => syncDomain.saveMove(move), [syncDomain])
  const deleteMove = useCallback((id: string) => syncDomain.deleteMove(id), [syncDomain])

  const savePlanItems = useCallback(
    (items: PlanItemDTO[], removedIds: string[] = []) =>
      syncDomain.savePlanItems(items, removedIds),
    [syncDomain],
  )

  const forceRefresh = useCallback(async () => {
    await syncDomain.forceRefresh()
  }, [syncDomain])

  return {
    isLoading,
    offlineMode: syncStatus.isOffline,
    addDbTransaction,
    replaceDbTransaction,
    removeDbTransaction,
    approveReviewTransaction,
    rejectReviewTransaction,
    saveMove,
    deleteMove,
    savePlanItems,
    forceRefresh,
  }
}
