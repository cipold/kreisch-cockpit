import { beforeEach, describe, expect, it, vi } from 'vitest'
import { bestOf, clearBest, saveBest, starsFor } from '../../src/lib/arcade/records'

const KEY = 'kreisch-cockpit-spiele'

describe('records of the games', () => {
  const stored = new Map<string, string>()
  beforeEach(() => {
    stored.clear()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => stored.set(key, value),
      removeItem: (key: string) => stored.delete(key),
    })
  })

  it('keep the best score of every game', () => {
    expect(bestOf('echo')).toBeNull()
    expect([saveBest('echo', 5), saveBest('echo', 5), saveBest('echo', 4), saveBest('echo', 7)]).toEqual([true, false, false, true])
    expect(saveBest('ampel', 0)).toBe(false)
    expect([bestOf('echo'), bestOf('ampel')]).toEqual([7, null])
    clearBest()
    expect(bestOf('echo')).toBeNull()
  })

  it('survive damaged data and a browser that stores nothing', () => {
    for (const damaged of ['no json', 'null', '{"echo":"5"}']) {
      stored.set(KEY, damaged)
      expect(bestOf('echo')).toBeNull()
    }
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new Error('full')
      },
    })
    expect(saveBest('echo', 5)).toBe(true)
  })

  it('give the stars that are reached', () => expect([9, 10, 20, 99].map((score) => starsFor(score, [10, 20, 30]))).toEqual([0, 1, 2, 3]))
})
