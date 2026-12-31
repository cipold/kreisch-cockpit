import { analyzeAll, HOP_SIZE } from '../analysis/analyzer'
import { MEASUREMENT_VERSION } from '../analysis/replay'
import { MIN_DURATION_S } from '../analysis/session'
import { analysisSettings, DEFAULT_SETTINGS, type AnalysisSettings } from '../analysis/settings'
import { ScreamTrack } from '../analysis/track'
import type { Entry } from './entry'
import { decodeWav } from './wav'

export const isOutdated = (entry: Entry) => entry.measurementVersion !== MEASUREMENT_VERSION

/** The entry with the end and the results the current measurement would find; the recording stays as it is. */
export function remeasure(entry: Entry, wav: ArrayBuffer, overrides: Partial<AnalysisSettings> = {}): Entry {
  // Only the calibration belongs to the recording. With one set of thresholds all entries are comparable.
  const analysis = analysisSettings({ ...DEFAULT_SETTINGS, ...overrides, dbOffset: entry.analysis.dbOffset })
  const frames = analyzeAll(decodeWav(wav).samples, entry.sampleRate, analysis).slice(entry.startFrame)
  const track = new ScreamTrack(HOP_SIZE / entry.sampleRate, entry.stopDb, analysis)
  for (const frame of frames) {
    track.push(frame)
    if (track.gapS >= DEFAULT_SETTINGS.endGapS) break
  }
  const updated = { ...entry, analysis, measurementVersion: MEASUREMENT_VERSION }
  // Nobody loses a saved scream because today's rules would not accept it.
  if (track.latest.durationS < MIN_DURATION_S) return updated
  return { ...updated, endFrame: entry.startFrame + track.soundLength, metrics: track.latest }
}
