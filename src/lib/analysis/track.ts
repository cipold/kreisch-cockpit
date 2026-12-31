import type { Frame } from './analyzer'
import type { AnalysisSettings } from './settings'

export interface Metrics {
  durationS: number
  maxDb: number | null
  maxHz: number | null
}

/** A maximum must be held for this many frames (about 60 and 110 ms), so a click or a clap does not win. */
const HELD_LEVEL_FRAMES = 3
const HELD_PITCH_FRAMES = 5
/** The level of the last second decides whether the scream goes on; screams start louder than they continue. */
const REFERENCE_S = 1
const PITCH_TOLERANCE = 1.12

/** Loud and high screams crack the glass: at 110 dB, 1800 Hz break it in 1.5 s and 600 Hz in 7 s. */
function glassStressPerSecond({ db, hz }: Frame): number {
  const loud = Math.min(1.2, Math.max(0, (db - 88) / 22))
  const high = Math.min(1.2, Math.max(0, ((hz ?? 0) - 300) / 1500))
  return loud * high * 0.7
}

const larger = (a: number | null, b: number) => (a === null || b > a ? b : a)

/**
 * The frames of one scream with the running result after each frame. The live display, the final result,
 * and the replay all read from it, so they cannot disagree.
 */
export class ScreamTrack {
  readonly frames: Frame[] = []
  readonly metrics: Metrics[] = []
  /** Damage of the glass after each frame; 1 breaks it. */
  readonly glass: number[] = []
  /** Length in frames up to the last one that belongs to the scream, i.e. without the pause after it. */
  soundLength = 0
  private loudFrames: Frame[] = []
  private recentPeaksDb: number[] = []

  constructor(
    readonly frameS: number,
    private readonly stopDb: number,
    private readonly settings: AnalysisSettings,
  ) {}

  static from(frames: Frame[], frameS: number, stopDb: number, settings: AnalysisSettings): ScreamTrack {
    const track = new ScreamTrack(frameS, stopDb, settings)
    for (const frame of frames) track.push(frame)
    return track
  }

  get latest(): Metrics {
    return this.metrics.at(-1) ?? { durationS: 0, maxDb: null, maxHz: null }
  }

  /** Time since the scream was last heard. */
  get gapS(): number {
    return (this.frames.length - this.soundLength) * this.frameS
  }

  /** Whether the scream goes on in this frame. Other frames neither count for the result nor extend the duration. */
  private sustains({ db, peakDb, medianDb }: Frame): boolean {
    const { sustainProminenceDb, sustainDropDb } = this.settings
    const usualDb = this.recentPeaksDb.toSorted((a, b) => a - b)[Math.floor(this.recentPeaksDb.length / 2)] ?? -Infinity
    return db >= this.stopDb && peakDb - medianDb >= sustainProminenceDb && peakDb >= usualDb - sustainDropDb
  }

  push(frame: Frame): void {
    const sustained = this.sustains(frame)
    this.frames.push(frame)
    const previous = this.latest
    const glass = this.glass.at(-1) ?? 0
    if (!sustained) {
      this.loudFrames = []
      this.metrics.push(previous)
      this.glass.push(glass)
      return
    }
    this.soundLength = this.frames.length
    this.recentPeaksDb = [...this.recentPeaksDb, frame.peakDb].slice(-Math.round(REFERENCE_S / this.frameS))
    this.loudFrames = [...this.loudFrames, frame].slice(-HELD_PITCH_FRAMES)
    const level = this.heldLevel()
    const pitch = this.heldPitch()
    this.metrics.push({
      durationS: this.frames.length * this.frameS,
      maxDb: level === null ? previous.maxDb : larger(previous.maxDb, level),
      maxHz: pitch === null ? previous.maxHz : larger(previous.maxHz, pitch),
    })
    this.glass.push(Math.min(1, glass + glassStressPerSecond(frame) * this.frameS))
  }

  /** Drops the pause that ended the scream. */
  dropGap(): void {
    this.frames.length = this.metrics.length = this.glass.length = this.soundLength
  }

  private heldLevel(): number | null {
    const recent = this.loudFrames.slice(-HELD_LEVEL_FRAMES)
    return recent.length < HELD_LEVEL_FRAMES ? null : Math.min(...recent.map((frame) => frame.db))
  }

  private heldPitch(): number | null {
    if (this.loudFrames.length < HELD_PITCH_FRAMES) return null
    const pitches = this.loudFrames.map((frame) => frame.hz)
    if (pitches.includes(null)) return null
    const lowest = Math.min(...(pitches as number[]))
    return Math.max(...(pitches as number[])) <= lowest * PITCH_TOLERANCE ? lowest : null
  }
}
