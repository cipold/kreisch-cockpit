import { approach, clamp, Particles } from '../../art'
import { COLORS } from '../../../ui/canvas'
import type { GameContext, GameResult, Hud } from '../../types'
import type { VoiceInput } from '../../voice'

/** The world is drawn in these units; a height of 1 is SPAN units above the clouds. */
export const UNITS_PER_M = 26
export const SPAN = 400

export const LEG_S = 14
/** Each leg is harder: the air of a scream is used up sooner and the rocket sinks faster. */
export const LEGS = [
  { airS: 4.4, sink: 0.24 },
  { airS: 4, sink: 0.34 },
  { airS: 3.6, sink: 0.48 },
  { airS: 3.2, sink: 0.64 },
  { airS: 2.7, sink: 0.8 },
]
export const FLIGHT_S = LEG_S * LEGS.length

const HEARTS = 3
const CLIMB = 0.34
/** A single endless scream does not keep the rocket up. */
const SINK_WITHOUT_AIR = 0.35
const LOW_AIR = 0.4
/** Two voices at the same time may hide the clear tone for a moment; laughter alone never gets this far. */
const OVERLAP_S = 1
/** After a shorter scream the air is not refilled, so that yelping is no relay. The voice hears a scream about 0.2 s longer than it is. */
const MIN_SCREAM_S = 0.9
const SUPER_GAP_S = 0.6
const GOOD_GAP_S = 1.1
const PROTECTION_S = 3
const CRASH_S = 1.6
export const PRAISE_S = 1.1
/** Nobody screams at the start: after this time it counts as a crash, so that every game ends. */
const PATIENCE_S = 10

type State = 'ready' | 'flying' | 'crashed' | 'over'

export class Simulation {
  result: GameResult | null = null
  state: State = 'ready'
  /** Time in this state. */
  stateS = 0
  flightS = 0
  distanceM = 0
  /** 0 (in the clouds) to 1 (top). */
  height = 0
  climb = 0
  /** Rest of the air of this scream, 0 to 1. */
  air = 1
  /** Extra speed after a good change, 0 to 1. */
  boost = 0
  loudness = 0
  /** Somebody screams right now. */
  driven = false
  hearts = HEARTS
  /** Number of changes; decides which animal steers. */
  changes = 0
  superChanges = 0
  changedS = 9
  /** Short praise next to the rocket. */
  praise: { text: string; ageS: number } | null = null
  readonly particles: Particles
  /** Length of the current or last scream. */
  private screamS = 0
  private unclearS = 9
  private quietS = 9
  private pauseS = 0
  private passedBest = false

  constructor(private readonly context: GameContext) {
    this.particles = new Particles(context.random)
  }

  get leg(): number {
    return Math.min(LEGS.length - 1, Math.floor(this.flightS / LEG_S))
  }

  /** The best distance so far, as long as it is still ahead. */
  get target(): number | null {
    return this.passedBest ? null : this.context.best
  }

  /** Shortly after the start the rocket cannot crash. */
  get isProtected(): boolean {
    return this.stateS < PROTECTION_S
  }

  get changeDue(): boolean {
    return this.state === 'flying' && this.driven && this.air < LOW_AIR
  }

  get hud(): Hud {
    return {
      score: Math.floor(this.distanceM),
      hearts: { left: this.hearts, max: HEARTS },
      progress: this.flightS / FLIGHT_S,
      banner: this.banner,
      hint: this.superChanges < 2 && this.state !== 'over' ? 'Luft leer? Nächstes Kind!' : undefined,
    }
  }

  private get banner(): Hud['banner'] {
    if (this.state === 'over') return this.hearts > 0 ? { text: 'Im Ziel!', tone: 'info' } : undefined
    if (this.state === 'ready') return { text: 'Kreischt!', tone: 'go' }
    if (this.state === 'crashed') return undefined
    if (this.changeDue) return { text: 'Nächstes Kind!', tone: 'next' }
    if (!this.driven && this.quietS > 0.5) return { text: 'Kreischt!', tone: 'go' }
    if (this.leg > 0 && this.flightS % LEG_S < 1.5) return { text: `Etappe\u00a0${this.leg + 1}`, tone: 'info' }
    return undefined
  }

  update(dt: number, voice: VoiceInput): void {
    this.stateS += dt
    this.changedS += dt
    this.particles.update(dt)
    if (this.praise && (this.praise.ageS += dt) > PRAISE_S) this.praise = null
    if (this.state === 'over') return
    const newScream = this.listen(dt, voice)
    if (this.state === 'ready') {
      if (voice.screaming) this.launch()
      else if (this.stateS > PATIENCE_S) this.crash()
    } else if (this.state === 'crashed') {
      if (this.stateS > CRASH_S) this.enter('ready')
    } else this.fly(dt, voice, newScream)
  }

