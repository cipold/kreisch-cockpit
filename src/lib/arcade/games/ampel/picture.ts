import thrilled from '~icons/fluent-emoji/star-struck?raw'
import car from '~icons/fluent-emoji/racing-car?raw'
import megaphone from '~icons/fluent-emoji/megaphone?raw'
import covered from '~icons/fluent-emoji/face-with-hand-over-mouth?raw'
import flushed from '~icons/fluent-emoji/flushed-face?raw'
import shush from '~icons/fluent-emoji/shushing-face?raw'
import { COLORS } from '../../../ui/canvas'
import { clamp, drawSky, drawSprite, drawText, glow, scatter, sprite } from '../../art'
import type { Stage } from '../../stage'
import type { Light, Race } from './race'

const CAR = sprite(car)
const DRIVER = { thrilled: sprite(thrilled), covered: sprite(covered), flushed: sprite(flushed) }
const TAU = 2 * Math.PI
/** From top to bottom as in the street. The symbols make the lights clear without seeing colors. */
const LAMPS = [
  { light: 'red', color: '#ff2b2b', dark: '#3a0f1a', symbol: sprite(shush) },
  { light: 'yellow', color: COLORS.gold, dark: '#3a3110', symbol: null },
  { light: 'green', color: '#3ddc4e', dark: '#0f3320', symbol: sprite(megaphone) },
] as const
const SKY: Record<Light, [string, string]> = {
  off: ['#070b1f', '#24308a'],
  green: ['#05201f', '#137a5a'],
  yellow: ['#1b1608', '#7a6212'],
  red: ['#14040c', '#5a1030'],
}

/** Wide screens have the light on the left, tall ones above the road, so that the call of the frame (at 34 % of the height) covers at most the yellow lamp. */
function layout({ width, height, top }: Stage) {
  const wide = width > height * 1.2
  // Nothing here depends on stage.bottom, which changes when the hint disappears.
  if (wide) {
    const size = height * 0.86 - top
    return { road: height * 0.64, car: { x: width * 0.58, y: height * 0.745, size: 440 }, light: { x: size * 0.22 + 60, y: top + 10 + size / 2, size } }
  }
  const size = 2 * (height * 0.34 - top - 15)
  return { road: height * 0.72, car: { x: width * 0.53, y: height * 0.81, size: 540 }, light: { x: width / 2, y: height * 0.34, size } }
}

export function drawRace(stage: Stage, race: Race): void {
  const { ctx } = stage
  const places = layout(stage)
  drawSky(stage, race.way * 0.3, 0, SKY[race.light])
  drawCity(stage, race.way, places.road)
  drawRoad(stage, race.way, places.road, places.car.y + places.car.size * 0.2)
  drawLight(stage, race, places.light, places.road)

  const { size } = places.car
  const x = places.car.x + (race.speed - 0.4) * 90
  const { y } = places.car
  const shake = stage.calm ? 0 : race.speed * 5 * Math.sin(stage.timeS * 60)
  // Full of drive while it races; nose down and low when it stands.
  const braking = race.light === 'red' ? clamp(1 - race.lightS / 0.8, 0, 1) : 0
  ctx.save()
  ctx.globalAlpha = 0.45
  ctx.fillStyle = '#000'
  ctx.beginPath()
  ctx.ellipse(x, y + size * 0.17, size * 0.46, 20, 0, 0, TAU)
  ctx.fill()
  ctx.restore()
  if (race.speed > 0.05) drawFlame(stage, x - size * 0.43, y - size * 0.02, race.speed)
  const driver = race.caught ? DRIVER.flushed : race.light === 'red' || race.light === 'off' ? DRIVER.covered : DRIVER.thrilled
  drawSprite(stage, driver, x - size * 0.09, y - size * 0.17 + shake, size * 0.3)
  // The car fills only the lower part of its picture.
  drawSprite(stage, CAR, x, y - size * 0.3 + shake, size, { angle: braking * 0.05 - race.speed * 0.04, flip: true })
  race.particles.draw(stage, -x, -y)
  drawLabel(stage, race, x, y - size * 0.36)
}

