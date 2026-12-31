import { describe, expect, it } from 'vitest'
import { analyzeAll, HOP_SIZE } from '../src/lib/analysis/analyzer'
import { DEFAULT_SETTINGS as S } from '../src/lib/analysis/settings'
import { ScreamTrack } from '../src/lib/analysis/track'

const RATE = 48000

/** Two seconds of a tone whose overtones (level in dB for the time t) come and go, with vibrato and noise. */
function voice(hz: number, levels: (t: number) => number[], noise = 0.01): Float32Array {
  let phase = 0
  let seed = 3
  return Float32Array.from({ length: RATE * 2 }, (_, i) => {
    const t = i / RATE
    phase += (2 * Math.PI * hz * (1 + 0.01 * Math.sin(2 * Math.PI * 6 * t))) / RATE
    seed = (seed * 16807) % 2147483647
    return levels(t).reduce((sum, db, k) => sum + 0.2 * 10 ** (db / 20) * Math.sin((k + 1) * phase), ((seed / 2147483647) * 2 - 1) * noise)
  })
}

function measure(samples: Float32Array) {
  const frames = analyzeAll(samples, RATE, S).slice(5)
  const pitches = frames.map(({ hz }) => hz)
  return { pitches, maxHz: ScreamTrack.from(frames, HOP_SIZE / RATE, 70, S).latest.maxHz! }
}

describe('overtones', () => {
  const wave = (t: number, shift: number) => 12 * Math.sin(2 * Math.PI * (t + shift))

  it.each([600, 1200, 1700, 2400])('stays on a %d Hz voice while its overtones come and go', (hz) => {
    const { pitches, maxHz } = measure(voice(hz, (t) => [-8, wave(t, 0) - 6, wave(t, 0.5) - 8, -20]))
    expect(maxHz).toBeGreaterThan(hz * 0.98)
    expect(maxHz).toBeLessThan(hz * 1.03)
    const right = pitches.filter((pitch) => pitch !== null && Math.abs(pitch / hz - 1) < 0.03).length
    expect(right / pitches.length).toBeGreaterThan(0.95)
  })

  it('finds a fundamental that is much weaker than all overtones', () => {
    expect(Math.abs(measure(voice(900, () => [-60, 0, -3, -6, -9])).maxHz / 900 - 1)).toBeLessThan(0.03)
  })

  it('follows a voice whose third partial drowns the fundamental for half a second', () => {
    const { pitches } = measure(voice(470, (t) => (t > 0.7 && t < 1.2 ? [-37, -28, 0, -16, -20, -35, -29] : [-20, -13, 0, -3, -10, -24, -18]), 0.0005))
    expect(pitches.filter((hz) => hz === null || Math.abs(hz / 470 - 1) > 0.03)).toEqual([])
  })

  it('finds a low shout', () => {
    const { pitches } = measure(voice(130, () => [-9, -25, -20, -6, -4, 0, -10, -12, -8, -14]))
    expect(pitches.slice(3).filter((hz) => hz === null || Math.abs(hz / 130 - 1) > 0.05)).toEqual([])
  })

  it('follows a real jump of an octave', () => {
    const { pitches } = measure(voice(600, (t) => (t < 1 ? [0, -10, -15, -20] : [-90, 0, -90, -10]), 0.001))
    expect(Math.abs(pitches[30]! / 600 - 1)).toBeLessThan(0.03)
    expect(Math.abs(pitches.at(-10)! / 1200 - 1)).toBeLessThan(0.03)
  })

  it('does not invent a lower tone', () => {
    for (const levels of [[0], [0, -10], [0, -6, -12, -18]]) expect(Math.abs(measure(voice(2000, () => levels, 0.05)).maxHz / 2000 - 1)).toBeLessThan(0.03)
  })
})
