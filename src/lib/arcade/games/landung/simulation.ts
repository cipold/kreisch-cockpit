import { approach, clamp, mix, Particles } from '../../art'
import type { GameContext, GameResult, Hud } from '../../types'
import { PitchSteering, type VoiceInput } from '../../voice'
import { CEILING, createLeg, obstacleShift, PLATFORM_THICKNESS, type Leg, type Platform } from './legs'

/** Rules and physics of the game, without the picture. Lengths are in units of the world (see legs.ts), angles in radians. */

export const FLIGHT_S = 55
export const HEARTS = 3
/** Faster or more tilted than this is a crash. */
export const SOFT_SPEED = 140
export const UPRIGHT = 0.2
/** From the middle of the rocket down to its feet. */
export const FEET = 60

const GRAVITY = 190
const DRAG = 0.9
/** Less than up and down: whoever steers well is much faster than the autopilot. */
const SIDE_DRAG = 0.5
/**
 * Thrust of the quietest and the loudest scream; even the quietest one lifts the rocket. The end of a scream is noticed late,
 * so with more thrust loud children would shoot past the platform.
 */
const THRUST = [240, 400] as const
const MAX_TILT = 0.6
const MAX_SPEED = 420
const WIND = [50, 125] as const
const CUSHION_HEIGHT = 280
/** The body for collisions: a thick line from the nose to the tail. */
const BODY = { nose: 42, tail: -38, radius: 21 }
/** Nothing moves farther than this between two checks, so that nothing can be skipped. */
const MAX_MOVE = 5
const LANDED_S = 0.9
const FIRST_S = 1.5
const CHANGE_S = 2.2
const CRASH_S = 1.3
/** When the time is up, the flight may still be finished for this long. */
const OVERTIME_S = 8

type Crash = 'fast' | 'tilted' | 'hit'
const CRASH_TEXT: Record<Crash, string> = { fast: 'Zu schnell!', tilted: 'Zu schief!', hit: 'Angestoßen!' }

export class Landing {
  result: GameResult | null = null
  readonly rocket = { x: 0, y: 200 + FEET, vx: 0, vy: 0, angle: 0, power: 0 }
  /** The platform the rocket stands on. */
  standing: Platform | null
  leg: Leg
  previous: Leg | null = null
  timeS = 0
  /** Middle and width of the interesting part, for the picture. */
  readonly focus = { x: 230, y: 300, width: 800 }
  readonly particles: Particles
  /** What happened last, while the controls are locked. */
  pause: { kind: 'first' | 'landed' | 'crashed' | 'change'; restS: number } | null = { kind: 'first', restS: FIRST_S }
  crash: Crash | null = null
  /** Failed flights on this leg. */
  fails = 0
  landings = 0
  private hearts = HEARTS
  private flown = false
  private leftS = FLIGHT_S
  private readonly steering = new PitchSteering()

  constructor(private readonly context: GameContext) {
    this.leg = createLeg(0, { x: 0, y: 200, half: 120 }, context.random)
    this.standing = this.leg.start
    this.particles = new Particles(context.random)
  }

  /** The autopilot helps more after every failed flight. */
  get help(): number {
    return Math.min(1, this.leg.help + 0.25 * this.fails)
  }

  get tooFast(): boolean {
    return this.rocket.vy < -SOFT_SPEED
  }

  get tilted(): boolean {
    return Math.abs(this.rocket.angle) > UPRIGHT
  }

  get aboveTarget(): boolean {
    return this.over(this.leg.target)
  }

  get hud(): Hud {
    return {
      score: this.landings,
      hearts: { left: this.hearts, max: HEARTS },
      timeS: Math.max(0, this.leftS),
      banner: this.banner,
      hint: this.hint,
    }
  }

  private get banner(): Hud['banner'] {
    if (this.result) return undefined
    if (this.pause?.kind === 'first') return { text: 'Erstes Kind!', tone: 'next' }
    if (this.pause?.kind === 'landed') return { text: 'Gelandet!', tone: 'info' }
    if (this.pause?.kind === 'change') return { text: 'Nächstes Kind!', tone: 'next' }
    if (this.pause?.kind === 'crashed') return { text: CRASH_TEXT[this.crash!], tone: 'info' }
    return undefined
  }

  private get hint(): string | undefined {
    if (this.result || this.pause) return undefined
    if (this.standing) return this.standing === this.leg.decoy ? 'Falsche Plattform! Weiter zur Fahne!' : 'Kreisch, dann fliegt die Rakete!'
    if (this.aboveTarget && this.tooFast) return 'Kurz kreischen zum Bremsen!'
    if (this.aboveTarget && this.tilted) return 'Zu schief! Leise sein macht sie gerade.'
    if (this.rocket.y - FEET < this.leg.target.y + 20 && !this.aboveTarget) return 'Kreisch, du bist zu tief!'
    if (this.leftS <= 0) return 'Letzter Flug!'
    if (this.landings > 4) return undefined
    return this.aboveTarget ? 'Ganz sanft runter: leise sein!' : 'Hoch: nach rechts. Tief: nach links.'
  }

