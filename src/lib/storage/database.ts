import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { Entry } from './entry'

interface Schema extends DBSchema {
  entries: { key: string; value: Entry }
  recordings: { key: string; value: ArrayBuffer }
}

export interface Stored {
  entry: Entry
  wav: ArrayBuffer
}

/** All data of the contest, stored in this browser only. */
export class Database {
  private constructor(private readonly db: IDBPDatabase<Schema>) {}

  static async open(name = 'kreisch-cockpit'): Promise<Database> {
    return new Database(
      await openDB<Schema>(name, 1, {
        upgrade(db) {
          db.createObjectStore('entries', { keyPath: 'id' })
          db.createObjectStore('recordings')
        },
      }),
    )
  }

  entries(): Promise<Entry[]> {
    return this.db.getAll('entries')
  }

  recording(id: string): Promise<ArrayBuffer | undefined> {
    return this.db.get('recordings', id)
  }

  /** Saves everything or nothing. */
  async save(items: Stored[]): Promise<void> {
    const tx = this.db.transaction(['entries', 'recordings'], 'readwrite')
    const writes = items.flatMap(({ entry, wav }) => [tx.objectStore('entries').put(entry), tx.objectStore('recordings').put(wav, entry.id)])
    await Promise.all([...writes, tx.done])
  }

  async update(entries: Entry[]): Promise<void> {
    const tx = this.db.transaction('entries', 'readwrite')
    await Promise.all([...entries.map((entry) => tx.store.put(entry)), tx.done])
  }

  async remove(ids: string[]): Promise<void> {
    const tx = this.db.transaction(['entries', 'recordings'], 'readwrite')
    await Promise.all([...ids.flatMap((id) => [tx.objectStore('entries').delete(id), tx.objectStore('recordings').delete(id)]), tx.done])
  }
}
