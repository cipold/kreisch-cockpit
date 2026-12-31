import 'fake-indexeddb/auto'
import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { ScreamSession } from '../src/lib/analysis/session'
import { analysisSettings, DEFAULT_SETTINGS } from '../src/lib/analysis/settings'
import { synthScream } from '../src/lib/analysis/synth'
import { encodeGif } from '../src/lib/camera/gif'
import { compare } from '../src/lib/game/compare'
import { CATEGORIES, isRecord, playersOf, recordsOf, topList } from '../src/lib/game/leaderboard'
import { openDB } from 'idb'
import { createBackup, readBackup } from '../src/lib/storage/backup'
import { Database } from '../src/lib/storage/database'
import type { Entry } from '../src/lib/storage/entry'
import { isOutdated, remeasure } from '../src/lib/storage/remeasure'
import { decodeWav, encodeWav } from '../src/lib/storage/wav'

let counter = 0
function entry(name: string, maxDb: number, extra: Partial<Entry> = {}): Entry {
  counter++
  return {
    id: `id-${counter}`,
    name,
    createdAt: counter,
    sampleRate: 48000,
    startFrame: 0,
    endFrame: 10,
    stopDb: 70,
    clipped: false,
    analysis: analysisSettings(DEFAULT_SETTINGS),
    metrics: { durationS: 1, maxDb, maxHz: null },
    ...extra,
  }
}
const wav = encodeWav(Float32Array.of(0, 0.5, -0.5, 1, -1), 44100)

const gif = await encodeGif([() => ({ width: 2, height: 1, data: Uint8ClampedArray.of(255, 0, 0, 255, 0, 0, 255, 255), ms: 100 })])

describe('leaderboard', () => {
  it('lists every child once with the best value and five children in total', () => {
    const entries = [entry('Mia', 100), entry(' mia ', 104), entry('Mia', 102), ...Array.from({ length: 12 }, (_, i) => entry(`Kind ${i}`, 90 - i))]
    expect(topList(entries, CATEGORIES.loud).map(({ value }) => value)).toEqual([104, 90, 89, 88, 87])
    // After deleting the best scream, the next best one of the same child counts.
    expect(
      topList(
        entries.filter((_, i) => i !== 1),
        CATEGORIES.loud,
      )[0]!.value,
    ).toBe(102)
  })

  it('takes the best scream of a child for each category', () => {
    const loud = entry('Mia', 110, { metrics: { durationS: 1, maxDb: 110, maxHz: 500 } })
    const high = entry('Mia', 90, { metrics: { durationS: 2, maxDb: 90, maxHz: 900 } })
    expect([CATEGORIES.loud, CATEGORIES.high, CATEGORIES.long].map((category) => topList([loud, high], category).map((item) => item.entry))).toEqual([
      [loud],
      [high],
      [high],
    ])
  })

  it('puts the earlier of two equal entries first and skips missing values', () => {
    const [first, second] = [entry('Anna', 100), entry('Ben', 100)]
    expect(topList([second, first], CATEGORIES.loud)[0]!.entry).toBe(first)
    expect(topList([first], CATEGORIES.high)).toEqual([])
  })

  it('knows records', () => {
    const records = recordsOf([entry('Anna', 100)])
    expect(records).toEqual({ loud: 100, high: null, long: 1 })
    expect(isRecord({ durationS: 1, maxDb: 101, maxHz: 500 }, records, CATEGORIES.loud)).toBe(true)
    expect(isRecord({ durationS: 1, maxDb: 101, maxHz: 500 }, records, CATEGORIES.high)).toBe(true)
    expect(isRecord({ durationS: 1, maxDb: 101, maxHz: 500 }, records, CATEGORIES.long)).toBe(false)
  })

  it('lists every name once, the latest first, with one animal for all its screams', () => {
    const loud = entry('Mia', 115, { metrics: { durationS: 1, maxDb: 115, maxHz: 400 } })
    const other = entry('Ben', 90)
    const long = entry('mia', 90, { metrics: { durationS: 9, maxDb: 90, maxHz: 600 } })
    const players = playersOf([loud, other, long])
    expect(players.map(({ name, animal, count }) => [name, animal.icon, count])).toEqual([
      ['mia', 'wolf', 2],
      ['Ben', 'frog', 1],
    ])
  })

  it('finds the comparison for a value', () => {
    expect(compare('loud', 112).icon).toBe('lion')
    expect(compare('loud', 111.9).icon).toBe('elephant')
    expect(compare('long', 0.3).icon).toBe('frog')
  })
})

