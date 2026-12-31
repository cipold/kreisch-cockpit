import crownIcon from '~icons/fluent-emoji/crown?raw'
import dragonIcon from '~icons/fluent-emoji/dragon?raw'
import gemIcon from '~icons/fluent-emoji/gem-stone?raw'
import bagIcon from '~icons/fluent-emoji/money-bag?raw'
import kneelingIcon from '~icons/fluent-emoji/person-kneeling-facing-right?raw'
import runningIcon from '~icons/fluent-emoji/person-running-facing-right?raw'
import walkingIcon from '~icons/fluent-emoji/person-walking-facing-right?raw'
import rockIcon from '~icons/fluent-emoji/rock?raw'
import { COLORS } from '../../../ui/canvas'
import { clamp, drawSky, drawSprite, drawText, glow, mix, scatter, sprite, type Sprite } from '../../art'
import type { Stage } from '../../stage'
import type { Drache } from './game'

const TAU = 2 * Math.PI
const GOLD = COLORS.gold
const PUPIL = '#1b1030'

/** Turns all colors of an SVG around the color wheel, so that one picture gives many dragons. */
function turnHue(svg: string, degrees: number): string {
  const [c, s] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)]
  // The usual matrix of the CSS filter hue-rotate; the filter itself is too slow on a canvas.
  const rows = [
    [0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928],
    [0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.14, 0.072 - c * 0.072 - s * 0.283],
    [0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072],
  ]
  return svg.replace(/#[0-9a-f]{6}\b/gi, (hex) => {
    const rgb = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16))
    const turned = rows.map((row) => clamp(Math.round(row.reduce((sum, share, i) => sum + share * rgb[i]!, 0)), 0, 255))
    return `#${turned.map((value) => value.toString(16).padStart(2, '0')).join('')}`
  })
}

/** One color per dragon. */
const HUES = [0, 60, 170, 235, 100, 200, 130, 270]
const LOOKS = HUES.map((hue) => ({ figure: sprite(turnHue(dragonIcon, hue)), lid: turnHue('#55c09c', hue) }))
const crown = sprite(crownIcon)
const gem = sprite(gemIcon)
const bag = sprite(bagIcon)
const kneeling = sprite(kneelingIcon)
const running = sprite(runningIcon)
const walking = sprite(walkingIcon)
const rock = sprite(rockIcon)

/** Places in the picture of the dragon, as shares of its size from its middle. */
const EYE = { x: -0.163, y: -0.238 }
const NOSTRIL = { x: -0.342, y: -0.247 }

interface Point {
  x: number
  y: number
}

interface Layout {
  ground: number
  /** Middle of the dragon and its size. */
  dragonX: number
  size: number
  personSize: number
  /** The way of the figure in equal steps, for its feet; it ends at the nose of the dragon. */
  way: Point[]
}

const WAY_STEPS = 60

function layoutOf({ width, height, top, bottom }: Stage): Layout {
  const span = Math.min(width, 1800)
  const right = (width + span) / 2
  const tall = height > 1.15 * width
  const ground = tall ? Math.max(height * 0.6, 830) : Math.min(height - bottom - 105, height * 0.68)
  // In portrait format the large calls of the frame hang above the dragon.
  const size = tall ? clamp((ground - 0.34 * height - 80) / 0.86, 300, 460) : clamp((ground - top) * 0.78, 300, Math.min(470, span * 0.38))
  const dragonX = right - size * 0.5 - (tall ? 40 : 60)
  const y = ground + 42
  const endX = dragonX - size * 0.5 - 30
  const startX = right - span + 90
  // In portrait format the way begins below the dragon and turns, or it would be very short.
  const low = Math.min(ground + 430, height - bottom - 90)
  const bend = Array.from({ length: 13 }, (_, i) => {
    const angle = (i / 12) * Math.PI
    return { x: startX + 110 - 85 * Math.sin(angle), y: (low + y) / 2 + ((low - y) / 2) * Math.cos(angle) }
  })
  const corners = tall
    ? [{ x: right - 120, y: low }, ...bend, { x: endX, y }]
    : [
        { x: startX, y },
        { x: endX, y },
      ]
  return { ground, dragonX, size, personSize: size * 0.52, way: evenSteps(corners) }
}

