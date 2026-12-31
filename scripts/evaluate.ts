import { readFileSync } from 'node:fs'
import { DEFAULT_SETTINGS, type AnalysisSettings } from '../src/lib/analysis/settings'
import type { Metrics } from '../src/lib/analysis/track'
import { readBackup } from '../src/lib/storage/backup'
import { remeasure } from '../src/lib/storage/remeasure'

const show = ({ durationS, maxDb, maxHz }: Metrics) => `${durationS.toFixed(2)} s  ${maxDb?.toFixed(1) ?? '–'} dB  ${maxHz?.toFixed(0) ?? '–'} Hz`

/** Compares the stored results of a backup with today's measurement: evaluate <backup.zip> [setting=value ...] */
export function evaluate([file, ...options]: string[]): void {
  if (!file) throw new Error('Usage: npm run evaluate -- <backup.zip> [setting=value ...]')
  const overrides = Object.fromEntries(
    options.map((option) => {
      const [key = '', value] = option.split('=')
      if (!(key in DEFAULT_SETTINGS) || !Number.isFinite(Number(value))) throw new Error(`Unknown setting: ${option}`)
      return [key, Number(value)]
    }),
  ) as Partial<AnalysisSettings>
  console.table(
    readBackup(readFileSync(file)).map(({ entry, wav }) => ({
      name: entry.name,
      stored: show(entry.metrics),
      now: show(remeasure(entry, wav, overrides).metrics),
    })),
  )
}
