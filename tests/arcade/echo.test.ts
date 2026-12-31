import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '../../src/lib/analysis/settings'
import { echo } from '../../src/lib/arcade/games/echo'
import { HEARTS, NOTE_HZ, type Echo } from '../../src/lib/arcade/games/echo/game'
import { createPattern, judge, LEVELS, type Note, type Scream } from '../../src/lib/arcade/games/echo/pattern'
import { randomFrom } from '../../src/lib/arcade/random'
import { DEAF_TAIL_S, STEP_S } from '../../src/lib/arcade/types'
import { HIGH_HZ, LOW_HZ, Voice } from '../../src/lib/arcade/voice'
import { play, type Bot, type Call } from './harness'

interface Child {
  reactionS: number
  shortS: number
  longS: number
  /** Share by which the lengths vary. */
  lengthJitter: number
  /** Distance of high and low on the scale of VoiceInput.pitch (1 is about 2.7 octaves). */
  pitchStep: number
  pitchJitter: number
  pauseS: number
  /** Chance to mix up a note. */
  mistakes: number
}

const SKILLED: Child = { reactionS: 0.3, shortS: 0.3, longS: 1, lengthJitter: 0.12, pitchStep: 0.3, pitchJitter: 0.03, pauseS: 0.4, mistakes: 0.01 }
const NORMAL: Child = { reactionS: 0.35, shortS: 0.4, longS: 1.1, lengthJitter: 0.25, pitchStep: 0.22, pitchJitter: 0.06, pauseS: 0.6, mistakes: 0.06 }
const SMALL: Child = { reactionS: 0.6, shortS: 0.55, longS: 1.2, lengthJitter: 0.4, pitchStep: 0.16, pitchJitter: 0.1, pauseS: 0.9, mistakes: 0.13 }

/** Sees the pattern and screams it, as well as the child can. `change` turns it into a wrong player. */
function childBot(child: Child, seed: number, change: (note: Note) => Note = (note) => note): Bot<Echo> {
  const random = randomFrom(seed + 1000)
  const around = (value: number, jitter: number) => value + (random() + random() - 1) * jitter
  let startS = Infinity
  let endS = 0
  let pitch = 0.5
  let voicePitch = 0.5
  let step = -1
  return (timeS, game) => {
    if (game.phase !== 'turn') {
      step = -1
      return null
    }
    if (step === -1 || (timeS >= endS && step < game.pattern.length)) {
      const isFirst = step === -1
      // Every turn is another child with another voice.
      if (isFirst) voicePitch = 0.3 + 0.4 * random()
      step++
      const wanted = game.pattern[step]
      if (!wanted) return null
      const note = change(wanted)
      const long = random() < child.mistakes ? !note.long : note.long
      const high = random() < child.mistakes ? !note.high : note.high
      startS = timeS + Math.max(0.3, around(isFirst ? child.reactionS : child.pauseS, 0.2))
      endS = startS + Math.max(0.12, around(1, child.lengthJitter) * (long ? child.longS : child.shortS))
      pitch = around(voicePitch + (note.high === null ? 0 : ((high ? 1 : -1) * child.pitchStep) / 2), child.pitchJitter)
    }
    if (timeS < startS || timeS >= endS) return null
    return { pitch: Math.max(0, Math.min(1, pitch + 0.03 * Math.sin(timeS * 30))), loudness: 0.5 + 0.4 * random() }
  }
}

const SEEDS = Array.from({ length: 100 }, (_, i) => i + 1)
const starsOf = (score: number) => echo.stars.filter((limit) => score >= limit).length