describe('storage', () => {
  it('keeps a recording through WAV', () => {
    const { samples, sampleRate } = decodeWav(wav)
    expect(sampleRate).toBe(44100)
    expect([...samples].map((x) => Math.round(x * 100) / 100)).toEqual([0, 0.5, -0.5, 1, -1])
    expect(() => decodeWav(new ArrayBuffer(10))).toThrow()
  })

  it('saves, renames and removes entries together with their recordings', async () => {
    const db = await Database.open('test')
    const [a, b] = [entry('A', 1), entry('B', 2)]
    await db.save([
      { entry: a, wav },
      { entry: b, wav },
    ])
    await db.update([{ ...a, name: 'Anna' }])
    await db.remove([b.id])
    expect(await db.entries()).toEqual([{ ...a, name: 'Anna' }])
    expect((await db.recording(a.id))!.byteLength).toBe(wav.byteLength)
    expect(await db.recording(b.id)).toBeUndefined()
  })

  it('keeps the data of the version without GIFs', async () => {
    const old = await openDB('old', 1, {
      upgrade(db) {
        db.createObjectStore('entries', { keyPath: 'id' })
        db.createObjectStore('recordings')
      },
    })
    const a = entry('A', 1)
    await old.put('entries', a)
    await old.put('recordings', wav, a.id)
    old.close()
    const db = await Database.open('old')
    expect(await db.entries()).toEqual([a])
    expect((await db.recording(a.id))!.byteLength).toBe(wav.byteLength)
    expect(await db.gif(a.id)).toBeUndefined()
  })

  it('saves and removes the GIF together with the entry', async () => {
    const db = await Database.open('gifs')
    const a = entry('A', 1)
    await db.save([{ entry: a, wav, gif }])
    expect(await db.gif(a.id)).toEqual(gif)
    await db.remove([a.id])
    expect(await db.gif(a.id)).toBeUndefined()
  })

  it('measures an entry of an older version again', () => {
    const session = new ScreamSession(48000, DEFAULT_SETTINGS, 75)
    session.push(synthScream({ sampleRate: 48000, durationS: 1, hz: 2000 }))
    const { samples, ...scream } = session.result()
    const old: Entry = { ...entry('Mia', 0), ...scream, metrics: { ...scream.metrics, maxHz: 6000 } }
    expect(isOutdated(old)).toBe(true)
    const updated = remeasure(old, encodeWav(samples, 48000))
    expect(isOutdated(updated)).toBe(false)
    expect(updated.metrics.maxHz).toBeCloseTo(scream.metrics.maxHz!, 0)
    expect(updated.metrics.durationS).toBe(scream.metrics.durationS)
  })

  it('restores a backup and rejects other files', () => {
    const a = entry('Zoë 🦁', 99)
    const restored = readBackup(createBackup([{ entry: a, wav }]))
    expect(restored[0]!.entry).toEqual(a)
    expect(new Uint8Array(restored[0]!.wav)).toEqual(new Uint8Array(wav))
    expect(restored[0]!.gif).toBeUndefined()
    expect(readBackup(createBackup([{ entry: a, wav, gif }]))[0]!.gif).toEqual(gif)
    expect(() => readBackup(createBackup([{ entry: a, wav, gif: new ArrayBuffer(20) }]))).toThrow(/damaged/)
    const withList = (list: unknown) => zipSync({ 'bestenliste.json': strToU8(JSON.stringify(list)) })
    expect(() => readBackup(strToU8('no zip'))).toThrow()
    expect(() => readBackup(withList({ format: 'x', entries: [] }))).toThrow()
    expect(() => readBackup(withList({ format: 'kreisch-cockpit-1', entries: [{ id: 1 }] }))).toThrow()
    expect(() => readBackup(withList({ format: 'kreisch-cockpit-1', entries: [a] }))).toThrow(/missing/)
  })
})