function evenSteps(corners: Point[]): Point[] {
  const lengths = corners.slice(1).map((to, i) => Math.hypot(to.x - corners[i]!.x, to.y - corners[i]!.y))
  const step = lengths.reduce((sum, length) => sum + length, 0) / WAY_STEPS
  return Array.from({ length: WAY_STEPS + 1 }, (_, i) => {
    let rest = i * step
    let part = 0
    while (part < lengths.length - 1 && rest > lengths[part]!) rest -= lengths[part++]!
    const share = Math.min(1, rest / lengths[part]!)
    return { x: mix(corners[part]!.x, corners[part + 1]!.x, share), y: mix(corners[part]!.y, corners[part + 1]!.y, share) }
  })
}

/** The place after so many seconds of walking, and whether the way leads to the left there. */
function placeOf({ way }: Layout, game: Drache, walkedS: number): Point & { left: boolean } {
  const at = clamp(walkedS / game.endS, 0, 1) * WAY_STEPS
  const i = Math.min(WAY_STEPS - 1, Math.floor(at))
  const [from, to] = [way[i]!, way[i + 1]!]
  return { x: mix(from.x, to.x, at - i), y: mix(from.y, to.y, at - i), left: to.x < from.x - 1 }
}

export function drawScene(stage: Stage, game: Drache): void {
  const layout = layoutOf(stage)
  const { ctx } = stage
  const shake = stage.calm ? 0 : 9 * game.fright
  ctx.save()
  drawSky(stage, 0, 0, ['#1a1147', '#40257e'])
  drawCave(stage, layout)
  ctx.translate(shake * Math.sin(stage.timeS * 70), 0)
  drawPath(stage, layout, game)
  drawTreasure(stage, layout)
  drawDragons(stage, layout, game)
  drawPerson(stage, layout, game)
  game.particles.draw(stage, -layout.dragonX, -layout.ground)
  ctx.restore()
}

function drawCave({ ctx, width, height, top }: Stage, { ground }: Layout): void {
  ctx.fillStyle = '#0a0522'
  ctx.beginPath()
  ctx.moveTo(0, 0)
  const count = Math.ceil(width / 110)
  for (let i = 0; i <= count; i++) {
    const x = (i * width) / count
    ctx.lineTo(x, top + 10 + 30 * scatter(i, 5))
    ctx.lineTo(x + 40, top + 50 + (0.05 + 0.1 * scatter(i, 6)) * height)
    ctx.lineTo(x + 80, top + 10 + 30 * scatter(i, 7))
  }
  ctx.lineTo(width, 0)
  ctx.fill()
  const floor = ctx.createLinearGradient(0, ground - 40, 0, height)
  floor.addColorStop(0, '#3b2a86')
  floor.addColorStop(1, '#120b30')
  ctx.fillStyle = floor
  ctx.fillRect(0, ground - 30, width, height - ground + 30)
  // Glowing crystals in the floor fill the space below in portrait format.
  for (let i = 0; i < 14; i++) {
    const y = mix(ground + 130, height, scatter(i, 8))
    const size = 12 + 26 * scatter(i, 9)
    const x = scatter(i, 10) * width
    ctx.globalAlpha = 0.35
    ctx.fillStyle = [COLORS.loud, COLORS.high, '#8f7bff'][i % 3]!
    ctx.beginPath()
    ctx.moveTo(x, y - size * 1.7)
    ctx.lineTo(x + size * 0.6, y)
    ctx.lineTo(x - size * 0.6, y)
    ctx.fill()
  }
  ctx.globalAlpha = 1
}

