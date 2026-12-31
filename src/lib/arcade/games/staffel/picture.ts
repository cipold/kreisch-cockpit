import bear from '~icons/fluent-emoji/bear?raw'
import cloudIcon from '~icons/fluent-emoji/cloud?raw'
import fox from '~icons/fluent-emoji/fox?raw'
import frog from '~icons/fluent-emoji/frog?raw'
import moon from '~icons/fluent-emoji/full-moon-face?raw'
import lion from '~icons/fluent-emoji/lion?raw'
import panda from '~icons/fluent-emoji/panda?raw'
import planet from '~icons/fluent-emoji/ringed-planet?raw'
import { COLORS } from '../../../ui/canvas'
import { clamp, drawRocket, drawSky, drawSprite, drawText, glow, mix, scatter, sprite } from '../../art'
import type { Stage } from '../../stage'
import { FLIGHT_S, PRAISE_S, SPAN, UNITS_PER_M, type Simulation } from './simulation'

const TEAM = [fox, frog, panda, lion, bear].map(sprite)
const CLOUD = sprite(cloudIcon)
const MOON = sprite(moon)
const GOAL = sprite(planet)
const SKIES: [string, string][] = [
  ['#070b1f', '#24308a'],
  ['#0a0a2a', '#4a2a90'],
  ['#120828', '#7a2a80'],
  ['#1a0720', '#8a2a50'],
  ['#05101f', '#0f6a80'],
]
const ROCKET_SIZE = 170
const TAU = 2 * Math.PI

export function drawGame(stage: Stage, game: Simulation): void {
  const { ctx, width, height } = stage
  const portrait = height > width
  // On tall screens the flight stays below the calls of the frame, which are at a third of the height.
  const ceiling = portrait ? height * 0.42 + 120 : stage.top + 175
  const ground = height - stage.bottom - (portrait ? 190 : 85)
  const zoom = clamp((ground - ceiling) / SPAN, 0.75, 1.35)
  const rocketX = width * (portrait ? 0.42 : 0.17)
  const worldX = game.distanceM * UNITS_PER_M

  drawSky(stage, worldX, 0, SKIES[game.leg])
  drawSprite(stage, MOON, width * 0.86 - game.flightS * 4, stage.top + (portrait ? 220 : 130), 150, {
    alpha: 0.85 * clamp((FLIGHT_S - game.flightS) / 6, 0, 1),
  })

  ctx.save()
  ctx.translate(rocketX, ground)
  ctx.scale(zoom, zoom)
  /** From here on (0, 0) is the clouds below the rocket. */
  const view = { left: -rocketX / zoom, right: (width - rocketX) / zoom, bottom: (height - ground) / zoom }
  drawGoal(stage, game, view.right)
  drawMarks(stage, worldX, view)
  drawBest(stage, game, view.right)
  if (game.boost > 0.05 && !stage.calm) drawSpeedLines(stage, game, view)
  game.particles.draw(stage, worldX, 0)
  drawDanger(stage, game, view)
  drawTeam(stage, game)
  drawClouds(stage, worldX, view)
  ctx.restore()
}

interface View {
  left: number
  right: number
  bottom: number
}

function drawTeam(stage: Stage, game: Simulation): void {
  const { ctx, timeS, calm } = stage
  const resting = game.state === 'ready' || game.state === 'crashed' || (game.state === 'over' && game.hearts === 0)
  const arrived = game.state === 'over' && game.hearts > 0
  const shake = game.changeDue && !calm ? 5 * Math.sin(timeS * 50) : 0
  const y = -game.height * SPAN - (resting ? 25 : 0) + (resting ? 6 * Math.sin(timeS * 3) : 0)
  const angle = resting ? (game.state === 'crashed' ? 2 : 0.9) : Math.PI / 2 - (arrived ? 0.2 : clamp(game.climb * 0.9, -0.5, 0.7))
  const power = arrived
    ? 0.7
    : resting || !game.driven
      ? 0
      : clamp(0.25 + 0.55 * Math.min(1, game.air * 2) * (0.5 + 0.5 * game.loudness) + 0.6 * game.boost, 0, 1.3)

  const pilot = TEAM[game.changes % TEAM.length]!
  const next = TEAM[(game.changes + 1) % TEAM.length]!
  // The next animal waits in a bubble behind the rocket and jumps on it with the change.
  const jump = clamp(game.changedS / 0.3, 0, 1)
  const wait = { x: -172, y: y - 100 }
  const seat = { x: shake - 8, y: y - 78 }
  const pulse = game.changeDue ? 1.25 + (calm ? 0 : 0.12 * Math.sin(timeS * 14)) : 1
  ctx.save()
  ctx.beginPath()
  ctx.arc(wait.x, wait.y, 52 * pulse, 0, TAU)
  ctx.fillStyle = game.changeDue ? 'rgba(255, 214, 10, 0.35)' : COLORS.track
  ctx.fill()
  ctx.lineWidth = 5
  ctx.strokeStyle = game.changeDue ? COLORS.gold : COLORS.muted
  ctx.stroke()
  ctx.restore()
  drawSprite(stage, next, wait.x, wait.y, 76 * pulse * jump)

  drawRocket(stage, shake, y, ROCKET_SIZE, { angle, power })
  drawSprite(stage, pilot, mix(wait.x, seat.x, jump), mix(wait.y, seat.y, jump) - 70 * Math.sin(jump * Math.PI), 92, { angle: resting ? 0 : -game.climb * 0.3 })

  if (game.state === 'flying') drawAir(stage, game, y)
  if (game.praise) {
    const { text, ageS } = game.praise
    // Below the rocket, or next to it near the clouds; higher up is the place of the calls.
    const [x, top] = game.height > 0.5 ? [0, y + 195] : [265, y + 20]
    drawText(stage, text, x, top - 30 * ageS, { size: 66, color: text === 'Gut!' ? COLORS.long : COLORS.gold, alpha: clamp((PRAISE_S - ageS) * 3, 0, 1) })
  }
}

