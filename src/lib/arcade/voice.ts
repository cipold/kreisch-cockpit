import type { Frame } from '../analysis/analyzer'
import { startThreshold } from '../analysis/session'
import type { Settings } from '../analysis/settings'

/** What a game hears. All values are ready for steering: smoothed, without dropouts and independent of the device. */
export interface VoiceInput {
  /** Somebody screams: a clear, sustained tone. Applause does not count, but loud laughter and talking close to the microphone may. */
  readonly screaming: boolean
  /** The scream keeps its pitch and its loudness, unlike laughter and talking. Comes 0.3 s later than `screaming`; for choices, not for steering. */
  readonly steady: boolean
  /** It is loud, no matter what it is: screams, laughter, a whole group. */
  readonly noisy: boolean
  /** 0 (just loud enough to count) to 1 (as loud as this group gets); 0 when it is not noisy. */
  readonly loudness: number
  /** 0 (silent room) to 1, also for quiet sounds below the threshold; 0.4 is the threshold of `noisy`. */
  readonly level: number
  /** Pitch of the scream; keeps its last value during breaks. Null until the first scream. */
  readonly hz: number | null
  /** The pitch from 0 (low, 250 Hz) to 1 (high, 1600 Hz), in equal musical steps. Nobody reaches all of it easily. */
  readonly pitch: number
  /** Length of the current scream; 0 when nobody screams. */
  readonly screamS: number
  /** Time since the last scream; 0 while somebody screams. */
  readonly silentS: number
}

export const LOW_HZ = 250
export const HIGH_HZ = 1600
const THRESHOLD_LEVEL = 0.4
const HYSTERESIS_DB = 6
const START_S = 0.06
/** Shorter dropouts do not end a scream. */
const HOLD_S = 0.13
const REFERENCE_S = 1
const ROOM_S = 12
/** Even while it is loud, the quietest moments of this time are the room: music, or an audience that is never silent. */
const BACKGROUND_S = 10
const MAX_START_DB = 95
/** After a scream its echo fades; only a sound that rises again, or does not fade in this time, is a new scream. */
const RISE_DB = 6
const FADE_S = 0.25
const FADE_DB = 4
/** Quiet microphones and small groups reach full power as well: the upper end follows them down this slowly. */
const LOUDEST_FOLLOWS_S = 6
/** Sorting the levels of the room in every frame would only cost time. */
const ROOM_INTERVAL_S = 0.25
const STEADY_S = 0.3
const STEADY_DB = 10
const STEADY_OCTAVES = 1 / 3
const PITCH_SMOOTHING_S = 0.05
const LEVEL_SMOOTHING_S = 0.04

/** Place of a pitch on the common scale from 0 (low) to 1 (high). */
export const pitchPosition = (hz: number) => Math.max(0, Math.min(1, Math.log2(hz / LOW_HZ) / Math.log2(HIGH_HZ / LOW_HZ)))

const quantile = (values: number[], share: number) => values.toSorted((a, b) => a - b)[Math.floor((values.length - 1) * share)]
/** Adds a value and forgets the oldest ones. */
function keep<T>(values: T[], value: T, length: number): void {
  values.push(value)
  while (values.length > length) values.shift()
}
const clamp01 = (value: number) => Math.max(0, Math.min(1, value))

/** Turns the measured frames of the microphone into the input of the games. Follows the noise of the room and the loudness of the group. */
export class Voice implements VoiceInput {
  screaming = false
  steady = false
  noisy = false
  loudness = 0
  level = 0
  hz: number | null = null
  screamS = 0
  silentS = 0
  private room: number[] = []
  private background: number[] = []
  private sinceRoomS = 0
  private recent: Frame[] = []
  /** The latest levels since the last scream; null as soon as its echo is over. */
  private echo: number[] | null = null
  private peaksDb: number[] = []
  private candidateS = 0
  private gapS = 0
  private quietS = 0
  private smoothDb: number | null = null
  private loudestDb = 110
  private startDb: number

  constructor(private readonly settings: Settings) {
    this.startDb = startThreshold([], settings)
  }

  get pitch(): number {
    return this.hz === null ? 0.5 : pitchPosition(this.hz)
  }

  /** Forgets the current scream, e.g. because the app itself plays a sound. */
  mute(durationS: number): void {
    this.endScream()
    this.noisy = false
    this.loudness = this.level = this.candidateS = 0
    this.silentS += durationS
    this.smoothDb = this.echo = null
    this.recent = []
    this.steady = false
  }

  push(frame: Frame, durationS: number): void {
    const blend = 1 - Math.exp(-durationS / LEVEL_SMOOTHING_S)
    this.smoothDb = this.smoothDb === null ? frame.db : this.smoothDb + (frame.db - this.smoothDb) * blend
    this.updateNoise(this.smoothDb, durationS)
    this.updateScream(frame, durationS)
    this.updateSteady(frame, durationS)
    this.followRoom(frame.db, durationS)
  }