function drawPath(stage: Stage, layout: Layout, game: Drache): void {
  const { ctx } = stage
  const zone = game.phase === 'sneak' && game.peekS === 0 ? game.zone : 'far'
  const part = (fromS: number, toS: number, active: boolean) => {
    ctx.save()
    ctx.globalAlpha = active ? 1 : 0.6
    ctx.lineCap = ctx.lineJoin = 'round'
    ctx.beginPath()
    for (let i = 0; i <= 20; i++) {
      const { x, y } = placeOf(layout, game, mix(fromS + 0.12, toS - 0.12, i / 20))
      ctx.lineTo(x, y)
    }
    // From the outside to the inside: light, edge, dark middle (filled while the figure is there).
    for (const [width, style] of [
      [62, `${COLORS.long}30`],
      [40, COLORS.long],
      [active ? 0 : 28, '#2a2458'],
    ] as const) {
      if (width === 0) continue
      ctx.lineWidth = width
      ctx.strokeStyle = style
      ctx.stroke()
    }
    ctx.restore()
  }
  ctx.fillStyle = COLORS.muted
  const { x: fromX, y: fromY } = placeOf(layout, game, 0)
  const next = placeOf(layout, game, 1)
  // Steps about 45 apart; the way is straight at its start in every format.
  const stepS = 45 / Math.max(1, Math.hypot(next.x - fromX, next.y - fromY))
  for (let s = 0; s < game.sneakS - stepS * 0.6; s += stepS) {
    const { x, y } = placeOf(layout, game, s)
    ctx.globalAlpha = s < game.walkedS ? 0.9 : 0.4
    ctx.beginPath()
    ctx.ellipse(x, y, 12, 7, 0, 0, TAU)
    ctx.fill()
  }
  ctx.globalAlpha = 1
  part(game.sneakS, game.closeAtS, zone === 'near')
  drawPrey(stage, layout, game, (game.sneakS + game.closeAtS) / 2, 1)
  if (game.dragon.closeS === 0) return
  part(game.closeAtS, game.endS, zone === 'close')
  drawPrey(stage, layout, game, (game.closeAtS + game.endS) / 2, 2)
}

/** Small dragons next to a zone show how many of them flee there. They stand to the right of the walking direction, where it is free in every format. */
function drawPrey(stage: Stage, layout: Layout, game: Drache, atS: number, count: number): void {
  const from = placeOf(layout, game, atS - 0.1)
  const to = placeOf(layout, game, atS + 0.1)
  const length = Math.max(1, Math.hypot(to.x - from.x, to.y - from.y))
  const x = (from.x + to.x) / 2 - ((to.y - from.y) / length) * 66
  const y = (from.y + to.y) / 2 + ((to.x - from.x) / length) * 66
  const { figure } = LOOKS[game.round % LOOKS.length]!
  for (let i = 0; i < count; i++) drawSprite(stage, figure, x + (i - (count - 1) / 2) * 64, y, i === 0 ? 74 : 52, { flip: true })
}

function drawTreasure(stage: Stage, { ground, dragonX, size }: Layout): void {
  const { ctx } = stage
  ctx.fillStyle = '#e09a12'
  ctx.beginPath()
  ctx.ellipse(dragonX + 10, ground + 12, size * 0.52, size * 0.17, 0, Math.PI, TAU)
  ctx.fill()
  for (let i = 0; i < 26; i++) {
    const angle = Math.PI * scatter(i, 11)
    const far = Math.sqrt(scatter(i, 12))
    ctx.fillStyle = i % 3 ? GOLD : '#ffb21c'
    ctx.beginPath()
    ctx.ellipse(dragonX + 10 + Math.cos(angle) * far * size * 0.5, ground + 8 - Math.sin(angle) * far * size * 0.15, 15, 9, 0, 0, TAU)
    ctx.fill()
  }
  drawSprite(stage, bag, dragonX + size * 0.02, ground - size * 0.12, size * 0.26)
  drawSprite(stage, gem, dragonX - size * 0.2, ground - size * 0.06, size * 0.15, { angle: -0.2 })
}

