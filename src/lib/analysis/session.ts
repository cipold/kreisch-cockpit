import { HOP_SIZE, StreamAnalyzer, type Frame } from './analyzer'
import { analysisSettings, type AnalysisSettings, type Settings } from './settings'
import { ScreamTrack, type Metrics } from './track'

const START_FRAMES = 5
const HYSTERESIS_DB = 6
export const MIN_DURATION_S = 0.3
const LEAD_S = 0.3
const MAX_START_DB = 95

export const WAIT_TIMEOUT_S = 10
export const MAX_DURATION_S = 60

export type SessionStatus = 'waiting' | 'screaming' | 'finished' | 'timeout'

/** Everything needed to show a recorded scream again exactly as it was measured. */
export interface RecordedScream {
  /** Recording with a short lead before and after the scream. */
  samples: Float32Array
  sampleRate: number
  /** The scream inside the recording, in frames of HOP_SIZE samples; the end is exclusive. */
  startFrame: number
  endFrame: number
  stopDb: number
  analysis: AnalysisSettings
  metrics: Metrics
  clipped: boolean
}

/** Start threshold for a room, from the levels measured during the countdown. */
export function startThreshold(ambientDb: number[], settings: Settings): number {
  // The lower quartile ignores the beeps of the countdown and single shouts.
  const ambient = ambientDb.toSorted((a, b) => a - b)[Math.floor(ambientDb.length / 4)] ?? 0
  return Math.max(settings.minStartDb, Math.min(MAX_START_DB, ambient + settings.ambientMarginDb))
}

/** Listens for one scream: finds its start and end, measures it and keeps the recording. */
export class ScreamSession {
  status: SessionStatus = 'waiting'
  live: Frame | null = null
  track: ScreamTrack
  readonly startDb: number
  readonly stopDb: number
  private readonly frameS: number
  private readonly analyzer: StreamAnalyzer
  private readonly analysis: AnalysisSettings
  private hops: Float32Array[] = []
  private candidates: Frame[] = []
  private waitedFrames = 0
  startFrame = 0

  constructor(
    private readonly sampleRate: number,
    private readonly settings: Settings,
    startDb: number,
  ) {
    this.analysis = analysisSettings(settings)
    this.startDb = startDb
    this.stopDb = startDb - HYSTERESIS_DB
    this.frameS = HOP_SIZE / sampleRate
    this.analyzer = new StreamAnalyzer(sampleRate, this.analysis)
    this.track = new ScreamTrack(this.frameS, this.stopDb, this.analysis)
  }

  push(chunk: Float32Array): void {
    this.analyzer.push(chunk, (frame, hop) => {
      if (this.status === 'waiting' || this.status === 'screaming') this.next(frame, hop)
    })
  }

  private next(frame: Frame, hop: Float32Array): void {
    this.live = frame
    this.hops.push(hop)
    if (this.status === 'waiting') this.wait(frame)
    else this.scream(frame)
  }

  private wait(frame: Frame): void {
    this.waitedFrames++
    this.candidates = frame.db >= this.startDb ? [...this.candidates, frame] : []
    if (this.candidates.length >= START_FRAMES) {
      this.status = 'screaming'
      this.startFrame = this.hops.length - this.candidates.length
      this.track = ScreamTrack.from(this.candidates, this.frameS, this.stopDb, this.analysis)
      this.candidates = []
    } else if (this.candidates.length === 0 && this.waitedFrames * this.frameS >= WAIT_TIMEOUT_S) {
      this.status = 'timeout'
    }
  }

  private scream(frame: Frame): void {
    this.track.push(frame)
    const tooLong = this.track.frames.length * this.frameS >= MAX_DURATION_S
    if (this.track.gapS < this.settings.endGapS && !tooLong) return

    this.track.dropGap()
    if (this.track.latest.durationS >= MIN_DURATION_S) {
      this.status = 'finished'
    } else {
      this.status = 'waiting'
      this.track = new ScreamTrack(this.frameS, this.stopDb, this.analysis)
    }
  }

  result(): RecordedScream {
    if (this.status !== 'finished') throw new Error(`No result in status ${this.status}`)
    const lead = Math.ceil(LEAD_S / this.frameS)
    const from = Math.max(0, this.startFrame - lead)
    const end = this.startFrame + this.track.soundLength
    const hops = this.hops.slice(from, end + lead)
    const samples = new Float32Array(hops.length * HOP_SIZE)
    hops.forEach((hop, i) => samples.set(hop, i * HOP_SIZE))
    return {
      samples,
      sampleRate: this.sampleRate,
      startFrame: this.startFrame - from,
      endFrame: end - from,
      stopDb: this.stopDb,
      analysis: this.analysis,
      metrics: this.track.latest,
      clipped: this.track.frames.some((frame) => frame.clipped),
    }
  }
}
