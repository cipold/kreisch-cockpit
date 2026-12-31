import { describe, expect, it } from 'vitest'
import { landung, type Landung } from '../../src/lib/arcade/games/landung'
import { obstacleShift, type Leg } from '../../src/lib/arcade/games/landung/legs'
import { FEET, SOFT_SPEED, UPRIGHT } from '../../src/lib/arcade/games/landung/simulation'
import { randomFrom } from '../../src/lib/arcade/random'
import { STEP_S } from '../../src/lib/arcade/types'
import { HIGH_HZ, LOW_HZ } from '../../src/lib/arcade/voice'
import { FakeVoice, play, type Bot } from './harness'

interface Skill {
  /** Seconds between what happens and the answer to it; the voice recognition adds its own delay. */
  reactionS: number
  /** How loud the child usually is; 0.6 without it. */
  loudness?: number
  /** Wobble of the pitch and the loudness. */
  wobble: number
  /** Share of the pitch steering that the child really uses. */
  steering: number
  /** Screams at least this long. */
  shortestS: number
  /** Longest scream before a breath. */
  breathS: number
  /** Share of the time in which the child is not paying attention and just goes on. */
  lapses: number
  /** Keeps its height with a long, quieter scream and starts it at the right pitch. */
  smooth?: boolean
  /** Sinks faster than this before the child brakes. */
  brakeAt: number
}

/** After this time PitchSteering knows the middle, late recognition included. */
const MIDDLE_S = 0.5
/** On the scale of the pitch from 0 to 1. */
const HALF_OCTAVE = 0.5 / Math.log2(HIGH_HZ / LOW_HZ)

/** Flies over what is in the way, then sinks and brakes above the flag; sees everything late. */
function child(seed: number, skill: Skill): Bot<Landung> {
  const random = randomFrom(seed * 7919)
  const seen: Plan[] = []
  let screamS = 0
  let breakS = 0
  let wobble = 0
  let knowsMiddle = false
  let lapseS = 0
  let now: Plan = { scream: false, steer: 0, power: 0 }
  return (_, game) => {
    seen.push(plan(game, skill))
    if (seen.length > skill.reactionS * 60) seen.shift()
    lapseS -= 1 / 60
    if (lapseS < -0.6) lapseS = random() < skill.lapses ? 0.6 : 0
    if (lapseS <= 0) now = seen[0]!
    const { scream, steer, power } = now
    if (game.pause) knowsMiddle = false
    wobble += (random() - 0.5) * skill.wobble * 0.25 - wobble * 0.05
    breakS -= 1 / 60
    if (breakS > 0 || game.pause) return ((screamS = 0), null)
    const wanted = scream || (screamS > 0 && screamS < skill.shortestS)
    if (!wanted) return ((screamS = 0), null)
    screamS += 1 / 60
    if (screamS > skill.breathS) breakS = 0.5
    if (screamS > MIDDLE_S) knowsMiddle = true
    // The start of the first scream is the middle, so the pitch only changes after it.
    const pitch = 0.5 + ((skill.smooth && knowsMiddle) || screamS > MIDDLE_S ? HALF_OCTAVE * steer * skill.steering : 0) + wobble
    return { pitch: Math.max(0, Math.min(1, pitch)), loudness: Math.max(0.05, Math.min(1, (skill.smooth ? power : (skill.loudness ?? 0.6)) + 2 * wobble)) }
  }
}

interface Plan {
  scream: boolean
  steer: number
  power: number
}

