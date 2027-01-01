const SNAPSHOT_ID = '_local/snapshot'
const SAVE_EVERY = 100

// All documents of the local database, in memory. PouchDB reads documents one by one, so at start
// they come from one `_local/` record (never synced, deleted with the database), and then only what
// changed since its `seq` is read. The snapshot is never used without that second step.
export default class DocMirror {
  private readonly db: any
  private docs = new Map<string, any>()
  private seq = 0
  private unsavedCount = 0
  private queue: Promise<void>

  constructor(db: any) {
    this.db = db
    this.queue = this.loadSnapshot()
  }

  // One at a time: a slower, older answer must not replace a newer one.
  refresh(): Promise<void> {
    const refreshed = this.queue.then(() => this.applyChanges())
    this.queue = refreshed.catch(() => {})
    return refreshed
  }

  // In id order, like `allDocs`. The documents are shared: don't change them in place.
  getByPrefix(prefix: string): any[] {
    return [...this.docs.keys()]
      .filter((id) => id.startsWith(prefix))
      .sort()
      .map((id) => this.docs.get(id))
  }

  private async loadSnapshot(): Promise<void> {
    try {
      const { seq, docs } = await this.db.get(SNAPSHOT_ID)
      this.docs = new Map(docs.map((doc: any) => [doc._id, doc]))
      this.seq = seq
    } catch {
      // No snapshot: refresh() reads everything from seq 0.
    }
  }

  private async applyChanges(): Promise<void> {
    const { results, last_seq } = await this.db.changes({ since: this.seq, include_docs: true })
    for (const { id, deleted, doc } of results) {
      if (deleted) this.docs.delete(id)
      else this.docs.set(id, doc)
    }
    this.seq = last_seq
    this.unsavedCount += results.length
    if (this.unsavedCount >= SAVE_EVERY) {
      this.unsavedCount = 0
      void this.saveSnapshot()
    }
  }

  private async saveSnapshot(): Promise<void> {
    const snapshot = { _id: SNAPSHOT_ID, seq: this.seq, docs: [...this.docs.values()] }
    try {
      const existing = await this.db.get(SNAPSHOT_ID).catch(() => null)
      await this.db.put({ ...snapshot, _rev: existing?._rev })
    } catch {
      // Only speed is lost: a later start reads more changes.
    }
  }
}
