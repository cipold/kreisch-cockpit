import { animalOf, profileOf, type Animal } from './animal'
import type { Metrics } from '../analysis/track'
import type { Entry } from '../storage/entry'

export const LIST_LENGTH = 5

export type CategoryKey = 'loud' | 'high' | 'long'

export interface Category {
  key: CategoryKey
  title: string
  short: string
  unit: string
  value: (metrics: Metrics) => number | null
  format: (value: number) => string
}

const formatter = (digits: number) => {
  const format = new Intl.NumberFormat('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: false })
  return (value: number) => format.format(value)
}

export const CATEGORIES: Record<CategoryKey, Category> = {
  loud: { key: 'loud', title: 'Am lautesten', short: 'Lautstärke', unit: 'dB', value: (m) => m.maxDb, format: formatter(1) },
  high: { key: 'high', title: 'Am höchsten', short: 'Tonhöhe', unit: 'Hz', value: (m) => m.maxHz, format: formatter(0) },
  long: { key: 'long', title: 'Am längsten', short: 'Dauer', unit: 's', value: (m) => m.durationS, format: formatter(1) },
}
export const CATEGORY_LIST = Object.values(CATEGORIES)

export const cleanName = (name: string) => name.trim().replace(/\s+/g, ' ')
export const playerKey = (name: string) => cleanName(name).toLocaleLowerCase('de')

export interface Ranked {
  entry: Entry
  value: number
}

/**
 * The best children of a category, each with the best scream for this category; the earlier entry wins a tie.
 * All other screams stay stored, so the next best one moves up when an entry is deleted.
 */
export function topList(entries: Entry[], category: Category): Ranked[] {
  const listed = new Set<string>()
  return entries
    .map((entry) => ({ entry, value: category.value(entry.metrics) }))
    .filter((item): item is Ranked => item.value !== null)
    .sort((a, b) => b.value - a.value || a.entry.createdAt - b.entry.createdAt)
    .filter(({ entry }) => {
      const key = playerKey(entry.name)
      return !listed.has(key) && listed.add(key)
    })
    .slice(0, LIST_LENGTH)
}

export type Records = Record<CategoryKey, number | null>

export function recordsOf(entries: Entry[]): Records {
  const best = (key: CategoryKey) => topList(entries, CATEGORIES[key])[0]?.value ?? null
  return { loud: best('loud'), high: best('high'), long: best('long') }
}

export function isRecord(metrics: Metrics, records: Records, { key, value }: Category): boolean {
  const own = value(metrics)
  return own !== null && own > (records[key] ?? 0)
}

export interface Player {
  key: string
  name: string
  /** Follows from the best values of all screams of the child, so it is the same in every list. */
  animal: Animal
  count: number
}

/** Every name used so far, the most recent first. */
export function playersOf(entries: Entry[]): Player[] {
  const groups = new Map<string, Entry[]>()
  for (const entry of entries.toSorted((a, b) => b.createdAt - a.createdAt)) {
    const key = playerKey(entry.name)
    groups.set(key, [...(groups.get(key) ?? []), entry])
  }
  return [...groups].map(([key, own]) => ({
    key,
    name: own[0]!.name,
    animal: animalOf(profileOf(own.map(({ metrics }) => metrics))),
    count: own.length,
  }))
}
