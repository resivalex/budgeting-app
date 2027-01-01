// Self-check of DocMirror on a fake database. Run in the web dev container:
//
//   docker exec budgeting_app__web__dev sh -c 'cd /app && npx esbuild scripts/doc-mirror.check.ts --bundle --platform=node --log-level=warning --outfile=/tmp/check.cjs && node /tmp/check.cjs'
import { deepStrictEqual, rejects } from 'assert'
import DocMirror from '@/services/DocMirror'

class FakeDb {
  seq = 0
  rows = new Map<string, any>()
  snapshot: any = null
  sinceLog: number[] = []
  failSaves = false
  failChanges = false
  delays: number[] = []

  write(id: string, value: number) {
    this.rows.delete(id)
    this.rows.set(id, { id, seq: ++this.seq, doc: { _id: id, value } })
  }
  remove(id: string) {
    this.rows.delete(id)
    this.rows.set(id, { id, seq: ++this.seq, deleted: true, doc: { _id: id, _deleted: true } })
  }
  async get() {
    if (!this.snapshot) throw new Error('not_found')
    return structuredClone(this.snapshot)
  }
  async put(doc: any) {
    if (this.failSaves || doc._rev !== this.snapshot?._rev) throw new Error('not saved')
    this.snapshot = structuredClone({ ...doc, _rev: (doc._rev ?? 0) + 1 })
  }
  async changes({ since }: { since: number }) {
    this.sinceLog.push(since)
    const results = structuredClone([...this.rows.values()].filter((row) => row.seq > since))
    const last_seq = this.seq
    await new Promise((resolve) => setTimeout(resolve, this.delays.shift() ?? 0))
    if (this.failChanges) throw new Error('changes failed')
    return { results, last_seq }
  }
  // What `allDocs` would answer.
  expected(prefix: string) {
    return [...this.rows.values()]
      .filter((row) => !row.deleted && row.id.startsWith(prefix))
      .sort((a, b) => (a.id < b.id ? -1 : 1))
      .map((row) => row.doc)
  }
}

const saved = () => new Promise((resolve) => setTimeout(resolve, 5))

async function same(mirror: DocMirror, db: FakeDb, name: string) {
  await mirror.refresh()
  for (const prefix of ['tx:', 'move:', 'none:']) {
    deepStrictEqual(mirror.getByPrefix(prefix), db.expected(prefix), name)
  }
}

async function main() {
  const db = new FakeDb()
  for (let i = 150; i > 0; i--) db.write(`tx:${i}`, i)
  db.write('move:1', 1)

  const mirror = new DocMirror(db)
  await same(mirror, db, 'first read, no snapshot')
  await saved()
  deepStrictEqual([db.snapshot.seq, db.snapshot.docs.length], [151, 151], 'saved after first read')

  db.write('tx:5', 500)
  await same(mirror, db, 'edit')
  db.write('tx:new', 1)
  await same(mirror, db, 'new document')
  db.remove('tx:7')
  await same(mirror, db, 'deletion')
  db.write('tx:7', 700)
  await same(mirror, db, 'deleted and created again')
  db.remove('tx:8')
  await same(mirror, db, 'deletion, not in the snapshot yet')
  deepStrictEqual(db.snapshot.seq, 151, 'a few changes do not rewrite the snapshot')

  db.sinceLog = []
  await same(new DocMirror(db), db, 'start from an old snapshot')
  deepStrictEqual(db.sinceLog, [151], 'start reads only what changed after the snapshot')

  // An older, slower answer does not replace a newer one.
  db.delays = [20, 0]
  const first = mirror.refresh()
  db.write('tx:5', 501)
  await Promise.all([first, mirror.refresh()])
  deepStrictEqual(mirror.getByPrefix('tx:'), db.expected('tx:'), 'two refreshes at once')

  db.failChanges = true
  db.write('tx:5', 502)
  await rejects(mirror.refresh())
  db.failChanges = false
  await same(mirror, db, 'works after a failed read')

  db.failSaves = true
  for (let i = 0; i < 120; i++) db.write(`tx:more${i}`, i)
  await same(mirror, db, 'failed save')
  await saved()
  await same(new DocMirror(db), db, 'start after a failed save')

  // Another tab saved in between: its revision is taken, not guessed.
  db.failSaves = false
  db.snapshot._rev += 5
  for (let i = 0; i < 120; i++) db.write(`tx:more${i}`, -i)
  await same(mirror, db, 'after the other tab')
  await saved()
  deepStrictEqual(db.snapshot.seq, db.seq, 'saved over the snapshot of the other tab')

  console.log('ok')
}

void main()
