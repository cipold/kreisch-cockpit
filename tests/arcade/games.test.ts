import { describe, expect, it } from 'vitest'
import { GAMES } from '../../src/lib/arcade/games'
import { randomFrom } from '../../src/lib/arcade/random'
import type { RunningGame } from '../../src/lib/arcade/types'
import { fakeStage, play, type Bot } from './harness'

/** Screams, breathes and laughs at random. */
function wildBot(seed: number): Bot {
  const random = randomFrom(seed)
  let until = 0
  let call: ReturnType<Bot> = null
  return (timeS) => {
    if (timeS >= until) {
      until = timeS + 0.2 + 2 * random()
      call = random() < 0.35 ? null : { pitch: random(), loudness: random(), laughter: random() < 0.15 }
    }
    return call
  }
}

const BOTS: [string, () => Bot][] = [
  ['nobody screams', () => () => null],
  ['somebody screams all the time', () => () => ({ pitch: 0.5, loudness: 0.8 })],
  ['somebody screams wildly', () => wildBot(3)],
]

it('has different ids', () => expect(new Set(GAMES.map(({ id }) => id)).size).toBe(GAMES.length))

describe.each(GAMES.map((definition) => [definition.title, definition] as const))('%s', (_, definition) => {
  it('has short texts and reachable stars', () => {
    expect(definition.short.length).toBeLessThanOrEqual(8)
    expect(definition.goal.length).toBeLessThanOrEqual(70)
    expect(definition.controls.length).toBeGreaterThanOrEqual(1)
    expect(definition.controls.length).toBeLessThanOrEqual(3)
    for (const { text, picture } of definition.controls) {
      expect(text.length).toBeLessThanOrEqual(45)
      // Children who cannot read yet need the picture.
      expect(picture).toContain('<svg')
    }
    const [one, two, three] = definition.stars
    expect(one).toBeGreaterThan(0)
    expect(two).toBeGreaterThan(one)
    expect(three).toBeGreaterThan(two)
  })

  it.each(BOTS)('ends when %s', (_, bot) => {
    const check = ({ hud }: RunningGame) => {
      if (!Number.isInteger(hud.score) || hud.score < 0) throw new Error(`score ${hud.score}`)
      if (hud.banner?.tone === 'go' && !/^Kreischt?\b/.test(hud.banner.text)) throw new Error(`green, but no call to scream: ${hud.banner.text}`)
      if (hud.banner && hud.banner.text.length > 24) throw new Error(`banner too long: ${hud.banner.text}`)
      if (hud.hint && hud.hint.length > 60) throw new Error(`hint too long: ${hud.hint}`)
    }
    const { game, timeS, sounds } = play(definition, bot(), { onStep: check })
    expect(timeS).toBeLessThan(240)
    expect(game.result!.score).toBe(game.hud.score)
    expect(game.result!.text.length).toBeLessThanOrEqual(70)
    // The frame plays the music at the end.
    expect(sounds.filter((sound) => sound === 'win' || sound === 'lose')).toEqual([])
  })

  it('gives no star for silence', () => {
    expect(play(definition, () => null).game.result!.score).toBeLessThan(definition.stars[0])
  })

  it('is the same game for the same seed', () => {
    const [a, b] = [1, 1].map(() => play(definition, wildBot(5), { seed: 9 }))
    expect(a!.game.result).toEqual(b!.game.result)
    expect(a!.timeS).toBe(b!.timeS)
  })

  it('does not depend on how often it is drawn', () => {
    const { stage } = fakeStage(1600, 900)
    const drawn = play(definition, wildBot(5), { seed: 9, onStep: (game) => game.draw(stage) })
    const undrawn = play(definition, wildBot(5), { seed: 9 })
    expect(drawn.game.result).toEqual(undrawn.game.result)
    expect(drawn.timeS).toBe(undrawn.timeS)
  })

  it.each([
    [900, 900],
    [1600, 900],
    [1950, 900],
    [900, 1950],
  ])('draws %d x %d without mistakes', (width, height) => {
    const { stage, problems, depth } = fakeStage(width, height)
    let step = 0
    play(definition, wildBot(7), {
      onStep: (game) => {
        if (step++ % 20 === 0 || game.result) game.draw(stage)
      },
    })
    expect(problems.slice(0, 5)).toEqual([])
    expect(depth()).toBe(0)
  })
})
