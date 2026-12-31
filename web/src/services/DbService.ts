import {
  TransactionDTO,
  CategoryExpansionsDTO,
  AccountPropertiesDTO,
  SpendingLimitsDTO,
  CurrencyConfigsDTO,
  BucketsDTO,
  MoveDTO,
  PlanItemDTO,
  PlanListDTO,
  TimeZonesDTO,
} from '@/types'
import { toOutsideForm } from '@/utils/two-sided-transaction'
import PouchDB from 'pouchdb'

function initializeLocalPouchDB() {
  return new PouchDB('budgeting')
}

function initializeRemotePouchDB(dbUrl: string) {
  return new PouchDB(dbUrl + '/budgeting')
}

interface DbServiceProps {
  dbUrl: string
}

export default class DbService {
  private localDB: any
  private readonly remoteDB: any

  constructor(props: DbServiceProps) {
    this.localDB = initializeLocalPouchDB()
    this.remoteDB = initializeRemotePouchDB(props.dbUrl)
  }

  async reset() {
    await this.localDB.destroy()
    this.localDB = initializeLocalPouchDB()
  }

  async addTransaction(t: TransactionDTO) {
    await this.localDB.put({ ...t, kind: 'transaction' })
  }

  async replaceTransaction(transaction: TransactionDTO) {
    const doc = await this.localDB.get(transaction._id)
    const updatedDoc: any = { ...doc, ...transaction, kind: 'transaction' }
    // The merge would keep what the edit removed.
    if (!transaction.reallocations) delete updatedDoc.reallocations
    if (!transaction.refund) delete updatedDoc.refund

    await this.localDB.put(updatedDoc)
  }

  async removeTransaction(id: string) {
    const doc = await this.localDB.get(id)
    await this.localDB.remove(doc)
  }

  private async readByPrefix(prefix: string): Promise<any[]> {
    const result = await this.localDB.allDocs({
      include_docs: true,
      startkey: prefix,
      endkey: prefix + '\uffff',
    })
    return result.rows.map((row: any) => row.doc)
  }

  // Moves between envelopes: `move:<uuid>`, counted only on «Конверты».
  async readMoves(): Promise<MoveDTO[]> {
    return this.readByPrefix('move:')
  }

  async saveMove(move: MoveDTO) {
    const existing = await this.localDB.get(move._id).catch(() => null)
    await this.localDB.put({ ...move, kind: 'move', _rev: existing?._rev })
  }

  // The plan list: `plan:<month>:<uuid>`, not counted anywhere until its sums are written to the plan.
  async readPlanItems(): Promise<PlanItemDTO[]> {
    return this.readByPrefix('plan:')
  }

  async savePlanItem(item: PlanItemDTO) {
    const existing = await this.localDB.get(item._id).catch(() => null)
    await this.localDB.put({ ...item, _rev: existing?._rev })
  }

  async readAllTransactions(): Promise<TransactionDTO[]> {
    return (await this.readByPrefix('tx:')).map(toOutsideForm)
  }

  // Drafts added by an assistant: same doc shape, `review:<uuid>` id, not counted anywhere.
  async readReviewTransactions(): Promise<TransactionDTO[]> {
    return (await this.readByPrefix('review:')).map(toOutsideForm)
  }

  async approveReviewTransaction(id: string): Promise<TransactionDTO> {
    const { _rev, ...fields } = await this.localDB.get(id)
    const approved = toOutsideForm({ ...fields, _id: 'tx:' + id.slice('review:'.length) })
    await this.localDB.put(approved)
    await this.localDB.remove({ _id: id, _rev })
    return approved
  }

  async getCategoryExpansions(): Promise<CategoryExpansionsDTO> {
    try {
      const doc = await this.localDB.get('cfg:category_expansions')
      return doc.value as CategoryExpansionsDTO
    } catch {
      return { expansions: [] }
    }
  }

  async getAccountProperties(): Promise<AccountPropertiesDTO> {
    try {
      const doc = await this.localDB.get('cfg:account_properties')
      return doc.value as AccountPropertiesDTO
    } catch {
      return { accounts: [] }
    }
  }

  async getBuckets(): Promise<BucketsDTO> {
    try {
      const doc = await this.localDB.get('cfg:buckets')
      return doc.value as BucketsDTO
    } catch {
      return { buckets: [] }
    }
  }

