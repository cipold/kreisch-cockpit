import { describe, expect, it } from 'vitest'
import { monster } from '../../src/lib/arcade/games/monster'
import { createFigures, MONSTERS, type MonsterGame, type Phase } from '../../src/lib/arcade/games/monster/simulation'
import { randomFrom } from '../../src/lib/arcade/random'
import { STEP_S } from '../../src/lib/arcade/types'
import { FakeVoice, play, type Bot } from './harness'

type MonsterBot = Bot<MonsterGame>
const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1)

interface Skill {
  /** Time to see that something changed. */
  reactionS: number
  loudness: number
  /** Loudness changes by up to this much. */
  sway: number
  /** Longest scream before a breath of 0.5 s. */
  breathS: number
  /** Share of the animals at which somebody screams first and then notices the mistake after `noticeS`. */
  mistakes: number
  noticeS: [min: number, max: number]
}

/** A group that sees the figure after its reaction time and sometimes mistakes an animal for a monster. */
function groupBot(skill: Skill, seed: number): MonsterBot {
  const random = randomFrom(seed + 1000)
  type Sight = 'monster' | 'animal' | 'nothing'
  let seen: Sight = 'nothing'
  let pending: Sight = 'nothing'
  let changeAt = 0
  let mistakeUntil = 0
  let screamS = 0
  let loudness = skill.loudness
  return (timeS, { phase, figure }) => {
    const now = phase === 'pop' || phase === 'active' ? (figure.bad ? 'monster' : 'animal') : 'nothing'
    if (now !== pending) {
      pending = now
      changeAt = timeS + skill.reactionS * (0.8 + 0.5 * random())
      if (now === 'animal' && random() < skill.mistakes) mistakeUntil = changeAt + skill.noticeS[0] + (skill.noticeS[1] - skill.noticeS[0]) * random()
    }
    if (timeS >= changeAt && seen !== pending) {
      seen = pending
      screamS = 0
      loudness = Math.min(1, Math.max(0.1, skill.loudness + skill.sway * (2 * random() - 1)))
    }
    if (seen !== 'monster' && !(seen === 'animal' && timeS < mistakeUntil)) return null
    screamS = (screamS + 1 / 60) % (skill.breathS + 0.5)
    if (screamS > skill.breathS) return null
    return { pitch: 0.5 + 0.3 * Math.sin(timeS * 3), loudness: Math.min(1, Math.max(0, loudness + 0.1 * Math.sin(timeS * 9))), laughter: true }
  }
}

const practised = (seed: number) => groupBot({ reactionS: 0.3, loudness: 0.9, sway: 0.1, breathS: 3, mistakes: 0.03, noticeS: [0.2, 0.5] }, seed)
const normal = (seed: number) => groupBot({ reactionS: 0.35, loudness: 0.55, sway: 0.25, breathS: 1.8, mistakes: 0.2, noticeS: [0.3, 0.9] }, seed)
const small = (seed: number) => groupBot({ reactionS: 0.6, loudness: 0.3, sway: 0.2, breathS: 1.2, mistakes: 0.35, noticeS: [0.4, 1.2] }, seed)
/** Screams at the animals and is silent for the monsters. */
const wrong: MonsterBot = (_, { phase, figure }) => (phase === 'active' && !figure.bad ? { loudness: 0.8 } : null)
const always: MonsterBot = () => ({ loudness: 1 })

function results(bot: (seed: number) => MonsterBot) {
  const games = SEEDS.map((seed) => play(monster, bot(seed), { seed }))
  const scores = games.map(({ game }) => game.result!.score).toSorted((a, b) => a - b)
  const stars = scores.map((score) => monster.stars.filter((limit) => score >= limit).length)
  const times = games.map(({ timeS }) => timeS).toSorted((a, b) => a - b)
  const share = (count: number) => stars.filter((value) => value === count).length / stars.length
  if (process.env.MEASURE)
    console.log({ min: scores[0], median: scores[20], max: scores.at(-1), stars: [0, 1, 2, 3].map(share), timeS: [times[0], times[20], times.at(-1)] })
  return { stars, share, times }
}

describe('difficulty', () => {
  it('gives a practised group three stars most of the time', () => expect(results(practised).share(3)).toBeGreaterThan(0.7))

  it('gives normal children two stars most of the time, within 90 s', () => {
    const { share, times } = results(normal)
    expect(share(2)).toBeGreaterThan(0.6)
    expect(times[20]).toBeGreaterThan(40)
    expect(times.at(-1)).toBeLessThan(90)
  })

  it('gives small children one star most of the time', () => {
    const { share } = results(small)
    expect(share(1)).toBeGreaterThan(0.6)
    expect(share(0)).toBeLessThan(0.2)
  })

  it.each([
    ['screaming at the wrong ones', wrong],
    ['screaming all the time', always],
  ])('gives at most one star for %s', (_, bot) => expect(Math.max(...results(() => bot).stars)).toBeLessThanOrEqual(1))
})

