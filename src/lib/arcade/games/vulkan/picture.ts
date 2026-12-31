import airplane from '~icons/fluent-emoji/airplane?raw'
import bird from '~icons/fluent-emoji/eagle?raw'
import cloud from '~icons/fluent-emoji/cloud?raw'
import moon from '~icons/fluent-emoji/full-moon-face?raw'
import palm from '~icons/fluent-emoji/palm-tree?raw'
import satellite from '~icons/fluent-emoji/satellite?raw'
import sauropod from '~icons/fluent-emoji/sauropod?raw'
import trex from '~icons/fluent-emoji/t-rex?raw'
import { COLORS } from '../../../ui/canvas'
import { clamp, drawSky, drawSprite, glow, mix, scatter, sprite } from '../../art'
import type { Stage } from '../../stage'
import type { Vulkan } from './game'
import { ACTS, COUNTDOWN_S, LANDMARKS } from './rules'

/** Coordinates of the picture: the crater is at (0, 0), the ground at y = GROUND, up is negative. */
const GROUND = 430
const CRATER = 62
const CHAMBER = { y: 292, rx: 180, ry: 96 }
const VENT = 17
const EYE = { x: 74, y: 118, r: 33 }
const MAX_LAVA = 1150
const TAU = 2 * Math.PI
const LAVA = ['#c81d11', '#ff5a1f', '#ffb21a', '#fff1a8'] as const

const SKY_SPRITES = { bird: sprite(bird), cloud: sprite(cloud), airplane: sprite(airplane), satellite: sprite(satellite), moon: sprite(moon) }
const SKY_PLACES = { bird: [-250, 130], cloud: [240, 210], airplane: [-270, 170], satellite: [260, 170], moon: [-255, 250] } as const
const DINOSAUR = sprite(sauropod)
const TREX = sprite(trex)
const PALM = sprite(palm)

const smooth = (share: number) => share * share * (3 - 2 * share)

export function drawVulkan(stage: Stage, game: Vulkan): void {
  const { ctx, width, height, top, bottom, timeS, calm } = stage
  const heat = game.phase === 'eruption' ? Math.max(game.pressure, game.height) : game.pressure
  drawHeatedSky(stage, heat)

  // At the eruption the view moves up and away, so that the lava has the whole sky.
  const away = game.phase === 'eruption' ? smooth(clamp(game.phaseS / 1.2, 0, 1)) : 0
  const free = height - top - bottom
  const nearScale = Math.min(width / 920, (free * 0.68) / GROUND)
  const nearY = height - bottom - 16 - GROUND * nearScale - Math.max(0, free - width) * 0.12
  const farY = height - bottom - free * 0.16
  const farScale = Math.min(width / 760, (farY - top - 20) / (MAX_LAVA + 110))
  const scale = mix(nearScale, farScale, away)
  const quake = calm ? 0 : game.shake * 9
  ctx.save()
  ctx.translate(width / 2 + Math.sin(timeS * 71) * quake, mix(nearY, farY, away) + Math.sin(timeS * 83 + 1) * quake * 0.7)
  ctx.scale(scale, scale)

  // On a wide screen everything in the sky can be larger.
  const wide = clamp(width / scale / 1500, 1, 1.5)
  if (away > 0) drawLandmarks(stage, game, away, wide)
  drawSmoke(stage, heat, game)
  if (game.erupts) drawShockWave(stage, game.phaseS)
  drawFountain(stage, game, wide)
  drawGround(stage, width / scale)
  drawMountain(stage, game, heat)
  drawSpectators(stage, game)
  if (game.phase === 'breath' && !game.leaking) drawInhale(stage)
  game.sparks.draw(stage)
  ctx.restore()
  if (away > 0) {
    // Keeps the hint and the voice readable in front of the lava.
    ctx.save()
    ctx.globalAlpha = 0.85 * away
    ctx.fillStyle = '#170f33'
    ctx.fillRect(0, height - bottom, width, bottom)
    ctx.restore()
  }
  if (game.erupts && !calm && game.phaseS < 0.5) {
    ctx.save()
    ctx.globalAlpha = 0.55 * (1 - game.phaseS / 0.5)
    ctx.fillStyle = LAVA[3]
    ctx.fillRect(0, 0, width, height)
    ctx.restore()
  }
}

