import { clamp, mix } from '../../art'

/** The world of the game: x to the right, y up, the ground is at 0. The rocket is about 130 units tall. */

/** Higher than this the rocket cannot fly. */
export const CEILING = 960
export const PLATFORM_THICKNESS = 30

export interface Platform {
  x: number
  /** Height of the surface. */
  y: number
  /** Half of the width. */
  half: number
}

/** Everything in the way is a thick vertical line; a saucer is a very short one. */
export interface Obstacle {
  kind: 'rock' | 'pillar' | 'saucer'
  x: number
  from: number
  to: number
  radius: number
  /** Moves up and down by this much. */
  swing: number
  periodS: number
  phase: number
}

/** The way from one platform to the next one. */
export interface Leg {
  start: Platform
  target: Platform
  decoy: Platform | null
  obstacles: Obstacle[]
  /** How much the autopilot helps, 0 to 1: tail wind to the target and a soft cushion above it. */
  help: number
}

type Hurdle = 'rock' | 'gate' | 'saucer' | 'decoy' | 'movingGate'

/** One new thing at a time; after that a mix of two. */
const PLAN: { dx: number; dy: number; help: number; hurdles: Hurdle[] }[] = [
  { dx: 460, dy: 0, help: 1, hurdles: [] },
  { dx: 540, dy: 100, help: 0.9, hurdles: [] },
  { dx: 640, dy: 0, help: 0.7, hurdles: ['rock'] },
  { dx: 600, dy: -100, help: 0.45, hurdles: [] },
  { dx: 700, dy: 40, help: 0.4, hurdles: ['gate'] },
  { dx: 740, dy: 60, help: 0.3, hurdles: ['decoy'] },
  { dx: 760, dy: -60, help: 0.25, hurdles: ['saucer'] },
  { dx: 780, dy: 80, help: 0.2, hurdles: ['movingGate'] },
]
const MIX: Hurdle[] = ['rock', 'gate', 'saucer', 'decoy', 'movingGate']

export const obstacleShift = ({ swing, periodS, phase }: Obstacle, timeS: number) =>
  swing === 0 ? 0 : swing * Math.sin(2 * Math.PI * (timeS / periodS + phase))

export function createLeg(index: number, start: Platform, random: () => number): Leg {
  const late = Math.max(0, index - PLAN.length)
  const first = Math.floor(random() * MIX.length)
  const second = (first + 1 + Math.floor(random() * (MIX.length - 1))) % MIX.length
  const plan = PLAN[index] ?? {
    dx: 940 + 60 * random(),
    dy: mix(-160, 160, random()),
    help: 0.15,
    hurdles: [MIX[first]!, MIX[second]!],
  }
  const target = { x: start.x + plan.dx, y: clamp(start.y + plan.dy, 150, 380), half: Math.max(85, 120 - 4 * index) }
  const leg: Leg = { start, target, decoy: null, obstacles: [], help: plan.help }
  const top = Math.max(start.y, target.y)
  plan.hurdles.forEach((hurdle, i) => {
    const x = start.x + plan.dx * (plan.hurdles.length === 1 ? 0.5 : i === 0 ? 0.36 : 0.66)
    const still = { x, swing: 0, periodS: 1, phase: 0 }
    if (hurdle === 'rock') {
      leg.obstacles.push({ ...still, kind: 'rock', from: 0, to: top + 50 + 60 * random(), radius: 42 })
    } else if (hurdle === 'saucer') {
      // Even at its highest point there is room above it.
      const y = top + 220
      leg.obstacles.push({ kind: 'saucer', x, from: y, to: y, radius: 46, swing: 130, periodS: 7.5, phase: random() })
    } else if (hurdle === 'decoy') {
      leg.decoy = { x, y: top - 30, half: 75 }
    } else {
      const moving = hurdle === 'movingGate' ? { swing: 70, periodS: 7, phase: random() } : {}
      const gap = Math.max(320, 380 - 8 * late)
      const low = top + 90 + 50 * random()
      const pillar = { ...still, ...moving, kind: 'pillar', radius: 30 } as const
      // The upper one ends far above the ceiling, so that nobody flies over it.
      leg.obstacles.push({ ...pillar, from: -200, to: low }, { ...pillar, from: low + gap, to: 3000 })
    }
  })
  return leg
}