function drawLabel(stage: Stage, { label }: Race, x: number, y: number): void {
  if (!label) return
  const alpha = clamp((1.4 - label.ageS) * 3, 0, 1)
  const rise = 60 * (1 - Math.exp(-label.ageS * 5))
  drawText(stage, `+${label.bonus}`, x, y - rise, { size: 60 + label.bonus * 2, color: COLORS.gold, numbers: true, alpha })
}

function drawFlame({ ctx, timeS }: Stage, x: number, y: number, power: number): void {
  const length = 60 + 190 * power + 18 * Math.sin(timeS * 45) * power
  for (const [half, share, fill] of [
    [34, 1, COLORS.hot],
    [23, 0.7, COLORS.gold],
    [12, 0.4, COLORS.ink],
  ] as const) {
    ctx.fillStyle = fill
    ctx.beginPath()
    ctx.moveTo(x, y - half)
    ctx.quadraticCurveTo(x - length * share * 0.6, y - half, x - length * share, y)
    ctx.quadraticCurveTo(x - length * share * 0.6, y + half, x, y + half)
    ctx.fill()
  }
}

function drawLight(stage: Stage, race: Race, { x, y, size }: { x: number; y: number; size: number }, road: number): void {
  const { ctx } = stage
  const width = size * 0.44
  const radius = size * 0.142
  ctx.fillStyle = '#1a2148'
  ctx.fillRect(x - 16, y, 32, Math.max(0, road - 40 - y))
  glow(stage, '#5b6fd0', (path) => path.roundRect(x - width / 2, y - size / 2, width, size, width * 0.3), { fill: '#0b1030', line: 6 })
  for (const [i, { light, color, dark, symbol }] of LAMPS.entries()) {
    const lampY = y + (i - 1) * size * 0.315
    const on = race.light === light
    ctx.beginPath()
    ctx.arc(x, lampY, radius, 0, TAU)
    ctx.fillStyle = on ? color : dark
    ctx.fill()
    if (!on) continue
    glow(stage, color, (path) => path.arc(x, lampY, radius, 0, TAU), { line: 14 })
    if (symbol) drawSprite(stage, symbol, x, lampY, radius * 1.6)
    else drawText(stage, '!', x, lampY + radius * 0.08, { size: radius * 1.5, numbers: true })
    // The ring runs out: until then it has to be silent.
    const rest = 1 - race.lightS / race.graceS
    if (light !== 'red' || rest <= 0) continue
    ctx.beginPath()
    ctx.arc(x, lampY, radius * 0.93, -TAU / 4, -TAU / 4 + TAU * rest)
    ctx.lineWidth = radius * 0.14
    ctx.strokeStyle = COLORS.ink
    ctx.stroke()
  }
}

function drawCity({ ctx, width }: Stage, way: number, road: number): void {
  const step = 150
  const shift = way * 0.25
  for (let i = Math.floor(shift / step); i * step - shift < width; i++) {
    const x = i * step - shift
    const tall = 90 + 190 * scatter(i, 5)
    ctx.fillStyle = '#0c1233'
    ctx.fillRect(x, road - 60 - tall, step - 14, tall + 60)
    ctx.fillStyle = 'rgba(255, 214, 10, 0.55)'
    for (let window = 0; window < 6; window++)
      if (scatter(i * 6 + window, 7) > 0.45) ctx.fillRect(x + 24 + (window % 3) * 34, road - 35 - tall + Math.floor(window / 3) * 46, 18, 24)
  }
}

function drawRoad(stage: Stage, way: number, road: number, dashes: number): void {
  const { ctx, width, height } = stage
  ctx.fillStyle = '#10142c'
  ctx.fillRect(0, road - 40, width, height)
  glow(stage, COLORS.loud, (path) => {
    path.moveTo(-20, road - 40)
    path.lineTo(width + 20, road - 40)
  })
  ctx.fillStyle = COLORS.muted
  for (let x = -(way % 260); x < width; x += 260) ctx.fillRect(x, dashes, 140, 14)
}
