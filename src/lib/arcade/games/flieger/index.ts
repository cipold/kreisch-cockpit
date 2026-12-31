import high from '~icons/fluent-emoji/airplane-departure?raw'
import low from '~icons/fluent-emoji/airplane-arrival?raw'
import icon from '~icons/fluent-emoji/small-airplane?raw'
import { approach, Particles } from '../../art'
import type { Stage } from '../../stage'
import type { GameContext, GameDefinition, GameResult, Hud, RunningGame } from '../../types'
import { PitchSteering, type VoiceInput } from '../../voice'
import { CHANGE_S, createCourse, type Course } from './course'
import { drawFlight, type Flight } from './picture'

/** For each child. Without hearts the plane only glides until the next child takes over, so nobody ends the flight of the others. */
const HEARTS = 2
/** The plane reaches this altitude half an octave above the middle of the voice. */
const REACH = 0.85
/** While the plane passes a star or a cloud, it may be this far away. Generous for stars, strict for clouds. */
const STAR = { withinS: 0.12, altitude: 0.3 }
const CLOUD = { withinS: 0.2, altitude: 0.28 }
const SHIELD_S = 2.5
/** The next child is announced for this long; until then nobody steers. */
const ANNOUNCE_S = 2.2
const FIRST_ANNOUNCE_S = 1.2
/** Above the first arc of a turn on upright screens. */
const BANNER_AT = 0.26
const TRAIL_STEP_S = 0.05

export class Flieger implements RunningGame, Flight {
  result: GameResult | null = null
  timeS = 0
  altitude = 0
  screaming = false
  shieldS = 0
  hearts = HEARTS
  turn = 0
  /** Time since the end, for the last picture. */
  endedS = 0
  /** Time since an arc was collected completely. */
  praiseS = Infinity
  trail: number[] = []
  readonly course: Course
  readonly taken = new Set<number>()
  readonly particles: Particles
  private readonly steering = new PitchSteering()
  private trailS = 0
  private hits = 0

  constructor(private readonly context: GameContext) {
    this.course = createCourse(context.random)
    this.particles = new Particles(context.random)
  }

  get hud(): Hud {
    return {
      score: this.taken.size,
      hearts: { left: this.hearts, max: HEARTS },
      progress: this.timeS / this.course.endS,
      banner: this.banner,
      hint: this.turn < 2 && !this.result ? 'Hoch: hinauf! Tief: hinunter!' : undefined,
    }
  }

  private get turnS(): number {
    return this.timeS - this.course.turns[this.turn]!
  }

  private get banner(): Hud['banner'] {
    if (this.result) return { text: 'Geschafft!', tone: 'info' }
    if (this.hearts === 0) return { text: 'Gleich geht’s weiter!', tone: 'info', at: BANNER_AT }
    if (this.turn > 0 && this.turnS < ANNOUNCE_S) return { text: 'Nächstes Kind!', tone: 'next', at: BANNER_AT }
    if (this.turnS >= CHANGE_S || this.screaming) return undefined
    // Both go away as soon as the child screams.
    if (this.turn === 0 && this.turnS < FIRST_ANNOUNCE_S) return { text: 'Erstes Kind!', tone: 'next', at: BANNER_AT }
    return { text: 'Kreisch!', tone: 'go', at: BANNER_AT }
  }

  update(dt: number, voice: VoiceInput): void {
    this.particles.update(dt)
    this.praiseS += dt
    if (this.result) {
      this.endedS += dt
      return
    }
    this.timeS += dt
    this.shieldS = Math.max(0, this.shieldS - dt)
    if (this.timeS >= this.course.endS) return this.end()
    this.changeTurn()
    this.steer(dt, voice)
    if (this.hearts === 0) return
    this.collect()
    this.avoid()
  }

  private changeTurn(): void {
    if (this.timeS < (this.course.turns[this.turn + 1] ?? Infinity)) return
    this.turn++
    this.hearts = HEARTS
    this.shieldS = 0
    this.context.sound('next')
  }

  private steer(dt: number, voice: VoiceInput): void {
    // Until the change is over, the last child may still be screaming.
    const changing = (this.turn > 0 && this.turnS < ANNOUNCE_S) || this.hearts === 0
    this.screaming = voice.screaming && !changing
    if (changing) this.steering.reset()
    else this.steering.update(dt, voice)
    // Without a voice the plane glides slowly to the middle, so that a breath costs almost no height.
    if (changing) this.altitude = approach(this.altitude, 0, 2, dt)
    else if (this.screaming) this.altitude = approach(this.altitude, this.steering.value * REACH, 8, dt)
    else this.altitude = approach(this.altitude, 0, 0.35, dt)
    for (this.trailS += dt; this.trailS >= TRAIL_STEP_S; this.trailS -= TRAIL_STEP_S) this.trail = [this.altitude, ...this.trail].slice(0, 30)
  }

  private collect(): void {
    for (const [i, star] of this.course.stars.entries()) {
      if (this.taken.has(i) || !this.passes(star, STAR)) continue
      this.taken.add(i)
      if (this.course.stars.every(({ arc }, j) => arc !== star.arc || this.taken.has(j))) this.praiseS = 0
      this.particles.burst(0, 0, 9, { speed: 260, lifeS: 0.6 })
    }
  }

  private avoid(): void {
    if (this.shieldS > 0 || !this.course.clouds.some((cloud) => this.passes(cloud, CLOUD))) return
    this.hearts--
    this.hits++
    this.shieldS = SHIELD_S
    this.particles.burst(0, 0, 26, { speed: 420, lifeS: 0.9 })
  }

  private passes(thing: { atS: number; altitude: number }, reach: { withinS: number; altitude: number }): boolean {
    return Math.abs(thing.atS - this.timeS) <= reach.withinS && Math.abs(thing.altitude - this.altitude) <= reach.altitude
  }

  private end(): void {
    const score = this.taken.size
    this.result = { score, text: this.summary(score) }
    this.context.sound('point')
  }

  private summary(score: number): string {
    if (score < flieger.stars[0]) return 'Gelandet! Mit hoher und tiefer Stimme gibt es mehr Sterne.'
    return this.hits === 0 ? 'Gelandet, und keine einzige Gewitterwolke berührt!' : 'Gelandet, trotz Blitz und Donner!'
  }

  draw(stage: Stage): void {
    drawFlight(stage, this)
  }
}

export const flieger: GameDefinition = {
  id: 'flieger',
  title: 'Kreisch-Flieger',
  short: 'Flieger',
  icon,
  color: 'var(--high)',
  players: 'Reihum',
  goal: 'Sammle Sterne und weiche den Gewitterwolken aus!',
  controls: [
    { voice: 'high', text: 'hinauffliegen', picture: high },
    { voice: 'low', text: 'hinunterfliegen', picture: low },
    { voice: 'silent', text: 'Luft holen und gleiten', picture: icon },
  ],
  unit: 'Sterne',
  stars: [15, 48, 70],
  create: (context) => new Flieger(context),
}