function drawDragons(stage: Stage, layout: Layout, game: Drache): void {
  const { size, dragonX, ground } = layout
  const look = LOOKS[game.round % LOOKS.length]!
  const king = game.last
  drawDragon(stage, game, look, dragonX, ground - size * 0.07, size, { flees: game.fled > 0, king, main: true })
  if (game.dragon.closeS === 0) return
  drawDragon(stage, game, look, dragonX + size * 0.36, ground + 45, size * 0.46, { flees: game.fled === 2, king: false, main: false })
}

function drawDragon(
  stage: Stage,
  game: Drache,
  look: { figure: Sprite; lid: string },
  x: number,
  feetY: number,
  size: number,
  { flees, king, main }: { flees: boolean; king: boolean; main: boolean },
): void {
  const { ctx, timeS, calm, width } = stage
  const awake = game.phase === 'awake' && main
  let y = feetY - size * 0.47
  let flip = false
  let angle = 0
  // Sleeping dragons breathe slowly.
  let squash = 1 + 0.025 * Math.sin(timeS * 2.2 + (main ? 0 : 1))
  if (flees) {
    // First a jump on the spot, then away.
    const jump = Math.min(1, game.phaseS / 0.35)
    const away = Math.max(0, game.phaseS - 0.35)
    y -= Math.sin(jump * Math.PI * 0.5) * size * 0.25 + away * away * 260
    x += away * away * width * 0.55
    flip = away > 0
    angle = away > 0 ? -0.25 : 0
    squash = 1.12
  } else if (awake) {
    squash = 1.07
    angle = calm ? 0 : 0.03 * Math.sin(timeS * 18)
  } else if (main) {
    angle = calm ? 0 : 0.05 * Math.max(game.unrest, game.fright) * Math.sin(timeS * 40)
  }
  if (main && game.phase === 'sneak') drawMood(stage, game, x, y, size)
  drawSprite(stage, look.figure, x, y, size, { angle, flip, squash })

  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.scale(flip ? -1 / squash : 1 / squash, squash)
  const open = flees || awake ? 1 : main ? game.eye : 0
  drawEye(ctx, EYE.x * size, EYE.y * size, size * (flees || awake || open === 1 ? 0.085 : 0.062), open, look.lid, flees)
  if (king) drawSprite(stage, crown, -0.1 * size, -0.44 * size, size * 0.26, { angle: 0.1 })
  ctx.restore()

  if (flees || awake || (main && game.peekS > 0)) return
  drawSleep(stage, game, x, y, size, main)
}

/** Colored light behind the dragon: red while it looks, green when it can be frightened. */
function drawMood({ ctx }: Stage, game: Drache, x: number, y: number, size: number): void {
  const color = game.peekS > 0 || game.unrest > 0.25 ? COLORS.hot : game.zone === 'far' ? null : COLORS.long
  if (!color) return
  const light = ctx.createRadialGradient(x, y, size * 0.2, x, y, size * 0.75)
  light.addColorStop(0, `${color}88`)
  light.addColorStop(1, `${color}00`)
  ctx.fillStyle = light
  ctx.fillRect(x - size, y - size, 2 * size, 2 * size)
}

function drawEye(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, open: number, lid: string, scared: boolean): void {
  ctx.save()
  ctx.beginPath()
  ctx.arc(x, y, r, 0, TAU)
  ctx.fillStyle = '#fff'
  ctx.fill()
  ctx.clip()
  ctx.fillStyle = PUPIL
  ctx.beginPath()
  ctx.arc(x - r * 0.3, y + r * 0.1, r * (scared ? 0.25 : 0.52), 0, TAU)
  ctx.fill()
  ctx.fillStyle = lid
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r * (1 - open))
  ctx.restore()
  ctx.strokeStyle = PUPIL
  ctx.lineCap = 'round'
  ctx.lineWidth = r * 0.24
  ctx.beginPath()
  if (open < 0.1) ctx.arc(x, y - r * 0.2, r * 0.85, 0.15 * Math.PI, 0.85 * Math.PI)
  else ctx.arc(x, y, r, 0, TAU)
  ctx.stroke()
}