/** The ring around the rocket is the rest of the air. */
function drawAir(stage: Stage, { air }: Simulation, y: number): void {
  const { ctx } = stage
  ctx.save()
  ctx.beginPath()
  ctx.arc(0, y - 12, 132, 0, TAU)
  ctx.lineWidth = 14
  ctx.strokeStyle = COLORS.track
  ctx.stroke()
  ctx.restore()
  if (air <= 0.01) return
  const color = air > 0.4 ? COLORS.long : air > 0.2 ? COLORS.gold : COLORS.hot
  glow(stage, color, (path) => path.arc(0, y - 12, 132, -Math.PI / 2, -Math.PI / 2 + TAU * air), { line: 12 })
}

/** The sky above the clouds turns red when the rocket is about to sink into them. */
function drawDanger(stage: Stage, game: Simulation, view: View): void {
  const { ctx } = stage
  const danger = game.state === 'flying' && !game.isProtected ? clamp(1 - game.height / 0.4, 0, 1) : 0
  if (danger > 0) {
    const gradient = ctx.createLinearGradient(0, -150, 0, 40)
    gradient.addColorStop(0, 'rgba(255, 74, 46, 0)')
    gradient.addColorStop(1, 'rgba(255, 74, 46, 0.75)')
    ctx.save()
    ctx.globalAlpha = danger
    ctx.fillStyle = gradient
    ctx.fillRect(view.left, -150, view.right - view.left, 190)
    ctx.restore()
  }
}

function drawClouds(stage: Stage, worldX: number, view: View): void {
  const { ctx } = stage
  const step = 150
  const first = Math.floor((worldX + view.left) / step) - 1
  for (let i = first; i * step - worldX < view.right + step; i++) drawSprite(stage, CLOUD, i * step - worldX, 62 + 16 * scatter(i, 5), 230 + 50 * scatter(i, 6))
  // The lower part is dark, so that the frame stays readable on it.
  const shade = ctx.createLinearGradient(0, 45, 0, 120)
  shade.addColorStop(0, 'rgba(16, 24, 66, 0)')
  shade.addColorStop(1, 'rgb(16, 24, 66)')
  ctx.fillStyle = shade
  ctx.fillRect(view.left, 45, view.right - view.left, Math.max(76, view.bottom - 45))
}

/** A post every 50 meters shows how fast the rocket is. */
function drawMarks(stage: Stage, worldX: number, view: View): void {
  const step = 50
  const first = Math.max(1, Math.ceil((worldX + view.left) / UNITS_PER_M / step))
  for (let i = first; i * step * UNITS_PER_M - worldX < view.right + 100; i++) {
    const x = i * step * UNITS_PER_M - worldX
    glow(stage, COLORS.muted, (path) => {
      path.moveTo(x, 0)
      path.lineTo(x, -70)
    })
    drawText(stage, `${i * step} m`, x, -95, { size: 36, color: COLORS.muted, numbers: true })
  }
}

/** The record waits as a golden rocket at its distance; far away it is a sign at the edge. */
function drawBest(stage: Stage, game: Simulation, right: number): void {
  if (game.target === null) return
  const ahead = game.target - game.distanceM
  const x = ahead * UNITS_PER_M
  const y = -SPAN * 0.55 + 10 * Math.sin(stage.timeS * 2)
  if (x < right - 90) {
    drawRocket(stage, x, y, 140, { angle: Math.PI / 2, power: 0.3, color: COLORS.gold, alpha: 0.6 })
    drawText(stage, 'Rekord', x, y - 85, { size: 40, color: COLORS.gold })
    return
  }
  drawRocket(stage, right - 75, y, 90, { angle: Math.PI / 2, color: COLORS.gold, alpha: 0.6 })
  drawText(stage, `${Math.ceil(ahead)} m`, right - 25, y + 65, { size: 32, color: COLORS.gold, align: 'right', numbers: true })
}

/** The goal comes into view in the last seconds. */
function drawGoal(stage: Stage, game: Simulation, right: number): void {
  const left = FLIGHT_S - game.flightS
  if (left > 6) return
  drawSprite(stage, GOAL, mix(Math.min(330, right - 120), right + 300, clamp(left / 6, 0, 1)), -SPAN * 0.6, 380)
}

function drawSpeedLines(stage: Stage, game: Simulation, view: View): void {
  const { ctx, timeS } = stage
  const span = view.right - view.left + 400
  ctx.save()
  ctx.strokeStyle = COLORS.loud
  ctx.lineCap = 'round'
  ctx.lineWidth = 5
  ctx.globalAlpha = 0.6 * game.boost
  ctx.beginPath()
  for (let i = 0; i < 14; i++) {
    const x = view.right + 200 - ((scatter(i, 7) * span + timeS * (1500 + 700 * scatter(i, 8))) % span)
    const y = -SPAN * (0.05 + 1.1 * scatter(i, 9))
    ctx.moveTo(x, y)
    ctx.lineTo(x + 160, y)
  }
  ctx.stroke()
  ctx.restore()
}