function plan({ rocket, leg, timeS }: Landung, { brakeAt, smooth }: Skill): Plan {
  const feet = rocket.y - FEET
  const distance = leg.target.x - rocket.x
  if (Math.abs(distance) < leg.target.half - 10) {
    const height = feet - leg.target.y
    return { scream: height < 10 || (height < 170 && rocket.vy < -brakeAt), steer: Math.max(-1, Math.min(1, (distance - rocket.vx * 0.8) / 150)), power: 0.6 }
  }
  let low = leg.target.y + 90
  let high = Infinity
  if (leg.decoy && leg.decoy.x > rocket.x - 120) low = Math.max(low, leg.decoy.y + 90)
  let wait = false
  const next = Math.min(...leg.obstacles.map(({ x }) => x).filter((x) => x > rocket.x - 90))
  for (const o of leg.obstacles) {
    if (o.x !== next || o.x > rocket.x + 420) continue
    const shift = obstacleShift(o, timeS + 0.5)
    if (o.kind === 'saucer') {
      // A skilled child waits above its highest point; the others pass under it while it is high and over it while it is low.
      if (smooth) low = Math.max(low, o.to + o.swing + 100)
      else if (shift > 0) high = Math.min(high, o.from + shift - 130)
      else low = Math.max(low, o.to + shift + 100)
    } else if (o.from > 0) high = Math.min(high, o.from + shift - o.radius - 150)
    else low = Math.max(low, o.to + shift + o.radius + 50)
    if (o.x - rocket.x < 220 && o.x > rocket.x && (feet < low - 20 || feet > high + 40)) wait = true
  }
  const wanted = Math.min(low + 40, Math.max(low, high))
  const speed = wait ? 0 : Math.max(-260, Math.min(260, distance))
  const error = wanted - feet - rocket.vy * 0.45
  const scream = smooth ? error > -60 : error > 0
  return { scream, power: 0.05 + error / 150, steer: Math.max(-1, Math.min(1, (speed - rocket.vx) / 120)) }
}

const SKILLED: Skill = { reactionS: 0.25, wobble: 0.05, steering: 1, shortestS: 0.15, breathS: 3, brakeAt: 75, lapses: 0, smooth: true }
const NORMAL: Skill = { reactionS: 0.35, wobble: 0.14, steering: 0.7, shortestS: 0.3, breathS: 2, brakeAt: 85, lapses: 0.1 }
const SMALL: Skill = { reactionS: 0.5, wobble: 0.25, steering: 0.2, shortestS: 0.5, breathS: 1.3, brakeAt: 110, lapses: 0.35 }

const SEEDS = Array.from({ length: 30 }, (_, i) => i + 1)
const BOTS: Record<string, (seed: number) => Bot<Landung>> = {
  skilled: (seed) => child(seed, SKILLED),
  normal: (seed) => child(seed, NORMAL),
  small: (seed) => child(seed, SMALL),
  /** Flies high to the right and never brakes. */
  reckless:
    () =>
    (_, { rocket, leg }) =>
      rocket.x < leg.target.x - 60 && rocket.y < 850 ? { pitch: 0.5, loudness: 0.8 } : null,
  always: () => () => ({ pitch: 0.5, loudness: 0.9 }),
  rhythm: () => (t) => (t % 2 < 1.2 ? { pitch: 0.5, loudness: 0.7 } : null),
  high: () => (t) => (t % 3 < 2.2 ? { pitch: t % 3 < 0.5 ? 0.4 : 0.9, loudness: 0.7 } : null),
}

/** Stars and duration over all seeds. */
function measure(name: string) {
  const games = SEEDS.map((seed) => play(landung, BOTS[name]!(seed), { seed }))
  const stars = games.map(({ game }) => landung.stars.filter((score) => game.result!.score >= score).length)
  const lost = games.map(({ game }) => 3 - game.hud.hearts!.left)
  const landings = games.map(({ game }) => game.landings)
  return { landings, lost, times: games.map(({ timeS }) => timeS), share: (count: number) => stars.filter((s) => s === count).length / stars.length, stars }
}

/** A game with a flying rocket and without any help. */
function flight(rocket: Partial<Landung['rocket']>, leg: Partial<Leg> = {}): Landung {
  const game = landung.create({ random: randomFrom(1), best: null, sound: () => {}, note: () => {} }) as Landung
  Object.assign(game.leg, { help: 0 }, leg)
  Object.assign(game.rocket, rocket)
  game.standing = null
  game.pause = null
  return game
}
const silence = new FakeVoice()
const run = (game: Landung, seconds: number, dt = STEP_S) => {
  for (let t = 0; t < seconds && !game.pause && !game.standing; t += dt) game.update(dt, silence)
}

