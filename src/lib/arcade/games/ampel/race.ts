import { approach, clamp, mix, Particles } from '../../art'
import { COLORS } from '../../../ui/canvas'
import type { GameContext, GameResult, Hud, RunningGame } from '../../types'
import type { Stage } from '../../stage'
import type { VoiceInput } from '../../voice'
import { drawRace } from './picture'

export type Light = 'off' | 'green' | 'yellow' | 'red'
interface Phase {
  light: Light
  lengthS: number
}

/** A round is one green phase (with or without a feint) and the red phase after it. */
export const ROUNDS = 10
export const HEARTS = 3
const READY_S = 1.2
/** The voice reports the end of a sound this late in a usual room. */
const HEARD_S = 0.47
/** Time to fall silent after the change to red: the reaction of the slowest child plus HEARD_S. Shorter from round to round. */
const FIRST_GRACE_S = 0.75 + HEARD_S
const LAST_GRACE_S = 0.5 + HEARD_S
/** An echo that fades away is not a new sound; whoever stops at the end of the grace time in a reverberant room needs this much more. */
const ECHO_S = 0.75
const FADING_LEVEL = 0.08
/** Only after this time the level shows that a sound has ended. */
const FADING_SEEN_S = 0.12
/** Points per second: every sound counts, a loud group is three times as fast. */
const QUIET_RATE = 4
const LOUD_RATE = 12
/** Points for falling silent. Whoever dares to scream until the light is red and then stops at once gets the most. */
export const FAST_BONUS = 30
export const SAFE_BONUS = 5
const FAST_S = 0.3 + HEARD_S
/** Nobody reacts so fast: they stopped before red. */
const EARLY_S = 0.35
/** So much screaming in a round is necessary for the bonus. */
const BONUS_AFTER_S = 0.8
const LABEL_S = 1.4

export class Race implements RunningGame {
  result: GameResult | null = null
  light: Light = 'off'
  /** Time since the last change of the light. */
  lightS = 0
  /** Current round, from 0. */
  round = -1
  hearts = HEARTS
  points = 0
  /** Speed of the car, 0 to 1, and the way so far; only for the picture. */
  speed = 0
  way = 0
  /** The last bonus, shown at the car. */
  label: { bonus: number; ageS: number } | null = null
  /** A sound during this red phase has already cost a heart. */
  caught = false
  /** Positions are relative to the car. */
  readonly particles: Particles
  private phases: Phase[] = [{ light: 'off', lengthS: READY_S }]
  private screamedS = 0
  private rewarded = false
  private slowLevel = 0

  constructor(private readonly context: GameContext) {
    this.particles = new Particles(context.random)
  }

  get graceS(): number {
    return mix(FIRST_GRACE_S, LAST_GRACE_S, clamp(this.round / (ROUNDS - 3), 0, 1))
  }

  get hud(): Hud {
    return {
      score: Math.floor(this.points),
      hearts: { left: this.hearts, max: HEARTS },
      progress: this.result && this.hearts > 0 ? 1 : (Math.max(0, this.round) + (this.light === 'red' ? 0.5 : 0)) / ROUNDS,
      banner: this.result ? undefined : this.banner(),
      hint: this.round < 2 && !this.result ? this.hint() : undefined,
    }
  }

  private banner(): Hud['banner'] {
    if (this.light === 'off') return { text: 'Achtung …', tone: 'info' }
    if (this.light === 'green') return { text: 'Kreischt!', tone: 'go' }
    if (this.light === 'red') return { text: this.caught ? 'Zu laut!' : 'Psst!', tone: 'stop' }
    return undefined
  }

  private hint(): string {
    if (this.light === 'red') return 'Ganz still! Auch nicht lachen!'
    if (this.light === 'yellow') return 'Gleich wird es rot!'
    return 'Alle zusammen, so laut ihr könnt!'
  }

