import { describe, expect, it } from 'vitest'
import { staffel, type Staffel } from '../../src/lib/arcade/games/staffel'
import { DEFAULT_SETTINGS } from '../../src/lib/analysis/settings'
import { randomFrom } from '../../src/lib/arcade/random'
import { starsFor } from '../../src/lib/arcade/records'
import { STEP_S } from '../../src/lib/arcade/types'
import { Voice } from '../../src/lib/arcade/voice'
import { play, type Bot, type Call } from './harness'

type Range = [min: number, max: number]

/**
 * A team that changes when the picture asks for it, or earlier when a child is out of breath.
 * `slipShare` of the changes go wrong and take `slipS` longer.
 */
function team(seed: number, skill: { reactionS: Range; breathS: Range; pauseS: Range; slipShare: number; slipS: Range }): Bot<Staffel> {
  const random = randomFrom(seed)
  const pick = ([min, max]: Range) => min + (max - min) * random()
  let screaming = false
  let until = 0.5
  let asked: number | null = null
  return (timeS, game) => {
    if (screaming && asked === null && game.changeDue) {
      asked = timeS + pick(skill.reactionS)
      until = Math.min(until, asked)
    }
    if (timeS >= until) {
      screaming = !screaming
      asked = null
      until = timeS + (screaming ? pick(skill.breathS) : pick(skill.pauseS) + (random() < skill.slipShare ? pick(skill.slipS) : 0))
    }
    return screaming ? { pitch: 0.3 + 0.4 * random(), loudness: 0.4 + 0.5 * random() } : null
  }
}

const skilled = (seed: number) => team(seed, { reactionS: [0.15, 0.35], breathS: [2.5, 4], pauseS: [0.25, 0.6], slipShare: 0.03, slipS: [0.5, 1] })
const normal = (seed: number) => team(seed, { reactionS: [0.3, 0.6], breathS: [1.4, 3.2], pauseS: [0.5, 1.2], slipShare: 0.15, slipS: [0.4, 1.4] })
const small = (seed: number) => team(seed, { reactionS: [0.5, 1], breathS: [0.8, 2.2], pauseS: [0.8, 1.8], slipShare: 0.25, slipS: [0.6, 2] })
const forever = (): Bot<Staffel> => () => ({ pitch: 0.5, loudness: 1 })
const yelping = (): Bot<Staffel> => (timeS) => (timeS % 0.6 < 0.3 ? {} : null)
const laughing = (): Bot<Staffel> => (timeS) => (timeS % 2 < 1.5 ? { laughter: true } : null)

function measure(name: string, bot: (seed: number) => Bot<Staffel>) {
  const games = Array.from({ length: 40 }, (_, seed) => play<Staffel>(staffel, bot(seed + 1), { seed: seed + 1 }))
  const scores = games.map(({ game }) => game.result!.score).toSorted((a, b) => a - b)
  const times = games.map(({ timeS }) => timeS).toSorted((a, b) => a - b)
  const stars = [0, 1, 2, 3].map((count) => scores.filter((score) => starsFor(score, staffel.stars) === count).length)
  if (process.env.MEASURE) console.log(name, 'points', scores[0], scores[20], scores[39], 'stars', stars, 'seconds', times[0], times[20], times[39])
  return { stars, times, scores }
}

/** Plays a fixed list of calls; the last one stays. */
const script =
  (...calls: [durationS: number, call: Call][]): Bot<Staffel> =>
  (timeS) => {
    let end = 0
    for (const [durationS, call] of calls) if (timeS < (end += durationS)) return call
    return calls.at(-1)![1]
  }

describe('difficulty', () => {
  it('gives three stars to most skilled teams', () => {
    const { stars, times } = measure('skilled', skilled)
    expect(stars[3]).toBeGreaterThanOrEqual(30)
    expect(times.at(-1)).toBeLessThan(90)
  })

  it('gives two stars to most normal teams', () => {
    const { stars, times } = measure('normal', normal)
    expect(stars[2]).toBeGreaterThanOrEqual(28)
    expect(times[20]).toBeGreaterThan(40)
    expect(times.at(-1)).toBeLessThan(90)
  })

  it('gives small children their first star', () => {
    const { stars, times } = measure('small', small)
    expect(stars[1]).toBeGreaterThanOrEqual(26)
    expect(stars[0]).toBeLessThanOrEqual(2)
    expect(times[20]).toBeGreaterThan(30)
  })

  it.each([
    ['one endless scream', forever],
    ['yelping', yelping],
    ['laughing', laughing],
  ])('gives at most one star for %s', (name, bot) => {
    const { stars } = measure(name, bot)
    expect(stars[2]! + stars[3]!).toBe(0)
  })
})

