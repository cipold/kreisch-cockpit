import { describe, expect, it } from 'vitest'
import { HOP_SIZE, StreamAnalyzer } from '../../src/lib/analysis/analyzer'
import { DEFAULT_SETTINGS as S } from '../../src/lib/analysis/settings'
import { synthScream } from '../../src/lib/analysis/synth'
import { Chooser } from '../../src/lib/arcade/chooser'
import { PitchSteering, Voice } from '../../src/lib/arcade/voice'
import { laughter } from '../sounds'
import { FakeVoice, type Call } from './harness'

const RATE = 48000
const FRAME_S = HOP_SIZE / RATE

/** The states of the voice after each frame of the samples. */
function listen(samples: Float32Array) {
  const voice = new Voice(S)
  const states: { screaming: boolean; noisy: boolean; loudness: number; hz: number | null; silentS: number }[] = []
  new StreamAnalyzer(RATE, S).push(samples, (frame) => {
    voice.push(frame, FRAME_S)
    const { screaming, noisy, loudness, hz, silentS } = voice
    states.push({ screaming, noisy, loudness, hz, silentS })
  })
  return { voice, states, at: (timeS: number) => states[Math.floor(timeS / FRAME_S)]! }
}

describe('voice', () => {
  it('hears a scream from its start to its end', () => {
    const { at } = listen(synthScream({ sampleRate: RATE, hz: 700, durationS: 2, leadS: 1, tailS: 1 }))
    expect(at(0.9)).toMatchObject({ screaming: false, noisy: false, loudness: 0 })
    expect(at(1.2)).toMatchObject({ screaming: true, noisy: true })
    expect(at(2.8).screaming).toBe(true)
    expect(at(3.3)).toMatchObject({ screaming: false, noisy: false, loudness: 0 })
    expect(Math.abs(at(2).hz! / (700 * 0.925) - 1)).toBeLessThan(0.05)
  })

  it('takes noise for loud, but not for a scream', () => {
    let seed = 1
    const noise = Float32Array.from({ length: RATE * 2 }, () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.4)
    const { states } = listen(noise)
    expect(states.at(-1)!.noisy).toBe(true)
    expect(states.some(({ screaming }) => screaming)).toBe(false)
  })

  /** Frames without a microphone, one number (level in dB) per frame. */
  const hear = (levels: number[], clear = true) => {
    const voice = new Voice(S)
    let starts = 0
    for (const db of levels) {
      const before = voice.screaming
      voice.push({ db, hz: clear ? 600 : null, clipped: false, peakDb: db - 3, medianDb: db - (clear ? 50 : 10) }, FRAME_S)
      if (voice.screaming && !before) starts++
    }
    return { voice, starts }
  }
  const lasting = (durationS: number, db: number) => Array<number>(Math.round(durationS / FRAME_S)).fill(db)

  it('gets used to constant music, and still hears a scream above it', () => {
    for (const clear of [true, false]) expect(hear(lasting(12, 80), clear).voice).toMatchObject({ noisy: false, screaming: false })
    expect(hear([...lasting(12, 80), ...lasting(0.5, 104)]).voice).toMatchObject({ noisy: true, screaming: true })
    expect(hear([...lasting(20, 55), ...lasting(12, 82)]).voice.noisy).toBe(false)
  })

  it('does not get used to a group that screams and breathes', () => {
    const round = [...lasting(3, 100), ...lasting(1, 55)]
    expect(hear([...Array<number[]>(8).fill(round).flat(), ...lasting(1, 90)]).voice.noisy).toBe(true)
  })

  it('takes the echo of a scream for no second one', () => {
    const echoOf = (dbPerS: number) => Array.from({ length: 150 }, (_, i) => 110 - i * FRAME_S * dbPerS)
    for (const dbPerS of [40, 75, 120, 300]) expect(hear([...lasting(2, 110), ...echoOf(dbPerS)]).starts).toBe(1)
    const echo = echoOf(75)
    expect(hear([...lasting(2, 110), ...echo.slice(0, 18), ...lasting(1, 108)]).starts).toBe(2)
  })

  it('goes on after a hoarse moment, although the level never changed', () => {
    const voice = new Voice(S)
    const push = (durationS: number, clear: boolean) => {
      for (const db of lasting(durationS, 100))
        voice.push({ db, hz: clear ? 600 : null, clipped: false, peakDb: 97, medianDb: db - (clear ? 50 : 10) }, FRAME_S)
    }
    for (const hoarseS of [0.2, 0.4, 1]) {
      push(1, true)
      push(hoarseS, false)
      expect(voice.screaming).toBe(false)
      push(0.35, true)
      expect(voice.screaming).toBe(true)
    }
  })

  it('gives full power to a quiet microphone after a while', () => {
    const round = [...lasting(3, 92), ...lasting(1, 45)]
    expect(hear([...Array<number[]>(6).fill(round).flat(), ...lasting(1, 92)]).voice.loudness).toBeGreaterThan(0.85)
  })

  it('tells a steady scream from laughter', () => {
    /** How long the sound counts as steady, less the time it does not, at its best moment. */
    const steady = (samples: Float32Array) => {
      const voice = new Voice(S)
      let sum = 0
      let most = 0
      new StreamAnalyzer(RATE, S).push(samples, (frame) => {
        voice.push(frame, FRAME_S)
        sum = Math.max(0, sum + (voice.steady ? FRAME_S : -FRAME_S))
        most = Math.max(most, sum)
      })
      return most
    }
    expect(steady(synthScream({ sampleRate: RATE, hz: 700, durationS: 2 }))).toBeGreaterThan(1.4)
    // Less than choosing or starting a game takes.
    expect(steady(laughter(20, 0.15))).toBeLessThan(0.3)
  })

  it('knows louder from quieter', () => {
    const loudness = [0.02, 0.1, 0.5].map((amplitude) => listen(synthScream({ sampleRate: RATE, hz: 600, durationS: 1.5, amplitude })).at(2).loudness)
    expect(loudness[1]).toBeGreaterThan(loudness[0]! + 0.15)
    expect(loudness[2]).toBeGreaterThan(loudness[1]! + 0.15)
  })
})

