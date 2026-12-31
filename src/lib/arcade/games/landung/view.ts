import cross from '~icons/fluent-emoji/cross-mark?raw'
import flag from '~icons/fluent-emoji/triangular-flag?raw'
import saucer from '~icons/fluent-emoji/flying-saucer?raw'
import { clamp, drawRocket, drawSky, drawSprite, glow, scatter, sprite } from '../../art'
import { COLORS } from '../../../ui/canvas'
import type { Stage } from '../../stage'
import { obstacleShift, PLATFORM_THICKNESS, type Obstacle, type Platform } from './legs'
import { FEET, type Landing } from './simulation'

const FLAG = sprite(flag)
const CROSS = sprite(cross)
const SAUCER = sprite(saucer)
const ROCKET_SIZE = 130

/** Everything below is drawn in units of the world, with y up turned into y down: a height h is at -h. */
export function drawLanding(stage: Stage, game: Landing): void {
  const { ctx, width, height, top, bottom } = stage
  const { rocket, leg, focus } = game
  const usable = height - top - bottom
  // The whole leg fits into the width, as far as the rocket stays large enough.
  const scale = clamp(Math.min(width / focus.width, usable / 780), 0.68, 1.15)
  const viewWidth = width / scale
  const viewHeight = usable / scale

  const margin = Math.min(200, viewWidth / 4)
  const viewX = clamp(focus.x, rocket.x - viewWidth / 2 + margin, rocket.x + viewWidth / 2 - margin)
  // A little bit of the ground is at the lower edge; on a tall screen the ground is higher, so that the game is closer to the middle.
  const lowest = Math.min(620, viewHeight / 2 - 70)
  // The target stays in the picture as long as the rocket is in it, too.
  const highest = Math.min(leg.target.y, leg.start.y) - 60 + viewHeight / 2
  const viewY = Math.max(lowest, Math.min(focus.y, highest), rocket.y - viewHeight / 2 + 100)

  drawSky(stage, viewX * scale, -viewY * scale)
  ctx.save()
  ctx.translate(width / 2, top + usable / 2)
  ctx.scale(scale, scale)
  ctx.translate(-viewX, viewY)

  if (game.previous) {
    ctx.save()
    ctx.globalAlpha = 0.35
    for (const obstacle of game.previous.obstacles) drawObstacle(stage, obstacle, game.timeS)
    ctx.restore()
  }
  const flying = !game.standing && !game.pause
  const safe = !game.tooFast && !game.tilted
  // Tilted or fast is only wrong where the rocket could touch down.
  const signal = !flying || !game.aboveTarget ? COLORS.gold : safe ? COLORS.long : COLORS.hot
  drawBeam(stage, leg.target, signal)
  for (const obstacle of leg.obstacles) drawObstacle(stage, obstacle, game.timeS)
  drawPlatform(stage, leg.start, COLORS.loud)
  if (leg.decoy) {
    drawPlatform(stage, leg.decoy, COLORS.muted)
    drawSprite(stage, CROSS, leg.decoy.x, -leg.decoy.y + 75, 84)
  }
  drawPlatform(stage, leg.target, signal)
  drawSprite(stage, FLAG, leg.target.x + leg.target.half - 18, -leg.target.y - 46, 96)

  // In front of the poles and pillars, which end somewhere below.
  drawGround(stage, viewX, viewWidth, height / scale)

  if (game.pause?.kind !== 'crashed' && !(game.result && game.crash)) {
    if (flying && game.aboveTarget) drawFeedback(stage, game, signal)
    drawRocket(stage, rocket.x, -rocket.y, ROCKET_SIZE, { angle: rocket.angle, power: rocket.power })
  }
  game.particles.draw(stage)
  ctx.restore()

  const targetX = width / 2 + (leg.target.x - viewX) * scale
  const targetY = top + usable / 2 + (viewY - leg.target.y) * scale
  drawArrow(stage, targetX, targetY)
}

function drawGround({ ctx }: Stage, viewX: number, viewWidth: number, depth: number): void {
  const left = viewX - viewWidth / 2 - 60
  const right = viewX + viewWidth / 2 + 60
  ctx.fillStyle = '#4a2a6e'
  ctx.beginPath()
  ctx.moveTo(left, depth)
  const step = 60
  const first = Math.floor(left / step)
  for (let i = first; i * step <= right + step; i++) ctx.lineTo(i * step, i % 2 === 0 ? 0 : -16 - 26 * scatter(i))
  ctx.lineTo(right + step, depth)
  ctx.fill()
  ctx.strokeStyle = COLORS.high
  ctx.lineWidth = 5
  ctx.stroke()
}