describe('rules', () => {
  const inPhase =
    (bad: boolean, loudness: number, fromS = 0, toS = Infinity): MonsterBot =>
    (_, { phase, phaseS, figure }) =>
      phase === 'active' && figure.bad === bad && phaseS >= fromS && phaseS < toS ? { loudness } : null

  it('has monsters and animals, at most three in a row, and the boss at the end', () => {
    for (const seed of SEEDS) {
      const figures = createFigures(randomFrom(seed))
      const order = figures.map(({ bad }) => (bad ? 'B' : 'G')).join('')
      expect(order).toHaveLength(16)
      expect(order.startsWith('BGB')).toBe(true)
      expect(order).not.toMatch(/BBBB|GGGG/)
      expect(order.slice(0, 8)).not.toMatch(/BBB|GGG/)
      expect(figures.filter(({ disguise }) => disguise)).toHaveLength(4)
      expect(figures.map(({ boss }) => boss).indexOf(true)).toBe(15)
      expect(figures.at(-1)!.disguise).toBeNull()
    }
  })

  it('gives more points for louder screams and none to a silent group', () => {
    const [loud, quiet] = [1, 0.2].map((loudness) => play(monster, inPhase(true, loudness)).game.result!.score)
    expect(loud!).toBeGreaterThan(quiet! * 1.4)
    const seen = new Set<Phase>()
    const { game } = play<MonsterGame>(monster, () => null, { onStep: ({ phase }) => seen.add(phase) })
    expect(game.hud.hearts!.left).toBe(3)
    expect(seen.has('stolen')).toBe(true)
    expect(game.result!.score).toBe(7 * 20)
  })

  it('forgives noise during the grace period and takes one heart per animal afterwards', () => {
    expect(play<MonsterGame>(monster, inPhase(false, 1, 0, 0.95)).game.hud.hearts!.left).toBe(3)
    expect(play<MonsterGame>(monster, inPhase(false, 1, 1.4, 1.5)).game.hud.hearts!.left).toBe(3)
    let first = 0
    play<MonsterGame>(monster, inPhase(false, 1), {
      onStep: ({ index, hud }) => {
        if (index === 1) first = hud.hearts!.left
      },
    })
    expect(first).toBe(2)
  })

  it('waits for silence, so that a long scream at a monster never frightens the next animal', () => {
    // Screams on for 2 s after every monster.
    let until = 0
    for (const seed of SEEDS) {
      until = 0
      const { game } = play<MonsterGame>(
        monster,
        (timeS, { phase, figure }) => {
          if (figure.bad && phase === 'active') until = timeS + 2
          return timeS < until ? { loudness: 0.8 } : null
        },
        { seed },
      )
      expect(game.hud.hearts!.left).toBe(3)
    }
  })

  /** Plays with a voice whose noise goes on for tailS after every scream, as in an echoing room. */
  function playInEcho(screams: (game: MonsterGame) => boolean, tailS: number, seed = 1) {
    /** Phases that began with a sound. */
    const sounds = new Set<Phase>()
    let played = 0
    const game = monster.create({ random: randomFrom(seed), best: null, sound: () => played++, note: () => played++ }) as MonsterGame
    const voice = new FakeVoice()
    let noiseS = 0
    while (!game.result) {
      noiseS = screams(game) ? tailS : noiseS - STEP_S
      voice.set(noiseS > 0 ? { loudness: 0.8, laughter: true } : null)
      const before = played
      game.update(STEP_S, voice)
      if (played > before) sounds.add(game.phase)
    }
    return { game, sounds }
  }

  it('takes no heart for the echo of a scream, in a room that echoes for 0.75 s', () => {
    for (const seed of SEEDS) {
      // The group screams on for 0.6 s after the monster is gone, and at every animal until the grace period is over.
      const late = ({ phase, phaseS, figure, graceS }: MonsterGame) =>
        figure.bad ? phase === 'active' || (phase === 'chased' && phaseS < 0.6) : phase === 'active' && phaseS < graceS
      expect(playInEcho(late, 0.75, seed).game.hud.hearts!.left).toBe(3)
    }
  })

  it('has no friendly looking monsters', () => {
    for (const look of ['ghost', 'dino']) expect(MONSTERS).not.toContain(look)
  })

  it('makes a sound only when a figure is done', () => {
    const { sounds } = playInEcho(({ phase, figure }) => phase === 'active' && figure.bad, STEP_S)
    expect(sounds).toEqual(new Set(['chased', 'happy']))
  })
})