/** Feeds calls with their duration. */
function sing(voice: FakeVoice, calls: [durationS: number, call: Call][], onStep: (dt: number) => void) {
  const dt = 1 / 60
  for (const [durationS, call] of calls)
    for (let t = 0; t < durationS; t += dt) {
      voice.set(call, dt)
      onStep(dt)
    }
}

describe('choosing by screaming', () => {
  const choose = (calls: [number, Call][], count = 7) => {
    const chooser = new Chooser(count)
    const voice = new FakeVoice()
    voice.silentS = 0
    sing(voice, calls, (dt) => chooser.update(dt, voice))
    return chooser
  }

  const first: [number, Call][] = [
    [1, null],
    [0.8, { pitch: 0.5 }],
    [0.5, null],
  ]

  it('points with the first scream and confirms with a second one at the same pitch', () => {
    expect(choose(first)).toMatchObject({ selected: 3, armed: true, chosen: null })
    expect(choose([...first, [1.2, { pitch: 0.54 }]])).toMatchObject({ chosen: 3 })
  })

  it('says when the second scream was too short', () => {
    expect(choose([...first, [0.35, { pitch: 0.54 }], [0.5, null]])).toMatchObject({ chosen: null, tooShort: true, selected: 3 })
  })

  it('does not confirm with one long scream, nor with another pitch', () => {
    expect(
      choose([
        [1, null],
        [5, { pitch: 0.5 }],
      ]),
    ).toMatchObject({ selected: 3, chosen: null })
    expect(
      choose([
        [1, null],
        [0.8, { pitch: 0.5 }],
        [0.5, null],
        [2, { pitch: 0.95 }],
      ]),
    ).toMatchObject({ selected: 6, chosen: null })
  })

  it('moves on while the scream gets higher', () => {
    const calls: [number, Call][] = Array.from({ length: 20 }, (_, i) => [0.1, { pitch: i / 19 }])
    expect(choose([[1, null], ...calls])).toMatchObject({ selected: 6, chosen: null })
  })

  it('can be moved without a voice after a long silence', () => {
    const chooser = choose([[30, null]])
    const voice = new FakeVoice()
    voice.silentS = 30
    for (const item of [0, 1, 2]) {
      chooser.select(item)
      sing(voice, [[1, null]], (dt) => chooser.update(dt, voice))
      expect(chooser.selected).toBe(item)
    }
  })

  it('ignores a scream that was there before', () => {
    expect(
      choose([
        [2, { pitch: 0.2 }],
        [0.3, null],
        [1, { pitch: 0.2 }],
      ]),
    ).toMatchObject({ selected: null, chosen: null })
  })

  it('confirms at the lowest and highest end, where the pitch is limited', () => {
    for (const pitch of [0, 1])
      expect(
        choose([
          [1, null],
          [0.8, { pitch }],
          [0.4, null],
          [1.2, { pitch }],
        ]).chosen,
      ).toBe(pitch * 6)
  })
})

describe('steering with the pitch', () => {
  it('starts in the middle of every voice and goes up and down from there', () => {
    for (const middle of [0.2, 0.7]) {
      const steering = new PitchSteering()
      const voice = new FakeVoice()
      const run = (calls: [number, Call][]) => sing(voice, calls, (dt) => steering.update(dt, voice))
      run([[0.6, { pitch: middle }]])
      expect(Math.abs(steering.value)).toBeLessThan(0.05)
      run([[0.6, { pitch: middle + 0.2 }]])
      expect(steering.value).toBeGreaterThan(0.6)
      run([[0.6, { pitch: middle - 0.2 }]])
      expect(steering.value).toBeLessThan(-0.6)
      run([[1, null]])
      expect(Math.abs(steering.value)).toBeLessThan(0.05)
    }
  })
})