function drawHeatedSky(stage: Stage, heat: number): void {
  const { ctx, width, height } = stage
  drawSky(stage)
  if (heat <= 0) return
  const red = ctx.createLinearGradient(0, 0, 0, height)
  red.addColorStop(0, 'rgba(120, 10, 60, 0.35)')
  red.addColorStop(1, 'rgba(255, 90, 30, 0.75)')
  ctx.save()
  ctx.globalAlpha = heat
  ctx.fillStyle = red
  ctx.fillRect(0, 0, width, height)
  ctx.restore()
}

function drawGround({ ctx }: Stage, width: number): void {
  ctx.fillStyle = '#170f33'
  ctx.fillRect(-width, GROUND - 12, 2 * width, 3000)
  ctx.fillStyle = '#4a2f86'
  ctx.fillRect(-width, GROUND - 12, 2 * width, 7)
}

function mountainPath(ctx: CanvasRenderingContext2D): void {
  ctx.moveTo(-CRATER, 0)
  ctx.quadraticCurveTo(-150, 200, -445, GROUND)
  ctx.lineTo(445, GROUND)
  ctx.quadraticCurveTo(150, 200, CRATER, 0)
  ctx.quadraticCurveTo(0, 26, -CRATER, 0)
}

function drawMountain(stage: Stage, game: Vulkan, heat: number): void {
  const { ctx, timeS } = stage
  ctx.save()
  // The whole mountain swells with the air and ducks before the start.
  const duck = game.phase === 'countdown' ? 0.03 * (game.phaseS / COUNTDOWN_S) : 0
  const breath = game.phase === 'breath' || game.phase === 'countdown' ? game.air * 0.05 : 0
  ctx.translate(0, GROUND)
  ctx.scale(1 + breath * 0.6 + duck, 1 + breath - duck * 2)
  ctx.translate(0, -GROUND)

  const rock = ctx.createLinearGradient(0, 0, 0, GROUND)
  rock.addColorStop(0, '#8a4a7c')
  rock.addColorStop(1, '#3a2470')
  ctx.fillStyle = rock
  ctx.beginPath()
  mountainPath(ctx)
  ctx.fill()
  glow(stage, heat > ACTS[1] ? COLORS.hot : '#b07be0', mountainPath, { line: 4 })
  drawStreams(stage, game, heat)

  // Vent with the ring that the lava has to reach.
  const ventBottom = CHAMBER.y - CHAMBER.ry + 8
  ctx.fillStyle = '#1b0d2c'
  ctx.fillRect(-VENT - 5, 6, 2 * VENT + 10, ventBottom - 6)
  drawChamber(stage, game)
  const ringY = mix(ventBottom, 4, game.wave.ring)
  const columnTop = game.erupts ? 0 : mix(ventBottom, ringY, game.column)
  if (columnTop < ventBottom - 1) {
    for (const [i, share] of [1, 0.62, 0.28].entries()) {
      ctx.fillStyle = LAVA[i + 1]!
      ctx.beginPath()
      ctx.roundRect(-VENT * share, columnTop + i * 5, 2 * VENT * share, Math.max(0, ventBottom + 14 - columnTop - i * 5), VENT * share)
      ctx.fill()
    }
  }
  if (game.phase !== 'eruption') {
    const reached = game.phase === 'scream' && game.column > 0.9
    glow(stage, reached ? COLORS.long : COLORS.gold, (c) => c.ellipse(0, ringY, VENT + 17, 11, 0, 0, TAU), { line: reached ? 9 : 6 })
  }
  drawFace(stage, game)
  if (game.leaking) drawSteam(stage)
  ctx.restore()

  // A soft light in the crater.
  if (heat > 0.05) {
    ctx.save()
    ctx.globalAlpha = 0.25 + 0.5 * heat + 0.08 * Math.sin(timeS * 5)
    ctx.fillStyle = '#ff7a2a'
    ctx.beginPath()
    ctx.ellipse(0, 6, CRATER * 0.86, 10, 0, 0, TAU)
    ctx.fill()
    ctx.restore()
  }
}