function drawSleep(stage: Stage, game: Drache, x: number, y: number, size: number, main: boolean): void {
  const { ctx, timeS } = stage
  const noseX = x + NOSTRIL.x * size
  const noseY = y + NOSTRIL.y * size
  if (main && game.phase === 'sneak' && game.zone !== 'far') {
    // The bubble at the nose grows until it bursts: that is the time left.
    const full = (game.walkedS - game.sneakS) / (game.endS - game.sneakS)
    const r = size * (0.05 + 0.12 * full)
    ctx.fillStyle = 'rgba(190, 240, 255, 0.45)'
    ctx.strokeStyle = '#e4fbff'
    ctx.lineWidth = 5
    ctx.beginPath()
    ctx.arc(noseX - r * 0.8, noseY + r * 0.5, r, 0, TAU)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#fff'
    ctx.beginPath()
    ctx.arc(noseX - r * 1.15, noseY + r * 0.1, r * 0.2, 0, TAU)
    ctx.fill()
    return
  }
  for (let i = 0; i < 3; i++) {
    const rise = (timeS * 0.35 + i / 3 + (main ? 0 : 0.2)) % 1
    drawText(stage, 'Z', noseX - size * (0.02 + 0.12 * rise), noseY - size * (0.06 + 0.34 * rise), {
      size: size * (0.08 + 0.08 * rise),
      color: COLORS.loud,
      alpha: Math.sin(rise * Math.PI),
    })
  }
}

function drawPerson(stage: Stage, layout: Layout, game: Drache): void {
  const { timeS, calm } = stage
  const { ground, personSize: size, dragonX } = layout
  const place = placeOf(layout, game, game.walkedS)
  // It always screams towards the dragon.
  const flip = place.left && !(game.noisy && game.zone !== 'far')
  const ahead = flip ? -1 : 1
  const x = place.x
  const y = place.y - 6 - size * 0.47
  if (game.phase === 'awake') {
    // Runs back out of the cave.
    const away = Math.max(0, game.phaseS - 0.45)
    const hop = Math.abs(Math.sin(game.phaseS * 14)) * 26
    drawSprite(stage, running, x - away * 720, y - hop, size, { flip: away > 0 })
    if (away === 0) drawText(stage, '!', x, y - size * 0.75, { size: size * 0.5, color: COLORS.hot })
  } else if (game.phase === 'flee') {
    const there = Math.min(1, game.phaseS / 0.8)
    const jump = there < 1 ? 0 : Math.abs(Math.sin((game.phaseS - 0.8) * 8)) * 50
    drawSprite(stage, running, mix(x, dragonX - layout.size * 0.2, there), mix(y, ground + 36 - size * 0.47, there) - jump, size)
    drawText(stage, `+${game.fled}`, dragonX, ground - layout.size * (0.45 + 0.2 * there), { size: 130, numbers: true })
  } else if (game.peekS > 0) {
    drawSprite(stage, kneeling, x - ahead * size * 0.05, y, size, { flip })
    drawSprite(stage, rock, x + ahead * size * 0.28, y + size * 0.2, size * 0.62)
  } else if (game.noisy && game.phase === 'sneak') {
    drawSprite(stage, running, x, y - (calm ? 0 : 14 * Math.abs(Math.sin(timeS * 25))), size, { flip })
    drawWaves(stage, x + ahead * size * 0.4, y - size * 0.25, game.loudness, flip)
  } else {
    const step = game.phase === 'sneak' ? game.walkedS * 7 : 0
    drawSprite(stage, walking, x, y - Math.abs(Math.sin(step)) * 9, size, { angle: 0.05 * Math.sin(step), flip })
  }
}

/** Sound waves from the mouth: the louder, the wider. */
function drawWaves(stage: Stage, x: number, y: number, loudness: number, left: boolean): void {
  const middle = left ? Math.PI : 0
  for (let i = 0; i < 3; i++) {
    const r = 30 + (i + ((stage.timeS * 4) % 1)) * (22 + 40 * loudness)
    glow(stage, COLORS.loud, (path) => path.arc(x, y, r, middle - 0.6, middle + 0.6), { line: 6 })
  }
}