describe('rules', () => {
  const flight = (bot: Bot<Staffel>, maxS: number) => play<Staffel>(staffel, bot, { maxS }).game

  it('waits for the first scream', () => {
    expect(flight(() => null, 5)).toMatchObject({ state: 'ready', hearts: 3, distanceM: 0 })
  })

  it('rewards a quick change more than a slow one, and both more than none', () => {
    const [quick, slow, none] = [0.3, 0.9, 0].map((pauseS) => flight(script([2.5, {}], [pauseS, null], [9, {}]), 5))
    expect(quick).toMatchObject({ changes: 1, superChanges: 1 })
    expect(slow).toMatchObject({ changes: 1, superChanges: 0 })
    expect(none).toMatchObject({ changes: 0, superChanges: 0 })
    expect(quick!.distanceM).toBeGreaterThan(slow!.distanceM)
    expect(slow!.distanceM).toBeGreaterThan(none!.distanceM)
  })

  it('rewards using the air more than changing all the time', () => {
    const [long, short] = [2.2, 0.8].map((screamS) => play<Staffel>(staffel, (timeS) => (timeS % (screamS + 0.3) < screamS ? {} : null)).game)
    expect(long!.result!.score).toBeGreaterThan(short!.result!.score)
    expect(short!.result!.score).toBeLessThan(staffel.stars[2])
  })

  it.each([
    ['a quiet room', 0.25, 45, 1000],
    ['a quiet room', 0.5, 45, 1000],
    ['a room with an echo', 0.3, 45, 150],
    ['a hall with a long echo', 0.4, 45, 60],
    ['a room with music', 0.3, 72, 150],
    ['a room with loud music', 0.4, 80, 100],
  ])('notices a change in %s after %s s', (_, pauseS, roomDb, echoDbPerS) => {
    const voice = new Voice(DEFAULT_SETTINGS)
    const game = staffel.create({ random: randomFrom(1), best: null, sound: () => {}, note: () => {} }) as Staffel
    let db = roomDb
    const listen = (on: boolean) => {
      db = Math.max(roomDb, db - echoDbPerS * STEP_S, on ? 104 : 0)
      // Music and echo have clear tones as well.
      voice.push({ db, hz: 500, clipped: false, peakDb: db - 3, medianDb: db - 50 }, STEP_S)
    }
    // The microphone is open since the menu.
    for (let timeS = 0; timeS < 15; timeS += STEP_S) listen(false)
    for (let timeS = 0; timeS < 5; timeS += STEP_S) {
      listen(timeS > 0.5 && (timeS < 3 || timeS > 3 + pauseS))
      game.update(STEP_S, voice)
    }
    expect(game).toMatchObject({ changes: 1, superChanges: 1 })
  })

  it('allows two voices at the same time during the change', () => {
    const overlap = flight(script([2.5, {}], [0.7, { laughter: true }], [9, {}]), 3.1)
    expect(overlap.driven).toBe(true)
    expect(overlap.climb).toBeGreaterThan(0)
  })

  it('notices a change while others laugh', () => {
    expect(flight(script([2.5, {}], [0.6, { laughter: true, loudness: 0.7 }], [9, {}]), 4)).toMatchObject({ changes: 1 })
  })

  it('does not take yelping for changes', () => {
    expect(flight(yelping(), 2.4).changes).toBe(0)
  })

  it('survives a breath of 0.8 s in every leg, but not a long break', () => {
    const breathing: Bot<Staffel> = (timeS) => (timeS % 3 < 2.2 ? {} : null)
    expect(play<Staffel>(staffel, breathing).game).toMatchObject({ hearts: 3 })
    expect(flight(script([2.5, {}], [9, null]), 9).hearts).toBe(2)
  })

  it('counts super changes at the goal only when there are any', () => {
    const slowly: Bot<Staffel> = (timeS) => (timeS % 3 < 2.1 ? {} : null)
    const { game } = play<Staffel>(staffel, slowly)
    expect(game).toMatchObject({ superChanges: 0, flightS: expect.closeTo(70, 0) })
    expect(game.result!.text).toBe('Im Ziel! Ihr seid ein starkes Team!')
  })

  it('shows the record ahead until it is passed', () => {
    const targets = new Set<number | null>()
    play<Staffel>(staffel, skilled(1), { best: 100, onStep: (game) => targets.add(game.target) })
    expect([...targets]).toEqual([100, null])
  })
})