/** The mouth of the mountain: its lava is the pressure, its rim the air and then the rest of the scream. */
function drawChamber(stage: Stage, game: Vulkan): void {
  const { ctx, timeS } = stage
  const { y, rx, ry } = CHAMBER
  ctx.save()
  ctx.beginPath()
  ctx.ellipse(0, y, rx, ry, 0, 0, TAU)
  ctx.fillStyle = '#1b0d2c'
  ctx.fill()
  ctx.clip()
  const level = y + ry - 2 * ry * mix(0.07, 0.97, game.pressure)
  const swell = 4 + 9 * game.column
  for (const [i, color] of LAVA.slice(0, 3).entries()) {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.moveTo(-rx, y + ry)
    for (let x = -rx; x <= rx; x += 20) ctx.lineTo(x, level + i * 17 + Math.sin(x * 0.03 + timeS * (2 + i) + i * 2) * swell)
    ctx.lineTo(rx, y + ry)
    ctx.fill()
  }
  ctx.fillStyle = LAVA[3]
  for (let i = 0; i < 9; i++) {
    const phase = (timeS * (0.25 + 0.3 * scatter(i, 1)) + scatter(i, 2)) % 1
    const bubbleY = mix(y + ry, level + 12, phase)
    ctx.globalAlpha = 0.75 * (1 - phase)
    ctx.beginPath()
    ctx.arc((scatter(i, 3) - 0.5) * 1.7 * rx, bubbleY, 4 + 7 * phase, 0, TAU)
    ctx.fill()
  }
  ctx.restore()

  glow(stage, '#6b4aa8', (c) => c.ellipse(0, y, rx, ry, 0, 0, TAU), { line: 7 })
  let share = 0
  let color = COLORS.loud
  if (game.phase === 'breath' || game.phase === 'countdown') share = game.air
  if (game.phase === 'scream') {
    share = 1 - game.phaseS / game.wave.screamS
    color = COLORS.long
  }
  share = clamp(share, 0, 1)
  if (share > 0.01) glow(stage, color, (c) => c.ellipse(0, y, rx, ry, 0, Math.PI / 2 - Math.PI * share, Math.PI / 2 + Math.PI * share), { line: 13 })
}

function drawFace(stage: Stage, game: Vulkan): void {
  const { ctx, timeS } = stage
  const { x, y, r } = EYE
  const line = (path: (c: CanvasRenderingContext2D) => void) => {
    ctx.beginPath()
    path(ctx)
    ctx.stroke()
  }
  ctx.save()
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.strokeStyle = '#fff'
  ctx.lineWidth = 9
  for (const side of [-1, 1]) {
    const middle = side * x
    if (game.leaking || game.phase === 'countdown' || game.phase === 'eruption') {
      ctx.fillStyle = '#fff'
      ctx.beginPath()
      ctx.arc(middle, y, r, 0, TAU)
      ctx.fill()
      // Frightened by noise, otherwise it looks up in anticipation.
      ctx.fillStyle = '#1b0d2c'
      ctx.beginPath()
      ctx.arc(middle, y - (game.leaking ? 0 : 11), game.leaking ? 7 : 17, 0, TAU)
      ctx.fill()
    } else if (game.phase === 'scream') {
      // Eyes squeezed together: > <
      line((c) => {
        c.moveTo(middle + side * 24, y - 20)
        c.lineTo(middle - side * 18, y)
        c.lineTo(middle + side * 24, y + 20)
      })
    } else if (game.phase === 'cheer' && game.quality >= 0.15) {
      line((c) => c.arc(middle, y + 12, 26, Math.PI * 1.1, Math.PI * 1.9))
    } else {
      line((c) => c.arc(middle, y - 8 + 2 * Math.sin(timeS * 2), 26, Math.PI * 0.12, Math.PI * 0.88))
    }
  }
  ctx.restore()
}

/** Puffs from both sides: the air is lost. */
function drawSteam({ ctx, timeS }: Stage): void {
  ctx.save()
  ctx.fillStyle = '#dfe6ff'
  for (let i = 0; i < 12; i++) {
    const side = i % 2 ? 1 : -1
    const phase = (timeS * 1.8 + i / 12) % 1
    ctx.globalAlpha = 0.8 * (1 - phase)
    ctx.beginPath()
    ctx.arc(side * (150 + 190 * phase), 150 - 70 * phase, 12 + 30 * phase, 0, TAU)
    ctx.fill()
  }
  ctx.restore()
}