describe('difficulty', () => {
  it('gives a skilled group mostly three stars', () => expect(measure('skilled').share(3)).toBeGreaterThan(0.6))
  it('gives a normal child mostly two stars', () => expect(measure('normal').share(2)).toBeGreaterThan(0.6))
  it('gives a small child mostly one star and always at least one', () => {
    const { share } = measure('small')
    expect(share(1)).toBeGreaterThan(0.6)
    expect(share(0)).toBe(0)
  })
  it.each(['always', 'rhythm', 'high'])('gives at most one star for wrong playing: %s', (name) => {
    expect(Math.max(...measure(name).stars)).toBeLessThanOrEqual(1)
  })
  it.each(['skilled', 'normal', 'small'])('takes 40 to 95 seconds: %s', (name) => {
    const { times } = measure(name)
    expect(Math.min(...times)).toBeGreaterThan(40)
    expect(Math.max(...times)).toBeLessThan(95)
  })

  it.each([
    ['normal', NORMAL],
    ['small', SMALL],
  ])('is as easy for loud children as for quiet ones: %s', (_, skill) => {
    const average = (values: number[]) => values.reduce((a, b) => a + b) / values.length
    const results = [0.2, 0.6, 0.95].map((loudness) => {
      const games = SEEDS.map((seed) => play(landung, child(seed, { ...skill, loudness }), { seed }).game)
      return { landings: average(games.map(({ landings }) => landings)), lost: average(games.map(({ hud }) => 3 - hud.hearts!.left)) }
    })
    for (const key of ['landings', 'lost'] as const) {
      const values = results.map((result) => result[key])
      expect(Math.max(...values) - Math.min(...values)).toBeLessThan(1)
    }
  })

  it('can always be flown, also far beyond the last star', () => {
    for (const seed of [1, 2, 3]) {
      const { game } = play(landung, BOTS.skilled!(seed), {
        seed,
        maxS: 400,
        // Endless time and lives.
        onStep: (game) => Object.assign(game, { leftS: 60, hearts: 3 }),
      })
      expect(game.landings).toBeGreaterThanOrEqual(18)
    }
  })
})

