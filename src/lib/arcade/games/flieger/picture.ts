import cat from '~icons/fluent-emoji/cat-face?raw'
import dizzyIcon from '~icons/fluent-emoji/dizzy?raw'
import fox from '~icons/fluent-emoji/fox?raw'
import frog from '~icons/fluent-emoji/frog?raw'
import panda from '~icons/fluent-emoji/panda?raw'
import rabbit from '~icons/fluent-emoji/rabbit-face?raw'
import tiger from '~icons/fluent-emoji/tiger-face?raw'
import starIcon from '~icons/fluent-emoji/star?raw'
import stormIcon from '~icons/fluent-emoji/cloud-with-lightning?raw'
import { clamp, drawSky, drawSprite, drawText, glow, mix, scatter, sprite, type Particles } from '../../art'
import type { Stage } from '../../stage'
import { COLORS } from '../../../ui/canvas'
import { arcAltitude, type Course } from './course'

/** What the picture needs to know about the game. */
export interface Flight {
  readonly timeS: number
  readonly altitude: number
  readonly screaming: boolean
  readonly shieldS: number
  readonly hearts: number
  readonly turn: number
  readonly endedS: number
  readonly praiseS: number
  /** Altitudes of the last moments, the newest first, one every 0.05 s. */
  readonly trail: readonly number[]
  readonly course: Course
  readonly taken: ReadonlySet<number>
  readonly particles: Particles
}

/** Every screen shows this much of the way ahead, a narrow one just draws it closer together. */
const AHEAD_S = 3.2
const TRAIL_STEP_S = 0.05
/** Each turn has its own pilot, so that the change of the child is visible without reading. */
const PILOTS = [fox, panda, frog, tiger, rabbit, cat].map(sprite)
const DIZZY = sprite(dizzyIcon)
const STAR = sprite(starIcon)
const STORM = sprite(stormIcon)

interface View {
  planeX: number
  middleY: number
  /** Length of one second of flight and of one unit of altitude. */
  second: number
  unit: number
}

function viewOf({ width, height, top, bottom }: Stage): View {
  const planeX = clamp(width * 0.2, 170, 300)
  const free = height - top - bottom
  return { planeX, middleY: top + free / 2, second: (width - planeX) / AHEAD_S, unit: Math.min(free / 2.5, 420) }
}

export function drawFlight(stage: Stage, flight: Flight): void {
  const view = viewOf(stage)
  const { planeX, middleY, second, unit } = view
  drawSky(stage, flight.timeS * second * 0.6, 0, ['#0b0f33', '#6a3fa8'])
  drawScenery(stage, flight.timeS * second)

  const xOf = (atS: number) => planeX + (atS - flight.timeS) * second
  const yOf = (altitude: number) => middleY - altitude * unit
  const visible = ({ atS }: { atS: number }) => atS > flight.timeS - 2 && atS < flight.timeS + AHEAD_S + 1

  for (const arc of flight.course.arcs) {
    if (arc.atS > flight.timeS + AHEAD_S || arc.atS + arc.durationS < flight.timeS - 1.5) continue
    stage.ctx.save()
    stage.ctx.globalAlpha = 0.45
    glow(stage, COLORS.gold, (ctx) => {
      for (let i = 0; i <= 24; i++) ctx.lineTo(xOf(arc.atS + (i / 24) * arc.durationS), yOf(arcAltitude(arc, i / 24)))
    })
    stage.ctx.restore()
  }
  const starSize = Math.min(unit * 0.34, second * 0.43)
  for (const [i, star] of flight.course.stars.entries()) {
    if (flight.taken.has(i) || !visible(star)) continue
    drawSprite(stage, STAR, xOf(star.atS), yOf(star.altitude), starSize * (1 + 0.06 * Math.sin(stage.timeS * 5 + i)), {
      alpha: star.atS < flight.timeS - 0.15 ? 0.35 : 1,
    })
  }
  for (const [i, cloud] of flight.course.clouds.entries()) {
    if (!visible(cloud)) continue
    const [x, y] = [xOf(cloud.atS), yOf(cloud.altitude) + (stage.calm ? 0 : 5 * Math.sin(stage.timeS * 3 + i))]
    // The dark cloud needs a light behind it; red says keep away.
    glow(stage, COLORS.hot, (ctx) => ctx.arc(x, y, unit * 0.4, 0, 2 * Math.PI), { fill: 'rgba(255, 74, 46, 0.28)', line: 4 })
    drawSprite(stage, STORM, x, y, unit * 0.68)
  }

  drawPlaneAndTrail(stage, flight, view)
}

