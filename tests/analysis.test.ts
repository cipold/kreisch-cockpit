import { describe, expect, it } from 'vitest'
import { analyzeAll, analyzeWindow, HOP_SIZE, WINDOW_SIZE, type Frame } from '../src/lib/analysis/analyzer'
import { ScreamSession, startThreshold, WAIT_TIMEOUT_S } from '../src/lib/analysis/session'
import { DEFAULT_SETTINGS as S, sanitizeSettings } from '../src/lib/analysis/settings'
import { synthScream } from '../src/lib/analysis/synth'
import { ScreamTrack } from '../src/lib/analysis/track'

const RATE = 48000
const sine = (hz: number, amplitude: number, length = WINDOW_SIZE) =>
  Float32Array.from({ length }, (_, i) => amplitude * Math.sin((2 * Math.PI * hz * i) / RATE))
const concat = (...parts: Float32Array[]) => Float32Array.from(parts.flatMap((part) => [...part]))
const silence = (seconds: number) => new Float32Array(Math.round(seconds * RATE))

function run(samples: Float32Array, chunk = HOP_SIZE, startDb = 75) {
  const session = new ScreamSession(RATE, S, startDb)
  for (let i = 0; i < samples.length; i += chunk) session.push(samples.subarray(i, i + chunk))
  return session
}

describe('analyzeWindow', () => {
  it.each([440, 1234.5, 2500, 5021])('measures level and frequency of a %d Hz sine', (hz) => {
    const frame = analyzeWindow(sine(hz, 0.1), RATE, S)
    expect(frame.db).toBeCloseTo(100, 0)
    expect(Math.abs(frame.peakDb - 100)).toBeLessThan(0.5)
    expect(frame.clear).toBe(true)
    expect(Math.abs(frame.peakHz - hz)).toBeLessThan(3)
  })

  it('reports no frequency for noise, silence and a peak that is too quiet', () => {
    let seed = 7
    const noise = Float32Array.from({ length: WINDOW_SIZE }, () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5)
    expect(analyzeWindow(noise, RATE, S).clear).toBe(false)
    expect(analyzeWindow(new Float32Array(WINDOW_SIZE), RATE, S).clear).toBe(false)
    expect(analyzeWindow(sine(2000, 0.001), RATE, S).clear).toBe(false)
  })

  it('ignores rumble and a constant offset', () => {
    const rumble = sine(50, 0.5).map((x) => x + 0.2)
    expect(analyzeWindow(rumble, RATE, S).db).toBeLessThan(75)
  })

  it('reports clipping', () => {
    expect(
      analyzeWindow(
        sine(1000, 2).map((x) => Math.max(-1, Math.min(1, x))),
        RATE,
        S,
      ).clipped,
    ).toBe(true)
    expect(analyzeWindow(sine(1000, 0.9), RATE, S).clipped).toBe(false)
  })
})

describe('ScreamTrack', () => {
  const frame = (db: number, hz: number | null = 2000): Frame => ({ db, hz, clipped: false, peakDb: db, medianDb: db - 40 })

  it('does not let a short spike win', () => {
    const track = ScreamTrack.from([...Array(10).fill(frame(90)), frame(119, 5000), frame(119, 5000), ...Array(10).fill(frame(90))], 0.02, 70, S)
    expect(track.latest).toMatchObject({ maxDb: 90, maxHz: 2000 })
  })

  it('has no frequency when there was no clear peak', () => {
    expect(ScreamTrack.from(Array(20).fill(frame(90, null)), 0.02, 70, S).latest.maxHz).toBeNull()
  })

  it('breaks the glass only with a loud and high scream', () => {
    const damage = (db: number, hz: number) => ScreamTrack.from(Array(100).fill(frame(db, hz)), 0.02, 70, S).glass.at(-1)!
    expect(damage(110, 1800)).toBe(1)
    expect(damage(110, 280)).toBe(0)
    expect(damage(80, 1800)).toBe(0)
    expect(damage(110, 600)).toBeLessThan(0.5)
  })
})

describe('ScreamSession', () => {
  it('measures one scream', () => {
    const session = run(synthScream({ sampleRate: RATE, durationS: 2, hz: 2500 }))
    expect(session.status).toBe('finished')
    const { metrics } = session.result()
    expect(Math.abs(metrics.durationS - 2)).toBeLessThan(0.08)
    expect(metrics.maxHz).toBeGreaterThan(2300)
    expect(metrics.maxHz).toBeLessThan(2560)
    expect(Math.abs(metrics.maxDb! - 112)).toBeLessThan(1.5)
  })

  it('does not depend on the chunk size', () => {
    const samples = synthScream({ sampleRate: RATE, durationS: 1, hz: 1800 })
    expect(run(samples, 128).result().metrics).toEqual(run(samples, 5000).result().metrics)
  })

  it('bridges a short gap and ends at a long one', () => {
    const tone = sine(2000, 0.3, RATE)
    const bridged = run(concat(tone, silence(0.15), tone, silence(1)))
    expect(Math.abs(bridged.result().metrics.durationS - 2.15)).toBeLessThan(0.08)
    const ended = run(concat(tone, silence(0.4), tone, silence(1)))
    expect(Math.abs(ended.result().metrics.durationS - 1)).toBeLessThan(0.08)
  })

  it('ignores a clap and a short shout, then still finds the scream', () => {
    const session = run(concat(silence(0.5), sine(2000, 0.9, 1500), silence(1), sine(1500, 0.5, RATE * 0.15), silence(1), sine(2000, 0.3, RATE), silence(1)))
    expect(Math.abs(session.result().metrics.durationS - 1)).toBeLessThan(0.08)
  })

  it('gives up when nobody screams', () => {
    expect(run(silence(WAIT_TIMEOUT_S - 1)).status).toBe('waiting')
    expect(run(silence(WAIT_TIMEOUT_S + 1)).status).toBe('timeout')
  })

  it('ends at the maximum duration', () => {
    const session = run(sine(2000, 0.3, RATE * 62))
    expect(session.status).toBe('finished')
    expect(session.result().metrics.durationS).toBeCloseTo(60, 0)
  })

  it('gives the same result when the recording is analyzed again', () => {
    const session = run(synthScream({ sampleRate: RATE, durationS: 2, hz: 2500, leadS: 1.37 }))
    const scream = session.result()
    const frames = analyzeAll(scream.samples, RATE, scream.analysis).slice(scream.startFrame, scream.endFrame)
    const replay = ScreamTrack.from(frames, HOP_SIZE / RATE, scream.stopDb, scream.analysis)
    expect(replay.frames).toEqual(session.track.frames)
    expect(replay.latest).toEqual(scream.metrics)
  })
})

describe('thresholds and settings', () => {
  it('raises the start threshold with the noise of the room, but keeps it reachable', () => {
    expect(startThreshold([], S)).toBe(75)
    expect(startThreshold(Array(40).fill(40), S)).toBe(75)
    expect(startThreshold(Array(40).fill(70), S)).toBe(85)
    expect(startThreshold(Array(40).fill(100), S)).toBe(95)
    expect(startThreshold([...Array(30).fill(45), ...Array(10).fill(100)], S)).toBe(75)
  })

  it('repairs stored settings', () => {
    expect(sanitizeSettings(null)).toEqual(S)
    expect(sanitizeSettings({ dbOffset: 9999, minHz: 'x', foo: 1 })).toEqual({ ...S, dbOffset: 180 })
  })
})
