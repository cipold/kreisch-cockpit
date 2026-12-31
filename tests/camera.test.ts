import { describe, expect, it } from 'vitest'
import { createGif, encodeGif, isGif } from '../src/lib/camera/gif'
import { Snapshots } from '../src/lib/camera/snapshots'
import { zoomTo } from '../src/lib/camera/zoom'

/** The times (in s) of the pictures of a scream. */
function timesOf(durationS: number, falseStart = false) {
  let now = 0
  const snapshots = new Snapshots(() => Math.round(now * 10) / 10)
  if (falseStart) {
    snapshots.update('screaming', 0.1)
    snapshots.update('waiting', 0)
  }
  for (; now < durationS; now += 0.02) snapshots.update('screaming', now)
  return snapshots.finish()
}

describe('pictures of a scream', () => {
  it('are taken at the start, every two seconds and at the end', () => {
    expect(timesOf(0.6)).toEqual([0, 0.6])
    expect(timesOf(5)).toEqual([0, 2, 4, 5])
  })

  it('forget a start that was no scream', () => expect(timesOf(3, true)).toEqual([0, 2, 3]))

  it('stay few and evenly spread in a very long scream', () => {
    const times = timesOf(60)
    expect(times.length).toBeLessThanOrEqual(13)
    expect([times[0], times.at(-1)]).toEqual([0, 60])
    const gaps = times.slice(1, -1).map((time, i) => time - times[i]!)
    expect(new Set(gaps.map(Math.round)).size).toBe(1)
  })

  it('are skipped while the camera shows nothing', async () => {
    const snapshots = new Snapshots(() => null)
    snapshots.update('screaming', 0)
    expect(await createGif([])).toBeNull()
    expect(snapshots.finish()).toEqual([])
  })
})

it('writes one GIF frame per picture', async () => {
  const picture = (color: number) => () => ({ width: 4, height: 4, data: new Uint8ClampedArray(64).fill(color), ms: 100 })
  const gif = await encodeGif([picture(10), picture(120), picture(250)])
  expect(isGif(gif)).toBe(true)
  // Every frame starts with a graphic control extension.
  expect([...new Uint8Array(gif)].filter((x, i, all) => x === 0x21 && all[i + 1] === 0xf9 && all[i + 2] === 4)).toHaveLength(3)
})

describe('the zoom to the face', () => {
  it('ends with the face in the middle, large but with some room around it', () => {
    const steps = zoomTo({ x: 0.7, y: 0.4, height: 0.3 }, 960, 720)
    const { x, y, side } = steps.at(-1)!
    expect(x + side / 2).toBeCloseTo(0.7 * 960)
    expect(Math.abs(y + side / 2 - 0.4 * 720)).toBeLessThan(0.05 * 720)
    expect((0.3 * 720) / side).toBeGreaterThan(0.45)
    expect((0.3 * 720) / side).toBeLessThan(0.65)
  })

  it('gets closer with every step', () => {
    const sides = zoomTo({ x: 0.5, y: 0.5, height: 0.2 }, 960, 720).map(({ side }) => side)
    expect(sides).toEqual(sides.toSorted((a, b) => b - a))
  })

  it('stays inside the picture, wherever the face is and however large it is', () => {
    for (const [width, height] of [
      [960, 720],
      [540, 720],
    ] as const) {
      for (const x of [0, 0.5, 1]) {
        for (const y of [0, 0.5, 1]) {
          for (const size of [0.02, 0.3, 1]) {
            for (const square of zoomTo({ x, y, height: size }, width, height)) {
              expect(Math.min(square.x, square.y)).toBeGreaterThanOrEqual(0)
              expect(square.x + square.side).toBeLessThanOrEqual(width + 1e-6)
              expect(square.y + square.side).toBeLessThanOrEqual(height + 1e-6)
              expect(square.side).toBeGreaterThan(100)
            }
          }
        }
      }
    }
  })
})
