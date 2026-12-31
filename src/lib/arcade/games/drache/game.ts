import { Particles } from '../../art'
import type { Stage } from '../../stage'
import type { GameContext, GameResult, Hud, RunningGame } from '../../types'
import type { VoiceInput } from '../../voice'
import { drawScene } from './picture'

/** A place where the dragon opens an eye: on the way, right before the first zone or between the two zones. */
type PeekPlace = 'way' | 'near' | 'close'

interface Dragon {
  name: string
  /** Seconds of walking through the two zones. Only the close one frightens the little friend too; without a friend there is none. */
  nearS: number
  closeS: number
  peeks: PeekPlace[]
  /** So much noise on the way wakes the dragon. */
  patienceS: number
}

export const DRAGONS: readonly Dragon[] = [
  { name: 'Schnarchi', nearS: 3, closeS: 0, peeks: [], patienceS: 0.8 },
  { name: 'Blubber', nearS: 1.4, closeS: 1.6, peeks: [], patienceS: 0.75 },
  { name: 'Rosalie', nearS: 1.3, closeS: 1.5, peeks: ['way'], patienceS: 0.7 },
  { name: 'Funki', nearS: 1.2, closeS: 1.4, peeks: ['near'], patienceS: 0.65 },
  { name: 'Grummel', nearS: 1.2, closeS: 1.3, peeks: ['close'], patienceS: 0.6 },
  { name: 'Zischi', nearS: 1, closeS: 1.2, peeks: ['way', 'near'], patienceS: 0.6 },
  { name: 'Donner', nearS: 1, closeS: 1.1, peeks: ['way', 'close'], patienceS: 0.55 },
  { name: 'König Schnauf', nearS: 0.9, closeS: 1, peeks: ['near', 'close'], patienceS: 0.5 },
]

const HEARTS = 3
const NEXT_S = 2.3
/** Laughter from the turn before may take so much longer until the next one starts. */
const CALM_DOWN_S = 2.5
const FLEE_S = 1.9
const AWAKE_S = 2.1
/** The eye twitches so long before it opens; until then a scream still counts. */
export const TWITCH_S = 0.6
/** A scream slightly before a zone counts as in the zone. */
const EARLY_S = 0.25
/** The little friend needs such a loud scream; the voice adapts its loudness to quiet groups. */
const LOUD = 0.4
/** A dragon calms down slowly: noise that lasted 1 s is forgotten after 1 / CALMING s. */
const CALMING = 0.1

export type Phase = 'next' | 'sneak' | 'flee' | 'awake'
export type Zone = 'far' | 'near' | 'close'

/** One child per dragon: sneak in silence, then one scream. The figure walks by itself and stops while it is noisy. */
export class Drache implements RunningGame {
  result: GameResult | null = null
  phase: Phase = 'next'
  /** Time in the current phase. */
  phaseS = 0
  round = 0
  hearts = HEARTS
  score = 0
  /** Way of the figure, in seconds of walking. */
  walkedS = 0
  sneakS = 0
  /** Remaining time with an open eye; 0 when it is closed. */
  peekS = 0
  /** 0 to 1: at 1 the dragon wakes up. */
  unrest = 0
  /** 0 to 1: at 1 the dragon flees. */
  fright = 0
  fled = 0
  noisy = false
  loudness = 0
  /** Around the feet of the dragon. */
  readonly particles: Particles
  private peeks: { atS: number; durationS: number }[] = []
  private peakLoudness = 0
  private reason = ''

  constructor(private readonly context: GameContext) {
    this.particles = new Particles(context.random)
    this.prepare()
  }

  get dragon(): Dragon {
    return DRAGONS[this.round]!
  }

  /** The king of the dragons. */
  get last(): boolean {
    return this.round === DRAGONS.length - 1
  }

  get closeAtS(): number {
    return this.sneakS + this.dragon.nearS
  }

  get endS(): number {
    return this.closeAtS + this.dragon.closeS
  }

  /** The zone the figure stands in, as the children see it. */
  get zone(): Zone {
    if (this.walkedS < this.sneakS) return 'far'
    return this.dragon.closeS > 0 && this.walkedS >= this.closeAtS ? 'close' : 'near'
  }

  /** 0 closed, 1 open; in between it twitches. */
  get eye(): number {
    if (this.peekS > 0) return 1
    const twitch = this.peeks.length > 0 ? 1 - (this.peeks[0]!.atS - this.walkedS) / TWITCH_S : 0
    return 0.5 * Math.max(0, twitch, this.unrest)
  }

  get hud(): Hud {
    return {
      score: this.score,
      hearts: { left: this.hearts, max: HEARTS },
      progress: (this.round + (this.phase === 'flee' || this.phase === 'awake' ? 1 : 0)) / DRAGONS.length,
      banner: this.banner,
      hint: this.hint,
    }
  }

