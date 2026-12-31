import { describe, expect, it } from 'vitest'
import { vulkan } from '../../src/lib/arcade/games/vulkan'
import type { Vulkan } from '../../src/lib/arcade/games/vulkan/game'
import { COUNTDOWN_S, WAVES } from '../../src/lib/arcade/games/vulkan/rules'
import { randomFrom } from '../../src/lib/arcade/random'
import { starsFor } from '../../src/lib/arcade/records'
import { play, type Bot } from './harness'

interface Group {
  /** Time from the start to the first voice, on average and how much it varies. */
  reactionS: number
  variesS: number
  /** Time until all voices have joined. */
  swellS: number
  loudness: [number, number]
  /** Chance per wave to laugh or call while the volcano breathes in, and to start before the countdown ends. */
  chatter: number
  early: number
  /** Chance per wave that the voices stop for a breath in the middle. */
  breathes: number
}

const PRACTISED: Group = { reactionS: 0.2, variesS: 0.15, swellS: 0.15, loudness: [0.75, 1], chatter: 0, early: 0, breathes: 0 }
const NORMAL: Group = { reactionS: 0.35, variesS: 0.35, swellS: 0.4, loudness: [0.45, 0.85], chatter: 0.3, early: 0.1, breathes: 0.3 }
const SMALL: Group = { reactionS: 0.6, variesS: 0.6, swellS: 0.6, loudness: [0.25, 0.6], chatter: 0.6, early: 0.3, breathes: 0.6 }

function groupBot(group: Group, seed: number): Bot<Vulkan> {
  const random = randomFrom(seed + 1000)
  let wave = -1
  let plan = { start: 0, loudness: 0, chatterAt: 0, early: false, pauseAt: 0 }
  return (timeS, { phase, phaseS, waveIndex, wave: { screamS } }) => {
    if (waveIndex !== wave) {
      wave = waveIndex
      const [low, high] = group.loudness
      plan = {
        start: group.reactionS + (random() - 0.5) * group.variesS,
        loudness: low + (high - low) * random(),
        chatterAt: random() < group.chatter ? random() * 1.5 : 99,
        early: random() < group.early,
        pauseAt: random() < group.breathes ? 0.4 + random() * screamS * 0.6 : 99,
      }
    }
    if (phase === 'breath') return phaseS > plan.chatterAt && phaseS < plan.chatterAt + 0.8 ? { loudness: 0.2, laughter: true } : null
    if (phase === 'countdown') return plan.early && phaseS > COUNTDOWN_S - 0.7 ? { loudness: plan.loudness } : null
    // The scream does not stop exactly at the end.
    const sinceStart = phase === 'scream' ? phaseS - (plan.early ? 0 : plan.start) : phase === 'cheer' && phaseS < 0.4 ? 9 : -1
    if (sinceStart < 0 || (phaseS > plan.pauseAt && phaseS < plan.pauseAt + 0.6)) return null
    const swell = Math.min(1, 0.35 + 0.65 * (sinceStart / group.swellS))
    return { loudness: Math.min(1, Math.max(0, plan.loudness * swell + 0.12 * Math.sin(timeS * 9))) }
  }
}

function measure(bot: (seed: number) => Bot<Vulkan>) {
  const games = Array.from({ length: 40 }, (_, seed) => {
    const { game, timeS } = play<Vulkan>(vulkan, bot(seed), { seed })
    return { score: game.result!.score, stars: starsFor(game.result!.score, vulkan.stars), timeS }
  })
  const scores = games.map(({ score }) => score).toSorted((a, b) => a - b)
  const share = (stars: number) => games.filter((game) => game.stars === stars).length / games.length
  const times = games.map(({ timeS }) => timeS)
  const result = { low: scores[0]!, median: scores[20]!, high: scores[39]!, share, shortest: Math.min(...times), longest: Math.max(...times) }
  if (process.env.SHOW) console.log(JSON.stringify({ ...result, stars: [0, 1, 2, 3].map(share) }))
  return result
}

const always: Bot<Vulkan> = () => ({ loudness: 1 })