function drawPlatform(stage: Stage, { x, y, half }: Platform, color: string): void {
  const { ctx } = stage
  ctx.fillStyle = '#1c2860'
  ctx.fillRect(x - 16, -y + PLATFORM_THICKNESS, 32, y)
  glow(stage, color, (c) => c.roundRect(x - half, -y, half * 2, PLATFORM_THICKNESS, PLATFORM_THICKNESS / 2), { fill: '#24308a', line: 6 })
}

/** Light above the target: where to land, and in green or red whether the rocket may touch down like this. */
function drawBeam({ ctx }: Stage, { x, y, half }: Platform, color: string): void {
  const height = 420
  const light = ctx.createLinearGradient(0, -y, 0, -y - height)
  light.addColorStop(0, color)
  light.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.save()
  ctx.globalAlpha = 0.32
  ctx.fillStyle = light
  ctx.fillRect(x - half, -y - height, half * 2, height)
  ctx.restore()
}

function drawObstacle(stage: Stage, obstacle: Obstacle, timeS: number): void {
  const { ctx } = stage
  const { kind, x, radius } = obstacle
  const shift = obstacleShift(obstacle, timeS)
  const [from, to] = [obstacle.from + shift, obstacle.to + shift]
  if (kind === 'saucer') return drawSprite(stage, SAUCER, x, -from, radius * 2.7)
  const color = kind === 'rock' ? COLORS.high : COLORS.hot
  const fill = kind === 'rock' ? '#4a2a6e' : '#5c1f3a'
  glow(stage, color, (c) => c.roundRect(x - radius, -to - radius, radius * 2, to - from + radius * 2, radius), { fill, line: 6 })
  if (kind === 'rock') {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)'
    for (let i = 0; i * 85 < to; i++) {
      ctx.beginPath()
      ctx.arc(x + (scatter(i, 5) - 0.5) * radius, -to + i * 85, 7 + 8 * scatter(i, 6), 0, 2 * Math.PI)
      ctx.fill()
    }
    return
  }
  // Warning stripes at the end that borders the gap.
  const upper = from > 0
  ctx.fillStyle = COLORS.gold
  for (const i of [0, 1, 2]) ctx.fillRect(x - radius + 4, upper ? -from - 14 - i * 34 : -to + i * 34, radius * 2 - 8, 14)
}

/** At the rocket: a green ring if it may touch down, red arrows down if it is too fast, a red ring if it is tilted. */
function drawFeedback(stage: Stage, { rocket, tooFast }: Landing, color: string): void {
  const { ctx } = stage
  ctx.save()
  ctx.globalAlpha = 0.75
  glow(stage, color, (c) => c.arc(rocket.x, -rocket.y, 92, 0, 2 * Math.PI), { line: 5 })
  ctx.restore()
  if (!tooFast) return
  const y = -rocket.y + FEET + 62
  for (const i of [0, 1]) {
    glow(
      stage,
      COLORS.hot,
      (c) => {
        c.moveTo(rocket.x - 30, y + i * 28)
        c.lineTo(rocket.x, y + 24 + i * 28)
        c.lineTo(rocket.x + 30, y + i * 28)
      },
      { line: 9 },
    )
  }
}

/** Points at the target while it is outside of the picture. */
function drawArrow(stage: Stage, x: number, y: number): void {
  const { ctx, width, height, top, bottom } = stage
  const edge = 70
  const atX = clamp(x, edge, width - edge)
  const atY = clamp(y, top + edge, height - bottom - edge)
  if (Math.abs(atX - x) < edge && Math.abs(atY - y) < edge) return
  ctx.save()
  ctx.translate(atX, atY)
  ctx.rotate(Math.atan2(y - atY, x - atX))
  glow(
    stage,
    COLORS.gold,
    (c) => {
      c.moveTo(38, 0)
      c.lineTo(-22, -36)
      c.lineTo(-22, 36)
      c.closePath()
    },
    { fill: COLORS.gold },
  )
  ctx.restore()
}