  private get banner(): Hud['banner'] {
    if (this.phase === 'next') {
      if (this.phaseS > NEXT_S) return { text: 'Psst!', tone: 'stop' }
      return { text: this.round === 0 ? 'Erstes Kind!' : 'Nächstes Kind!', tone: 'next' }
    }
    if (this.phase === 'flee') return { text: this.fled === 2 ? 'Beide verjagt!' : 'Verjagt!', tone: 'info' }
    if (this.phase === 'awake') return { text: this.reason, tone: 'info' }
    if (this.peekS > 0) return { text: 'Psst!', tone: 'stop' }
    if (this.zone !== 'far') return { text: 'Kreisch!', tone: 'go' }
    return undefined
  }

  private get hint(): string | undefined {
    if (this.phase === 'flee' && this.fled === 1 && this.dragon.closeS > 0) return 'Ganz nah und ganz laut: Dann fliehen beide!'
    if (this.phase === 'next') return this.round === 1 ? 'Zwei Drachen! Ganz nah fliehen beide.' : `Psst! Hier schläft ${this.dragon.name}.`
    if (this.phase === 'sneak' && this.zone === 'far' && this.round < 3) return 'Ganz still anschleichen …'
    return undefined
  }

  update(dt: number, voice: VoiceInput): void {
    this.particles.update(dt)
    if (this.result) return
    this.phaseS += dt
    this.noisy = voice.noisy
    this.loudness = voice.loudness
    if (this.phase === 'next') {
      if (this.phaseS >= NEXT_S && (!voice.noisy || this.phaseS >= NEXT_S + CALM_DOWN_S)) this.enter('sneak')
    } else if (this.phase === 'sneak') this.sneak(dt)
    else if (this.phaseS >= (this.phase === 'flee' ? FLEE_S : AWAKE_S)) this.nextRound()
  }

  draw(stage: Stage): void {
    drawScene(stage, this)
  }

  private enter(phase: Phase): void {
    this.phase = phase
    this.phaseS = 0
  }

  private prepare(): void {
    const { random, sound } = this.context
    this.enter('next')
    this.walkedS = this.peekS = this.unrest = this.fright = this.fled = this.peakLoudness = 0
    this.sneakS = 2.6 + 1.4 * random()
    const places = {
      way: () => this.sneakS * (0.35 + 0.2 * random()),
      near: () => this.sneakS - EARLY_S - 0.05,
      close: () => this.closeAtS - EARLY_S - 0.05,
    }
    this.peeks = this.dragon.peeks.map((place) => ({ atS: places[place](), durationS: 0.9 + 0.7 * random() }))
    sound('next')
  }

  private sneak(dt: number): void {
    if (!this.noisy) {
      this.unrest = Math.max(0, this.unrest - CALMING * dt)
      this.fright = Math.max(0, this.fright - dt)
      this.peakLoudness = 0
      if (this.peekS > 0) this.peekS = Math.max(0, this.peekS - dt)
      else this.walk(dt)
      return
    }
    // An open eye sees the figure: it cannot be frightened then.
    if (this.peekS > 0 || this.walkedS < this.sneakS - EARLY_S) {
      this.unrest += (dt / this.dragon.patienceS) * (this.peekS > 0 ? 1.5 : 1)
      if (this.unrest >= 1) this.wake(this.peekS > 0 ? 'Erwischt!' : 'Zu früh!')
      return
    }
    this.peakLoudness = Math.max(this.peakLoudness, this.loudness)
    this.fright += (1.3 + this.loudness) * dt
    if (this.fright >= 1) this.flee()
  }

  private walk(dt: number): void {
    this.walkedS += dt
    if (this.peeks.length > 0 && this.walkedS >= this.peeks[0]!.atS) this.peekS = this.peeks.shift()!.durationS
    if (this.walkedS >= this.endS) this.wake('Zu spät!')
  }

  private flee(): void {
    const both = this.dragon.closeS > 0 && this.walkedS >= this.closeAtS - EARLY_S && this.peakLoudness >= LOUD
    this.fled = both ? 2 : 1
    this.score += this.fled
    this.particles.burst(0, -150, both ? 90 : 50, { speed: 620, size: 12, lifeS: 1.3, gravity: 500 })
    this.enter('flee')
    this.context.sound('point')
  }

  private wake(reason: string): void {
    this.reason = reason
    this.unrest = 1
    this.hearts--
    // A funny puff of smoke, not a fire.
    this.particles.burst(-190, -260, 26, {
      colors: ['#a9b4e0', '#6f7bb5', '#ffffff'],
      speed: 420,
      angle: -Math.PI / 2,
      spread: 0.9,
      size: 24,
      lifeS: 1.2,
      gravity: -120,
    })
    this.enter('awake')
    this.context.sound('crash')
  }

  private nextRound(): void {
    if (this.hearts > 0 && !this.last) {
      this.round++
      this.prepare()
      return
    }
    this.result = { score: this.score, text: this.summary }
  }

  private get summary(): string {
    if (this.score === 0) return 'Erst ganz still, dann bei Grün kreischen!'
    if (this.hearts > 0) return 'Bis zum Drachenkönig geschafft! Der Schatz gehört euch.'
    return this.score === 1 ? 'Ein Drache ist geflohen. Weiter so!' : `${this.score} Drachen sind vor euch geflohen!`
  }
}
