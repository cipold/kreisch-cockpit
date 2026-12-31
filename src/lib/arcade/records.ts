const KEY = 'kreisch-cockpit-spiele'

function load(): Record<string, number> {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    if (typeof stored !== 'object' || stored === null) return {}
    return Object.fromEntries(Object.entries(stored).filter(([, value]) => typeof value === 'number' && Number.isFinite(value)))
  } catch {
    return {}
  }
}

export const bestOf = (id: string): number | null => load()[id] ?? null

/** Keeps the score when it is the best one so far; returns whether it is. */
export function saveBest(id: string, score: number): boolean {
  const best = bestOf(id)
  if (score <= 0 || (best !== null && score <= best)) return false
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...load(), [id]: score }))
  } catch {
    // The record only lasts longer when the browser allows it; the game goes on.
  }
  return true
}

export const clearBest = () => localStorage.removeItem(KEY)

export const starsFor = (score: number, stars: readonly number[]) => stars.filter((needed) => score >= needed).length