/** Soft clouds far away; only decoration, so they are dark and flat. */
function drawScenery({ ctx, width, height }: Stage, way: number): void {
  ctx.save()
  ctx.fillStyle = '#8f7be0'
  for (let i = 0; i < 9; i++) {
    const depth = 0.25 + 0.25 * (i % 3)
    const size = 90 + 110 * depth
    const span = width + 6 * size
    const x = ((((scatter(i, 1) * span - way * depth) % span) + span) % span) - 3 * size
    const y = height * (i < 5 ? 0.86 + 0.14 * scatter(i, 2) : 0.15 + 0.6 * scatter(i, 2))
    ctx.globalAlpha = i < 5 ? 0.22 : 0.1
    ctx.beginPath()
    for (const [dx, dy, r] of [
      [-1.1, 0.1, 0.6],
      [0, -0.2, 0.9],
      [1.1, 0.1, 0.65],
    ] as const) {
      ctx.moveTo(x + (dx + r) * size, y + dy * size)
      ctx.arc(x + dx * size, y + dy * size, r * size, 0, 2 * Math.PI)
    }
    ctx.fill()
  }
  ctx.restore()
}

function drawPlaneAndTrail(stage: Stage, flight: Flight, { planeX, middleY, second, unit }: View): void {
  // At the end the plane flies away to the right.
  const x = planeX + 900 * flight.endedS ** 2
  const y = middleY - flight.altitude * unit
  const size = Math.min(unit * 0.74, 270)
  if (flight.trail.length > 1 && flight.endedS === 0)
    glow(
      stage,
      flight.screaming ? COLORS.high : COLORS.muted,
      (ctx) => {
        ctx.moveTo(x - size * 0.4, y)
        for (const [i, altitude] of flight.trail.entries())
          if (i * TRAIL_STEP_S * second > size * 0.45) ctx.lineTo(x - i * TRAIL_STEP_S * second, middleY - altitude * unit)
      },
      { line: 7 },
    )
  const before = flight.trail[4] ?? flight.altitude
  const angle = clamp((before - flight.altitude) * 1.6, -0.5, 0.5)
  // Blinks slowly while it is protected.
  const alpha = flight.shieldS > 0 && flight.hearts > 0 && !stage.calm ? 0.8 + 0.2 * Math.sin(flight.shieldS * 12) : 1
  drawPlane(stage, x, y, size, { angle, alpha, pilot: PILOTS[flight.turn % PILOTS.length]!, screaming: flight.screaming })
  if (flight.hearts === 0) drawSprite(stage, DIZZY, x, y - size * 0.55, size * 0.34, { angle: stage.calm ? 0 : 0.3 * Math.sin(stage.timeS * 3) })
  else if (flight.shieldS > 0) glow(stage, COLORS.loud, (ctx) => ctx.arc(x, y, size * 0.62, 0, 2 * Math.PI))
  stage.ctx.save()
  stage.ctx.translate(x, y)
  flight.particles.draw(stage)
  stage.ctx.restore()
  if (flight.praiseS < 1)
    drawText(stage, 'Super!', x + size * 0.3, y - size * mix(0.75, 1, flight.praiseS), { size: 60, color: COLORS.gold, alpha: 1 - flight.praiseS ** 3 })
}

/** A small propeller plane from the side with its pilot, nose to the right. (x, y) is its middle, `size` its length. */
function drawPlane(
  stage: Stage,
  x: number,
  y: number,
  size: number,
  { angle, alpha, pilot, screaming }: { angle: number; alpha: number; pilot: (typeof PILOTS)[number]; screaming: boolean },
): void {
  const { ctx, timeS } = stage
  ctx.save()
  ctx.globalAlpha *= alpha
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.scale(size / 100, size / 100)
  drawSprite(stage, pilot, 2, -20, screaming ? 41 : 38)
  ctx.fillStyle = COLORS.high
  ctx.beginPath()
  ctx.moveTo(-46, -2)
  ctx.lineTo(-52, -28)
  ctx.quadraticCurveTo(-38, -30, -26, -4)
  ctx.fill()
  ctx.fillStyle = COLORS.ink
  ctx.beginPath()
  ctx.moveTo(-50, -4)
  ctx.quadraticCurveTo(0, -10, 30, -8)
  ctx.quadraticCurveTo(44, -6, 44, 6)
  ctx.quadraticCurveTo(42, 20, 14, 21)
  ctx.quadraticCurveTo(-20, 20, -50, -4)
  ctx.fill()
  ctx.fillStyle = COLORS.high
  ctx.beginPath()
  ctx.moveTo(28, -8)
  ctx.quadraticCurveTo(45, -6, 45, 6)
  ctx.quadraticCurveTo(44, 16, 28, 19)
  ctx.fill()
  ctx.beginPath()
  ctx.roundRect(-18, 5, 36, 9, 4.5)
  ctx.fill()
  ctx.fillStyle = COLORS.gold
  ctx.beginPath()
  ctx.arc(47, 5, 4, 0, 2 * Math.PI)
  ctx.fill()
  ctx.globalAlpha *= 0.6
  ctx.fillStyle = COLORS.loud
  ctx.beginPath()
  ctx.ellipse(50, 5, 2.5, 8 + 14 * Math.abs(Math.sin(timeS * 31)), 0, 0, 2 * Math.PI)
  ctx.fill()
  ctx.restore()
}
