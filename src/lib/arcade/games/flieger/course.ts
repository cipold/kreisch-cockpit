/**
 * The way through the clouds. Places are given in seconds of flight, not in pixels, so every screen shows the same time ahead.
 * Altitudes: 0 is the middle, 1 the upper and -1 the lower edge.
 */

export const TURNS = 6
/** Free flight at the start of each turn: time to change places and for the first scream, which sets the middle. */
export const CHANGE_S = 3.5
/** Long enough to breathe between two arcs. */
const REST_S = 0.8
const TOP = 0.8
/** Few at first, so that no child alone can end the flight for those who come later. */
const CLOUDS = [1, 2, 3, 3, 3, 3]
/** Clouds in the middle force everybody to steer; there are none in the first turn. */
const MIDDLE_CLOUDS = [0, 1, 1, 2, 2, 2]

export interface Arc {
  atS: number
  durationS: number
  /** 1 starts upwards, -1 downwards. */
  side: 1 | -1
  /** Goes to one side and then to the other. */
  double: boolean
}
export interface Star {
  atS: number
  altitude: number
  arc: Arc
}
export interface Cloud {
  atS: number
  altitude: number
}
export interface Course {
  arcs: Arc[]
  stars: Star[]
  clouds: Cloud[]
  /** Start of each turn. */
  turns: number[]
  endS: number
}

/** Altitude of an arc from its start (share 0) to its end (share 1). */
export function arcAltitude({ side, double }: Arc, share: number): number {
  return side * TOP * (double ? Math.sin(2 * Math.PI * share) : 0.5 + 0.5 * Math.sin(Math.PI * share))
}

/** Altitude to fly at a time; null between the arcs. */
export function wayAt({ arcs }: Course, timeS: number): number | null {
  const arc = arcs.find(({ atS, durationS }) => timeS >= atS && timeS <= atS + durationS)
  return arc ? arcAltitude(arc, (timeS - arc.atS) / arc.durationS) : null
}

export function createCourse(random: () => number): Course {
  const course: Course = { arcs: [], stars: [], clouds: [], turns: [], endS: 0 }
  let atS = 0
  for (let turn = 0; turn < TURNS; turn++) {
    course.turns.push(atS)
    atS += CHANGE_S
    const first = random() < 0.5 ? 1 : -1
    // Both sides in every turn, but not simply in turns: who just howls up and down does not follow the way.
    const sides = [first, first, first] as Arc['side'][]
    sides[Math.floor(random() * 3)] = first === 1 ? -1 : 1
    // From the third turn on, one arc goes to both sides.
    const doubleAt = turn < 2 ? -1 : Math.floor(random() * 3)
    let middleClouds = MIDDLE_CLOUDS[turn]!
    for (let i = 0; i < 3; i++) {
      const double = i === doubleAt
      const arc: Arc = { atS, durationS: double ? 3 : 2.5 - 0.05 * turn, side: sides[i]!, double }
      course.arcs.push(arc)
      for (const share of double ? [0.1, 0.25, 0.4, 0.6, 0.75, 0.9] : [0.1, 0.3, 0.5, 0.7, 0.9])
        course.stars.push({ atS: atS + share * arc.durationS, altitude: arcAltitude(arc, share), arc })
      if (!double && i >= 3 - CLOUDS[turn]!) {
        // The others wait on the wrong side and show where not to go.
        const middle = i > 0 && middleClouds > 0
        if (middle) middleClouds--
        course.clouds.push({ atS: atS + arc.durationS / 2, altitude: middle ? 0 : -0.62 * arc.side })
      }
      atS += arc.durationS + REST_S
    }
  }
  course.endS = atS
  return course
}