/** Air flows into the crater. */
function drawInhale({ ctx, timeS }: Stage): void {
  ctx.save()
  ctx.strokeStyle = COLORS.loud
  ctx.lineWidth = 8
  ctx.lineCap = 'round'
  for (let i = 0; i < 9; i++) {
    const phase = (timeS * 0.8 + i / 9 + scatter(i) * 0.05) % 1
    const angle = -Math.PI / 2 + (((i * 4) % 9) - 4) * 0.27
    const far = mix(270, 45, phase)
    ctx.globalAlpha = 0.85 * Math.sin(phase * Math.PI)
    ctx.beginPath()
    ctx.moveTo(Math.cos(angle) * far, Math.sin(angle) * far)
    ctx.lineTo(Math.cos(angle) * (far + 55), Math.sin(angle) * (far + 55))
    ctx.stroke()
  }
  ctx.restore()
}

/** Lava runs down the mountain in the third act and at the eruption. */
function drawStreams({ ctx, timeS }: Stage, game: Vulkan, heat: number): void {
  const flow = Math.max(clamp((heat - ACTS[1]) / 0.35, 0, 1), clamp(game.lavaHeight * 3, 0, 1))
  if (flow <= 0) return
  ctx.save()
  ctx.lineCap = ctx.lineJoin = 'round'
  for (const [side, length, spread] of [
    [-1, 1, 0.8],
    [1, 0.85, 0.9],
    [-1, 0.5, 0.45],
    [1, 0.6, 0.4],
  ] as const) {
    for (const [width, color] of [
      [26, LAVA[1]],
      [11, LAVA[2]],
    ] as const) {
      ctx.strokeStyle = color
      ctx.lineWidth = width
      ctx.beginPath()
      for (let i = 0; i <= 12; i++) {
        const t = (i / 12) * flow * length * 0.93
        // The same curve as the flank, a little further inside.
        const flank = (1 - t) ** 2 * CRATER + 2 * t * (1 - t) * 150 + t * t * 445
        const y = 2 * t * (1 - t) * 200 + t * t * GROUND
        ctx.lineTo(side * flank * spread + Math.sin(i * 1.3 + timeS * 1.5) * 4, y + 8)
      }
      ctx.stroke()
    }
  }
  ctx.restore()
}

function drawSmoke({ ctx, timeS }: Stage, heat: number, game: Vulkan): void {
  const amount = game.phase === 'eruption' ? 1 : clamp((heat - ACTS[0] + 0.1) / 0.3, 0, 1)
  if (amount <= 0) return
  ctx.save()
  const count = Math.ceil(16 * amount)
  for (let i = 0; i < count; i++) {
    const phase = (timeS * 0.22 + i / count) % 1
    ctx.globalAlpha = 0.5 * Math.min(1, phase * 6) * (1 - phase)
    ctx.fillStyle = i % 3 ? '#8d86b8' : '#5e5790'
    ctx.beginPath()
    ctx.arc((scatter(i, 5) - 0.5) * 70 + Math.sin(phase * 5 + i) * 60 * phase + 90 * phase, -phase * 420, 22 + 80 * phase, 0, TAU)
    ctx.fill()
  }
  ctx.restore()
}

