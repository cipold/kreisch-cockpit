import { analyzeAll, HOP_SIZE } from './analyzer'
import type { RecordedScream } from './session'
import { analysisSettings, DEFAULT_SETTINGS } from './settings'
import { ScreamTrack } from './track'

/** Increase it when the measurement or the name of an analysis setting changes; saved screams are then measured again from their recordings. */
export const MEASUREMENT_VERSION = 6

/** Measures a recording again; gives the same frames as the live measurement. */
export function trackOf(scream: RecordedScream): ScreamTrack {
  // A setting that is newer than the recording takes its default; undefined would silently stop the measurement.
  const analysis = analysisSettings({ ...DEFAULT_SETTINGS, ...scream.analysis })
  const frames = analyzeAll(scream.samples, scream.sampleRate, analysis)
  return ScreamTrack.from(frames.slice(scream.startFrame, scream.endFrame), HOP_SIZE / scream.sampleRate, scream.stopDb, analysis)
}
