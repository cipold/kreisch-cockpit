import type { Metrics } from '../analysis/track'

export interface Animal {
  icon: string
  name: string
}

const animal = (icon: string, name: string): Animal => ({ icon, name })

const band = (value: number, limits: number[]) => limits.filter((limit) => value >= limit).length

/** By pitch (low, middle, high), then level (quieter, loud), then duration (short, middle, long). */
const ANIMALS: Animal[][][] = [
  [
    [animal('frog', 'ein Frosch'), animal('cow-face', 'eine Kuh'), animal('spouting-whale', 'ein Wal')],
    [animal('tiger-face', 'ein Tiger'), animal('lion', 'ein Löwe'), animal('elephant', 'ein Elefant')],
  ],
  [
    [animal('duck', 'eine Ente'), animal('goose', 'eine Gans'), animal('owl', 'eine Eule')],
    [animal('dog-face', 'ein Hund'), animal('rooster', 'ein Hahn'), animal('wolf', 'ein Wolf')],
  ],
  [
    [animal('mouse-face', 'eine Maus'), animal('front-facing-baby-chick', 'ein Küken'), animal('dolphin', 'ein Delfin')],
    [animal('parrot', 'ein Papagei'), animal('monkey-face', 'ein Affe'), animal('unicorn', 'ein Einhorn')],
  ],
]
const PITCH_LIMITS_HZ = [500, 1000]
const LEVEL_LIMITS_DB = [108]
const DURATION_LIMITS_S = [3, 7]

/** The animal that screams most like this. */
export function animalOf({ maxHz, maxDb, durationS }: Metrics): Animal {
  return ANIMALS[band(maxHz ?? 0, PITCH_LIMITS_HZ)]![band(maxDb ?? 0, LEVEL_LIMITS_DB)]![band(durationS, DURATION_LIMITS_S)]!
}

/** The best values of several screams: the profile of a child. */
export function profileOf(screams: Metrics[]): Metrics {
  const best = (values: (number | null)[]) => values.reduce((a, b) => (a === null || (b !== null && b > a) ? b : a), null)
  return {
    durationS: Math.max(0, ...screams.map(({ durationS }) => durationS)),
    maxDb: best(screams.map(({ maxDb }) => maxDb)),
    maxHz: best(screams.map(({ maxHz }) => maxHz)),
  }
}
