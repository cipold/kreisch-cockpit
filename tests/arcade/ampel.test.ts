import { describe, expect, it } from 'vitest'
import { ampel } from '../../src/lib/arcade/games/ampel'
import { FAST_BONUS, HEARTS, ROUNDS, SAFE_BONUS, type Race } from '../../src/lib/arcade/games/ampel/race'
import { randomFrom } from '../../src/lib/arcade/random'
import { starsFor } from '../../src/lib/arcade/records'
import { STEP_S } from '../../src/lib/arcade/types'
import { Voice } from '../../src/lib/arcade/voice'
import { DEFAULT_SETTINGS } from '../../src/lib/analysis/settings'
import { FakeVoice, play, type Bot, type Call } from './harness'

const SEEDS = Array.from({ length: 30 }, (_, i) => i + 1)

interface Player {
  reactionS: number
  /** Share of the yellow lights at which they already stop. */
  careful: number
  loudness: number
  breath: boolean
  /** Chance of laughing or shouting during a red light. */
  slip: number
}

function group({ reactionS, careful, loudness, breath, slip }: Player, seed: number): Bot<Race> {
  const random = randomFrom(seed * 77)
  let light = ''
  let changedS = 0
  let delayS = 0
  let wants = false
  let next = false
  let slipS = Infinity
  let startS = 0
  return (timeS, { light: now }) => {
    if (now !== light) {
      light = now
      changedS = timeS
      delayS = reactionS * (0.75 + 0.6 * random())
      next = now === 'green' || (now === 'yellow' && random() >= careful && wants)
      slipS = now === 'red' && random() < slip ? 0.9 + random() : Infinity
    }
    const sinceS = timeS - changedS
    if (sinceS >= delayS && wants !== next) {
      wants = next
      startS = timeS
    }
    const breathing = breath && (timeS - startS) % 2.9 > 2.3
    const slipping = sinceS > slipS && sinceS < slipS + 0.3
    if (!slipping && (!wants || breathing)) return null
    return { loudness: Math.min(1, loudness * (0.8 + 0.4 * Math.sin(timeS * 3) ** 2)), laughter: slipping }
  }
}

const PLAYERS = {
  practiced: { reactionS: 0.24, careful: 0, loudness: 0.85, breath: false, slip: 0 },
  child: { reactionS: 0.35, careful: 0.4, loudness: 0.65, breath: true, slip: 0.08 },
  small: { reactionS: 0.6, careful: 0.8, loudness: 0.45, breath: true, slip: 0.2 },
}
const always = (): Bot<Race> => () => ({ loudness: 1 })
const inverted = (): Bot<Race> => (_, game) => (game.light === 'red' ? { loudness: 1 } : null)

function measure(bot: (seed: number) => Bot<Race>) {
  const games = SEEDS.map((seed) => play(ampel, bot(seed), { seed }))
  const sorted = (values: number[]) => values.toSorted((a, b) => a - b)
  const scores = sorted(games.map(({ game }) => game.result!.score))
  const stars = scores.map((score) => starsFor(score, ampel.stars))
  const times = sorted(games.map(({ timeS }) => timeS))
  return { stars, times, share: (count: number) => stars.filter((s) => s === count).length / stars.length }
}

describe('difficulty', () => {
  it('gives a practiced group three stars', () => {
    const { share, times } = measure((seed) => group(PLAYERS.practiced, seed))
    expect(share(3)).toBeGreaterThan(0.7)
    expect(times[0]).toBeGreaterThan(40)
    expect(times.at(-1)).toBeLessThan(90)
  })
  it('gives usual children two stars', () => expect(measure((seed) => group(PLAYERS.child, seed)).share(2)).toBeGreaterThan(0.6))
  it('gives small children one star', () => expect(measure((seed) => group(PLAYERS.small, seed)).share(1)).toBeGreaterThan(0.6))
  it('still gives two stars to usual children who never stop before red', () =>
    expect(measure((seed) => group({ ...PLAYERS.child, careful: 0 }, seed)).share(1)).toBeLessThan(0.1))
  it('gives at most one star for screaming all the time', () => expect(Math.max(...measure(always).stars)).toBeLessThanOrEqual(1))
  it('gives no star for screaming at red', () => expect(Math.max(...measure(inverted).stars)).toBe(0))
})