  update(dt: number, voice: VoiceInput): void {
    this.lightS += dt
    this.slowLevel = approach(this.slowLevel, voice.level, 7, dt)
    this.move(dt, voice)
    if (this.result) return
    if (this.light === 'red') this.listen(voice)
    else if (this.light !== 'off' && voice.noisy) {
      this.screamedS += dt
      this.points += mix(QUIET_RATE, LOUD_RATE, voice.loudness) * dt
    }
    if (this.hearts === 0) this.end(`${this.round + 1} Ampeln gesehen. Beim nächsten Mal noch stiller!`)
    else if (this.lightS >= this.phases[0]!.lengthS) this.change()
  }

  private listen(voice: VoiceInput): void {
    if (!voice.noisy) {
      if (this.rewarded || this.caught || this.screamedS < BONUS_AFTER_S) return
      this.rewarded = true
      const late = clamp((this.lightS - FAST_S) / (this.graceS - FAST_S), 0, 1)
      // Silent already before red: safe, but not brave.
      const bonus = this.lightS < EARLY_S ? SAFE_BONUS : Math.round(mix(FAST_BONUS, SAFE_BONUS, late))
      this.points += bonus
      this.label = { bonus, ageS: 0 }
      this.particles.burst(0, -60, bonus, { colors: [COLORS.gold, COLORS.ink], speed: 380, gravity: 500 })
      return
    }
    const fading = voice.level < this.slowLevel - FADING_LEVEL && this.lightS < this.graceS + ECHO_S
    if (this.caught || this.lightS < this.graceS + FADING_SEEN_S || fading) return
    this.caught = true
    this.hearts--
    this.particles.burst(0, -40, 26, { colors: [COLORS.muted, '#5b6596'], speed: 260, size: 26, lifeS: 1.1, gravity: -120 })
  }

  private change(): void {
    this.phases.shift()
    if (this.phases.length === 0) {
      if (this.round + 1 === ROUNDS) return this.end(this.hearts === HEARTS ? 'Kein einziger Fehler. Wahnsinn!' : 'Alle Ampeln geschafft!')
      this.round++
      this.phases = this.plan()
      this.screamedS = 0
      this.rewarded = this.caught = false
    }
    this.light = this.phases[0]!.light
    this.lightS = 0
  }

  /** The first rounds are calm and always alike, then the lengths vary and yellow may turn back to green. */
  private plan(): Phase[] {
    const between = (min: number, max: number) => mix(min, max, this.context.random())
    const learning = this.round < 2
    const feint = this.round >= 3 && this.context.random() < 0.5
    return [
      { light: 'green', lengthS: learning ? 3.2 : between(1.8, feint ? 2.8 : 4) },
      ...(feint
        ? ([
            { light: 'yellow', lengthS: between(0.4, 0.7) },
            { light: 'green', lengthS: between(1.2, 2.4) },
          ] as const)
        : []),
      // Yellow never gets so short that a small child could not react to it before the end of the grace time.
      { light: 'yellow', lengthS: learning ? 1 : between(0.5, 1) },
      { light: 'red', lengthS: learning ? 2.5 : between(2.2, 3.4) },
    ]
  }

  private end(text: string): void {
    this.result = { score: Math.floor(this.points), text }
    if (this.hearts > 0)
      for (const x of [-160, 0, 160]) this.particles.burst(x, -120, 40, { colors: Object.values(COLORS).slice(0, 6), speed: 700, gravity: 700, lifeS: 1.6 })
  }

  private move(dt: number, voice: VoiceInput): void {
    const driving = !this.result && (this.light === 'green' || this.light === 'yellow') && voice.noisy
    this.speed = approach(this.speed, driving ? 0.35 + 0.65 * voice.loudness : 0, driving ? 6 : 9, dt)
    this.way += this.speed * 1500 * dt
    if (this.label && (this.label.ageS += dt) > LABEL_S) this.label = null
    if (driving && this.context.random() < this.speed * 0.5)
      this.particles.burst(-150, 40, 1, { angle: -Math.PI / 2, spread: 0.5, speed: 700 * this.speed, size: 13, lifeS: 0.6 })
    this.particles.update(dt)
  }

  draw(stage: Stage): void {
    drawRace(stage, this)
  }
}