/** The lava above the crater. Its bombs follow from the time alone, so there can be many of them on a slow tablet. */
function drawFountain({ ctx, timeS }: Stage, game: Vulkan, wide: number): void {
  const top = game.lavaHeight * MAX_LAVA
  if (top < 5) return
  ctx.save()
  // Two smaller jets to the sides.
  ctx.lineCap = 'round'
  for (const side of [-1, 1]) {
    for (const [layer, share] of [1, 0.6, 0.28].entries()) {
      const reach = (0.32 + 0.03 * Math.sin(timeS * 6 + side)) * top
      ctx.strokeStyle = LAVA[layer + 1]!
      ctx.lineWidth = 34 * share * (0.5 + 0.5 * game.height) * wide
      ctx.beginPath()
      ctx.moveTo(side * 20, 10)
      ctx.quadraticCurveTo(side * reach * 0.45, -reach * 1.5, side * reach * 0.95 * wide, -reach * 0.35)
      ctx.stroke()
    }
  }
  for (const [layer, share] of [1, 0.72, 0.42].entries()) {
    const tip = top * (1 - 0.06 * layer)
    const half = (y: number) => share * (24 + 26 * (1 - y) ** 2 + 34 * y ** 3) * (0.6 + 0.6 * game.height) * wide
    ctx.fillStyle = LAVA[layer + 1]!
    ctx.beginPath()
    ctx.moveTo(-half(0), 20)
    for (let i = 0; i <= 16; i++) ctx.lineTo(-half(i / 16) + Math.sin(i * 1.1 - timeS * 16) * 7, (-tip * i) / 16)
    for (let i = 16; i >= 0; i--) ctx.lineTo(half(i / 16) + Math.sin(i * 1.3 - timeS * 17 + 2) * 7, (-tip * i) / 16)
    ctx.lineTo(half(0), 20)
    ctx.fill()
    // The boiling head.
    for (let i = 0; i < 7; i++) {
      ctx.beginPath()
      ctx.arc(
        Math.sin(i * 2.4 + timeS * 3) * 62 * share * (0.5 + game.height) * wide,
        -tip + Math.cos(i * 1.7 + timeS * 4) * 26,
        (44 + 10 * Math.sin(timeS * 9 + i)) * share * (0.5 + 0.7 * game.height) * wide,
        0,
        TAU,
      )
      ctx.fill()
    }
  }
  const age = game.phaseS
  for (let i = 0; i < 80; i++) {
    const flight = age * (0.4 + 0.25 * scatter(i, 1)) - scatter(i, 2)
    // Not yet thrown.
    if (flight < 0) continue
    const phase = flight % 1
    const y = -top + (phase * phase * 1.15 + 0.02) * (top + 160)
    const x = (scatter(i, 3) - 0.5) * (420 + 620 * game.height) * wide * phase
    const size = 7 + 12 * scatter(i, 4)
    ctx.globalAlpha = 0.35
    ctx.fillStyle = LAVA[1]
    ctx.beginPath()
    ctx.arc(x * 0.93, y - 22 * phase, size * 0.8, 0, TAU)
    ctx.fill()
    ctx.globalAlpha = 1
    ctx.fillStyle = LAVA[1 + (i % 3)]!
    ctx.beginPath()
    ctx.arc(x, y, size, 0, TAU)
    ctx.fill()
  }
  ctx.restore()
}

function drawShockWave({ ctx }: Stage, ageS: number): void {
  ctx.save()
  ctx.strokeStyle = COLORS.gold
  for (const delayS of [0, 0.25, 0.5]) {
    const share = (ageS - delayS) / 1.1
    if (share <= 0 || share >= 1) continue
    ctx.globalAlpha = 0.7 * (1 - share)
    ctx.lineWidth = 34 * (1 - share) + 4
    ctx.beginPath()
    ctx.arc(0, 0, 60 + 1300 * share, 0, TAU)
    ctx.stroke()
  }
  ctx.restore()
}

/** What the lava reaches lights up and jumps. */
function drawLandmarks(stage: Stage, game: Vulkan, alpha: number, wide: number): void {
  for (const { name, height } of LANDMARKS) {
    const reached = game.lavaHeight >= height
    const x = SKY_PLACES[name][0] * wide
    const size = SKY_PLACES[name][1] * mix(1, wide, 0.6)
    const y = -height * MAX_LAVA - 20
    if (reached) glow(stage, COLORS.gold, (c) => c.arc(x, y, size * 0.6, 0, TAU), { line: 7, fill: '#24308a' })
    const wobble = stage.calm ? 0 : Math.sin(stage.timeS * 7) * 0.14
    drawSprite(stage, SKY_SPRITES[name], x, y, size * (reached ? 1.12 : 1), { alpha: alpha * (reached ? 1 : 0.7), angle: reached ? wobble : 0 })
  }
}

/** They hold still while the volcano breathes in and jump when it gets loud. */
function drawSpectators(stage: Stage, game: Vulkan): void {
  const excited = game.phase === 'eruption' ? Math.min(1, game.height * 3) : game.column
  const jump = (speed: number) => (stage.calm ? 0 : Math.abs(Math.sin(stage.timeS * speed)) * 34 * excited)
  drawSprite(stage, PALM, 560, GROUND - 95, 210)
  drawSprite(stage, PALM, -640, GROUND - 80, 180, { flip: true })
  drawSprite(stage, DINOSAUR, -385, GROUND - 48 - jump(8), 150, { flip: true })
  drawSprite(stage, TREX, 385, GROUND - 44 - jump(9.5), 135)
}
