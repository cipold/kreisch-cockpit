import type { RecordedScream } from '../analysis/session'

/** One saved scream. The recording is stored separately, so the lists load without the audio. */
export interface Entry extends Omit<RecordedScream, 'samples'> {
  id: string
  name: string
  createdAt: number
  /** Version of the measurement behind the metrics; missing in entries of the first version. */
  measurementVersion?: number
}

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)

/** Guards against foreign or damaged backup files. */
export function isEntry(value: unknown): value is Entry {
  if (typeof value !== 'object' || value === null) return false
  const entry = value as Entry
  const { metrics, analysis } = entry
  return (
    typeof entry.id === 'string' &&
    typeof entry.name === 'string' &&
    entry.name.trim() !== '' &&
    [entry.createdAt, entry.sampleRate, entry.startFrame, entry.endFrame, entry.stopDb].every(isNumber) &&
    typeof metrics === 'object' &&
    metrics !== null &&
    isNumber(metrics.durationS) &&
    [metrics.maxDb, metrics.maxHz].every((x) => x === null || isNumber(x)) &&
    typeof analysis === 'object' &&
    analysis !== null &&
    [analysis.dbOffset, analysis.minHz, analysis.maxHz, analysis.peakProminenceDb, analysis.minPeakDb].every(isNumber)
  )
}
