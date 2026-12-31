/** One scream of a pattern. `high` is null as long as the pitch does not matter. */
export interface Note {
  long: boolean
  high: boolean | null
}

/** One scream of the child. */
export interface Scream {
  lengthS: number
  /** log2 of the pitch in Hz. */
  octave: number
}

export type Verdict = 'ok' | 'longer' | 'shorter' | 'higher' | 'lower'

interface Level {
  notes: number
  /** Short and long are mixed; otherwise all are long. */
  lengths: boolean
  /** High and low are mixed. */
  pitches: boolean
}

/** One level per pattern: first only short and long, then high and low on their own, then both. */
export const LEVELS: readonly Level[] = [
  { notes: 2, lengths: true, pitches: false },
  { notes: 3, lengths: true, pitches: false },
  { notes: 3, lengths: false, pitches: true },
  { notes: 4, lengths: true, pitches: true },
  { notes: 4, lengths: true, pitches: true },
  { notes: 5, lengths: true, pitches: true },
  { notes: 5, lengths: true, pitches: true },
]

/** Wide limits for the first scream, which has nothing to be compared with. */
const SHORT_MAX_S = 1.1
const LONG_MIN_S = 0.45
/** Nobody can beat a comparison with an extremely short scream. */
const SHORT_ALWAYS_OK_S = 0.35
/** A long scream is at least this much longer than the short ones of the same child. */
const LENGTH_RATIO = 1.6
/** A high scream is at least this much higher than the low ones of the same child. */
const PITCH_STEP_OCTAVES = 0.25
/** Distance of low and high in the picture. */
const PITCH_SPAN_OCTAVES = 0.45

const average = (values: number[]) => (values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0) / values.length)

export function createPattern({ notes, lengths, pitches }: Level, random: () => number): Note[] {
  const long = Array.from({ length: notes }, () => !lengths || random() < 0.5)
  // Both lengths must occur, or there is nothing to compare.
  if (lengths && long.every((value) => value === long[0])) {
    const changed = Math.floor(random() * notes)
    long[changed] = !long[changed]
  }
  const high = Array.from({ length: notes }, () => random() < 0.5)
  // The second note already gives the first one a meaning.
  high[1] = !high[0]
  return long.map((value, i) => ({ long: value, high: pitches ? high[i]! : null }))
}

/** How long the next scream must be at least (long) or may be at most (short), given what the child did before. */
export function lengthLimit(pattern: readonly Note[], done: readonly Scream[], { long }: Note): number {
  const others = average(done.filter((_, i) => pattern[i]!.long !== long).map(({ lengthS }) => lengthS))
  if (long) return Math.max(LONG_MIN_S, (others ?? 0) * LENGTH_RATIO)
  return others === null ? SHORT_MAX_S : Math.max(SHORT_ALWAYS_OK_S, Math.min(SHORT_MAX_S, others / LENGTH_RATIO))
}

/** Compares the next scream with the pattern, only relative to the earlier screams of the same child. */
export function judge(pattern: readonly Note[], done: readonly Scream[], scream: Scream): Verdict {
  const note = pattern[done.length]!
  const limit = lengthLimit(pattern, done, note)
  if (note.long && scream.lengthS < limit) return 'longer'
  if (!note.long && scream.lengthS > limit) return 'shorter'
  if (note.high === null) return 'ok'
  const others = average(done.filter((_, i) => pattern[i]!.high !== note.high).map(({ octave }) => octave))
  if (others === null) return 'ok'
  const step = scream.octave - others
  if (note.high) return step >= PITCH_STEP_OCTAVES ? 'ok' : 'higher'
  return step <= -PITCH_STEP_OCTAVES ? 'ok' : 'lower'
}

/** Where a scream belongs in the picture, 0 (low) to 1 (high). The first scream, and one whose pitch is not known yet (null), are where the pattern wants them. */
export function heightOf(pattern: readonly Note[], done: readonly Scream[], octave: number | null): number {
  const note = pattern[done.length]!
  if (note.high === null) return 0.5
  if (octave === null) return note.high ? 1 : 0
  const heights = [true, false].flatMap((high) => {
    const same = average(done.filter((_, i) => pattern[i]!.high === high).map((scream) => scream.octave))
    return same === null ? [] : [(high ? 1 : 0) + (octave - same) / PITCH_SPAN_OCTAVES]
  })
  return Math.max(0, Math.min(1, average(heights) ?? (note.high ? 1 : 0)))
}
