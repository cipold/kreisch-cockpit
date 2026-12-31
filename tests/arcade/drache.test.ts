import { describe, expect, it } from 'vitest'
import { drache } from '../../src/lib/arcade/games/drache'
import { DRAGONS, type Drache } from '../../src/lib/arcade/games/drache/game'
import { randomFrom } from '../../src/lib/arcade/random'
import { play, type Bot, type Call } from './harness'

const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1)

interface Child {
  reactionS: number
  /** Share of the turns in which the child waits for both dragons. */
  waits: number
  /** Share of the turns with a scream at a wrong moment. */
  mistakes: number
  giggles: number
  loudness: [min: number, max: number]
}

/** A new child for every dragon, which only knows what it sees and reacts late. */
function childBot(seed: number, child: Child): Bot<Drache> {
  const random = randomFrom(seed + 1000)
  const between = (min: number, max: number) => min + (max - min) * random()
  let round = -1
  let waits = false
  let mistakeAtS = Infinity
  let giggleAtS = Infinity
  let startS = Infinity
  let endS = 0
  let call: Call = null
  return (timeS, game) => {
    if (game.round !== round) {
      round = game.round
      waits = random() < child.waits
      mistakeAtS = random() < child.mistakes ? between(0.5, 4) : Infinity
      giggleAtS = random() < child.giggles ? between(0.3, 3) : Infinity
      startS = Infinity
    }
    if (game.phase !== 'sneak') return timeS < endS ? call : null
    const scream = (delayS: number, durationS: number) => {
      startS = timeS + delayS
      endS = startS + durationS
      call = { loudness: between(...child.loudness), pitch: random() }
    }
    if (startS === Infinity || (timeS > endS && game.eye < 0.5)) {
      const wanted = waits && game.dragon.closeS > 0 ? 'close' : 'near'
      if (game.phaseS >= giggleAtS) {
        giggleAtS = Infinity
        startS = timeS
        endS = timeS + 0.25
        call = { laughter: true, loudness: 0.2 }
      } else if (game.phaseS >= mistakeAtS) {
        mistakeAtS = Infinity
        scream(0, 0.9)
      } else if (game.peekS === 0 && (game.zone === wanted || game.zone === 'close')) scream(child.reactionS * between(0.75, 1.3), between(0.8, 1.8))
    }
    return timeS >= startS && timeS < endS ? call : null
  }
}

const PRACTISED: Child = { reactionS: 0.3, waits: 0.95, mistakes: 0.02, giggles: 0.05, loudness: [0.6, 1] }
const NORMAL: Child = { reactionS: 0.4, waits: 0.6, mistakes: 0.12, giggles: 0.25, loudness: [0.4, 0.9] }
const SMALL: Child = { reactionS: 0.6, waits: 0.25, mistakes: 0.4, giggles: 0.5, loudness: [0.25, 0.8] }

const starsOf = (score: number) => drache.stars.filter((needed) => score >= needed).length
const share = (values: boolean[]) => values.filter(Boolean).length / values.length

function measure(name: string, bot: (seed: number) => Bot<Drache>) {
  const rounds = SEEDS.map((seed) => play<Drache>(drache, bot(seed), { seed }))
  const scores = rounds.map(({ game }) => game.score).toSorted((a, b) => a - b)
  const times = rounds.map(({ timeS }) => timeS).toSorted((a, b) => a - b)
  const stars = scores.map(starsOf)
  if (process.env.MEASURE)
    console.log(
      name,
      'scores',
      scores.join(' '),
      'stars 0-3',
      [0, 1, 2, 3].map((n) => stars.filter((s) => s === n).length).join('/'),
      'time',
      times[0]!.toFixed(0),
      times[20]!.toFixed(0),
      times.at(-1)!.toFixed(0),
    )
  return { stars, times, median: scores[20]! }
}

describe('difficulty', () => {
  it('gives practised groups three stars most of the time', () => {
    const { stars, times } = measure('practised', (seed) => childBot(seed, PRACTISED))
    expect(share(stars.map((n) => n === 3))).toBeGreaterThan(0.6)
    expect(times.at(-1)).toBeLessThan(100)
  })
  it('gives normal children two stars most of the time', () => {
    const { stars, times } = measure('normal', (seed) => childBot(seed, NORMAL))
    expect(share(stars.map((n) => n === 2))).toBeGreaterThan(0.5)
    expect(times[20]).toBeGreaterThan(40)
  })
  it('gives small children one star most of the time', () => {
    const { stars, times } = measure('small', (seed) => childBot(seed, SMALL))
    expect(share(stars.map((n) => n >= 1))).toBeGreaterThan(0.85)
    expect(share(stars.map((n) => n === 1))).toBeGreaterThan(0.5)
    expect(times[20]).toBeGreaterThan(35)
  })
  it.each<[string, Bot<Drache>]>([
    ['screaming all the time', () => ({ loudness: 1 })],
    ['screaming with breaths', (timeS) => (timeS % 2.5 < 2 ? { loudness: 1 } : null)],
    ['short screams all the time', (timeS) => (timeS % 1 < 0.4 ? { loudness: 1 } : null)],
    ['screaming only at an open eye', (_, game) => (game.phase === 'sneak' && game.peekS > 0 ? { loudness: 1 } : null)],
    ['silence', () => null],
  ])('does not reward %s', (name, bot) => {
    expect(Math.max(...measure(name, () => bot).stars)).toBeLessThanOrEqual(1)
  })
})

