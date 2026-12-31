export interface AnalysisSettings {
  /** Displayed dB = level relative to full scale + this offset (calibration). */
  dbOffset: number
  /** The peak search and the level use only this band; rumble below it is ignored. */
  minHz: number
  maxHz: number
  /** A peak counts as clear when it stands this far above the median of the spectrum. */
  peakProminenceDb: number
  /** Minimum level of a peak. */
  minPeakDb: number
  /** A scream goes on while its strongest peak stands this far above the median ... */
  sustainProminenceDb: number
  /** ... and is at most this much quieter than the scream was during the last second. Laughter and applause fail one or the other. */
  sustainDropDb: number
}

export interface DetectionSettings {
  /** Quietest level that can start a scream, however quiet the room is. */
  minStartDb: number
  /** A scream must be this much louder than the room. */
  ambientMarginDb: number
  /** Time without a sustaining peak that ends a scream. Shorter gaps are bridged. */
  endGapS: number
}

export type Settings = AnalysisSettings & DetectionSettings

export const DEFAULT_SETTINGS: Settings = {
  // Typical laptop and tablet microphones reach full scale at about 120 dB SPL.
  dbOffset: 120,
  minHz: 200,
  maxHz: 8000,
  peakProminenceDb: 25,
  minPeakDb: 65,
  sustainProminenceDb: 15,
  sustainDropDb: 15,
  minStartDb: 75,
  ambientMarginDb: 15,
  endGapS: 0.25,
}

export const SETTING_RANGES: Record<keyof Settings, { min: number; max: number; step: number; label: string; unit: string }> = {
  dbOffset: { min: 60, max: 180, step: 1, label: 'Kalibrierung', unit: 'dB' },
  minHz: { min: 50, max: 1000, step: 50, label: 'Frequenz von', unit: 'Hz' },
  maxHz: { min: 2000, max: 12000, step: 100, label: 'Frequenz bis', unit: 'Hz' },
  peakProminenceDb: { min: 5, max: 60, step: 1, label: 'Peak-Abstand zum Median', unit: 'dB' },
  minPeakDb: { min: 20, max: 120, step: 1, label: 'Peak-Mindestpegel', unit: 'dB' },
  minStartDb: { min: 30, max: 110, step: 1, label: 'Startschwelle mindestens', unit: 'dB' },
  ambientMarginDb: { min: 3, max: 40, step: 1, label: 'Abstand zum Raum', unit: 'dB' },
  sustainProminenceDb: { min: 5, max: 60, step: 1, label: 'Weiter: Peak über Median', unit: 'dB' },
  sustainDropDb: { min: 5, max: 60, step: 1, label: 'Weiter: höchstens leiser um', unit: 'dB' },
  endGapS: { min: 0.1, max: 2, step: 0.05, label: 'Pause bis Ende', unit: 's' },
}

/** The part of the settings that is stored with a recording, so that it can be measured again. */
export function analysisSettings(settings: AnalysisSettings): AnalysisSettings {
  const { dbOffset, minHz, maxHz, peakProminenceDb, minPeakDb, sustainProminenceDb, sustainDropDb } = settings
  return { dbOffset, minHz, maxHz, peakProminenceDb, minPeakDb, sustainProminenceDb, sustainDropDb }
}

/** Keeps known numeric values inside their range; everything else falls back to the default. */
export function sanitizeSettings(input: unknown): Settings {
  const source = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>
  const result = { ...DEFAULT_SETTINGS }
  for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
    const value = source[key]
    const { min, max } = SETTING_RANGES[key]
    if (typeof value === 'number' && Number.isFinite(value)) result[key] = Math.min(max, Math.max(min, value))
  }
  return result
}