function measure(name: string, bot: (seed: number) => Bot<Echo>) {
  const games = SEEDS.map((seed) => play<Echo>(echo, bot(seed), { seed }))
  const scores = games.map(({ game }) => game.result!.score)
  const times = games.map(({ timeS }) => timeS).toSorted((a, b) => a - b)
  const share = (test: (stars: number) => boolean) => scores.filter((score) => test(starsOf(score))).length / scores.length
  if (process.env.MEASURE) {
    const stars = [0, 1, 2, 3].map((count) => share((value) => value === count))
    console.log(name, 'scores', scores.toSorted((a, b) => a - b).join(' '), '| stars 0-3', stars.join(' '), '| s', times.map(Math.round).join(' '))
  }
  return { share, medianS: times[times.length / 2]!, longestS: times.at(-1)! }
}

describe('difficulty of Kreisch-Echo', () => {
  it('gives a small child mostly one star', () => {
    const { share } = measure('small', (seed) => childBot(SMALL, seed))
    expect(share((stars) => stars === 1)).toBeGreaterThan(0.5)
    expect(share((stars) => stars >= 1)).toBeGreaterThan(0.85)
  })

  it('gives a normal child mostly two stars', () => {
    const { share, medianS } = measure('normal', (seed) => childBot(NORMAL, seed))
    expect(share((stars) => stars === 2)).toBeGreaterThan(0.5)
    expect(medianS).toBeGreaterThan(40)
    expect(medianS).toBeLessThan(90)
  })

  it('gives a skilled group mostly three stars in a reasonable time', () => {
    const { share, longestS } = measure('skilled', (seed) => childBot(SKILLED, seed))
    expect(share((stars) => stars === 3)).toBeGreaterThan(0.7)
    expect(longestS).toBeLessThan(120)
  })

  it.each<[string, (seed: number) => Bot<Echo>]>([
    ['short and long are swapped', (seed) => childBot(SKILLED, seed, (note) => ({ ...note, long: !note.long }))],
    ['every scream is the same', (seed) => childBot({ ...NORMAL, shortS: 0.7, longS: 0.7 }, seed)],
    ['the pitch never changes', (seed) => childBot({ ...SKILLED, pitchStep: 0 }, seed)],
    ['somebody screams all the time', () => () => ({ pitch: 0.5 })],
    ['screams come in a fixed beat', () => (timeS) => (timeS % 1 < 0.5 ? {} : null)],
  ])('gives at most one star when %s', (name, bot) => {
    expect(measure(name, bot).share((stars) => stars <= 1)).toBeGreaterThan(0.95)
  })
})

describe('patterns', () => {
  it('always contain something to compare', () => {
    const random = randomFrom(4)
    for (const level of LEVELS) {
      for (let i = 0; i < 100; i++) {
        const pattern = createPattern(level, random)
        expect(pattern).toHaveLength(level.notes)
        expect(new Set(pattern.map(({ long }) => long)).size).toBe(level.lengths ? 2 : 1)
        expect(new Set(pattern.map(({ high }) => high)).size).toBe(level.pitches ? 2 : 1)
      }
    }
  })

  const scream = (lengthS: number, octave = 9): Scream => ({ lengthS, octave })
  const [short, long]: Note[] = [
    { long: false, high: null },
    { long: true, high: null },
  ]

  it('compares lengths with the own screams', () => {
    expect(judge([short!, long!], [scream(0.3)], scream(0.5))).toBe('ok')
    expect(judge([short!, long!], [scream(0.9)], scream(1))).toBe('longer')
    expect(judge([long!, short!], [scream(2)], scream(1))).toBe('ok')
    expect(judge([long!, short!], [scream(0.8)], scream(0.8))).toBe('shorter')
  })

  it.each([8.2, 9, 9.8])('compares the pitch only with the own voice (octave %d)', (octave) => {
    const pattern: Note[] = [
      { long: true, high: true },
      { long: true, high: false },
    ]
    expect(judge(pattern, [scream(1, octave)], scream(1, octave - 0.3))).toBe('ok')
    expect(judge(pattern, [scream(1, octave)], scream(1, octave))).toBe('lower')
    expect(judge(pattern.toReversed(), [scream(1, octave)], scream(1, octave))).toBe('higher')
  })
})