describe('rules', () => {
  /** Screams in the given zone of every dragon. */
  const screamIn =
    (zone: string, loudness = 0.9): Bot<Drache> =>
    (_, game) =>
      game.phase === 'sneak' && game.peekS === 0 && (game.zone === zone || (game.zone === 'near' && game.dragon.closeS === 0)) ? { loudness } : null

  it('chases one dragon away in the first zone and two in the close one', () => {
    expect(play(drache, screamIn('near')).game.score).toBe(DRAGONS.length)
    expect(play(drache, screamIn('close')).game.score).toBe(2 * DRAGONS.length - 1)
  })

  it('needs a loud scream for both', () => {
    const quietIn =
      (round: number): Bot<Drache> =>
      (timeS, game) =>
        screamIn('close', game.round === round ? 0.1 : 1)(timeS, game)
    expect(play(drache, quietIn(1)).game.score).toBe(2 * DRAGONS.length - 2)
  })

  it('lets a group with a quiet microphone chase both away as soon as the voice knows it', () => {
    const { game } = play<Drache>(drache, screamIn('close', 0.3))
    expect(game.hearts).toBe(3)
    expect(starsOf(game.score)).toBeGreaterThanOrEqual(2)
  })

  it('is not woken by laughter or music below the threshold of the voice', () => {
    // 68 dB; the voice starts at 75 dB.
    const music: Call = { laughter: true, loudness: -0.2 }
    const { game } = play<Drache>(drache, (timeS, game) => screamIn('close')(timeS, game) ?? music, {
      onStep: (game) => {
        if (game.phase === 'sneak' && game.zone === 'far') expect(game.unrest).toBe(0)
      },
    })
    expect(game.hearts).toBe(3)
    expect(game.score).toBe(2 * DRAGONS.length - 1)
  })

  it('is not woken by a single loud laugh of every child', () => {
    const laughing: Bot<Drache> = (timeS, game) =>
      game.phase === 'sneak' && game.phaseS > 0.8 && game.phaseS < 1.05 ? { laughter: true, loudness: 0.3 } : screamIn('near')(timeS, game)
    expect(play(drache, laughing).game.hearts).toBe(3)
  })

  it('calls in green only while a scream chases a dragon away', () => {
    play<Drache>(drache, screamIn('close'), {
      onStep: ({ hud, phase, zone, peekS }) => expect(hud.banner?.tone === 'go').toBe(phase === 'sneak' && zone !== 'far' && peekS === 0),
    })
  })

  it('leaves the music at the end to the frame', () => {
    for (const bot of [screamIn('close'), () => null]) {
      const { sounds } = play(drache, bot)
      expect(sounds).not.toContain('win')
      expect(sounds).not.toContain('lose')
    }
  })

  it('forgives a short noise on the way and stops the figure meanwhile', () => {
    let walkedS = 0
    const bot: Bot<Drache> = (_, game) => (game.phase === 'sneak' && game.phaseS > 1 && game.phaseS < 1.3 ? { laughter: true } : null)
    play<Drache>(drache, bot, {
      maxS: 4.5,
      onStep: (game) => {
        if (game.noisy) expect(game.walkedS).toBe(walkedS)
        walkedS = game.walkedS
        expect(game.hearts).toBe(3)
      },
    })
    expect(walkedS).toBeGreaterThan(1)
  })

  it('takes one life for a scream too early, then the next child plays', () => {
    const bot: Bot<Drache> = (_, game) => (game.round === 0 ? (game.phase === 'sneak' ? { loudness: 1 } : null) : screamIn('near')(0, game))
    const { game } = play(drache, bot)
    expect(game.hearts).toBe(2)
    expect(game.score).toBe(DRAGONS.length - 1)
  })

  it('cannot frighten a dragon that looks', () => {
    const bot: Bot<Drache> = (_, game) => (game.peekS > 0 ? { loudness: 1 } : null)
    play<Drache>(drache, bot, { onStep: (game) => expect(game.score).toBe(0) })
  })

  it('gives every child at least 2 s to get ready', () => {
    let phase = ''
    play<Drache>(drache, screamIn('close'), {
      onStep: (game) => {
        if (phase === 'next' && game.phase === 'sneak') expect(game.hud.banner?.tone).not.toBe('next')
        if (game.phase === 'next' && game.phaseS < 2) expect(game.hud.banner?.tone).toBe('next')
        phase = game.phase
      },
    })
  })
})
