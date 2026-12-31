/**
 * Finds the pitch of a voice. A voice consists of a fundamental and overtones at its multiples. Any of them can be the
 * strongest, which one it is changes many times per second, and the fundamental can be 40 dB weaker than the others.
 * So every possible fundamental is rated by how well its overtones explain the whole spectrum, and the pitch follows
 * the most plausible path through these ratings over time (Viterbi algorithm). The numbers are tuned with real screams
 * of children and adults; the results hardly change around them.
 */

const MIN_PITCH_HZ = 90
/** The strongest peaks are tried as overtones up to this number. */
const TRIED_PEAKS = 3
const MAX_OVERTONE = 12
/** A peak starts to count this far above the median of the spectrum and counts fully RANGE_DB further up. */
const FLOOR_DB = 12
const RANGE_DB = 25
/** Weight of explaining all peaks against having all expected overtones (beta² of an F-score). */
const RECALL_WEIGHT = 0.5
/** Small preference for higher fundamentals (per octave), because half the pitch explains everything as well. */
const OCTAVE_COST = 0.02
/** While a tone sets in, its pitch is uncertain; so many frames (about 0.1 s) pass before it is reported. */
const ONSET_FRAMES = 5
/** After so many frames without a tone the next one starts afresh. */
const MAX_GAP_FRAMES = 5

interface Peak {
  bin: number
  db: number
  weight: number
}

interface Candidate {
  hz: number
  cost: number
}

/** A maximum of the spectrum with its position between the bins, from the parabola through it and its neighbours. */
export function refinePeak(bins: Float32Array, k: number): { bin: number; db: number } {
  const [left, center, right] = [bins[k - 1]!, bins[k]!, bins[k + 1]!]
  const curvature = left - 2 * center + right
  const shift = curvature < 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (left - right)) / curvature)) : 0
  return { bin: k + shift, db: center - 0.25 * (left - right) * shift }
}

function findPeaks(bins: Float32Array, first: number, last: number, medianDb: number): Peak[] {
  const peaks: Peak[] = []
  for (let k = first; k <= last; k++) {
    if (bins[k]! < bins[k - 1]! || bins[k]! <= bins[k + 1]!) continue
    const weight = Math.min(1, (bins[k]! - medianDb - FLOOR_DB) / RANGE_DB)
    if (weight > 0) peaks.push({ ...refinePeak(bins, k), weight })
  }
  return peaks.sort((a, b) => b.db - a.db)
}

/** 0 when the peaks are exactly the overtones of the fundamental, 1 when they have nothing to do with it. */
function mismatch(fundamental: number, peaks: Peak[], limit: number): number {
  const expected = Math.floor(limit / fundamental + 0.1)
  const found = new Float32Array(expected + 1)
  let explained = 0
  let total = 0
  for (const { bin, weight } of peaks) {
    total += weight
    const n = Math.round(bin / fundamental)
    const tolerance = Math.max(Math.min(1.5, 0.2 * fundamental), 0.015 * bin)
    if (n < 1 || n > expected || Math.abs(bin - n * fundamental) > tolerance) continue
    explained += weight
    found[n] = Math.max(found[n]!, weight)
  }
  const precision = found.reduce((sum, weight) => sum + weight, 0) / expected
  const recall = explained / total
  return precision + recall === 0 ? 1 : 1 - ((1 + RECALL_WEIGHT) * precision * recall) / (RECALL_WEIGHT * precision + recall)
}

function findCandidates(bins: Float32Array, binHz: number, medianDb: number, maxHz: number): Candidate[] {
  const lowest = MIN_PITCH_HZ / binHz
  const peaks = findPeaks(bins, Math.ceil(lowest), Math.min(bins.length - 2, Math.floor(maxHz / binHz)), medianDb)
  const strongest = peaks.slice(0, TRIED_PEAKS)
  // Far above the strongest peaks the overtones fade away, so they say nothing about the pitch.
  const limit = Math.min(maxHz / binHz, 2.2 * Math.max(...strongest.map(({ bin }) => bin)))
  const relevant = peaks.filter(({ bin }) => bin <= limit)
  const candidates: Candidate[] = []
  for (const { bin } of strongest) {
    for (let n = 1; n <= MAX_OVERTONE && bin / n >= lowest; n++)
      candidates.push({ hz: (bin / n) * binHz, cost: mismatch(bin / n, relevant, limit) + OCTAVE_COST * Math.log2(n) })
  }
  return candidates
}

/** Follows the pitch from frame to frame. */
export class PitchTracker {
  /** The end points of all paths so far with their total costs. */
  private paths: Candidate[] = []
  private tracked = 0
  private gap = 0

  /** To be called instead of next() for a frame without a clear tone. */
  skip(): null {
    if (++this.gap >= MAX_GAP_FRAMES) {
      this.paths = []
      this.tracked = 0
    }
    return null
  }

  next(bins: Float32Array, binHz: number, medianDb: number, maxHz: number): number | null {
    const candidates = findCandidates(bins, binHz, medianDb, maxHz)
    if (candidates.length === 0) return this.skip()
    this.gap = 0
    if (this.paths.length > 0) {
      const cheapest = Math.min(...this.paths.map(({ cost }) => cost))
      for (const candidate of candidates) {
        // A jump costs as much as one completely wrong frame per octave, so a single odd frame does not cause one.
        const costs = this.paths.map(({ hz, cost }) => cost - cheapest + Math.min(1, Math.abs(Math.log2(candidate.hz / hz))))
        candidate.cost += Math.min(...costs)
      }
    }
    this.paths = candidates
    if (++this.tracked < ONSET_FRAMES) return null
    return candidates.reduce((best, candidate) => (candidate.cost < best.cost ? candidate : best)).hz
  }
}