describe('rules of Kreisch-Echo', () => {
  it('measures the real length although the voice reports the end late', () => {
    const FRAME_S = 1024 / 48000
    const voice = new Voice(DEFAULT_SETTINGS)
    const game = echo.create({ random: randomFrom(1), best: null, sound: () => {}, note: () => {} }) as Echo
    const lengths: number[] = []
    let frames = 0
    let turnS = 0
    for (let timeS = 0; timeS < 20 && lengths.length === 0; timeS += STEP_S) {
      if (game.phase === 'turn') turnS += STEP_S
      const lengthS = game.pattern[0]!.long ? 1 : 0.3
      const on = turnS >= 0.5 && turnS < 0.5 + lengthS
      for (; frames * FRAME_S <= timeS; frames++) {
        const db = on ? 100 : 45
        voice.push({ db, hz: on ? 500 : null, clipped: false, peakDb: db - 3, medianDb: on ? 50 : 40 }, FRAME_S)
      }
      game.update(STEP_S, voice)
      lengths.push(...game.own.map((scream) => scream.lengthS - lengthS))
    }
    expect(lengths).toHaveLength(1)
    expect(Math.abs(lengths[0]!)).toBeLessThan(0.06)
  })

  /** Screams like the parrot; `at` may replace the call at a time of the scream. */
  function exactBot(at: (step: number, sinceS: number, long: boolean) => Call | undefined = () => undefined, pauseS = 0.4): Bot<Echo> {
    let step = 0
    let startS = 0
    return (timeS, game) => {
      if (game.phase !== 'turn') {
        step = 0
        startS = timeS + pauseS
        return null
      }
      const note = game.pattern[step]
      if (!note || timeS < startS) return null
      const sinceS = timeS - startS
      if (sinceS >= (note.long ? 1 : 0.3)) {
        startS = timeS + pauseS
        step++
        return null
      }
      const replaced = at(step, sinceS, note.long)
      return replaced === undefined ? { pitch: note.high === null ? 0.5 : note.high ? 0.7 : 0.4 } : replaced
    }
  }

  it('ends with all patterns when everything is right', () => {
    const { game, sounds } = play<Echo>(echo, exactBot())
    expect(game.result!.score).toBe(LEVELS.length)
    expect(game.hud.hearts!.left).toBe(HEARTS)
    expect(sounds.filter((sound) => sound === 'next')).toHaveLength(LEVELS.length)
  })

  it('does not split a scream at a short dropout', () => {
    const { game } = play<Echo>(
      echo,
      exactBot((_, sinceS, long) => (long && sinceS > 0.4 && sinceS < 0.6 ? null : undefined)),
    )
    expect(game.result!.score).toBe(LEVELS.length)
  })

  it('keeps quick screams apart in spite of the echo of the room', () => {
    expect(play<Echo>(echo, exactBot(undefined, 0.3)).game.result!.score).toBe(LEVELS.length)
  })

  it('keeps the pattern visible at the start of a turn, and the own screams after a mistake', () => {
    const calls = new Map<string, number | undefined>()
    play<Echo>(echo, () => null, {
      onStep: ({ phase, hud }) => {
        if (phase !== 'next' && hud.banner) calls.set(hud.banner.text, hud.banner.at)
      },
    })
    expect([...calls]).toEqual([
      ['Kreisch!', 0.5],
      ['Trau dich!', undefined],
    ])
  })

  it('lets the child take long breaks', () => {
    let quietUntil = 0
    let count = 0
    const bot = exactBot()
    let offsetS = 0
    const { game } = play<Echo>(echo, (timeS, running) => {
      if (running.phase === 'turn' && running.own.length !== count && running.own.length > 0) {
        quietUntil = timeS + 5
        offsetS += 5
      }
      count = running.own.length
      return timeS < quietUntil ? null : bot(timeS - offsetS, running)
    })
    expect(game.result!.score).toBe(LEVELS.length)
  })

  it('ignores laughter', () => {
    const { game } = play<Echo>(echo, () => ({ laughter: true }))
    expect(game.result!.score).toBe(0)
  })

  it('shows the same pattern once more after a mistake, then the next child gets a new turn', () => {
    const turns: { pattern: Note[]; hearts: number }[] = []
    let phase = ''
    const { sounds } = play<Echo>(echo, () => null, {
      onStep: (game) => {
        if (game.phase === 'demo' && phase !== 'demo') turns.push({ pattern: game.pattern, hearts: game.hud.hearts!.left })
        phase = game.phase
      },
    })
    expect(turns.map(({ hearts }) => hearts)).toEqual([2, 1, 1])
    expect(turns[1]!.pattern).toBe(turns[0]!.pattern)
    expect(turns[2]!.pattern).not.toBe(turns[0]!.pattern)
    expect(sounds.filter((sound) => sound === 'next')).toHaveLength(2)
  })

  it('takes at most one heart from a child', () => {
    const lost = new Map<number, number>()
    let child = 0
    let phase = ''
    let hearts = HEARTS
    play<Echo>(echo, () => null, {
      onStep: (game) => {
        if (game.phase === 'next' && phase !== 'next') child++
        phase = game.phase
        const { left } = game.hud.hearts!
        if (left < hearts) lost.set(child, (lost.get(child) ?? 0) + hearts - left)
        hearts = left
      },
    })
    expect([...lost.values()]).toEqual([1, 1])
  })

  it.each([0, 0.1, 0.2, 0.3, 0.4])('does not punish a child that starts %d s after the last note', (delayS) => {
    // Screams the whole pattern right after the parrot, partly while the voice is deaf; the second time it waits.
    for (const seed of SEEDS.slice(0, 20)) {
      let startS = Infinity
      let singing = false
      let attempts = 0
      const bot: Bot<Echo> = (timeS, game) => {
        const last = game.pattern.length - 1
        if (singing && !game.demo && game.demoStarted > last) startS = timeS + (attempts++ === 0 ? delayS : 1)
        singing = game.demo !== null
        let fromS = startS
        for (const { long } of game.pattern) {
          const lengthS = long ? 1 : 0.3
          if (timeS >= fromS && timeS < fromS + lengthS) return {}
          fromS += lengthS + 0.35
        }
        return null
      }
      let hearts = HEARTS
      let score = 0
      play<Echo>(echo, bot, {
        seed,
        maxS: 25,
        onStep: (game) => {
          if (score > 0) return
          score = game.hud.score
          hearts = game.hud.hearts!.left
        },
      })
      expect([score, hearts]).toEqual([1, HEARTS])
    }
  })

  it('plays notes in a pleasant range, also after a change of the scale', () => {
    const played = new Set<number>()
    const context = {
      random: randomFrom(1),
      best: null,
      sound: () => {},
      note: (position: number) => void played.add(Math.round(LOW_HZ * (HIGH_HZ / LOW_HZ) ** position)),
    }
    const game = echo.create(context) as Echo
    game.pattern = [null, true, false].map((high) => ({ long: true, high }))
    const voice = new Voice(DEFAULT_SETTINGS)
    while (game.phase !== 'turn') game.update(STEP_S, voice)
    expect([...played]).toEqual([NOTE_HZ.middle, NOTE_HZ.high, NOTE_HZ.low])
    for (const hz of played) {
      expect(hz).toBeGreaterThanOrEqual(300)
      expect(hz).toBeLessThanOrEqual(1000)
    }
  })

  it('opens the turn only after the last note has faded', () => {
    let lastNoteS = 0
    let singing = false
    let phase = ''
    play<Echo>(echo, exactBot(), {
      onStep: (game, timeS) => {
        if (singing && !game.demo) lastNoteS = timeS
        singing = game.demo !== null
        if (game.phase === 'turn' && phase === 'demo') {
          expect(timeS - lastNoteS).toBeGreaterThanOrEqual(DEAF_TAIL_S)
          expect(timeS - lastNoteS).toBeLessThan(0.7)
        }
        phase = game.phase
      },
    })
  })
})
