import { describe, expect, it } from 'vitest'
import { ScreamSession } from '../src/lib/analysis/session'
import { DEFAULT_SETTINGS as S } from '../src/lib/analysis/settings'

const RATE = 48000

function random(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}

/** Several people laughing: "ha-ha-ha" with voices of 250 to 600 Hz, each at its own speed, and breath noise. */
function laughter(seconds: number, amplitude: number): Float32Array {
  const next = random(11)
  const people = Array.from({ length: 7 }, () => ({ hz: 250 + 350 * next(), rate: 4 + 2 * next(), offset: next(), phase: 0 }))
  return Float32Array.from({ length: seconds * RATE }, (_, i) => {
    let sum = 0
    for (const person of people) {
      const beat = ((i / RATE) * person.rate + person.offset) % 1
      const envelope = beat < 0.55 ? Math.sin((Math.PI * beat) / 0.55) : 0
      person.phase += (2 * Math.PI * person.hz * (1.1 - 0.25 * beat)) / RATE
      for (let k = 1; k <= 6; k++) sum += (envelope * Math.sin(k * person.phase)) / k
      sum += envelope * (next() - 0.5) * 1.5
    }
    return (sum * amplitude) / 5
  })
}

/** A scream; roughness 1 is as much noise as tone. */
function scream(seconds: number, hz: number, amplitude: number, roughness = 0.1): Float32Array {
  const next = random(5)
  let phase = 0
  return Float32Array.from({ length: seconds * RATE }, (_, i) => {
    phase += (2 * Math.PI * hz * (1 + 0.02 * Math.sin((2 * Math.PI * 7 * i) / RATE))) / RATE
    return amplitude * (0.7 * Math.sin(phase) + 0.3 * Math.sin(2 * phase) + roughness * 1.2 * (next() - 0.5) * 2)
  })
}

/** Plays the scream over laughter that starts with it and goes on for five seconds. */
function measure(voice: Float32Array, laughterAmplitude: number) {
  const samples = laughter(voice.length / RATE + 5, laughterAmplitude)
  voice.forEach((x, i) => (samples[i]! += x))
  const session = new ScreamSession(RATE, S, 75)
  session.push(samples)
  return session
}

describe('end of a scream while everybody laughs', () => {
  it.each([
    ['quiet laughter', 0.03, 0.1],
    ['laughter', 0.08, 0.15],
    // About one "ha" too long: right beside the microphone, laughter is as clear as a scream.
    ['loud laughter', 0.15, 0.3],
  ])('stops in spite of %s', (_, amplitude, tolerance) => {
    const session = measure(scream(2, 1800, 0.5), amplitude)
    expect(session.status).toBe('finished')
    expect(Math.abs(session.result().metrics.durationS - 2)).toBeLessThan(tolerance)
  })

  it('does not cut off a hoarse scream', () => {
    const session = measure(scream(3, 1500, 0.4, 1), 0)
    expect(Math.abs(session.result().metrics.durationS - 3)).toBeLessThan(0.15)
  })

  it('follows a scream that slowly gets quieter', () => {
    const fading = scream(6, 1500, 0.8).map((x, i) => x * 10 ** ((-28 * (i / RATE / 6)) / 20))
    expect(Math.abs(measure(fading, 0).result().metrics.durationS - 6)).toBeLessThan(0.15)
  })

  it('stops about 250 ms after the scream', () => {
    const session = new ScreamSession(RATE, S, 75)
    session.push(scream(1, 1800, 0.5))
    session.push(new Float32Array(RATE * 0.2))
    expect(session.status).toBe('screaming')
    session.push(new Float32Array(RATE * 0.12))
    expect(session.status).toBe('finished')
  })
})
