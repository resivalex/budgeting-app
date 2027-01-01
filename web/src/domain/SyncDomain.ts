import { MoveDTO, PlanItemDTO, TransactionDTO } from '@/types'
import { BackendService, DbService, StorageService } from '@/services'

export interface SyncCallbacks {
  onOfflineChange: (isOffline: boolean) => void
  onTransactionsLoaded: (transactions: TransactionDTO[]) => void
  onReviewTransactionsLoaded: (transactions: TransactionDTO[]) => void
  onMovesLoaded: (moves: MoveDTO[]) => void
  onPlanItemsLoaded: (items: PlanItemDTO[]) => void
  onLoadingChange: (isLoading: boolean) => void
  // Settings live in the same db, so whatever a pull brings may include them.
  // Loads them and returns the function that shows them, so that all data appears in one update.
  loadSettings: () => Promise<() => void>
}

class SyncDomain {
  private readonly backendService: BackendService
  private readonly dbService: DbService
  private readonly storageService: StorageService
  private readonly callbacks: SyncCallbacks
  private initialized: boolean = false
  private isPushing: boolean = false
  hasPushError: boolean = false

  constructor(
    backendService: BackendService,
    dbService: DbService,
    storageService: StorageService,
    callbacks: SyncCallbacks,
  ) {
    this.backendService = backendService
    this.dbService = dbService
    this.storageService = storageService
    this.callbacks = callbacks
  }

  async pullFromLocalDb(): Promise<void> {
    const [showSettings, transactions, reviewTransactions, moves, planItems] = await Promise.all([
      this.callbacks.loadSettings(),
      this.dbService.readAllTransactions(),
      this.dbService.readReviewTransactions(),
      this.dbService.readMoves(),
      this.dbService.readPlanItems(),
    ])
    showSettings()
    this.callbacks.onTransactionsLoaded(transactions)
    this.callbacks.onReviewTransactionsLoaded(reviewTransactions)
    this.callbacks.onMovesLoaded(moves)
    this.callbacks.onPlanItemsLoaded(planItems)
  }

  async saveMove(move: MoveDTO): Promise<void> {
    await this.dbService.saveMove(move)
    this.callbacks.onMovesLoaded(await this.dbService.readMoves())
    void this.pushToRemote()
  }

  async deleteMove(id: string): Promise<void> {
    await this.dbService.removeTransaction(id)
    this.callbacks.onMovesLoaded(await this.dbService.readMoves())
    void this.pushToRemote()
  }

  async savePlanItems(items: PlanItemDTO[], removedIds: string[]): Promise<void> {
    for (const item of items) await this.dbService.savePlanItem(item)
    for (const id of removedIds) await this.dbService.removeTransaction(id)
    this.callbacks.onPlanItemsLoaded(await this.dbService.readPlanItems())
    void this.pushToRemote()
  }

  async syncWithRemote(): Promise<void> {
    if (!this.initialized) {
      await this.pullFromLocalDb()
      this.initialized = true
    }

    try {
      const remoteSettings = await this.backendService.getSettings()

      const storedUploadedAt = this.storageService.get('transactionsUploadedAt')
      const needsDatabaseReset = storedUploadedAt !== remoteSettings.transactionsUploadedAt

      if (needsDatabaseReset) {
        await this.dbService.reset()
        this.storageService.set('transactionsUploadedAt', remoteSettings.transactionsUploadedAt)
      }

      this.callbacks.onLoadingChange(true)
      try {
        const hasChangesFromRemote = await this.dbService.pullChanges()
        if (hasChangesFromRemote) {
          await this.pullFromLocalDb()
        }
      } finally {
        this.callbacks.onLoadingChange(false)
      }

      this.callbacks.onOfflineChange(false)
      void this.pushToRemote()
    } catch (error: unknown) {
      this.callbacks.onOfflineChange(true)
    }
  }

  async pushToRemote(): Promise<void> {
    if (this.isPushing) return
    this.isPushing = true
    this.callbacks.onLoadingChange(true)
    try {
      await this.dbService.pushChanges()
      this.hasPushError = false
    } catch (error) {
      this.hasPushError = true
    } finally {
      this.callbacks.onLoadingChange(false)
      this.isPushing = false
    }
  }

  async addTransaction(transaction: TransactionDTO): Promise<void> {
    await this.dbService.addTransaction(transaction)
    void this.pushToRemote()
  }

  async updateTransaction(transaction: TransactionDTO): Promise<void> {
    await this.dbService.replaceTransaction(transaction)
    void this.pushToRemote()
  }

  async deleteTransaction(transactionId: string): Promise<void> {
    await this.dbService.removeTransaction(transactionId)
    void this.pushToRemote()
  }

  async approveReviewTransaction(id: string): Promise<TransactionDTO> {
    const approved = await this.dbService.approveReviewTransaction(id)
    void this.pushToRemote()
    return approved
  }

  async rejectReviewTransaction(id: string): Promise<void> {
    await this.deleteTransaction(id)
  }

  async forceRefresh(): Promise<void> {
    await this.dbService.reset()
    await this.dbService.pullChanges()
    await this.pullFromLocalDb()
  }
}

export default SyncDomain