describe('rules', () => {
  /** Follows the light: `red` decides what happens during a red phase, from the time since the change. */
  const follow =
    (red: (lightS: number, game: Race) => Call, yellow: Call = { loudness: 0.8 }): Bot<Race> =>
    (_, game) => {
      if (game.light === 'red') return red(game.lightS, game)
      return game.light === 'yellow' ? yellow : { loudness: 0.8 }
    }

  it('takes only one heart per red light', () => {
    let round = -1
    let before = HEARTS
    const { game } = play<Race>(
      ampel,
      follow((s) => (s > 1 && s % 0.2 < 0.1 ? { loudness: 1, laughter: true } : null)),
      {
        onStep: ({ hearts, round: now }) => {
          if (now !== round) {
            round = now
            before = hearts
          }
          expect(before - hearts).toBeLessThanOrEqual(1)
        },
      },
    )
    expect(game.hearts).toBe(0)
    expect(game.round).toBe(HEARTS - 1)
  })

  it('allows sounds during the grace time, which never gets shorter than 0.45 s', () => {
    const { game } = play<Race>(
      ampel,
      follow((s, { graceS }) => (s < graceS - 0.05 ? { loudness: 0.8 } : null)),
      {
        onStep: ({ graceS }) => expect(graceS).toBeGreaterThanOrEqual(0.45),
      },
    )
    expect(game.hearts).toBe(HEARTS)
    expect(game.round).toBe(ROUNDS - 1)
  })

  it('gives more points for falling silent faster, and the least for stopping at yellow', () => {
    const firstBonus = (bot: Bot<Race>) => {
      let bonus = 0
      play<Race>(ampel, bot, { maxS: 7, onStep: ({ label }) => (bonus ||= label?.bonus ?? 0) })
      return bonus
    }
    const until = (endS: number) => follow((s) => (s < endS ? { loudness: 0.8 } : null))
    expect(firstBonus(until(0.3))).toBe(FAST_BONUS)
    expect(firstBonus(until(0.5))).toBeLessThan(FAST_BONUS)
    expect(firstBonus(until(0.5))).toBeGreaterThan(SAFE_BONUS)
    expect(firstBonus(follow(() => null, null))).toBe(SAFE_BONUS)
  })

  it('gives no bonus without screaming before', () => {
    expect(play(ampel, () => null).game.result!.score).toBe(0)
  })

  it('is at least twice as fast for a loud group', () => {
    // An ideal voice: the real one gets used to a quiet group, so that it reaches full power as well.
    const points = (loudness: number) => {
      const voice = new FakeVoice()
      const game = ampel.create({ random: randomFrom(1), best: null, sound: () => {}, note: () => {} }) as Race
      for (let timeS = 0; timeS < 4; timeS += STEP_S) {
        voice.set({ loudness })
        game.update(STEP_S, voice)
      }
      return game.points
    }
    expect(points(1)).toBeGreaterThan(points(0.2) * 2)
  })

  it.each([0.3, 0.4, 0.5])('takes no heart from groups that stop only at red, %s s after it', (reactionS) => {
    for (const seed of SEEDS) {
      const { game } = play<Race>(
        ampel,
        follow((s) => (s < reactionS ? { loudness: 1 } : null)),
        { seed },
      )
      expect(game.hearts).toBe(HEARTS)
    }
  })

  it('warns with yellow before every red light, long enough to react, and uses feints only later', () => {
    let feints = 0
    for (const seed of SEEDS) {
      let last = { light: 'off', s: 0, round: -1 }
      play<Race>(
        ampel,
        follow(() => null),
        {
          seed,
          onStep: ({ light, lightS, round, graceS }) => {
            if (light === 'red' && last.light !== 'red') {
              expect(last.light).toBe('yellow')
              expect(last.s + graceS).toBeGreaterThan(0.95)
            }
            if (light === 'green' && last.light === 'yellow') {
              feints++
              expect(round).toBeGreaterThanOrEqual(3)
            }
            last = { light, s: lightS, round }
          },
        },
      )
    }
    expect(feints).toBeGreaterThan(SEEDS.length)
  })

  it('plays no sounds, because the voice would be deaf', () => {
    expect(play(ampel, always()).sounds).toEqual([])
    expect(play(ampel, group(PLAYERS.practiced, 1)).sounds).toEqual([])
  })

  /** Plays with the real detection: loud until 0.5 s after red, then an echo that loses `echoDbPerS`. */
  function playWithEcho(echoDbPerS: number, laughAtS = Infinity): Race {
    const voice = new Voice(DEFAULT_SETTINGS)
    const frameS = 1024 / 48000
    const game = ampel.create({ random: randomFrom(4), best: null, sound: () => {}, note: () => {} }) as Race
    for (let i = 0; i < 100; i++) voice.push(frame(45), frameS)
    let rest = 0
    for (let timeS = 0; timeS < 200 && !game.result; timeS += STEP_S) {
      for (rest += STEP_S; rest >= frameS; rest -= frameS) {
        const db = game.light === 'red' ? Math.max(45, 105 - echoDbPerS * Math.max(0, game.lightS - 0.5)) : game.light === 'off' ? 45 : 105
        voice.push(frame(game.lightS > laughAtS && game.light === 'red' ? 85 : db), frameS)
      }
      game.update(STEP_S, voice)
    }
    return game
  }
  const frame = (db: number) => ({ db, hz: null, clipped: false, peakDb: db - 3, medianDb: db - 12 })

  // 60 dB in 0.4 s, in 0.5 s (a living room) and in 0.75 s (a bare hall).
  it.each([150, 120, 80])('forgives an echo of %d dB per second after a reaction of 0.5 s', (echo) => expect(playWithEcho(echo).hearts).toBe(HEARTS))
  it('still hears laughter after the echo', () => expect(playWithEcho(120, 1.5).hearts).toBe(0))
})