  async getSpendingLimits(): Promise<SpendingLimitsDTO> {
    try {
      const doc = await this.localDB.get('cfg:spending_limits')
      const data = doc.value
      return {
        commonBucketIds: data.common_bucket_ids || [],
        limits: (data.limits || []).map((limit: any) => ({
          bucketId: limit.bucket_id,
          categories: limit.categories || [],
          monthLimits: (limit.month_limits || []).map((ml: any) => ({
            date: ml.date,
            currency: ml.currency,
            amount: ml.amount,
            breakdown: ml.breakdown ?? '',
            ...(ml.top_up ? { topUp: true as const } : {}),
            ...(ml.adjustments?.length ? { adjustments: ml.adjustments } : {}),
          })),
        })),
      }
    } catch {
      return { commonBucketIds: [], limits: [] }
    }
  }

  async getCurrencyConfigs(): Promise<CurrencyConfigsDTO> {
    try {
      const doc = await this.localDB.get('cfg:currency_configs')
      const data = doc.value
      return {
        monthCurrencyConfigs: (data.month_currency_configs || []).map((mcc: any) => ({
          date: mcc.date,
          config: {
            mainCurrency: mcc.config.main_currency,
            conversionRates: mcc.config.conversion_rates,
          },
        })),
      }
    } catch {
      return { monthCurrencyConfigs: [] }
    }
  }

  async getTimeZones(): Promise<TimeZonesDTO> {
    try {
      const doc = await this.localDB.get('cfg:time_zones')
      return {
        periods: (doc.value.periods || []).map((p: any) => ({
          from: p.from,
          timeZone: p.time_zone,
        })),
      }
    } catch {
      return { periods: [] }
    }
  }

  async getPlanList(): Promise<PlanListDTO> {
    try {
      const { authors, people } = (await this.localDB.get('cfg:plan_list')).value
      return {
        authors: [...authors].sort((a: string, b: string) => a.localeCompare(b)),
        people,
      }
    } catch {
      return { authors: [], people: [] }
    }
  }

  async saveBuckets(buckets: BucketsDTO): Promise<void> {
    const existing = await this.localDB.get('cfg:buckets').catch(() => null)
    await this.localDB.put({ _id: 'cfg:buckets', kind: 'setting', ...existing, value: buckets })
    await this.localDB.replicate.to(this.remoteDB, { live: false, retry: false, timeout: 5000 })
  }

  async saveSpendingLimits(spendingLimits: SpendingLimitsDTO): Promise<void> {
    const snakeCaseValue = {
      common_bucket_ids: spendingLimits.commonBucketIds,
      limits: spendingLimits.limits.map((limit) => ({
        bucket_id: limit.bucketId,
        categories: limit.categories,
        month_limits: limit.monthLimits.map((ml) => ({
          date: ml.date,
          currency: ml.currency,
          amount: ml.amount,
          breakdown: ml.breakdown,
          ...(ml.topUp ? { top_up: true } : {}),
          ...(ml.adjustments?.length ? { adjustments: ml.adjustments } : {}),
        })),
      })),
    }

    try {
      const existing = await this.localDB.get('cfg:spending_limits')
      await this.localDB.put({ ...existing, value: snakeCaseValue })
    } catch {
      await this.localDB.put({
        _id: 'cfg:spending_limits',
        value: snakeCaseValue,
        kind: 'setting',
      })
    }
    await this.localDB.replicate.to(this.remoteDB, {
      live: false,
      retry: false,
      timeout: 5000,
    })
  }

  async pushChanges(): Promise<boolean> {
    return new Promise<boolean>((resolve, reject) => {
      this.localDB.replicate
        .to(this.remoteDB, {
          live: false,
          retry: false,
          timeout: 5000,
        })
        .on('complete', () => {
          resolve(true)
        })
        .on('error', (err: any) => {
          reject(err)
        })
    })
  }

  async pullChanges(): Promise<boolean> {
    let hasChanges = false

    return new Promise<boolean>((resolve, reject) => {
      this.localDB.replicate
        .from(this.remoteDB, {
          live: false,
          retry: false,
          timeout: 5000,
        })
        .on('change', (info: any) => {
          if (info.docs_read > 0) {
            hasChanges = true
          }
        })
        .on('complete', () => {
          resolve(hasChanges)
        })
        .on('error', (err: any) => {
          reject(err)
        })
    })
  }
}