  update(dt: number, voice: VoiceInput): void {
    if (this.result) return
    this.timeS += dt
    this.particles.update(dt)
    this.moveFocus(dt)
    if (this.pause) {
      this.rocket.power = 0
      this.pause.restS -= dt
      if (this.pause.restS <= 0) this.endPause()
      return
    }
    this.leftS -= dt
    if (this.leftS <= (this.standing ? 0 : -OVERTIME_S)) return this.finish()
    this.steering.update(dt, voice)
    this.rocket.power = voice.screaming ? 0.35 + 0.65 * voice.loudness : 0
    if (this.standing) {
      if (!voice.screaming) return
      this.standing = null
      this.flown = true
    }
    this.fly(dt, voice)
  }

  private fly(dt: number, voice: VoiceInput): void {
    const { rocket, leg, help } = this
    const thrust = voice.screaming ? mix(THRUST[0], THRUST[1], voice.loudness) : 0
    // Close to the platform the rocket straightens itself; only steering hard to the end is still too much.
    const low = this.aboveTarget ? clamp((rocket.y - FEET - leg.target.y) / 200, 0, 1) : 1
    const tilt = this.steering.value * MAX_TILT * mix(0.6, 1, low)
    // Between two screams it keeps some of its tilt, but above the target it is upright quickly.
    rocket.angle = approach(rocket.angle, tilt, voice.screaming ? 6 : mix(5, 1.5, low), dt)

    const wind = this.wind()
    // The autopilot does not slow down a rocket that is already on its way.
    const push = wind > 0 && rocket.vx > wind && !this.aboveTarget ? 0 : (wind - rocket.vx) * 1.6 * help
    rocket.vx += (Math.sin(rocket.angle) * thrust - rocket.vx * SIDE_DRAG + push) * dt
    rocket.vy += (Math.cos(rocket.angle) * thrust - GRAVITY - rocket.vy * DRAG) * dt
    const softest = -mix(240, 100, help)
    if (this.cushioned() && rocket.vy < softest) rocket.vy = approach(rocket.vy, softest, 5, dt)
    const speed = Math.hypot(rocket.vx, rocket.vy)
    if (speed > MAX_SPEED) {
      rocket.vx *= MAX_SPEED / speed
      rocket.vy *= MAX_SPEED / speed
    }

    const steps = Math.max(1, Math.ceil((MAX_SPEED * dt) / MAX_MOVE))
    for (let i = 1; i <= steps && !this.standing && !this.pause && !this.result; i++) this.move(dt / steps, this.timeS - dt + (dt * i) / steps)
  }

  private move(dt: number, timeS: number): void {
    const { rocket, leg } = this
    const before = rocket.y - FEET
    rocket.x = clamp(rocket.x + rocket.vx * dt, leg.start.x - 250, leg.target.x + 300)
    rocket.y += rocket.vy * dt
    if (rocket.y > CEILING) {
      rocket.y = CEILING
      rocket.vy = Math.min(0, rocket.vy)
    }
    for (const platform of this.platforms) {
      const reached = before >= platform.y && rocket.y - FEET < platform.y
      if (reached && Math.abs(rocket.x - platform.x) <= platform.half + 15) return this.touchDown(platform)
    }
    if (this.hits(timeS)) this.crashed('hit')
  }

  private get platforms(): Platform[] {
    const { start, target, decoy } = this.leg
    return decoy ? [target, decoy, start] : [target, start]
  }

  private hits(timeS: number): boolean {
    const { rocket, leg } = this
    const [sin, cos] = [Math.sin(rocket.angle), Math.cos(rocket.angle)]
    // Points along the body, closer together than the body is thick.
    for (let along = BODY.tail; along <= BODY.nose; along += 16) {
      const x = rocket.x + sin * along
      const y = rocket.y + cos * along
      if (y < BODY.radius) return true
      for (const o of leg.obstacles) {
        const shift = obstacleShift(o, timeS)
        if (Math.hypot(x - o.x, y - clamp(y, o.from + shift, o.to + shift)) < o.radius + BODY.radius) return true
      }
      for (const p of this.platforms) {
        const half = PLATFORM_THICKNESS / 2
        const nearest = clamp(x, p.x - p.half + half, p.x + p.half - half)
        // A little slack, so that a rocket that stands on the platform or takes off tilted does not touch it.
        const above = rocket.y - FEET >= p.y - 2 && Math.abs(rocket.x - p.x) <= p.half + 15
        if (!above && Math.hypot(x - nearest, y - (p.y - half)) < half + BODY.radius) return true
      }
    }
    return false
  }