describe('difficulty', () => {
  it('gives a practised group three stars', () => expect(measure((seed) => groupBot(PRACTISED, seed)).share(3)).toBeGreaterThan(0.8))
  it('gives a normal group two stars', () => expect(measure((seed) => groupBot(NORMAL, seed)).share(2)).toBeGreaterThan(0.7))
  it('gives small children one star', () => {
    const { share } = measure((seed) => groupBot(SMALL, seed))
    expect(share(1)).toBeGreaterThan(0.7)
    expect(share(0)).toBe(0)
  })

  it('gives a practised group at a quiet microphone (20 dB less) at least two stars', () => {
    const quiet = { ...PRACTISED, loudness: [0.75 - 20 / 35, 1 - 20 / 35] as [number, number] }
    expect(measure((seed) => groupBot(quiet, seed)).low).toBeGreaterThanOrEqual(vulkan.stars[1])
  })

  it.each<[string, (seed: number) => Bot<Vulkan>]>([
    ['screaming all the time', () => always],
    [
      'screaming in the wrong moments',
      () =>
        (_, { phase }) =>
          phase === 'scream' ? null : { loudness: 1 },
    ],
    [
      'screaming and breathing at random',
      (seed) => {
        const random = randomFrom(seed)
        let until = 0
        let on = false
        return (timeS) => {
          if (timeS >= until) {
            on = !on
            until = timeS + (on ? 0.8 + 2 * random() : 0.4 + 0.8 * random())
          }
          return on ? { loudness: 0.9 } : null
        }
      },
    ],
  ])('gives at most one star for %s', (_, bot) => expect(measure(bot).high).toBeLessThan(vulkan.stars[1]))

  it('takes 40 to 90 seconds, however it is played', () => {
    for (const bot of [() => () => null, () => always, (seed: number) => groupBot(NORMAL, seed)]) {
      const { shortest, longest } = measure(bot)
      expect(shortest).toBeGreaterThan(40)
      expect(longest).toBeLessThan(90)
    }
  })
})

/** Screams from `startS` after the start of every wave until its end; before it, `before` decides. */
const timed =
  (startS: number, loudness: number, before: (game: Vulkan) => boolean = () => false): Bot<Vulkan> =>
  (_, game) =>
    (game.phase === 'scream' && game.phaseS >= startS) || before(game) ? { loudness } : null
const scoreOf = (bot: Bot<Vulkan>) => play<Vulkan>(vulkan, bot).game.result!.score

describe('rules', () => {
  it('reaches about 1000 points and the moon at best', () => {
    const { score, text } = play(vulkan, timed(0, 1)).game.result!
    expect(score).toBeGreaterThan(930)
    expect(score).toBeLessThanOrEqual(1000)
    expect(text).toContain('Mond')
  })

  it('never asks for more than 3 s of screaming and leaves time to breathe', () => {
    for (const { screamS } of WAVES) expect(screamS).toBeLessThanOrEqual(3)
    const starts: number[] = []
    let phase = ''
    play<Vulkan>(vulkan, timed(0, 1), {
      onStep: (game, timeS) => {
        if (game.phase !== phase && game.phase === 'scream') starts.push(timeS)
        phase = game.phase
      },
    })
    expect(starts).toHaveLength(WAVES.length)
    for (let i = 1; i < starts.length; i++) expect(starts[i]! - starts[i - 1]! - WAVES[i - 1]!.screamS).toBeGreaterThan(5)
  })

  it('rewards a start together', () => expect(scoreOf(timed(0.3, 1))).toBeGreaterThan(scoreOf(timed(1, 1)) + 200))
  it('rewards loud voices', () => expect(scoreOf(timed(0.3, 0.8))).toBeGreaterThan(scoreOf(timed(0.3, 0.3)) + 200))

  it('rewards silence while the volcano breathes in', () => {
    const noisy = scoreOf(timed(0.3, 1, ({ phase }) => phase === 'breath'))
    expect(scoreOf(timed(0.3, 1))).toBeGreaterThan(noisy + 300)
  })

  it('gives no bonus for a start together to somebody who never stops', () => {
    play<Vulkan>(vulkan, always, {
      onStep: (game) => {
        // Without air and without the bonus a wave cannot get any better.
        if (game.phase === 'cheer') expect(game.quality).toBeLessThan(0.3)
      },
    })
  })

  it('keeps the calls above the ring, and green only for screaming', () => {
    play<Vulkan>(vulkan, always, {
      onStep: ({ hud: { banner }, phase }) => {
        if (!banner) return
        expect(banner.at).toBeLessThanOrEqual(0.25)
        expect(banner.tone === 'go').toBe(phase === 'scream')
        expect(banner.tone).not.toBe('next')
      },
    })
  })

  it('forgives a start a little too early', () => {
    const early = scoreOf(timed(0, 1, ({ phase, phaseS }) => phase === 'countdown' && phaseS > COUNTDOWN_S - 0.2))
    expect(early).toBeGreaterThan(scoreOf(timed(0, 1)) - 10)
  })

  it('makes the last wave decide the height', () => {
    const until = (waves: number) => play<Vulkan>(vulkan, (_, game) => (game.phase === 'scream' && game.waveIndex < waves ? { loudness: 1 } : null)).game
    expect(until(6).height).toBeGreaterThan(0.9)
    expect(until(5).height).toBe(0)
    expect(until(5).result!.text).toContain('Funken')
  })
})
