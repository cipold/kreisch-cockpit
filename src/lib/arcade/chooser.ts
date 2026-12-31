import type { VoiceInput } from './voice'

/** Silence that separates two screams; a breath in between is enough. */
const BREAK_S = 0.25
/** After opening a screen everybody has to be quiet for a moment, so that the end of a game chooses nothing. */
const READY_SILENCE_S = 0.6
/** On top of the time until a scream is steady; together a scream of about 0.7 s. */
const CONFIRM_S = 0.3
/** The second scream may miss the item by this share of its size. */
const TOLERANCE = 0.4
/** The pointer only moves on when it is this far (in items) beyond the edge, so it does not flicker between two items. */
const STICKINESS = 0.2
const FORGET_S = 8

/**
 * Choosing by screaming: the pitch of a scream points at an item, a second, separate scream at the same pitch confirms it.
 * The items lie side by side on the common pitch scale, the first one is the lowest.
 */
export class Chooser {
  /** Item the scream points at, or the last one it pointed at. */
  selected: number | null = null
  /** The selected item waits for the second scream. */
  armed = false
  /** Progress of the confirming scream, 0 to 1. */
  confirmation = 0
  /** Item that has been confirmed. */
  chosen: number | null = null
  /** The second scream was too short. */
  tooShort = false
  ready = false
  private wasScreaming = false
  private confirming = false
  private idleS = 0

  constructor(readonly count: number) {}

  /** Selects an item without the voice, e.g. with the arrow keys. */
  select(item: number): void {
    this.selected = Math.max(0, Math.min(this.count - 1, item))
    this.armed = true
    this.tooShort = false
    this.confirmation = this.idleS = 0
  }

  update(dt: number, voice: VoiceInput): void {
    if (this.chosen !== null) return
    if (!this.ready) {
      this.ready = !voice.screaming && voice.silentS >= READY_SILENCE_S
      return
    }
    if (!voice.screaming) return this.pause(dt, voice)
    if (!this.wasScreaming) {
      this.confirming = this.armed
      this.confirmation = 0
      this.wasScreaming = true
      this.tooShort = false
      this.idleS = 0
    }
    // Laughter, talking and the glide at the start of a scream choose nothing.
    if (!voice.steady) {
      this.confirmation = Math.max(0, this.confirmation - dt / CONFIRM_S)
      return
    }
    const position = voice.pitch * this.count
    if (this.confirming && this.selected !== null && Math.abs(position - (this.selected + 0.5)) <= 0.5 + TOLERANCE) {
      this.confirmation = Math.min(1, this.confirmation + dt / CONFIRM_S)
      if (this.confirmation === 1) this.chosen = this.selected
      return
    }
    // Another pitch than the first time: this scream chooses anew.
    this.confirming = this.armed = false
    this.confirmation = 0
    this.point(position)
  }

  private point(position: number): void {
    if (this.selected !== null && Math.abs(position - (this.selected + 0.5)) <= 0.5 + STICKINESS) return
    this.selected = Math.max(0, Math.min(this.count - 1, Math.floor(position)))
  }

  private pause(dt: number, voice: VoiceInput): void {
    this.idleS += dt
    if (voice.silentS < BREAK_S) return
    if (this.wasScreaming) this.tooShort = this.confirming
    this.wasScreaming = this.confirming = false
    this.confirmation = 0
    this.armed = this.selected !== null
    if (this.idleS >= FORGET_S) {
      this.selected = null
      this.armed = this.tooShort = false
    }
  }
}