  private updateNoise(db: number, durationS: number): void {
    const loud = db >= this.startDb - (this.noisy ? HYSTERESIS_DB : 0)
    this.quietS = loud ? 0 : this.quietS + durationS
    this.noisy = loud || (this.noisy && this.quietS < HOLD_S)
    if (loud) {
      const follow = db > this.loudestDb ? 0.2 : 1 - Math.exp(-durationS / LOUDEST_FOLLOWS_S)
      this.loudestDb = Math.min(118, this.loudestDb + (db - this.loudestDb) * follow)
    }
    const above = (db - this.startDb) / Math.max(15, this.loudestDb - this.startDb)
    this.loudness = this.noisy ? clamp01(above) : 0
    this.level = above >= 0 ? THRESHOLD_LEVEL + (1 - THRESHOLD_LEVEL) * clamp01(above) : THRESHOLD_LEVEL * clamp01(1 + (db - this.startDb) / 30)
  }

  private updateScream(frame: Frame, durationS: number): void {
    const { sustainProminenceDb, sustainDropDb } = this.settings
    const clear = frame.peakDb - frame.medianDb >= sustainProminenceDb
    if (!this.screaming) {
      this.silentS += durationS
      if (this.echo) {
        const [before] = this.echo
        const lasting = this.echo.length * durationS >= FADE_S && frame.db >= before! - FADE_DB
        if (frame.db < this.startDb || lasting || frame.db >= Math.min(...this.echo) + RISE_DB) this.echo = null
        else keep(this.echo, frame.db, Math.ceil(FADE_S / durationS))
      }
      this.candidateS = clear && this.echo === null && frame.db >= this.startDb ? this.candidateS + durationS : 0
      if (this.candidateS < START_S) return
      this.screaming = true
      this.screamS = this.candidateS
      this.silentS = this.gapS = 0
      this.hz = frame.hz ?? this.hz
      this.peaksDb = [frame.peakDb]
      return
    }
    const usualDb = quantile(this.peaksDb, 0.5) ?? -Infinity
    const sustained = clear && frame.db >= this.startDb - HYSTERESIS_DB && frame.peakDb >= usualDb - sustainDropDb
    this.screamS += durationS
    if (!sustained) {
      this.gapS += durationS
      if (this.gapS >= HOLD_S) {
        this.endScream()
        this.echo = [frame.db]
      }
      return
    }
    this.gapS = 0
    keep(this.peaksDb, frame.peakDb, Math.round(REFERENCE_S / durationS))
    if (frame.hz === null) return
    // In the first moment the old pitch is still that of the previous scream.
    const blend = this.screamS < 0.15 || this.hz === null ? 1 : 1 - Math.exp(-durationS / PITCH_SMOOTHING_S)
    this.hz = this.hz === null ? frame.hz : this.hz * (frame.hz / this.hz) ** blend
  }

  private updateSteady(frame: Frame, durationS: number): void {
    this.steady = false
    if (!this.screaming) return void (this.recent = [])
    const length = Math.round(STEADY_S / durationS)
    keep(this.recent, frame, length)
    if (this.recent.length < length) return
    let [lowDb, highDb, lowHz, highHz] = [Infinity, -Infinity, Infinity, 0]
    for (const { db, hz } of this.recent) {
      if (hz === null) return
      lowDb = Math.min(lowDb, db)
      highDb = Math.max(highDb, db)
      lowHz = Math.min(lowHz, hz)
      highHz = Math.max(highHz, hz)
    }
    this.steady = highDb - lowDb < STEADY_DB && Math.log2(highHz / lowHz) < STEADY_OCTAVES
  }

  private endScream(): void {
    if (!this.screaming) return
    this.screaming = false
    this.silentS = this.gapS
    this.screamS = this.gapS = this.candidateS = 0
  }

  private followRoom(db: number, durationS: number): void {
    const length = Math.round(BACKGROUND_S / durationS)
    if (!this.noisy) keep(this.room, db, Math.round(ROOM_S / durationS))
    keep(this.background, db, length)
    this.sinceRoomS += durationS
    if (this.sinceRoomS < ROOM_INTERVAL_S) return
    this.sinceRoomS = 0
    const constantDb = this.background.length < length ? -Infinity : quantile(this.background, 0.05)!
    this.startDb = Math.max(startThreshold(this.room, this.settings), Math.min(MAX_START_DB, constantDb + this.settings.ambientMarginDb))
  }
}

/**
 * Steering with the pitch, relative to the own voice: the first moment of a scream is the middle, higher is up to 1, lower down to -1.
 * Works for every voice without a calibration. Call reset() when the next child takes over.
 */
export class PitchSteering {
  /** -1 to 1; goes back to 0 when nobody screams. */
  value = 0
  private middle: number | null = null
  private first: number[] = []

  /** `spanOctaves` above the middle is 1; half an octave is easy for everybody. */
  constructor(private readonly spanOctaves = 0.5) {}

  reset(): void {
    this.value = 0
    this.middle = null
    this.first = []
  }

  update(dt: number, voice: VoiceInput): void {
    let target = 0
    if (voice.screaming && voice.hz !== null) {
      const octave = Math.log2(voice.hz)
      if (voice.screamS < 0.12) this.first = []
      if (this.middle === null) {
        this.first.push(octave)
        if (voice.screamS >= 0.35) this.middle = quantile(this.first, 0.5)!
      } else {
        // Beyond the end the middle follows, so that turning back always works at once.
        this.middle = Math.max(octave - this.spanOctaves, Math.min(octave + this.spanOctaves, this.middle))
        target = (octave - this.middle) / this.spanOctaves
      }
    }
    this.value += (target - this.value) * (1 - Math.exp(-dt / 0.08))
  }
}
