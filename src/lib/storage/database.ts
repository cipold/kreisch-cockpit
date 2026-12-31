import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { Entry } from './entry'

interface Schema extends DBSchema {
  entries: { key: string; value: Entry }
  recordings: { key: string; value: ArrayBuffer }
  gifs: { key: string; value: ArrayBuffer }
}

export interface Stored {
  entry: Entry
  wav: ArrayBuffer
  /** Missing when there was no camera. */
  gif?: ArrayBuffer | undefined
}

/** All data of the contest, stored in this browser only. */
export class Database {
  private constructor(private readonly db: IDBPDatabase<Schema>) {}

  static async open(name = 'kreisch-cockpit'): Promise<Database> {
    return new Database(
      await openDB<Schema>(name, 2, {
        upgrade(db, oldVersion) {
          if (oldVersion < 1) {
            db.createObjectStore('entries', { keyPath: 'id' })
            db.createObjectStore('recordings')
          }
          db.createObjectStore('gifs')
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

  gif(id: string): Promise<ArrayBuffer | undefined> {
    return this.db.get('gifs', id)
  }

  /** Saves everything or nothing. */
  async save(items: Stored[]): Promise<void> {
    const tx = this.db.transaction(['entries', 'recordings', 'gifs'], 'readwrite')
    const writes = items.flatMap(({ entry, wav, gif }) => [
      tx.objectStore('entries').put(entry),
      tx.objectStore('recordings').put(wav, entry.id),
      ...(gif ? [tx.objectStore('gifs').put(gif, entry.id)] : []),
    ])
    await Promise.all([...writes, tx.done])
  }

  async update(entries: Entry[]): Promise<void> {
    const tx = this.db.transaction('entries', 'readwrite')
    await Promise.all([...entries.map((entry) => tx.store.put(entry)), tx.done])
  }

  async remove(ids: string[]): Promise<void> {
    const stores = ['entries', 'recordings', 'gifs'] as const
    const tx = this.db.transaction(stores, 'readwrite')
    await Promise.all([...ids.flatMap((id) => stores.map((store) => tx.objectStore(store).delete(id))), tx.done])
  }
}
