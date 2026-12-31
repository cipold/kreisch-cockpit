import { describe, expect, it } from 'vitest'
import { flieger, type Flieger } from '../../src/lib/arcade/games/flieger'
import { CHANGE_S, createCourse, TURNS, wayAt } from '../../src/lib/arcade/games/flieger/course'
import { randomFrom } from '../../src/lib/arcade/random'
import { pitchPosition } from '../../src/lib/arcade/voice'
import { play, type Bot, type Played } from './harness'

const SEEDS = Array.from({ length: 30 }, (_, i) => i + 1)

/** Place on the common scale of a voice so many octaves above its middle. */
const pitchOf = (middleHz: number, octaves: number) => pitchPosition(middleHz * 2 ** octaves)

/** Follows the way with a delay, breathes between the arcs and starts every turn in the middle of the own voice.
 *  The reaction does not include the delay of the microphone. `wobble` is in octaves. */
function pilot(seed: number, skill: { reactionS: number; wobble: number; coarse?: boolean; mistakes?: number }): Bot<Flieger> {
  const random = randomFrom(seed + 1000)
  const { reactionS, wobble, coarse = false, mistakes = 0 } = skill
  let arc: unknown = null
  let side = 1
  let error = 0
  let voice = 500
  let turn = -1
  return (timeS, game) => {
    if (game.turn !== turn) {
      turn = game.turn
      voice = 400 * 2 ** (0.8 * random())
    }
    // The wobble of the voice changes slowly.
    error += (random() - 0.5) * wobble * 0.35 - error * 0.05
    const thenS = timeS - reactionS
    const way = wayAt(game.course, thenS)
    if (way === null) {
      const turnS = timeS - game.course.turns[turn]!
      // The first scream of a turn, before the first arc arrives.
      return turnS > CHANGE_S - 0.9 && turnS < CHANGE_S + reactionS ? { pitch: pitchOf(voice, error), loudness: 0.7 } : null
    }
    const now = game.course.arcs.find(({ atS, durationS }) => thenS >= atS && thenS <= atS + durationS)
    if (now !== arc) {
      arc = now
      side = random() < mistakes ? -1 : 1
    }
    const altitude = coarse ? Math.sign(way) * 0.85 : way
    return { pitch: pitchOf(voice, (side * altitude * 0.5) / 0.85 + error), loudness: 0.4 + 0.5 * random() }
  }
}

const PLAYERS = {
  trained: (seed: number) => pilot(seed, { reactionS: 0.15, wobble: 0.1 }),
  child: (seed: number) => pilot(seed, { reactionS: 0.35, wobble: 0.4, mistakes: 0.1 }),
  small: (seed: number) => pilot(seed, { reactionS: 0.6, wobble: 0.7, coarse: true, mistakes: 0.3 }),
  wrong: (seed: number) => pilot(seed, { reactionS: 0.35, wobble: 0.2, mistakes: 1 }),
  endless: () => () => ({ pitch: 0.5, loudness: 0.9 }),
  siren: () => (timeS) => ({ pitch: pitchOf(500, 0.5 * Math.sin(timeS * 2.5)), loudness: 0.9 }),
  silent: () => () => null,
} satisfies Record<string, (seed: number) => Bot<Flieger>>

const playAll = (name: keyof typeof PLAYERS) => SEEDS.map((seed) => play<Flieger>(flieger, PLAYERS[name](seed), { seed }))
const starsOf = ({ game }: Played<Flieger>) => flieger.stars.filter((score) => game.result!.score >= score).length
const share = <T>(list: T[], test: (item: T) => boolean) => list.filter(test).length / list.length

describe('difficulty', () => {
  it('gives a trained group three stars', () => expect(share(playAll('trained'), (g) => starsOf(g) === 3)).toBeGreaterThan(0.8))
  it('gives a usual child two stars', () => expect(share(playAll('child'), (g) => starsOf(g) === 2)).toBeGreaterThan(0.7))
  it('gives a small child one star', () => expect(share(playAll('small'), (g) => starsOf(g) === 1)).toBeGreaterThan(0.8))
  it.each(['wrong', 'endless', 'siren', 'silent'] as const)('gives at most one star when it is played as "%s"', (name) => {
    expect(share(playAll(name), (g) => starsOf(g) <= 1)).toBeGreaterThan(0.95)
  })
  it('gives nothing for screaming without steering', () => expect(playAll('endless').every(({ game }) => game.result!.score === 0)).toBe(true))
  it('takes between 60 and 90 seconds for a usual child', () => {
    for (const { timeS } of playAll('child')) expect(timeS).toBeGreaterThan(60)
    for (const { timeS } of playAll('trained')) expect(timeS).toBeLessThan(90)
  })
  it('lets every child play, however badly the others fly', () => {
    for (const name of ['wrong', 'small', 'siren', 'silent'] as const) for (const { game } of playAll(name)) expect(game.turn).toBe(TURNS - 1)
  })
})