  /** Follows the voice; returns the length of the pause when a new scream starts, otherwise null. */
  private listen(dt: number, voice: VoiceInput): number | null {
    const { unclearS, pauseS } = this
    // Unlike the time without `screaming`, this is the real pause, without the delay of the voice.
    this.pauseS = voice.silentS
    this.unclearS = voice.screaming ? 0 : unclearS + dt
    this.quietS = voice.screaming || voice.noisy ? 0 : this.quietS + dt
    this.driven = voice.screaming || (voice.noisy && this.unclearS < OVERLAP_S)
    this.loudness = this.driven ? voice.loudness : 0
    // The voice itself tells a new scream from an echo or a short dropout. It need not get quiet: others may laugh.
    return voice.screaming && unclearS > 0 ? pauseS : null
  }

  private enter(state: State): void {
    this.state = state
    this.stateS = 0
  }

  private launch(): void {
    this.enter('flying')
    this.height = 0.05
    this.climb = 1.1
    this.air = 1
    this.screamS = 0
    this.spark(26, 420)
  }

  private fly(dt: number, voice: VoiceInput, pauseS: number | null): void {
    const { airS, sink } = LEGS[this.leg]!
    if (pauseS !== null) {
      if (this.screamS >= MIN_SCREAM_S) this.change(pauseS)
      this.screamS = 0
    }
    if (voice.screaming) this.screamS += dt
    if (this.driven) {
      this.air = Math.max(0, this.air - dt / airS)
    }
    const power = Math.min(1, this.air / LOW_AIR)
    const target = this.driven ? CLIMB * power - SINK_WITHOUT_AIR * (1 - power) : -sink
    this.climb = approach(this.climb, target, 4.5, dt)
    this.height = Math.min(1, this.height + this.climb * dt)
    this.boost = approach(this.boost, 0, 1.3, dt)
    this.distanceM += (this.driven ? 4 + 5 * power : 4) * dt + 14 * this.boost * dt
    this.flightS += dt

    if (this.driven && this.context.random() < dt * (14 + 50 * this.boost)) this.spark(1, 200)
    if (this.context.best !== null && !this.passedBest && this.distanceM > this.context.best) this.passBest()
    if (this.height <= 0) {
      if (this.isProtected) this.height = 0
      else return this.crash()
    }
    if (this.flightS >= FLIGHT_S) this.finish()
  }

  /** The next child takes over. The more air was used and the shorter the pause, the bigger the boost. */
  private change(pauseS: number): void {
    const quality = pauseS <= SUPER_GAP_S ? 1 : pauseS <= GOOD_GAP_S ? 0.45 : 0
    const strength = quality * clamp((1 - this.air) / 0.65, 0, 1) ** 2
    this.air = 1
    this.changes++
    this.changedS = 0
    if (quality === 0) return
    this.boost = Math.max(this.boost, strength)
    this.climb = Math.max(this.climb, 0.6 * strength)
    if (quality === 1) this.superChanges++
    this.praise = { text: quality === 1 ? 'Super!' : 'Gut!', ageS: 0 }
    this.spark(Math.round(24 * strength), 460)
  }

  private passBest(): void {
    this.passedBest = true
    this.praise = { text: 'Rekord!', ageS: 0 }
    this.particles.burst(this.distanceM * UNITS_PER_M, -this.height * SPAN, 40, { speed: 480, lifeS: 1.2, colors: [COLORS.gold, COLORS.high, COLORS.long] })
  }

  private crash(): void {
    this.height = this.climb = this.boost = 0
    this.hearts--
    this.praise = null
    this.particles.burst(this.distanceM * UNITS_PER_M, 0, 34, { speed: 330, spread: 2.6, size: 20, lifeS: 1, colors: [COLORS.ink, COLORS.muted] })
    this.context.sound('crash')
    if (this.hearts > 0) return this.enter('crashed')
    this.enter('over')
    const text = this.superChanges > 0 ? 'Weich gelandet! Schnelle Wechsel geben Schub.' : 'Weich gelandet! Wechselt euch schnell ab.'
    this.result = { score: Math.floor(this.distanceM), text }
  }

  private finish(): void {
    this.enter('over')
    this.context.sound('point')
    this.particles.burst(this.distanceM * UNITS_PER_M, -this.height * SPAN, 60, {
      speed: 520,
      lifeS: 1.4,
      colors: [COLORS.gold, COLORS.high, COLORS.long, COLORS.loud],
    })
    const text = this.superChanges > 0 ? `Im Ziel! So oft super gewechselt: ${this.superChanges}` : 'Im Ziel! Ihr seid ein starkes Team!'
    this.result = { score: Math.floor(this.distanceM), text }
  }

  /** Sparks out of the engine, to the lower left. */
  private spark(count: number, speed: number): void {
    this.particles.burst(this.distanceM * UNITS_PER_M - 60, -this.height * SPAN + 25, count, { speed, angle: -1.9, spread: 1.1, lifeS: 0.6 })
  }
}
