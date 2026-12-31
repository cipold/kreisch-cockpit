import FFT from 'fft.js'
import { PitchTracker, refinePeak } from './pitch'
import type { AnalysisSettings } from './settings'

export const WINDOW_SIZE = 2048
export const HOP_SIZE = 1024

const CLIP_LEVEL = 0.99
const CLIP_SAMPLES = 3
const SILENCE_DB = -120

export interface Frame {
  /** Level in calibrated dB. */
  db: number
  /** Pitch (fundamental) of the voice, or null when no peak is clear enough. */
  hz: number | null
  /** The microphone reached its limit, so the real level was higher. */
  clipped: boolean
  /** Level of the strongest peak, whether or not it is clear enough for a pitch. */
  peakDb: number
  /** Median level of the spectrum, i.e. of the noise around the peak. */
  medianDb: number
}

export interface Spectrum extends Omit<Frame, 'hz'> {
  /** Whether the strongest peak is clear enough to look for a pitch. */
  clear: boolean
  /** Calibrated level per FFT bin; a sine shows its own level at its bin. */
  bins: Float32Array
  binHz: number
  peakHz: number
}

const hann = Float32Array.from({ length: WINDOW_SIZE }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / WINDOW_SIZE))
const hannSum = WINDOW_SIZE / 2
const hannSquareSum = (WINDOW_SIZE * 3) / 8

const fft = new FFT(WINDOW_SIZE)
const windowed = new Float32Array(WINDOW_SIZE)
const transformed = fft.createComplexArray()

/** Level in dB of a mean power, where a full-scale sine (power 0.5) is 0 dB. */
const powerToDb = (power: number) => (power > 0 ? Math.max(SILENCE_DB, 10 * Math.log10(power * 2)) : SILENCE_DB)

function isClipped(samples: Float32Array): boolean {
  let count = 0
  for (const sample of samples) if (Math.abs(sample) >= CLIP_LEVEL && ++count >= CLIP_SAMPLES) return true
  return false
}

/** Analyzes one window of WINDOW_SIZE samples. Pure: the same samples always give the same result. */
export function analyzeWindow(samples: Float32Array, sampleRate: number, settings: AnalysisSettings): Spectrum {
  for (let i = 0; i < WINDOW_SIZE; i++) windowed[i] = samples[i]! * hann[i]!
  fft.realTransform(transformed, windowed)

  const binHz = sampleRate / WINDOW_SIZE
  const bins = new Float32Array(WINDOW_SIZE / 2)
  const first = Math.max(1, Math.ceil(settings.minHz / binHz))
  const last = Math.min(bins.length - 2, Math.floor(settings.maxHz / binHz))

  let bandPower = 0
  let peak = first
  for (let k = 0; k < bins.length; k++) {
    const re = transformed[2 * k]!
    const im = transformed[2 * k + 1]!
    const square = re * re + im * im
    bins[k] = powerToDb((2 * square) / (hannSum * hannSum)) + settings.dbOffset
    if (k >= first) bandPower += (2 * square) / (WINDOW_SIZE * hannSquareSum)
    if (k >= first && k <= last && bins[k]! > bins[peak]!) peak = k
  }

  const { bin, db: peakDb } = refinePeak(bins, peak)
  const peakHz = bin * binHz

  const medianDb = bins.slice(first, last + 1).sort()[Math.floor((last - first) / 2)]!
  const clear = peakDb - medianDb >= settings.peakProminenceDb && peakDb >= settings.minPeakDb

  return {
    db: powerToDb(bandPower) + settings.dbOffset,
    clear,
    clipped: isClipped(samples),
    bins,
    binHz,
    medianDb,
    peakHz,
    peakDb,
  }
}

/** Cuts a stream of any chunk size into overlapping windows; one frame per HOP_SIZE samples. */
export class StreamAnalyzer {
  private readonly window = new Float32Array(WINDOW_SIZE)
  private filled = 0
  private readonly pitch = new PitchTracker()

  constructor(
    private readonly sampleRate: number,
    private readonly settings: AnalysisSettings,
  ) {}

  push(chunk: Float32Array, onFrame: (frame: Frame, hop: Float32Array) => void): void {
    const start = WINDOW_SIZE - HOP_SIZE
    for (let offset = 0; offset < chunk.length;) {
      const count = Math.min(HOP_SIZE - this.filled, chunk.length - offset)
      this.window.set(chunk.subarray(offset, offset + count), start + this.filled)
      this.filled += count
      offset += count
      if (this.filled < HOP_SIZE) return
      const { bins, binHz, clear, db, clipped, peakDb, medianDb } = analyzeWindow(this.window, this.sampleRate, this.settings)
      const hz = clear ? this.pitch.next(bins, binHz, medianDb, this.settings.maxHz) : this.pitch.skip()
      onFrame({ db, hz, clipped, peakDb, medianDb }, this.window.slice(start))
      this.window.copyWithin(0, HOP_SIZE)
      this.filled = 0
    }
  }
}

export function analyzeAll(samples: Float32Array, sampleRate: number, settings: AnalysisSettings): Frame[] {
  const frames: Frame[] = []
  new StreamAnalyzer(sampleRate, settings).push(samples, (frame) => frames.push(frame))
  return frames
}