  private touchDown(platform: Platform): void {
    if (this.tooFast) return this.crashed('fast')
    if (this.tilted) return this.crashed('tilted')
    const { rocket } = this
    Object.assign(rocket, { x: clamp(rocket.x, platform.x - platform.half + 45, platform.x + platform.half - 45), y: platform.y + FEET })
    Object.assign(rocket, { vx: 0, vy: 0, angle: 0, power: 0 })
    this.standing = platform
    if (platform !== this.leg.target) return
    this.landings++
    this.pause = { kind: 'landed', restS: LANDED_S }
    this.particles.burst(rocket.x, -platform.y, 36, { angle: 0, spread: 2.4, speed: 420, gravity: 500, lifeS: 1.2 })
    this.context.sound('point')
  }

  private crashed(kind: Crash): void {
    const { rocket } = this
    this.crash = kind
    this.hearts--
    this.fails++
    this.particles.burst(rocket.x, -rocket.y, 45, { speed: 380, gravity: 250, size: 12 })
    Object.assign(rocket, { vx: 0, vy: 0, power: 0 })
    if (this.hearts === 0) return this.finish()
    this.pause = { kind: 'crashed', restS: CRASH_S }
    this.context.sound('crash')
  }

  private endPause(): void {
    const { kind } = this.pause!
    this.pause = null
    if (kind === 'first' || kind === 'change') return this.steering.reset()
    if (this.leftS <= 0) return this.finish()
    if (kind === 'landed') {
      this.fails = 0
      this.previous = this.leg
      this.leg = createLeg(this.landings, this.leg.target, this.context.random)
    } else {
      this.crash = null
      Object.assign(this.rocket, { x: this.leg.start.x, y: this.leg.start.y + FEET, angle: 0 })
    }
    // After a crash it is somebody else's turn as well, so that nobody uses up all the lives.
    this.standing = this.leg.start
    this.pause = { kind: 'change', restS: CHANGE_S }
    this.context.sound('next')
  }

  private finish(): void {
    const { landings, hearts, flown } = this
    const count = landings === 1 ? 'Einmal' : `${landings}-mal`
    let text = 'Kreisch, dann hebt die Rakete ab!'
    if (landings > 0) text = hearts > 0 ? `Die Zeit ist um. ${count} sanft gelandet!` : `${count} sanft gelandet! Jetzt wird die Rakete repariert.`
    else if (flown) text = 'Landen ist knifflig. Gleich noch mal!'
    this.result = { score: landings, text }
  }

  /** Above the platform and not beside it. */
  private over(platform: Platform): boolean {
    return Math.abs(this.rocket.x - platform.x) <= platform.half + 15 && this.rocket.y - FEET >= platform.y - 2
  }

  private cushioned(): boolean {
    return [this.leg.start, this.leg.target].some((p) => this.over(p) && this.rocket.y - FEET - p.y < CUSHION_HEIGHT)
  }

  /** Speed at which the autopilot carries the rocket: to the target, but it waits in front of everything that is in the way. */
  private wind(): number {
    const { rocket, leg } = this
    const strongest = mix(WIND[0], WIND[1], this.help)
    const wind = clamp((leg.target.x - rocket.x) * 1.3, -strongest, strongest)
    const feet = rocket.y - FEET
    const ahead = (x: number, reach: number) => x > rocket.x - 20 && x < rocket.x + reach
    if (feet < leg.target.y + 12 && ahead(leg.target.x, leg.target.half + 100)) return 0
    if (leg.decoy && feet < leg.decoy.y + 30 && ahead(leg.decoy.x, leg.decoy.half + 100)) return 0
    for (const o of leg.obstacles) {
      const shift = obstacleShift(o, this.timeS)
      const free = feet > o.to + shift + o.radius + 15 || rocket.y + BODY.nose + BODY.radius < o.from + shift - o.radius - 15
      if (!free && ahead(o.x, o.radius + 110)) return 0
    }
    return wind
  }

  private moveFocus(dt: number): void {
    const { start, target } = this.leg
    const middle = (start.x + target.x) / 2
    this.focus.x = approach(this.focus.x, middle, 2.2, dt)
    this.focus.width = approach(this.focus.width, target.x - start.x + start.half + target.half + 100, 2.2, dt)
    this.focus.y = approach(this.focus.y, this.rocket.y + 40, 2.5, dt)
  }
}