describe('rules', () => {
  const soft = SOFT_SPEED - 30

  it('starts with a short way without obstacles that works without steering', () => {
    let landed = 0
    const { game } = play<Landung>(landung, (_, { rocket, leg }) => (leg.target.x - rocket.x > 60 && rocket.y < 380 ? { pitch: 0.5 } : null), {
      maxS: 20,
      onStep: (game) => (landed = Math.max(landed, game.landings)),
    })
    expect(game.previous!.obstacles).toEqual([])
    expect(landed).toBeGreaterThanOrEqual(1)
  })

  it('explains what is going on', () => {
    const game = flight({ x: 0, y: 200 + FEET })
    game.standing = game.leg.start
    expect(game.hud.hint).toContain('Kreisch')
    game.standing = null
    Object.assign(game.rocket, { x: 460, y: 500, vy: -200 })
    expect(game.hud.hint).toContain('Bremsen')
    Object.assign(game.rocket, { x: 250, y: 200 + FEET })
    expect(game.hud.hint).toContain('zu tief')
  })

  it('counts a soft and upright landing on the target', () => {
    const game = flight({ x: 460, y: 200 + FEET + 3, vy: -soft })
    run(game, 1)
    expect(game.landings).toBe(1)
    expect(game.hud.hearts!.left).toBe(3)
  })

  it.each([
    ['fast', { vy: -SOFT_SPEED - 40 }],
    ['tilted', { vy: -soft, angle: UPRIGHT + 0.15 }],
  ])('costs a life when it is too %s', (crash, state) => {
    const game = flight({ x: 460, y: 200 + FEET + 3, ...state })
    run(game, 1)
    expect(game.crash).toBe(crash)
    expect(game.landings).toBe(0)
    expect(game.hud.hearts!.left).toBe(2)
    for (let t = 0; t < 2.5; t += STEP_S) game.update(STEP_S, silence)
    expect(game.standing).toBe(game.leg.start)
    expect(game.rocket.x).toBe(game.leg.start.x)
    expect(game.help).toBeGreaterThan(0)
    expect(game.hud.banner).toEqual({ text: 'Nächstes Kind!', tone: 'next' })
  })

  it('gives every crash to another child', () => {
    const game = flight({})
    for (const left of [2, 1, 0]) {
      game.standing = null
      Object.assign(game.rocket, { x: 460, y: 200 + FEET + 3, vy: -300 })
      run(game, 1)
      expect(game.hud.hearts!.left).toBe(left)
      if (left === 0) break
      let changeS = 0
      while (game.pause) {
        if (game.hud.banner!.text === 'Nächstes Kind!') changeS += STEP_S
        game.update(STEP_S, silence)
      }
      expect(changeS).toBeGreaterThanOrEqual(2)
    }
    expect(game.result).not.toBeNull()
  })

  it('lets a flight end after the time is up, but not forever', () => {
    const late = (state: Partial<Landung['rocket']>) => {
      const game = flight({ x: 460, ...state })
      Object.assign(game, { leftS: 0.1 })
      return game
    }
    const landing = late({ y: 330 + FEET, vy: -60 })
    Object.assign(landing.leg, { help: 1 })
    let timeS = 0
    for (; !landing.result && timeS < 20; timeS += STEP_S) landing.update(STEP_S, silence)
    expect(timeS).toBeGreaterThan(1)
    expect(landing.result).toEqual({ score: 1, text: 'Die Zeit ist um. Einmal sanft gelandet!' })

    const hovering = late({ y: 600 })
    const scream = new FakeVoice()
    for (timeS = 0; !hovering.result && timeS < 20; timeS += STEP_S) {
      scream.set({ loudness: 0.9 })
      hovering.update(STEP_S, scream)
    }
    expect(timeS).toBeGreaterThan(7)
    expect(timeS).toBeLessThan(9)
    expect(hovering.hud.timeS).toBe(0)
  })

  it('tells at the end what really happened and leaves the final music to the frame', () => {
    const quiet = play(landung, () => null)
    expect(quiet.game.result!.text).toContain('hebt die Rakete ab')
    const reckless = play(landung, BOTS.reckless!(1))
    expect(reckless.game.result!.text).toContain(reckless.game.result!.score > 0 ? 'sanft gelandet!' : 'knifflig')
    const always = play(landung, BOTS.always!(1))
    expect(always.game.result!.text).not.toContain('gelandet')
    for (const { sounds } of [quiet, reckless, always]) expect(sounds.filter((name) => name === 'win' || name === 'lose')).toEqual([])
  })

  it('does not count the wrong platform, but costs no life either', () => {
    const decoy = { x: 230, y: 170, half: 75 }
    const game = flight({ x: 230, y: 170 + FEET + 3, vy: -soft }, { decoy })
    run(game, 1)
    expect(game.standing).toBe(decoy)
    expect([game.landings, game.hud.hearts!.left]).toEqual([0, 3])
  })

  it.each([STEP_S, 0.1, 0.4])('never flies through anything, with steps of %f s', (dt) => {
    const wall = { kind: 'pillar', x: 230, from: -200, to: 1600, radius: 30, swing: 0, periodS: 1, phase: 0 } as const
    for (let x = 20; x < 150; x += 7) {
      const game = flight({ x, y: 600, vx: 420 }, { obstacles: [wall] })
      run(game, 1.5, dt)
      expect(game.crash).toBe('hit')
      expect(game.rocket.x).toBeLessThan(230)
    }
    for (let y = 330; y < 460; y += 7) {
      const game = flight({ x: 460, y, vy: -420 })
      run(game, 3, dt)
      expect(game.crash).toBe('fast')
      expect(game.rocket.y - FEET).toBeGreaterThan(190)
    }
  })

  it('hits a moving obstacle where it is at that moment', () => {
    const saucer = { kind: 'saucer', x: 230, from: 500, to: 500, radius: 46, swing: 170, periodS: 6, phase: 0 } as const
    const game = flight({ x: 230, y: 700, vy: 0 }, { obstacles: [saucer] })
    run(game, 3)
    expect(game.crash).toBe('hit')
  })

  it('gives the next child time and a new middle of the pitch', () => {
    let change = 0
    let maxAngle = 0
    const { sounds } = play<Landung>(
      landung,
      // The first child screams low, the next one high: that must not tilt the rocket.
      (_, { rocket, leg, landings }) => (leg.target.x - rocket.x > 60 && rocket.y < 380 ? { pitch: landings === 0 ? 0.2 : 0.9 } : null),
      {
        maxS: 14,
        onStep: (game) => {
          if (game.pause?.kind === 'change') change += STEP_S
          if (game.landings === 1) maxAngle = Math.max(maxAngle, Math.abs(game.rocket.angle))
        },
      },
    )
    expect(sounds.slice(0, 2)).toEqual(['point', 'next'])
    expect(change).toBeGreaterThanOrEqual(2)
    expect(maxAngle).toBeLessThan(0.05)
  })
})