describe('course', () => {
  it.each(SEEDS)('is fair (seed %d)', (seed) => {
    const course = createCourse(randomFrom(seed))
    expect(course.turns).toHaveLength(TURNS)
    for (const cloud of course.clouds) expect(Math.abs(wayAt(course, cloud.atS)! - cloud.altitude)).toBeGreaterThan(0.6)
    for (const arc of course.arcs) expect(arc.durationS).toBeLessThanOrEqual(3)
    for (const start of course.turns) expect([...course.stars, ...course.clouds].filter(({ atS }) => atS >= start && atS < start + CHANGE_S)).toEqual([])
  })
})

describe('rules', () => {
  it('costs one life per cloud, protects for a moment and gives the next child all lives', () => {
    let [hearts, turn, hits, hitS] = [2, 0, 0, -Infinity]
    play<Flieger>(flieger, () => null, {
      onStep: (game, timeS) => {
        if (game.turn > turn) expect(game.hearts).toBe(2)
        else if (game.hearts < hearts) {
          expect(game.hearts).toBe(hearts - 1)
          expect(timeS - hitS).toBeGreaterThan(2.4)
          hitS = timeS
          hits++
        }
        ;({ hearts, turn } = game)
      },
    })
    expect(hits).toBeGreaterThan(3)
  })

  it('collects nothing without lives until the next child takes over', () => {
    let rested = 0
    for (const seed of SEEDS) {
      let before = 0
      let restingTurn = -1
      // Glides into the clouds, then flies perfectly.
      const trained = PLAYERS.trained(seed)
      play<Flieger>(flieger, (timeS, game) => (game.hearts === 0 ? trained(timeS, game) : null), {
        seed,
        onStep: (game) => {
          if (game.hearts === 0) {
            if (restingTurn === game.turn) expect(game.hud.score).toBe(before)
            else rested++
            restingTurn = game.turn
            expect(game.screaming).toBe(false)
          }
          before = game.hud.score
        },
      })
    }
    expect(rested).toBeGreaterThan(0)
  })

  it('says at the end what really happened', () => {
    const textOf = (bot: Bot<Flieger>) => play<Flieger>(flieger, bot).game.result!.text
    expect(textOf(PLAYERS.silent())).toContain('gibt es mehr Sterne')
    expect(textOf(PLAYERS.trained(1))).toContain('keine einzige Gewitterwolke')
    // Flies well, but the last child stays silent and glides into the clouds.
    const trained = PLAYERS.trained(1)
    expect(textOf((timeS, game) => (game.turn === TURNS - 1 ? null : trained(timeS, game)))).toContain('trotz Blitz')
  })

  it.each([300, 500, 800, 1100])('steers a voice around %d Hz equally well', (middleHz) => {
    const reached: number[] = []
    for (const octaves of [0.5, -0.5])
      play<Flieger>(flieger, (timeS) => ({ pitch: pitchOf(middleHz, timeS < 1 ? 0 : octaves) }), {
        maxS: 2,
        onStep: (game, timeS) => timeS > 1.95 && reached.push(game.altitude),
      })
    // The lower end of the scale of the simulated voice is 250 Hz, a quarter of an octave below 300 Hz.
    expect(Math.max(...reached)).toBeGreaterThan(0.75)
    expect(Math.min(...reached)).toBeLessThan(middleHz === 300 ? -0.4 : -0.75)
  })

  it('loses little height during a breath', () => {
    let before = 0
    let after = 0
    // Calibrates in the middle, climbs, then breathes for 0.8 s.
    play<Flieger>(flieger, (timeS) => (timeS < 1 ? { pitch: pitchOf(500, 0) } : timeS < 2.5 ? { pitch: pitchOf(500, 0.5) } : null), {
      maxS: 3.3,
      onStep: (game, timeS) => {
        if (timeS < 2.5) before = game.altitude
        after = game.altitude
      },
    })
    expect(before).toBeGreaterThan(0.75)
    expect(after).toBeGreaterThan(0.7 * before)
  })

  it('starts every child in the middle of the own voice', () => {
    const middles = [0.3, 0.7, 0.45, 0.6, 0.35, 0.55]
    play<Flieger>(flieger, (_, game) => ({ pitch: middles[game.turn]! }), {
      onStep: (game, timeS) => {
        if (timeS - game.course.turns[game.turn]! > CHANGE_S) expect(Math.abs(game.altitude)).toBeLessThan(0.1)
      },
    })
  })

  it('announces every child', () => {
    const { sounds } = play<Flieger>(flieger, () => null, {
      onStep: ({ hud, turn, course, result }, timeS) => {
        const turnS = timeS - course.turns[turn]!
        if (turnS > 0.05 && turnS < 1) expect(hud.banner).toMatchObject({ text: turn === 0 ? 'Erstes Kind!' : 'Nächstes Kind!', tone: 'next' })
        if (turnS > 2.3 && turnS < CHANGE_S - 0.1) expect(hud.banner).toMatchObject({ text: 'Kreisch!', tone: 'go' })
        if (result) expect(hud.banner!.tone).toBe('info')
      },
    })
    expect(sounds).toEqual([...Array.from({ length: TURNS - 1 }, () => 'next'), 'point'])
  })
})
